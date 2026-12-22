import { useCallback, useEffect, useRef, useState } from 'react';
import { CHIME_SAMPLE_RATE, CHIME_WEB_GAIN, createMorningChimeSamples } from '../domain/chime.ts';

type WindowWithWebkitAudio = Window & {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
};

type ActiveChime = {
  source: AudioBufferSourceNode;
  gain: GainNode;
};

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const win = window as WindowWithWebkitAudio;
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

export function useMorningChime(notify: (message: string) => void) {
  const [playing, setPlaying] = useState(false);
  const ctxRef = useRef<AudioContext | null>(null);
  const bufferRef = useRef<AudioBuffer | null>(null);
  const activeRef = useRef<ActiveChime | null>(null);
  const operation = useRef(0);

  const ensureContext = useCallback((): AudioContext | null => {
    if (ctxRef.current) return ctxRef.current;
    const Ctor = getAudioContextConstructor();
    if (!Ctor) return null;
    const ctx = new Ctor();
    ctxRef.current = ctx;
    return ctx;
  }, []);

  const getChimeBuffer = useCallback((ctx: AudioContext): AudioBuffer => {
    if (bufferRef.current) return bufferRef.current;
    const samples = createMorningChimeSamples({ sampleRate: CHIME_SAMPLE_RATE });
    const buffer = ctx.createBuffer(1, samples.length, CHIME_SAMPLE_RATE);
    buffer.getChannelData(0).set(samples);
    bufferRef.current = buffer;
    return buffer;
  }, []);

  const stopVoice = useCallback((immediate = false) => {
    const active = activeRef.current;
    activeRef.current = null;
    if (!active) return;
    const ctx = ctxRef.current;
    try {
      if (ctx && !immediate && ctx.state === 'running') {
        const now = ctx.currentTime;
        active.gain.gain.cancelScheduledValues(now);
        active.gain.gain.setValueAtTime(active.gain.gain.value, now);
        active.gain.gain.linearRampToValueAtTime(0, now + 0.03);
        active.source.stop(now + 0.04);
      } else {
        active.source.stop();
      }
    } catch {
      // Source may already be stopped.
    }
  }, []);

  const stop = useCallback(() => {
    operation.current += 1;
    stopVoice();
    setPlaying(false);
  }, [stopVoice]);

  /** Unlock Web Audio inside a user gesture (e.g. Start night light) so sunrise playback succeeds hours later. */
  const prime = useCallback(() => {
    const ctx = ensureContext();
    if (!ctx) return;
    getChimeBuffer(ctx);
    if (ctx.state !== 'running') {
      void ctx.resume().catch(() => {});
    }
  }, [ensureContext, getChimeBuffer]);

  const startChime = useCallback((ctx: AudioContext, requested: number) => {
    if (requested !== operation.current) return;
    stopVoice();
    const buffer = getChimeBuffer(ctx);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = false;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(CHIME_WEB_GAIN, ctx.currentTime);
    source.connect(gain);
    gain.connect(ctx.destination);

    const entry: ActiveChime = { source, gain };
    activeRef.current = entry;
    setPlaying(true);

    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      if (activeRef.current === entry) {
        activeRef.current = null;
        setPlaying(false);
      }
    };

    source.start(ctx.currentTime);
  }, [getChimeBuffer, stopVoice]);

  const trigger = useCallback(async (isPreview: boolean) => {
    const requested = ++operation.current;
    const ctx = ensureContext();
    if (!ctx) {
      if (isPreview) notify('Morning chime is unavailable in this browser.');
      return;
    }
    if (ctx.state === 'running') {
      startChime(ctx, requested);
      return;
    }
    try {
      await ctx.resume();
      if (requested !== operation.current) return;
      if ((ctx.state as AudioContextState) === 'running') {
        startChime(ctx, requested);
      } else if (isPreview) {
        notify('Morning chime could not play. Tap again to allow audio.');
      }
    } catch {
      if (requested === operation.current && isPreview) {
        notify('Morning chime could not play. Tap again to allow audio.');
      }
    }
  }, [ensureContext, notify, startChime]);

  useEffect(() => () => {
    operation.current += 1;
    stopVoice(true);
    if (ctxRef.current) {
      void ctxRef.current.close().catch(() => {});
      ctxRef.current = null;
      bufferRef.current = null;
    }
  }, [stopVoice]);

  const play = useCallback(() => trigger(false), [trigger]);
  const preview = useCallback(() => trigger(true), [trigger]);

  return {
    playing,
    prime,
    play,
    preview,
    stop,
  };
}
