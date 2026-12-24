import { useCallback, useId, useState, type KeyboardEvent } from 'react';
import { clock, Headline, lookLabel, lookOf, minutesOf, span, TimelineSlot, WatchItem } from '@/lib/padelWeather';
import type { WeatherHour } from '@/types/padelWeather';
import styles from './PadelWeather.module.scss';

interface DaySummaryProps {
  /** Null while the day loads. */
  headline: Headline | null;
  /** The day and court, e.g. `Today at The Gap`. */
  when: string;
  slots: TimelineSlot[];
  hours: WeatherHour[];
  confidence: number | null;
  /** Missing while the day loads. */
  selected?: WeatherHour;
  /** What to watch in the selected hour; a clear play has none. */
  watch?: WatchItem;
  /** Hours outside this range are dimmed. */
  highlight?: { from: number; to: number };
  onSelect: (start: number) => void;
}

const LOOK_CLASS = { PLAY: styles.play, HOT: styles.hot, CAUTION: styles.caution, CANCEL: styles.cancel };
// Surface states borrow the verdict colours; the word is always shown too.
const STATE_CLASS = { DRY: '', MOIST: styles.caution, DAMP: styles.caution, WET: styles.cancel };

const word = (state: string) => state[0] + state.slice(1).toLowerCase();

const Sun = () => (
  <svg className={styles.sun} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
    <circle cx="8" cy="8" r="3" />
    <path d="M8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M3 3l1.1 1.1M11.9 11.9 13 13M3 13l1.1-1.1M11.9 4.1 13 3" />
  </svg>
);

/** Arrow keys move to, and select, the previous or next hour that has data. */
function onArrow(e: KeyboardEvent<HTMLOListElement>) {
  const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (!step || e.altKey || e.ctrlKey || e.metaKey) return;
  e.preventDefault();
  const buttons = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled')];
  const next = buttons[buttons.indexOf(e.target as HTMLButtonElement) + step];
  next?.focus();
  next?.click();
}

interface MetricProps {
  label: string;
  value: number | string | null;
  unit?: string;
  note: string | null;
  tone?: string;
}

function Metric({ label, value, unit, note, tone = '' }: MetricProps) {
  return (
    <div>
      <dt>{label}</dt>
      <dd className={`${styles.value} ${tone}`}>
        {value ?? '–'}
        {value !== null && unit && <span>{unit}</span>}
      </dd>
      {note && <dd>{note}</dd>}
    </div>
  );
}

/** Deliberately not a live region: hovering the bar would flood screen readers. */
function SelectedHour({ id, hour, watch }: { id: string; hour: WeatherHour; watch?: WatchItem }) {
  const { rainPct, rainMm, tempC, feelsLikeC, humidityPct, glass, court, courtDryFrom } = hour;
  const look = lookOf(hour);

  return (
    <div id={id} className={`${styles.detail} ${LOOK_CLASS[look]}`} role="group" aria-label="Selected hour">
      <div className={styles.detailWhen}>
        <p className={styles.detailTime}>{span({ from: minutesOf(hour.start), to: minutesOf(hour.end) })}</p>
        <strong>{lookLabel(look)}</strong>
        <p className={styles.detailWhy}>{watch?.why ?? 'Nothing to watch.'}</p>
      </div>
      <dl className={styles.metrics}>
        {glass && (
          <Metric
            label="Glass"
            value={word(glass)}
            tone={STATE_CLASS[glass]}
            note={humidityPct === null ? null : `${humidityPct}% humidity`}
          />
        )}
        {court && (
          <Metric
            label="Court"
            value={word(court)}
            tone={STATE_CLASS[court]}
            note={court === 'DRY' ? 'good to play on' : courtDryFrom ? `dry by about ${courtDryFrom}` : 'still drying'}
          />
        )}
        <Metric label="Rain" value={rainPct} unit="%" note={rainMm === null ? null : rainMm === 0 ? 'none expected' : `up to ${rainMm} mm`} />
        <Metric
          label="Temp"
          value={tempC}
          unit="°"
          tone={look === 'HOT' ? styles.hot : ''}
          note={feelsLikeC === null ? null : `feels ${feelsLikeC}°`}
        />
      </dl>
    </div>
  );
}

