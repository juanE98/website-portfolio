import { lookLabel, span, WatchItem } from '@/lib/padelWeather';
import styles from './PadelWeather.module.scss';

const LOOK_CLASS = { HOT: styles.hot, CAUTION: styles.caution, CANCEL: styles.cancel };

export const watchKey = (item: WatchItem): string => `${item.from}-${item.reason}`;

interface WatchListProps {
  items: WatchItem[];
  highlight?: WatchItem;
  onToggle: (item: WatchItem) => void;
}

export default function WatchList({ items, highlight, onToggle }: WatchListProps) {
  const heading = items.length
    ? `${items.length} ${items.length === 1 ? 'thing' : 'things'} to watch`
    : 'Nothing to watch';
  return (
    <section className={styles.watch} aria-label="Things to watch">
      <h3 className={styles.sectionLabel}>{heading}</h3>
      {items.length === 0 ? (
        <p className={styles.calm}>Clear all day.</p>
      ) : (
        <ul className={styles.watchGrid}>
          {items.map((item) => (
            <li
              key={watchKey(item)}
              className={`${styles.watchCard} ${LOOK_CLASS[item.look]} ${item === highlight ? styles.lit : ''}`}
            >
              <div className={styles.watchMeta}>
                <span className={styles.watchTime}>{span(item)}</span>
                <span className={styles.badge}>{lookLabel(item.look)}</span>
              </div>
              <h4 className={styles.watchTitle}>
                <button type="button" className={styles.watchButton} aria-pressed={item === highlight} onClick={() => onToggle(item)}>
                  {item.title}
                </button>
              </h4>
              <p className={styles.watchText}>
                <span className={styles.watchWhy}>{item.why} </span>
                <span className={styles.todo}>→ {item.todo}</span>
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
