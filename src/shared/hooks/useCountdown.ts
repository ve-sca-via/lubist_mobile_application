import { useEffect, useState } from 'react';

/**
 * Milliseconds left until `endsAt` (never below zero); null when there is no
 * end. Ticks once a second only inside the last `windowMs`, the part a caller
 * shows, and before that sleeps until the window opens. Dates are ISO
 * instants, so the phone's clock and time zone are what count.
 */
export function useCountdown(endsAt: string | null | undefined, windowMs = Infinity): number | null {
  const end = endsAt ? Date.parse(endsAt) : Number.NaN;
  const [now, setNow] = useState(Date.now);
  const left = Number.isNaN(end) ? null : Math.max(0, end - now);
  const ticking = left != null && left > 0 && left <= windowMs;
  const sleepMs = left != null && left > windowMs ? left - windowMs : null;

  useEffect(() => {
    const tick = () => setNow(Date.now());
    if (ticking) {
      const timer = setInterval(tick, 1000);
      return () => clearInterval(timer);
    }
    if (sleepMs == null) return undefined;
    // setTimeout overflows past ~24.8 days; a far deadline just wakes early.
    const timer = setTimeout(tick, Math.min(sleepMs, 2_000_000_000));
    return () => clearTimeout(timer);
  }, [ticking, sleepMs]);

  return left;
}

/** Hours are not wrapped into days: "47h 05m" reads better on a 48-hour deal. */
export function splitDuration(ms: number) {
  const total = Math.floor(ms / 1000);
  return {
    hours: Math.floor(total / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

export const pad2 = (value: number) => String(value).padStart(2, '0');
