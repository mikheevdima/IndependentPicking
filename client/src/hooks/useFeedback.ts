import { useCallback, useEffect, useRef, useState } from 'react';

const STORAGE_KEY = 'picking.feedbackSettings';
const FLASH_MS = 150;

export interface FeedbackSettings {
  sound: boolean;
  vibration: boolean;
}

function loadSettings(): FeedbackSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { sound: true, vibration: true, ...(JSON.parse(raw) as Partial<FeedbackSettings>) };
  } catch {
    // повреждённые настройки — значения по умолчанию
  }
  return { sound: true, vibration: true };
}

export function useFeedback() {
  const [settings, setSettings] = useState<FeedbackSettings>(loadSettings);
  const [flash, setFlash] = useState<'success' | 'error' | null>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const flashTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => () => window.clearTimeout(flashTimer.current), []);

  const beep = useCallback(
    (frequency: number, delayMs: number) => {
      if (!settings.sound) return;
      try {
        audioRef.current ??= new AudioContext();
        const ctx = audioRef.current;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = frequency;
        gain.gain.value = 0.1;
        osc.connect(gain);
        gain.connect(ctx.destination);
        const start = ctx.currentTime + delayMs / 1000;
        osc.start(start);
        osc.stop(start + 0.08);
      } catch {
        // аудио недоступно — молча пропускаем
      }
    },
    [settings.sound],
  );

  const vibrate = useCallback(
    (pattern: number | number[]) => {
      if (settings.vibration && typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
    },
    [settings.vibration],
  );

  const trigger = useCallback(
    (kind: 'success' | 'error') => {
      setFlash(kind);
      window.clearTimeout(flashTimer.current);
      flashTimer.current = window.setTimeout(() => setFlash(null), FLASH_MS);
      if (kind === 'success') {
        beep(880, 0);
        vibrate(60);
      } else {
        beep(440, 0);
        beep(440, 120);
        vibrate([100, 50, 100]);
      }
    },
    [beep, vibrate],
  );

  const success = useCallback(() => trigger('success'), [trigger]);
  const error = useCallback(() => trigger('error'), [trigger]);
  const toggleSound = useCallback(() => setSettings((s) => ({ ...s, sound: !s.sound })), []);
  const toggleVibration = useCallback(
    () => setSettings((s) => ({ ...s, vibration: !s.vibration })),
    [],
  );

  return { flash, success, error, settings, toggleSound, toggleVibration };
}