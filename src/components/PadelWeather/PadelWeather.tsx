'use client';

import { useState } from 'react';
import { usePadelOutlook } from '@/hooks/usePadelOutlook';
import { usePadelDay } from '@/hooks/usePadelDay';
import {
  dayLabel,
  defaultHour,
  Headline,
  headline,
  minutesOf,
  playableHours,
  timeline,
  updatedLabel,
  watchList,
  windows,
} from '@/lib/padelWeather';
import type { Outlook, WeatherHour } from '@/types/padelWeather';
import DayPicker from './DayPicker';
import DaySummary from './DaySummary';
import WatchList, { watchKey } from './WatchList';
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

interface DayPlanProps {
  /** Court and day; a new one resets the selection. */
  dayKey: string;
  when: string;
  /** Null while the day loads. */
  head: Headline | null;
  /** Playable hours; empty only while the day loads. */
  hours: WeatherHour[];
  play: Outlook['playHours'] | undefined;
  isToday: boolean;
  confidence: number | null;
}

/**
 * The headline, hour bar and watch cards, which share a selection. It stays mounted from one day to
 * the next, so the bars glide between them.
 */
function DayPlan({ dayKey, when, head, hours, play, isToday, confidence }: DayPlanProps) {
  const [picked, setPicked] = useState<number | null>(null);
  const [lit, setLit] = useState<string | null>(null);
  const [shownKey, setShownKey] = useState(dayKey);
  if (shownKey !== dayKey) {
    setShownKey(dayKey);
    setPicked(null);
    setLit(null);
  }
  const flagged = watchList(hours, play);
  // Cancelled hours get no card: the bar shows them, and the selected hour says why.
  const items = flagged.filter((i) => i.look !== 'CANCEL');
  const at = (start: number | null) => hours.find((h) => minutesOf(h.start) === start);
  // A background refresh can drop the picked hour or highlighted card; both then fall away.
  const selected: WeatherHour | undefined = at(picked) ?? at(defaultHour(windows(hours, play))) ?? hours[0];
  const highlight = items.find((i) => watchKey(i) === lit);
  // The selected hour is quoted on its own: a run's worst figures could disagree with its tiles.
  const watch = selected && watchList([selected], play)[0];

  return (
    <>
      <DaySummary
        headline={head}
        when={when}
        slots={timeline(hours, isToday, play)}
        hours={hours}
        confidence={confidence}
        selected={selected}
        watch={watch}
        highlight={highlight}
        onSelect={(start) => {
          setPicked(start);
          setLit(null);
        }}
      />
      {/* With only cancelled hours flagged, the list would wrongly say the day is clear. */}
      {selected && (items.length > 0 || flagged.length === 0) && (
        <WatchList
          items={items}
          highlight={highlight}
          onToggle={(item) => {
            if (item === highlight) return setLit(null);
            setLit(watchKey(item));
            setPicked(item.from);
          }}
        />
      )}
    </>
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
  const days = current?.days ?? [];
  // Fall back to today when nothing is chosen yet, or the choice left the horizon overnight.
  const date = days.find((d) => d.date === selected)?.date ?? days[0]?.date ?? null;
  const dayIndex = days.findIndex((d) => d.date === date);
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
      body = <Skeleton />;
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
      <DayPlan
        dayKey={`${location}-${date}`}
        when={`${dayIndex === 0 ? 'Today' : dayLabel(date!)} at ${current.location.name}`}
        head={head}
        hours={hours}
        play={play}
        // Without hours, every slot of today would read as already past.
        isToday={dayData !== null && dayIndex === 0}
        confidence={dayData?.confidence ?? null}
      />
    );
  }

  const locations = shown?.locations ?? [];
  const sources = shown?.sources ?? [];
  const updated = current && updatedLabel(current.updatedAt);

  return (
    <div className={styles.container}>
      <div className={`${styles.titleRow} enter`}>
        <h1 className={styles.title}>Court Weather</h1>
        {locations.length > 1 && (
          <div className={styles.courts} role="group" aria-label="Court">
            {locations.map((l) => (
              <button
                key={l.id}
                type="button"
                className={`${styles.toggle} ${l.id === location ? styles.active : ''}`}
                aria-pressed={l.id === location}
                onClick={() => setPicked(l.id)}
              >
                {l.name}
              </button>
            ))}
          </div>
        )}
      </div>
      {date && <DayPicker days={days} selected={date} onSelect={setSelected} />}

      <p className={styles.srOnly} role="status">
        {status}
      </p>
      {body}

      {(updated || sources.length > 0) && (
        <footer className={styles.attribution}>
          <p>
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
      )}
    </div>
  );
}
