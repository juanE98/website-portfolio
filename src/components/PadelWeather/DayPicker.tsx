'use client';

import { useEffect, useRef } from 'react';
import type { DayQuality, OutlookDaySummary } from '@/types/padelWeather';
import { dayLabel, longDayLabel } from '@/lib/padelWeather';
import styles from './PadelWeather.module.scss';

interface DayPickerProps {
  days: Pick<OutlookDaySummary, 'date' | 'pending' | 'quality'>[];
  selected: string;
  onSelect: (date: string) => void;
}

const QUALITY: Record<DayQuality, { text: string; className: string }> = {
  GOOD: { text: 'good day', className: styles.good },
  MIXED: { text: 'mixed day', className: styles.mixed },
  POOR: { text: 'poor day', className: styles.poor },
};

// Scrolls the row itself (scrollIntoView could move the page too). A neighbour stays in view, so a
// mouse can walk to the days off screen.
function reveal(day: HTMLElement) {
  const row = day.parentElement!;
  const before = (day.previousElementSibling ?? day) as HTMLElement;
  const after = (day.nextElementSibling ?? day) as HTMLElement;
  const end = after.offsetLeft + after.offsetWidth - row.clientWidth;
  if (before.offsetLeft < row.scrollLeft) row.scrollLeft = before.offsetLeft;
  else if (end > row.scrollLeft) row.scrollLeft = end;
}

export default function DayPicker({ days, selected, onSelect }: DayPickerProps) {
  const rowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const day = rowRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (day) reveal(day);
  }, [selected]);

  return (
    <div
      ref={rowRef}
      className={`${styles.dayRow} enter d1`}
      role="group"
      aria-label="Day"
      // Keyboard only: scrolling on a mouse press would move the day from under the pointer.
      onFocus={(e) => {
        if (e.target.matches(':focus-visible')) reveal(e.target);
      }}
    >
      {days.map(({ date, pending, quality }, i) => {
        const today = i === 0;
        const state = pending ? 'not forecast yet' : quality ? QUALITY[quality].text : 'no hours left';
        return (
          <button
            key={date}
            type="button"
            className={styles.day}
            aria-pressed={date === selected}
            aria-label={`${today ? 'Today, ' : ''}${longDayLabel(date)}, ${state}`}
            onClick={() => onSelect(date)}
          >
            <span>{today ? 'Today' : dayLabel(date).split(' ')[0]}</span>
            <span className={styles.dayNumber}>{Number(date.slice(8))}</span>
            <span className={`${styles.marker} ${quality ? QUALITY[quality].className : ''}`} aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}
