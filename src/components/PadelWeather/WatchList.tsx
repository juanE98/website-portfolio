import { span, WatchItem } from '@/lib/padelWeather';
import styles from './PadelWeather.module.scss';

const VERDICT_CLASS = { CAUTION: styles.caution, CANCEL: styles.cancel };

export default function WatchList({ items }: { items: WatchItem[] }) {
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
            <li key={`${item.from}-${item.reason}`} className={`${styles.watchCard} ${VERDICT_CLASS[item.verdict]}`}>
              <div className={styles.watchMeta}>
                <span className={styles.watchTime}>{span(item)}</span>
                <span className={styles.badge}>{item.verdict}</span>
              </div>
              <h4 className={styles.watchTitle}>{item.title}</h4>
              <p className={styles.watchText}>
                {item.why} <span className={styles.todo}>→ {item.todo}</span>
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
