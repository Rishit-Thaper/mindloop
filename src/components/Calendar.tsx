import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { dayKey } from '../utils/date';
export function Calendar({
  completed,
  protectedDays = [],
  onSelect,
}: {
  completed: string[];
  protectedDays?: string[];
  onSelect?: (date: string) => void;
}) {
  const today = dayKey();
  const [month, setMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1, 12),
  );
  const offset = (month.getDay() + 6) % 7;
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  return (
    <div className="calendar">
      <div className="section-head">
        <button
          className="icon-button"
          aria-label="Previous month"
          onClick={() => setMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1, 12))}
        >
          <ChevronLeft size={18} />
        </button>
        <strong>{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</strong>
        <button
          className="icon-button"
          aria-label="Next month"
          onClick={() => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1, 12))}
        >
          <ChevronRight size={18} />
        </button>
      </div>
      <div className="calendar-grid">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <small key={'week' + i}>{d}</small>
        ))}
        {Array.from({ length: offset }, (_, i) => (
          <span key={'blank' + i} />
        ))}
        {Array.from({ length: count }, (_, i) => {
          const key = dayKey(new Date(month.getFullYear(), month.getMonth(), i + 1, 12));
          const status = completed.includes(key)
            ? 'complete'
            : protectedDays.includes(key)
              ? 'protected'
              : key < today
                ? 'missed'
                : key === today
                  ? 'today'
                  : 'future';
          const label = key + ' · ' + status;
          return (
            <button
              key={key}
              aria-label={label}
              title={label}
              className={status}
              disabled={!onSelect || key > today}
              onClick={() => onSelect?.(key)}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
      <div className="calendar-legend">
        <span>
          <i className="complete" /> Complete
        </span>
        {protectedDays.length > 0 && (
          <span>
            <i className="protected" /> Protected
          </span>
        )}
        <span>
          <i className="missed" /> Missed
        </span>
        <span>
          <i className="today" /> Today
        </span>
      </div>
    </div>
  );
}
