import { useCallback, useState } from 'react';
import { DayStretch, Headline, lookLabel, span } from '@/lib/padelWeather';
import styles from './PadelWeather.module.scss';

interface DaySummaryProps {
  /** Null while the day loads. */
  headline: Headline | null;
  /** The day and court, e.g. `Today at The Gap`. */
  when: string;
  stretches: DayStretch[];
  confidence: number | null;
}

const LOOK_CLASS = { PLAY: styles.play, HOT: styles.hot, CAUTION: styles.caution, CANCEL: styles.cancel };

function Stretch({ look, reason, from, to, why, todo, tempC, rainPct }: DayStretch) {
  const note = [why, todo].filter(Boolean).join(' ');
  // A rain line's reason already gives the chance.
  const rain = rainPct !== null && reason !== 'RAIN_RISK' && `${rainPct}% rain`;
  const facts = [tempC !== null && `Up to ${tempC}°`, rain].filter(Boolean).join(', ');

  return (
    <li className={`${styles.stretch} ${LOOK_CLASS[look]}`}>
      <span className={styles.time}>{span({ from, to })}</span>
      <span className={styles.label}>{lookLabel(look)}</span>
      {note && <span className={styles.note}>{note}</span>}
      {facts && <span className={styles.facts}>{facts}</span>}
    </li>
  );
}

export default function DaySummary({ headline, when, stretches, confidence }: DaySummaryProps) {
  // Measured as a day leaves, so the placeholder for the next one is the same height.
  const [height, setHeight] = useState<number>();
  const measure = useCallback((el: HTMLDivElement) => () => setHeight(el.offsetHeight), []);
  const extra = headline && [
    headline.also && `${headline.also}.`,
    confidence !== null && `Forecast confidence ${confidence}%.`,
  ].filter(Boolean).join(' ');

  return (
    <section className={styles.summary} aria-label="Day summary">
      {headline ? (
        // Keyed, so it swaps in again for each day and court.
        <div key={when} ref={measure} className={styles.swap}>
          <p className={styles.sub}>{when}</p>
          <h2 className={`${styles.headline} ${LOOK_CLASS[headline.verdict]}`}>
            <span className={styles.headWord}>{headline.word}</span>
            {headline.range && (
              <>
                {' '}
                <span className={styles.nowrap}>{headline.range}</span>
              </>
            )}
          </h2>
          {extra && <p className={styles.sub}>{extra}</p>}
          <ol className={styles.stretches} aria-label="The day in order">
            {stretches.map((s) => (
              <Stretch key={s.from} {...s} />
            ))}
          </ol>
        </div>
      ) : (
        <div className={`${styles.skeleton} ${styles.daySkeleton}`} style={{ height }} aria-hidden="true" />
      )}
    </section>
  );
}
