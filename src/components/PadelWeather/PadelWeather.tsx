'use client';

import { useState } from 'react';
import { usePadelOutlook } from '@/hooks/usePadelOutlook';
import { usePadelDay } from '@/hooks/usePadelDay';
import { useGlidingMark } from '@/hooks/useGlidingMark';
import { useScrollVisibility } from '@/hooks/useScrollVisibility';
import type { WeatherSource } from '@/types/padelWeather';
import {
  dayLabel,
  dayStretches,
  headline,
  nicestWindow,
  playableHours,
  sunProtection,
  updatedLabel,
  windows,
} from '@/lib/padelWeather';
import DayPicker from './DayPicker';
import DaySummary from './DaySummary';
import styles from './PadelWeather.module.scss';

function Notice({ title, children, onRetry }: { title: string; children?: React.ReactNode; onRetry?: () => void }) {
  return (
    <div className={styles.notice}>
      <p className={styles.noticeTitle}>{title}</p>
      {children && <p className={styles.noticeText}>{children}</p>}
      {onRetry && (
        <button type="button" className={styles.retry} onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

const Skeleton = () => <div className={styles.skeleton} aria-hidden="true" />;

// Its own component, as it mounts with the data and the hook only finds what exists when it mounts.
function Attribution({ updated, sources }: { updated: string | null; sources: WeatherSource[] }) {
  const ref = useScrollVisibility();
  return (
    <footer ref={ref} className={styles.attribution}>
      <p className="reveal">
        {updated && `${updated}. `}
        {sources.map((s, i) => (
          <span key={s.name}>
            {s.url ? (
              <a href={s.url} target="_blank" rel="noopener noreferrer">
                {s.attribution ?? s.name}
              </a>
            ) : (
              s.attribution ?? s.name
            )}
            {s.licence && ` (${s.licence})`}
            {i < sources.length - 1 ? ', ' : '.'}
          </span>
        ))}
        {sources.map((s) => s.notice && <span key={s.name}> {s.notice}</span>)}
      </p>
    </footer>
  );
}

/** The court shown first. The API still owns the court list. */
const DEFAULT_COURT = 'landers-pocket';

export default function PadelWeather() {
  const [picked, setPicked] = useState<string | null>(DEFAULT_COURT);
  const [selected, setSelected] = useState<string | null>(null);
  const outlook = usePadelOutlook(picked);
  // The API answers 400 for a court it no longer has; null asks for its own default instead.
  if (picked === DEFAULT_COURT && !outlook.outlook && outlook.error?.status === 400) setPicked(null);

  // While another court loads, the previous court's outlook still supplies the court list.
  const shown = outlook.outlook;
  const current = shown && (picked === null || shown.location.id === picked) ? shown : null;
  const location = current?.location.id ?? picked;
  // The calendar stays while another court loads, marked busy as its ratings are the last court's.
  const days = (current ?? (outlook.error ? null : shown))?.days ?? [];
  const busy = !current && days.length > 0;
  const locations = shown?.locations ?? [];
  // Fall back to today when nothing is chosen yet, or the choice left the horizon overnight.
  const date = days.find((d) => d.date === selected)?.date ?? days[0]?.date ?? null;
  const dayIndex = days.findIndex((d) => d.date === date);
  // The side the day's lines come from: nothing unless a tap led to this day and court.
  const [tap, setTap] = useState({ at: '', way: 0 });
  const tapped = (toDate: string | null, toCourt: string | null, by: number) => {
    if (by) setTap({ at: `${toDate} ${toCourt}`, way: Math.sign(by) });
  };
  const way = tap.at === `${date} ${location}` ? tap.way : 0;
  const courts = useGlidingMark(500);
  const day = usePadelDay(location, date);
  const dayData = day.day && day.day.date === date ? day.day : null;

  const play = current?.playHours;
  const hours = dayData ? playableHours(dayData.hours, play) : [];

  let status: string;
  let body: React.ReactNode;
  if (outlook.unavailable) {
    status = 'Court weather isn’t connected yet.';
    body = <Notice title={status} />;
  } else if (!current) {
    // Keep showing data after a failed background refresh; only an empty cache shows the error.
    // The notice stays up while a retry runs, so its focused Try again button isn't unmounted.
    if (outlook.error) {
      const notReady = outlook.error.status === 503;
      status = notReady ? 'The outlook is being prepared.' : 'Couldn’t load the weather.';
      body = (
        <Notice title={status} onRetry={outlook.retry}>
          {notReady ? 'Check back in a few minutes.' : null}
        </Notice>
      );
    } else {
      status = 'Loading the outlook…';
      // With the calendar up, the summary's placeholder holds the last day's height.
      body = busy ? (
        <DaySummary headline={null} when="" stretches={[]} confidence={null} nicest={null} sunset={null} sun={null} way={0} />
      ) : (
        <Skeleton />
      );
    }
  } else if (!dayData && day.error) {
    status = 'Couldn’t load this day.';
    // A stale outlook can point at a day the API no longer serves, so refresh both.
    body = (
      <Notice
        title={status}
        onRetry={() => {
          outlook.retry();
          day.retry();
        }}
      />
    );
  } else if (dayData?.pending) {
    status = 'Not forecast yet.';
    body = <Notice title={status}>Check back soon.</Notice>;
  } else if (dayData && hours.length === 0) {
    status = dayIndex === 0 ? 'No playing hours left today.' : 'No hours forecast for this day.';
    body = <Notice title={status} />;
  } else {
    const head = dayData ? headline(windows(hours, play)) : null;
    status = head ? [head.word, head.range].filter(Boolean).join(' ') : 'Loading the day…';
    body = (
      <DaySummary
        when={`${dayIndex === 0 ? 'Today' : dayLabel(date!)} at ${current.location.name}`}
        headline={head}
        stretches={dayStretches(hours, play)}
        confidence={dayData?.confidence ?? null}
        nicest={nicestWindow(hours, dayData?.sunset ?? null, play)}
        sunset={dayData?.sunset ?? null}
        sun={sunProtection(hours, play)}
        way={way}
      />
    );
  }

  const sources = shown?.sources ?? [];
  const updated = current && updatedLabel(current.updatedAt);

  return (
    <div className={styles.container}>
      <div className={`${styles.titleRow} enter`}>
        <h1 className={styles.title}>Court Weather</h1>
        {locations.length > 1 && (
          <div ref={courts} className={styles.courts} role="group" aria-label="Court">
            {locations.map((l, i) => (
              <button
                key={l.id}
                type="button"
                className={`${styles.toggle} ${l.id === location ? styles.active : ''}`}
                aria-pressed={l.id === location}
                onClick={() => {
                  setPicked(l.id);
                  tapped(date, l.id, i - locations.findIndex((c) => c.id === location));
                }}
              >
                {l.name}
              </button>
            ))}
          </div>
        )}
      </div>
      {date && (
        <DayPicker
          days={days}
          selected={date}
          busy={busy}
          onSelect={(next) => {
            setSelected(next);
            tapped(next, location, days.findIndex((d) => d.date === next) - dayIndex);
          }}
        />
      )}

      <p className={styles.srOnly} role="status">
        {status}
      </p>
      {body}

      {(updated || sources.length > 0) && <Attribution updated={updated || null} sources={sources} />}
    </div>
  );
}
