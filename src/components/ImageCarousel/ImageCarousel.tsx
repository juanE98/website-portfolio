import styles from './ImageCarousel.module.scss';

const TECH = [
  'Java',
  'Spring Boot',
  'PostgreSQL',
  'AWS',
  'Docker',
  'Kubernetes',
  '.NET / C#',
  'TypeScript',
  'React',
  'Angular',
  'Python',
  'Git',
  'Linux',
  'Node.js',
  'GitHub Actions',
  'Claude Code',
];

export default function ImageCarousel() {
  return (
    <section id="technologies" aria-label="Technologies" className={styles.marqueeMask}>
      <div className={styles.nudge}>
        <div className={styles.marqueeTrack}>
          {/* Two explicit halves so translate(-50%) loops; iOS WebKit miscomputes a single track. */}
          {[false, true].map((duplicate) => (
            <ul key={String(duplicate)} className={styles.marqueeGroup} aria-hidden={duplicate || undefined}>
              {TECH.map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          ))}
        </div>
      </div>
    </section>
  );
}
