import { clock, Headline, TimelineSlot } from '@/lib/padelWeather';
import styles from './PadelWeather.module.scss';

interface DaySummaryProps {
  headline: Headline;
  slots: TimelineSlot[];
  confidence: number | null;
}

const VERDICT_CLASS = { PLAY: styles.play, CAUTION: styles.caution, CANCEL: styles.cancel };

export default function DaySummary({ headline, slots, confidence }: DaySummaryProps) {
  const first = slots[0]?.start ?? 0;
  return (
    <section className={styles.summary} aria-label="Day summary">
      <h3 className={`${styles.headline} ${VERDICT_CLASS[headline.verdict]}`}>{headline.text}</h3>
      {headline.also && <p className={styles.also}>{headline.also}</p>}

      <ol className={styles.bar} aria-label="Hour by hour">
        {slots.map((s) => {
          const state = s.past ? 'already past' : s.verdict ?? 'no forecast';
          // Small screens label every third hour.
          const minor = ((s.start - first) / 60) % 3 !== 0;
          return (
            <li
              key={s.start}
              className={`${styles.slot} ${s.verdict ? VERDICT_CLASS[s.verdict] : styles.empty} ${s.past ? styles.past : ''}`}
            >
              <span className={`${styles.slotHour} ${minor ? styles.minorHour : ''}`} aria-hidden="true">
                {clock(s.start).slice(0, 2)}
              </span>
              <span className={styles.srOnly}>{`${clock(s.start)}, ${state}`}</span>
            </li>
          );
        })}
      </ol>
      <div className={styles.barLegend} aria-hidden="true">
        <span>
          <span className={`${styles.swatch} ${styles.play}`} /> PLAY
        </span>
        <span>
          <span className={`${styles.swatch} ${styles.caution}`} /> CAUTION
        </span>
        <span>
          <span className={`${styles.swatch} ${styles.cancel}`} /> CANCEL
        </span>
      </div>

      {confidence !== null && <p className={styles.confidence}>{confidence}% confidence</p>}
    </section>
  );
}
