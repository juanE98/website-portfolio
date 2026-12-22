'use client';

import { useEffect, useRef, useState } from 'react';
import type { DayQuality } from '@/types/padelWeather';
import { calendarWeeks, dayLabel, longDayLabel, monthLabel, relativeDay } from '@/lib/padelWeather';
import styles from './PadelWeather.module.scss';

export interface DayOption {
  date: string;
  pending: boolean;
  quality: DayQuality | null;
}

interface DayPickerProps {
  days: DayOption[];
  selected: string;
  onSelect: (date: string) => void;
}

const QUALITY: Record<DayQuality, { text: string; className: string }> = {
  GOOD: { text: 'good day', className: styles.good },
  MIXED: { text: 'mixed day', className: styles.mixed },
  POOR: { text: 'poor day', className: styles.poor },
};
const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export default function DayPicker({ days, selected, onSelect }: DayPickerProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);

  const dates = days.map((d) => d.date);
  const byDate = new Map(days.map((d) => [d.date, d]));
  const index = dates.indexOf(selected);
  const dayName = ({ date, pending, quality }: DayOption) =>
    `${longDayLabel(date)}, ${pending ? 'not forecast yet' : quality ? QUALITY[quality].text : 'no hours left'}`;
  const markerClass = ({ quality }: DayOption) => `${styles.marker} ${quality ? QUALITY[quality].className : styles.none}`;

  // Scroll the row itself: scrollIntoView could move the page too.
  useEffect(() => {
    const row = rowRef.current;
    const day = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!row || !day) return;
    const end = day.offsetLeft + day.offsetWidth - row.clientWidth;
    if (day.offsetLeft < row.scrollLeft) row.scrollLeft = day.offsetLeft;
    else if (end > row.scrollLeft) row.scrollLeft = end;
  }, [selected]);

  // On phones the calendar sits in the page and covers nothing. Closing it on an outside tap would move the
  // content before the tap lands, so only a day choice, the trigger and Escape close it there.
  const inPage = () => !!dialogRef.current && getComputedStyle(dialogRef.current).position === 'static';

  useEffect(() => {
    if (!open) return;
    dialogRef.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
    // pointerdown, not mousedown: iOS Safari sends no mouse events for taps on plain content.
    const onPointer = (e: PointerEvent) => {
      if (!inPage() && !rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div
      className={styles.dayPicker}
      ref={rootRef}
      onBlur={(e) => {
        // Tabbing out of the picker closes the popup rather than leaving it over the page. A null
        // relatedTarget is a click (Safari blurs buttons on mousedown); pointerdown handles clicks.
        if (open && !inPage() && e.relatedTarget && !rootRef.current?.contains(e.relatedTarget as Node)) setOpen(false);
      }}
    >
      <span className={styles.chipLabel}>DAY</span>
      <button
        ref={triggerRef}
        type="button"
        className={`${styles.dayTrigger} ${open ? styles.open : ''}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <i className="bi bi-calendar3" aria-hidden="true" />
        <span className={styles.dayTriggerText}>
          <span className={styles.dayTriggerLabel}>{dayLabel(selected)}</span>
          <span className={styles.dayTriggerSub}>{relativeDay(index)}</span>
        </span>
        <i className={`bi bi-chevron-down ${styles.caret}`} aria-hidden="true" />
      </button>

      <div ref={rowRef} className={styles.dayRow} role="group" aria-label="Day">
        {days.map((d) => (
          <button
            key={d.date}
            type="button"
            className={`${styles.dayCell} ${d.date === selected ? styles.selected : ''} ${d.date === dates[0] ? styles.today : ''}`}
            aria-pressed={d.date === selected}
            aria-label={dayName(d)}
            onClick={() => {
              onSelect(d.date);
              setOpen(false);
            }}
          >
            <span>{dayLabel(d.date).split(' ')[0]}</span>
            <span className={styles.dayNumber}>{Number(d.date.slice(8))}</span>
            <span className={markerClass(d)} />
          </button>
        ))}
      </div>

      {open && (
        <div ref={dialogRef} className={styles.calendar} role="dialog" aria-label="Choose a day">
          <div className={styles.calendarHead}>
            <span className={styles.calendarMonth}>{monthLabel(dates)}</span>
            <span className={styles.legend} aria-hidden="true">
              {(['GOOD', 'MIXED', 'POOR'] as DayQuality[]).map((q) => (
                <span key={q}>
                  <span className={`${styles.marker} ${QUALITY[q].className}`} /> {q}
                </span>
              ))}
            </span>
          </div>
          <div className={styles.calendarGrid} aria-hidden="true">
            {WEEKDAYS.map((w, i) => (
              <span key={i} className={styles.weekday}>
                {w}
              </span>
            ))}
          </div>
          <div className={styles.calendarGrid}>
            {calendarWeeks(dates)
              .flat()
              .map((cell) => {
                const option = byDate.get(cell.date);
                if (!cell.inRange || !option) {
                  return (
                    <span key={cell.date} className={styles.dayOff} aria-hidden="true">
                      {cell.day}
                    </span>
                  );
                }
                const isSelected = cell.date === selected;
                return (
                  <button
                    key={cell.date}
                    type="button"
                    className={`${styles.dayCell} ${isSelected ? styles.selected : ''} ${cell.date === dates[0] ? styles.today : ''}`}
                    aria-pressed={isSelected}
                    aria-label={dayName(option)}
                    onClick={() => {
                      onSelect(cell.date);
                      setOpen(false);
                      triggerRef.current?.focus();
                    }}
                  >
                    <span>{cell.day}</span>
                    <span className={markerClass(option)} />
                  </button>
                );
              })}
          </div>
        </div>
      )}
    </div>
  );
}
