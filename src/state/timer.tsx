import * as Haptics from 'expo-haptics';
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Vibration } from 'react-native';

import { useSettings } from './settings';

interface RestTimerState {
  /** Seconds left, or 0 when idle. */
  remaining: number;
  /** Length of the current countdown in seconds. */
  total: number;
  running: boolean;
  /** True briefly after a countdown completes. */
  finished: boolean;
}

interface RestTimerActions {
  start: (seconds?: number) => void;
  stop: () => void;
  adjust: (deltaSeconds: number) => void;
}

// Split so screens that only start the timer don't re-render on every tick.
const StateContext = createContext<RestTimerState | null>(null);
const ActionsContext = createContext<RestTimerActions | null>(null);

const secondsLeft = (endAt: number) => Math.max(0, Math.ceil((endAt - Date.now()) / 1000));

export function RestTimerProvider({ children }: { children: ReactNode }) {
  const { settings } = useSettings();
  const [endAt, setEndAt] = useState<number | null>(null);
  const [total, setTotal] = useState(settings.restSeconds);
  const [remaining, setRemaining] = useState(0);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    if (endAt == null) return;
    const id = setInterval(() => {
      const left = secondsLeft(endAt);
      setRemaining(left); // no-op re-render when the second hasn't changed
      if (left === 0) {
        setEndAt(null);
        setFinished(true);
        Vibration.vibrate([0, 350, 150, 350]);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
    }, 250);
    return () => clearInterval(id);
  }, [endAt]);

  useEffect(() => {
    if (!finished) return;
    const id = setTimeout(() => setFinished(false), 4000);
    return () => clearTimeout(id);
  }, [finished]);

  const start = useCallback(
    (seconds?: number) => {
      const length = Math.max(1, Math.round(seconds ?? settings.restSeconds));
      setTotal(length);
      setRemaining(length);
      setFinished(false);
      setEndAt(Date.now() + length * 1000);
    },
    [settings.restSeconds],
  );

  const stop = useCallback(() => {
    setEndAt(null);
    setRemaining(0);
    setFinished(false);
  }, []);

  const adjust = useCallback(
    (delta: number) => {
      if (endAt == null) return;
      const next = Math.max(Date.now() + 1000, endAt + delta * 1000);
      setEndAt(next);
      setRemaining(secondsLeft(next));
      setTotal((t) => Math.max(1, t + delta));
    },
    [endAt],
  );

  const actions = useMemo(() => ({ start, stop, adjust }), [start, stop, adjust]);
  const state = useMemo(
    () => ({ remaining, total, running: endAt != null, finished }),
    [remaining, total, endAt, finished],
  );

  return (
    <ActionsContext value={actions}>
      <StateContext value={state}>{children}</StateContext>
    </ActionsContext>
  );
}

export function useRestTimerActions(): RestTimerActions {
  const ctx = use(ActionsContext);
  if (!ctx) throw new Error('useRestTimerActions must be used inside RestTimerProvider');
  return ctx;
}

export function useRestTimer(): RestTimerState & RestTimerActions {
  const state = use(StateContext);
  const actions = useRestTimerActions();
  if (!state) throw new Error('useRestTimer must be used inside RestTimerProvider');
  return { ...state, ...actions };
}
