import { useCallback, useEffect, useRef, useState } from 'react';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, type AudioSource } from 'expo-audio';
import { CHIME_DURATION_SECONDS, CHIME_NATIVE_VOLUME } from '../domain/chime.ts';

const CHIME_SOURCE: AudioSource = require('../../assets/sounds/morning-chime.wav');

export function useMorningChime(notify: (message: string) => void) {
  const player = useAudioPlayer(CHIME_SOURCE, { allowsExternalPlayback: false });
  const status = useAudioPlayerStatus(player);
  const [active, setActive] = useState(false);
  const operation = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const clearTimer = useCallback(() => {
    clearTimeout(timerRef.current);
    timerRef.current = undefined;
  }, []);

  const stop = useCallback(() => {
    operation.current += 1;
    clearTimer();
    try {
      player.pause();
      void player.seekTo(0).catch(() => {});
    } catch {
      // Ignore if player is already idle.
    }
    setActive(false);
  }, [clearTimer, player]);

  const prime = useCallback(() => {
    // Native expo-audio does not require Web Audio gesture priming.
  }, []);

  const trigger = useCallback(async (isPreview: boolean) => {
    const requested = ++operation.current;
    clearTimer();
    try {
      await setAudioModeAsync({
        playsInSilentMode: true,
        shouldPlayInBackground: true,
        interruptionMode: 'doNotMixPersistent',
      });
      if (requested !== operation.current) return;
      player.loop = false;
      player.volume = CHIME_NATIVE_VOLUME;
      player.pause();
      await player.seekTo(0);
      if (requested !== operation.current) return;
      setActive(true);
      player.play();
      timerRef.current = setTimeout(() => {
        if (requested === operation.current) setActive(false);
      }, Math.ceil(CHIME_DURATION_SECONDS * 1000) + 200);
    } catch {
      if (requested === operation.current) {
        setActive(false);
        if (isPreview) notify('Morning chime could not play. Check your device volume and try again.');
      }
    }
  }, [clearTimer, notify, player]);

  useEffect(() => {
    if (active && status.didJustFinish) {
      clearTimer();
      setActive(false);
    }
  }, [active, clearTimer, status.didJustFinish]);

  useEffect(() => () => {
    operation.current += 1;
    clearTimer();
    try {
      player.pause();
    } catch {
      // Ignore on unmount.
    }
  }, [clearTimer, player]);

  const play = useCallback(() => trigger(false), [trigger]);
  const preview = useCallback(() => trigger(true), [trigger]);

  return {
    playing: active || status.playing,
    prime,
    play,
    preview,
    stop,
  };
}
