import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createNoiseSamples,
  createSilentWavePcm16,
  NOISE_LABELS,
  NOISE_SAMPLE_RATE,
} from '../domain/noise.ts';
import type { Noise, Settings } from '../domain/schedule.ts';
import { deadlineReached, soundDeadline } from '../domain/session.ts';

export { NOISE_LABELS };

type SoundSettings = Pick<Settings, 'sound' | 'volume' | 'soundDuration'>;
type Playback = SoundSettings & { endsAt: number | null };

type WebAudioSession = {
  type: 'auto' | 'playback' | 'transient' | 'transient-solo' | 'ambient' | 'play-and-record';
};

type WebAudioContext = AudioContext & {
  // WebKit reports 'interrupted' on iOS/iPadOS during system audio interruptions.
  readonly state: AudioContextState | 'interrupted';
};

type WindowWithWebkitAudio = Window & {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
};

type NavigatorWithAudioSession = Navigator & {
  audioSession?: WebAudioSession;
};

type ActiveVoice = {
  source: AudioBufferSourceNode;
  gain: GainNode;
  noise: Noise;
};

const WEB_LOOP_SECONDS = 20;
const FADE_SECONDS = 0.04;
const DEADLINE_FADE_SECONDS = 0.2;

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const win = window as WindowWithWebkitAudio;
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

function configureWebAudioSession() {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as NavigatorWithAudioSession;
  if (!nav.audioSession) return;
  try {
    nav.audioSession.type = 'playback';
  } catch {
    // Ignore unsupported audioSession transitions.
  }
}

function resolveArtwork(): MediaImage[] {
  if (typeof window === 'undefined') return [];
  try {
    return [
      { src: new URL('./icons/icon-192.png', window.location.href).href, sizes: '192x192', type: 'image/png' },
      { src: new URL('./icons/icon-512.png', window.location.href).href, sizes: '512x512', type: 'image/png' },
    ];
  } catch {
    return [];
  }
}

function setMediaSessionAction(action: MediaSessionAction, handler: MediaSessionActionHandler | null) {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.setActionHandler(action, handler);
  } catch {
    // Some browsers do not support every MediaSession action.
  }
}

