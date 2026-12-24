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
  return (
    <section className={styles.watch} aria-label="Things to watch">
      <h2 className={styles.watchHeading}>Things to watch</h2>
      {items.length === 0 ? (
        <p className={styles.calm}>Clear all day.</p>
      ) : (
        <ul className={styles.watchList}>
          {items.map((item) => (
            <li
              key={watchKey(item)}
              className={`${styles.watchCard} ${LOOK_CLASS[item.look]} ${item === highlight ? styles.lit : ''}`}
            >
              <div className={styles.watchHead}>
                <h3 className={styles.watchTitle}>
                  <button type="button" className={styles.watchButton} aria-pressed={item === highlight} onClick={() => onToggle(item)}>
                    <span className={styles.square} aria-hidden="true" />
                    {item.title}
                  </button>
                </h3>
                <span className={styles.srOnly}>{lookLabel(item.look)}</span>
                <span className={styles.watchTime}>{span(item)}</span>
              </div>
              <p className={styles.watchText}>
                <span className={styles.watchWhy}>{item.why} </span>
                <span className={styles.todo}>{item.todo}</span>
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
