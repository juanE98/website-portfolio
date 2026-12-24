import type { CSSProperties } from 'react';
import styles from './SystemMap.module.scss';

interface Step {
  name: string;
  detail: string;
}

interface SystemMapProps {
  label: string;
  sources: string[];
  steps: Step[];
}

/** What feeds a system and what the data passes through, ending at the page that shows it. */
export default function SystemMap({ label, sources, steps }: SystemMapProps) {
  return (
    <ol className={`${styles.map} reveal`} aria-label={label}>
      <li className={`${styles.step} ${styles.sources}`} style={{ '--i': 0 } as CSSProperties}>
        <ul>
          {sources.map((source) => (
            <li key={source}>{source}</li>
          ))}
        </ul>
        <span className={styles.wire} aria-hidden="true" />
      </li>
      {steps.map(({ name, detail }, index) => (
        <li key={name} className={styles.step} style={{ '--i': index + 1 } as CSSProperties}>
          <span>{name}</span>
          <span className={styles.detail}>{detail}</span>
          {index < steps.length - 1 && <span className={styles.wire} aria-hidden="true" />}
        </li>
      ))}
    </ol>
  );
}
