'use client';

import { useState } from 'react';
import { usePadelOutlook } from '@/hooks/usePadelOutlook';
import { usePadelDay } from '@/hooks/usePadelDay';
import {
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
  head: Headline;
  /** Playable hours; never empty. */
  hours: WeatherHour[];
  play: Outlook['playHours'] | undefined;
  isToday: boolean;
  confidence: number | null;
}

/** The hour bar and watch cards, which share a selection. Keyed by court and day to reset it. */
function DayPlan({ head, hours, play, isToday, confidence }: DayPlanProps) {
  const [picked, setPicked] = useState<number | null>(null);
  const [lit, setLit] = useState<string | null>(null);
  const flagged = watchList(hours, play);
  // Cancelled hours get no card: the bar shows them, and the selected hour says why.
  const items = flagged.filter((i) => i.look !== 'CANCEL');
  const at = (start: number | null) => hours.find((h) => minutesOf(h.start) === start);
  // A background refresh can drop the picked hour or highlighted card; both then fall away.
  const selected = at(picked) ?? at(defaultHour(windows(hours, play))) ?? hours[0];
  const highlight = items.find((i) => watchKey(i) === lit);
  // The selected hour is quoted on its own: a run's worst figures could disagree with its tiles.
  const watch = watchList([selected], play)[0];

  return (
    <>
      <DaySummary
        headline={head}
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
      {(items.length > 0 || flagged.length === 0) && (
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

export default function PadelWeather() {
  // Null until the visitor picks a court: the API chooses the default and the court list.
  const [picked, setPicked] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const outlook = usePadelOutlook(picked);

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
  } else if (!dayData) {
    if (day.error) {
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
    } else {
      status = 'Loading the day…';
      body = <Skeleton />;
    }
  } else if (dayData.pending) {
    status = 'Not forecast yet.';
    body = <Notice title={status}>Check back soon.</Notice>;
  } else if (hours.length === 0) {
    status = dayIndex === 0 ? 'No playing hours left today.' : 'No hours forecast for this day.';
    body = <Notice title={status} />;
  } else {
    const head = headline(windows(hours, play));
    status = head.text;
    body = (
      <DayPlan
        key={`${location}-${date}`}
        head={head}
        hours={hours}
        play={play}
        isToday={dayIndex === 0}
        confidence={dayData.confidence}
      />
    );
  }

  const locations = shown?.locations ?? [];
  const sources = shown?.sources ?? [];
  const courtName = current?.location.name;

  return (
    <section className={styles.padelWeather}>
      <div className={styles.container}>
        <div className={styles.commandLine}>
          <span className={styles.prompt}>$</span> padel-weather{location && ` --court ${location}`}
        </div>

        <div className={styles.titleRow}>
          <span className={styles.titlePrefix}>02.</span>
          <h2 className={styles.titleHeading}>Court Weather</h2>
          <span className={styles.titleHairline} aria-hidden="true" />
          <span className={styles.titleKicker}>{courtName ? `${courtName.toUpperCase()} · ` : ''}BRISBANE</span>
        </div>

        {shown && (
          <div className={styles.controls}>
            {locations.length > 1 && (
              <div className={styles.group} role="group" aria-label="Court">
                <span className={styles.chipLabel}>COURT</span>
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
            {date && (
              <DayPicker
                days={days.map((d) => ({ date: d.date, pending: d.pending, quality: d.quality }))}
                selected={date}
                onSelect={setSelected}
              />
            )}
          </div>
        )}

        <p className={styles.srOnly} role="status">
          {status}
        </p>
        <div className={styles.body}>{body}</div>

        <p className={styles.attribution}>
          {current && updatedLabel(current.updatedAt) && `${updatedLabel(current.updatedAt)} · `}
          {sources.map((s) => (
            <span key={s.name}>
              {s.url ? (
                <a href={s.url} target="_blank" rel="noopener noreferrer">
                  {s.attribution ?? s.name}
                </a>
              ) : (
                s.attribution ?? s.name
              )}
              {s.licence && ` (${s.licence})`}
              {s.notice && ` ${s.notice}`}
              {' · '}
            </span>
          ))}
          Experimental guide, not an official forecast.
        </p>
      </div>
    </section>
  );
}