export function useNoise(now: Date, notify: (message: string) => void) {
  const [playback, setPlayback] = useState<Playback | null>(null);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  const current = useRef<Playback | null>(null);
  const wantedPlaying = useRef(false);
  const operation = useRef(0);

  const ctxRef = useRef<WebAudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const voiceRef = useRef<ActiveVoice | null>(null);
  const buffersRef = useRef<Partial<Record<Noise, AudioBuffer>>>({});

  const anchorRef = useRef<HTMLAudioElement | null>(null);
  const anchorUrlRef = useRef<string | null>(null);
  const suppressAnchorEvents = useRef(false);
  const playRef = useRef<() => void>(() => {});

  const setCurrent = useCallback((value: Playback | null) => {
    current.current = value;
    setPlayback(value);
  }, []);

  const clearMediaSession = useCallback(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = null;
    navigator.mediaSession.playbackState = 'none';
    const actions: MediaSessionAction[] = [
      'play',
      'pause',
      'stop',
      'seekto',
      'seekforward',
      'seekbackward',
      'previoustrack',
      'nexttrack',
    ];
    for (const action of actions) {
      setMediaSessionAction(action, null);
    }
    try {
      navigator.mediaSession.setPositionState();
    } catch {
      // Ignore if clearing position state is unsupported.
    }
  }, []);

  const pauseAnchor = useCallback(() => {
    const anchor = anchorRef.current;
    if (!anchor || anchor.paused) return;
    suppressAnchorEvents.current = true;
    try {
      anchor.pause();
    } finally {
      suppressAnchorEvents.current = false;
    }
  }, []);

  const fadeOutVoice = useCallback((voice: ActiveVoice | null, immediate = false) => {
    if (!voice) return;
    const ctx = ctxRef.current;
    try {
      if (ctx && !immediate && ctx.state === 'running') {
        const nowTime = ctx.currentTime;
        voice.gain.gain.cancelScheduledValues(nowTime);
        voice.gain.gain.setValueAtTime(voice.gain.gain.value, nowTime);
        voice.gain.gain.linearRampToValueAtTime(0, nowTime + FADE_SECONDS);
        voice.source.stop(nowTime + FADE_SECONDS + 0.01);
      } else {
        voice.source.stop();
      }
    } catch {
      // Source may already be stopped.
    }
  }, []);

  const stopVoice = useCallback((immediate = false) => {
    const active = voiceRef.current;
    voiceRef.current = null;
    fadeOutVoice(active, immediate);
  }, [fadeOutVoice]);

  const stop = useCallback(() => {
    operation.current += 1;
    wantedPlaying.current = false;
    stopVoice();
    pauseAnchor();
    clearMediaSession();
    setCurrent(null);
    setPlaying(false);
    setLoading(false);
    setFailed(false);
  }, [clearMediaSession, pauseAnchor, setCurrent, stopVoice]);

  const pauseInternal = useCallback((immediate = false) => {
    operation.current += 1;
    wantedPlaying.current = false;
    stopVoice(immediate);
    pauseAnchor();
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator && current.current) {
      navigator.mediaSession.playbackState = 'paused';
    }
    setPlaying(false);
    setLoading(false);
  }, [pauseAnchor, stopVoice]);

  const ensureContext = useCallback((): WebAudioContext | null => {
    if (ctxRef.current) return ctxRef.current;
    const Ctor = getAudioContextConstructor();
    if (!Ctor) return null;
    const ctx = new Ctor() as WebAudioContext;
    const masterGain = ctx.createGain();
    masterGain.gain.value = 0;
    masterGain.connect(ctx.destination);
    ctx.onstatechange = () => {
      const state = ctx.state;
      if (!wantedPlaying.current) {
        if (state !== 'running') setPlaying(false);
        return;
      }
      if (state === 'running') {
        setPlaying(true);
        setLoading(false);
        setFailed(false);
      } else if (state === 'suspended' || state === 'interrupted') {
        // Attempt recovery if WebKit briefly suspends during screen lock or route change.
        void ctx.resume().then(
          () => {
            if (wantedPlaying.current && ctx.state === 'running') {
              setPlaying(true);
              setLoading(false);
            }
          },
          () => {
            if (wantedPlaying.current) {
              setPlaying(false);
              setLoading(false);
            }
          },
        );
      }
    };
    ctxRef.current = ctx;
    masterGainRef.current = masterGain;
    return ctx;
  }, []);

  const getNoiseBuffer = useCallback((ctx: WebAudioContext, type: Noise): AudioBuffer => {
    const cached = buffersRef.current[type];
    if (cached) return cached;
    const samples = createNoiseSamples(type, WEB_LOOP_SECONDS, { sampleRate: NOISE_SAMPLE_RATE });
    const buffer = ctx.createBuffer(1, samples.length, NOISE_SAMPLE_RATE);
    buffer.getChannelData(0).set(samples);
    buffersRef.current[type] = buffer;
    return buffer;
  }, []);

  const ensureAnchor = useCallback((): HTMLAudioElement | null => {
    if (typeof document === 'undefined' || typeof URL === 'undefined') return null;
    if (anchorRef.current) return anchorRef.current;
    const wav = createSilentWavePcm16(15, 16_000);
    const blobUrl = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }));
    anchorUrlRef.current = blobUrl;
    const audio = document.createElement('audio');
    audio.src = blobUrl;
    audio.loop = true;
    audio.preload = 'auto';
    audio.muted = false;
    audio.volume = 1;
    audio.setAttribute('playsinline', '');
    audio.setAttribute('x-webkit-airplay', 'deny');
    audio.setAttribute('aria-hidden', 'true');
    audio.style.display = 'none';
    if ('disableRemotePlayback' in audio) {
      (audio as HTMLAudioElement & { disableRemotePlayback: boolean }).disableRemotePlayback = true;
    }
    audio.onpause = () => {
      if (suppressAnchorEvents.current || !wantedPlaying.current) return;
      // External pause from Lock Screen, Control Center, or another media app.
      pauseInternal(true);
    };
    audio.onplay = () => {
      if (suppressAnchorEvents.current || wantedPlaying.current || !current.current) return;
      // External resume from Lock Screen / Control Center directly on the media element.
      playRef.current();
    };
    document.body.appendChild(audio);
    anchorRef.current = audio;
    return audio;
  }, [pauseInternal]);

  const startVoice = useCallback((ctx: WebAudioContext, masterGain: GainNode, latest: Playback) => {
    const previous = voiceRef.current;
    const buffer = getNoiseBuffer(ctx, latest.sound);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const voiceGain = ctx.createGain();
    const nowTime = ctx.currentTime;
    voiceGain.gain.setValueAtTime(0, nowTime);
    voiceGain.gain.linearRampToValueAtTime(1, nowTime + FADE_SECONDS);

    source.connect(voiceGain);
    voiceGain.connect(masterGain);

    // Schedule an exact hardware-clock stop at the auto-stop deadline so audio
    // fades out on time even if the OS throttles JS timers while screen-locked.
    if (latest.endsAt != null) {
      const remainingSec = Math.max(0.05, (latest.endsAt - Date.now()) / 1_000);
      const stopAt = nowTime + remainingSec;
      const fadeStart = Math.max(nowTime + FADE_SECONDS, stopAt - DEADLINE_FADE_SECONDS);
      voiceGain.gain.setValueAtTime(1, fadeStart);
      voiceGain.gain.linearRampToValueAtTime(0, stopAt);
      source.stop(stopAt + 0.02);
    }

    const voice: ActiveVoice = { source, gain: voiceGain, noise: latest.sound };
    source.onended = () => {
      source.disconnect();
      voiceGain.disconnect();
      if (voiceRef.current === voice) {
        voiceRef.current = null;
        if (current.current && deadlineReached(current.current.endsAt, new Date())) {
          stop();
        }
      }
    };

    source.start(nowTime);
    voiceRef.current = voice;
    if (previous) fadeOutVoice(previous);
  }, [fadeOutVoice, getNoiseBuffer, stop]);

  const updateMediaSession = useCallback((latest: Playback, state: 'playing' | 'paused', onPlay: () => void) => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    if (typeof MediaMetadata !== 'undefined') {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: NOISE_LABELS[latest.sound],
        artist: 'Little Light',
        artwork: resolveArtwork(),
      });
    }
    navigator.mediaSession.playbackState = state;
    setMediaSessionAction('play', onPlay);
    setMediaSessionAction('pause', () => pauseInternal());
    setMediaSessionAction('stop', () => stop());
    setMediaSessionAction('seekto', null);
    setMediaSessionAction('seekforward', null);
    setMediaSessionAction('seekbackward', null);
    setMediaSessionAction('previoustrack', null);
    setMediaSessionAction('nexttrack', null);
  }, [pauseInternal, stop]);

  const play = useCallback(() => {
    const latest = current.current;
    if (!latest) return;
    if (deadlineReached(latest.endsAt, new Date())) {
      stop();
      return;
    }

    const requested = ++operation.current;
    wantedPlaying.current = true;
    setFailed(false);

    // Must run synchronously inside the user tap gesture for iPadOS/iOS Safari.
    configureWebAudioSession();
    const ctx = ensureContext();
    const masterGain = masterGainRef.current;
    if (!ctx || !masterGain) {
      stop();
      notify('Sound could not start. Try switching it on again.');
      return;
    }

    const targetVolume = latest.volume / 100;
    const nowTime = ctx.currentTime;
    masterGain.gain.cancelScheduledValues(nowTime);
    masterGain.gain.setTargetAtTime(targetVolume, nowTime, 0.015);

    startVoice(ctx, masterGain, latest);

    // Start the silent <audio> anchor synchronously in the same user gesture so
    // iPadOS/iOS keeps the Web Audio session alive when the screen locks or app backgrounds.
    const anchor = ensureAnchor();
    if (anchor && anchor.paused) {
      void anchor.play().catch(() => {});
    }

    updateMediaSession(latest, 'playing', () => {
      if (current.current) play();
    });

    if (ctx.state === 'running') {
      setPlaying(true);
      setLoading(false);
    } else {
      setLoading(true);
      void ctx.resume().then(
        () => {
          if (requested !== operation.current || !wantedPlaying.current) return;
          const running = ctx.state === 'running';
          setPlaying(running);
          setLoading(false);
          if (!running) {
            setFailed(true);
            notify('Sound could not start. Try switching it on again.');
          }
        },
        () => {
          if (requested !== operation.current) return;
          stop();
          notify('Sound could not start. Try switching it on again.');
        },
      );
    }
  }, [ensureAnchor, ensureContext, notify, startVoice, stop, updateMediaSession]);
  playRef.current = play;

  // Keep auto-stop deadline enforced both via the foreground clock and a
  // dedicated timeout so playback stops on time while backgrounded.
  useEffect(() => {
    if (deadlineReached(current.current?.endsAt ?? null, now)) stop();
  }, [now, stop]);

  useEffect(() => {
    const endsAt = playback?.endsAt ?? null;
    if (endsAt == null) return;
    const delay = endsAt - Date.now();
    if (delay <= 0) {
      stop();
      return;
    }
    const timer = setTimeout(() => {
      if (deadlineReached(current.current?.endsAt ?? null, new Date())) stop();
    }, delay + 50);
    return () => clearTimeout(timer);
  }, [playback?.endsAt, stop]);

  // Keep playing across background/screen-lock transitions; on return to foreground,
  // enforce any expired deadline and recover if WebKit temporarily suspended the context.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      if (deadlineReached(current.current?.endsAt ?? null, new Date())) {
        stop();
        return;
      }
      if (!wantedPlaying.current) return;
      const ctx = ctxRef.current;
      const anchor = anchorRef.current;
      if (ctx && ctx.state !== 'running') {
        void ctx.resume().then(
          () => {
            if (wantedPlaying.current && ctx.state === 'running') {
              setPlaying(true);
              setLoading(false);
            }
          },
          () => {
            if (wantedPlaying.current) setPlaying(false);
          },
        );
      }
      if (anchor && anchor.paused) {
        void anchor.play().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [stop]);

  // Clean up all audio resources on unmount.
  useEffect(() => () => {
    operation.current += 1;
    wantedPlaying.current = false;
    stopVoice(true);
    pauseAnchor();
    if (anchorRef.current) {
      anchorRef.current.onpause = null;
      anchorRef.current.onplay = null;
      anchorRef.current.removeAttribute('src');
      anchorRef.current.remove();
      anchorRef.current = null;
    }
    if (anchorUrlRef.current) {
      URL.revokeObjectURL(anchorUrlRef.current);
      anchorUrlRef.current = null;
    }
    clearMediaSession();
    if (ctxRef.current) {
      void ctxRef.current.close().catch(() => {});
      ctxRef.current = null;
      masterGainRef.current = null;
    }
  }, [clearMediaSession, pauseAnchor, stopVoice]);

  function toggle(settings: SoundSettings) {
    if (current.current) {
      stop();
    } else {
      const { sound, volume, soundDuration } = settings;
      const next = { sound, volume, soundDuration, endsAt: soundDeadline(soundDuration, new Date()) };
      setCurrent(next);
      play();
    }
  }

  function resume() {
    if (current.current) play();
  }

  function applySettings(settings: SoundSettings) {
    const previous = current.current;
    if (!previous) return;
    const next: Playback = {
      sound: settings.sound,
      volume: settings.volume,
      soundDuration: settings.soundDuration,
      endsAt: settings.soundDuration === previous.soundDuration ? previous.endsAt : soundDeadline(settings.soundDuration, new Date()),
    };
    setCurrent(next);

    const ctx = ctxRef.current;
    const masterGain = masterGainRef.current;
    if (ctx && masterGain) {
      masterGain.gain.setTargetAtTime(next.volume / 100, ctx.currentTime, 0.015);
    }

    // Leave interrupted/paused playback paused until the user explicitly resumes it.
    if (wantedPlaying.current && (next.sound !== previous.sound || next.endsAt !== previous.endsAt)) {
      if (ctx && masterGain) {
        startVoice(ctx, masterGain, next);
        updateMediaSession(next, 'playing', () => {
          if (current.current) play();
        });
      } else {
        play();
      }
    } else if (!wantedPlaying.current && next.sound !== previous.sound) {
      updateMediaSession(next, 'paused', () => {
        if (current.current) play();
      });
    }
  }

  return {
    playback,
    playing: !!playback && playing,
    loading: !!playback && loading && !playing && !failed,
    failed: !!playback && failed,
    toggle,
    resume,
    stop,
    applySettings,
  };
}
