'use client';

import type { DayQuality, OutlookDaySummary } from '@/types/padelWeather';
import { dayLabel, longDayLabel } from '@/lib/padelWeather';
import styles from './PadelWeather.module.scss';

interface DayPickerProps {
  days: Pick<OutlookDaySummary, 'date' | 'pending' | 'quality'>[];
  selected: string;
  onSelect: (date: string) => void;
}

const QUALITY: Record<DayQuality, { word: string; className: string }> = {
  GOOD: { word: 'Good', className: styles.good },
  MIXED: { word: 'Mixed', className: styles.mixed },
  POOR: { word: 'Poor', className: styles.poor },
};

const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// Monday is column 1. UTC, so the visitor's time zone cannot move a date.
const column = (date: string) => ((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;

export default function DayPicker({ days, selected, onSelect }: DayPickerProps) {
  return (
    <div className={`${styles.calendar} enter d1`}>
      <h2 className={styles.calendarHeading}>Pick a day</h2>
      <div className={`${styles.week} ${styles.weekdays}`} aria-hidden="true">
        {WEEK.map((name) => (
          <span key={name}>{name}</span>
        ))}
      </div>
      <div className={styles.week} role="group" aria-label="Day">
        {days.map(({ date, pending, quality }, i) => {
          const today = i === 0;
          const rating = !pending && quality ? QUALITY[quality] : null;
          const state = pending
            ? 'not forecast yet'
            : rating
              ? `${rating.word.toLowerCase()} day`
              : 'no hours left';
          const [, number, month] = dayLabel(date).split(' ');
          return (
            <button
              key={date}
              type="button"
              className={`${styles.day} ${rating?.className ?? ''}`}
              style={today ? { gridColumnStart: column(date) } : undefined}
              aria-pressed={date === selected}
              aria-label={`${today ? 'Today, ' : ''}${longDayLabel(date)}, ${state}`}
              onClick={() => onSelect(date)}
            >
              <span className={styles.tag}>{today ? 'Today' : number === '1' ? month : ''}</span>
              <span className={styles.dayNumber}>{number}</span>
              <span className={styles.quality}>{rating?.word ?? '–'}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