export default function DaySummary({ headline, when, slots, hours, confidence, selected, watch, highlight, onSelect }: DaySummaryProps) {
  const detailId = useId();
  // Measured as the headline leaves, so the placeholder for the next one is the same height.
  const [headHeight, setHeadHeight] = useState<number>();
  const measureHead = useCallback((el: HTMLDivElement) => () => setHeadHeight(el.offsetHeight), []);
  const selectedStart = selected && minutesOf(selected.start);
  const withData = new Set(hours.map((h) => minutesOf(h.start)));
  // "Play 07:00–14:00": the verdict word is coloured and the time range stays on one line.
  const [verdictWord, range] = headline && headline.verdict !== 'CANCEL' ? headline.text.split(' ') : [];

  return (
    <section className={styles.summary} aria-label="Day summary">
      {headline ? (
        // Keyed, so it swaps in again for each day and court.
        <div key={when} ref={measureHead} className={styles.swap}>
          <h2 className={`${styles.headline} ${LOOK_CLASS[headline.verdict]}`}>
            {range ? (
              <>
                <span className={styles.headWord}>{verdictWord}</span> <span className={styles.nowrap}>{range}</span>
              </>
            ) : (
              headline.text
            )}
          </h2>
          <p className={styles.sub}>
            <span>
              {when}
              {confidence !== null && (
                <>
                  , <span>{confidence}% confidence</span>
                </>
              )}
              .
            </span>
            {headline.also && (
              <>
                {' '}
                <span>{headline.also}</span>.
              </>
            )}
          </p>
        </div>
      ) : (
        <div className={`${styles.skeleton} ${styles.headSkeleton}`} style={{ height: headHeight }} aria-hidden="true" />
      )}

      <ol className={styles.bar} aria-label="Hour by hour" onKeyDown={onArrow}>
        {slots.map((s, i) => {
          const state = s.past ? 'already past' : s.look === 'HOT' ? 'hot but playable' : s.look ?? (headline ? 'no forecast' : 'loading');
          const isSelected = s.start === selectedStart;
          const dim = highlight && (s.start < highlight.from || s.start >= highlight.to);
          return (
            <li key={s.start} className={s.past ? styles.pastItem : undefined}>
              <button
                type="button"
                className={`${styles.slot} ${s.look ? LOOK_CLASS[s.look] : ''} ${dim ? styles.dim : ''}`}
                disabled={!withData.has(s.start)}
                aria-pressed={isSelected}
                aria-describedby={isSelected ? detailId : undefined}
                onClick={() => onSelect(s.start)}
                onPointerEnter={(e) => {
                  // Touch fires this too, and a highlighted card must survive the mouse crossing the bar.
                  if (e.pointerType === 'mouse' && !highlight) onSelect(s.start);
                }}
              >
                <span className={styles.col} aria-hidden="true">
                  <span className={styles.fill} style={{ animationDelay: `${i * 25}ms` }}>
                    {s.look === 'HOT' && <Sun />}
                  </span>
                </span>
                <span className={styles.slotHour} aria-hidden="true">
                  {clock(s.start).slice(0, 2)}
                </span>
                <span className={styles.srOnly}>{`${clock(s.start)}, ${state}`}</span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className={styles.barLegend} aria-hidden="true">
        <span>
          <span className={`${styles.swatch} ${styles.play}`} /> Play
        </span>
        <span>
          <span className={`${styles.swatch} ${styles.hot}`} /> <Sun /> Hot, playable
        </span>
        <span>
          <span className={`${styles.swatch} ${styles.caution}`} /> Caution
        </span>
        <span>
          <span className={`${styles.swatch} ${styles.cancel}`} /> Cancel
        </span>
      </div>

      {selected && <SelectedHour id={detailId} hour={selected} watch={watch} />}
    </section>
  );
}
