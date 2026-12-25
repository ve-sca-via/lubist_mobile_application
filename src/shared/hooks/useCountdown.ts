import { useEffect, useState } from 'react';

/**
 * Milliseconds left until `endsAt` (never below zero), ticking once a second;
 * null when there is no end. Dates are ISO instants, so the phone's clock and
 * time zone are what count.
 */
export function useCountdown(endsAt: string | null | undefined): number | null {
  const end = endsAt ? Date.parse(endsAt) : Number.NaN;
  const [now, setNow] = useState(Date.now);
  const running = !Number.isNaN(end) && end > now;

  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [running]);

  return Number.isNaN(end) ? null : Math.max(0, end - now);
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
