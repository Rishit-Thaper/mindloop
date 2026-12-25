import { useEffect, useState } from 'react';
import { dayKey } from '../utils/date';
export function useDailyClock() {
  const [clock, setClock] = useState(() => new Date());
  useEffect(() => {
    const interval = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);
  const midnight = new Date(clock);
  midnight.setHours(24, 0, 0, 0);
  const seconds = Math.floor((midnight.getTime() - clock.getTime()) / 1000);
  return {
    date: dayKey(clock),
    until: [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60]
      .map((x) => String(x).padStart(2, '0'))
      .join(':'),
  };
}
