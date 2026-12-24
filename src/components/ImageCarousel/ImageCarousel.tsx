import styles from './ImageCarousel.module.scss';

const ROWS = [
  {
    label: 'Languages and frameworks',
    names: ['Java', 'Spring Boot', '.NET / C#', 'Node.js', 'Python', 'TypeScript', 'React', 'Angular'],
  },
  {
    label: 'Data, cloud and tools',
    names: ['PostgreSQL', 'AWS', 'Docker', 'Kubernetes', 'GitHub Actions', 'Linux', 'Git', 'Claude Code'],
  },
];

/** The rows as one layer. Two are stacked: a quiet one, and a lit one that shows only in the centre. */
function Rows({ lit = false }: { lit?: boolean }) {
  return (
    <div className={lit ? styles.lit : styles.quiet}>
      {ROWS.map(({ label, names }) => (
        <div key={label} className={styles.nudge}>
          <div className={styles.marqueeTrack}>
            {/* Two explicit halves so translate(-50%) loops; iOS WebKit miscomputes a single track. */}
            {[false, true].map((duplicate) => (
              <ul
                key={String(duplicate)}
                className={styles.marqueeGroup}
                aria-label={label}
                aria-hidden={lit || duplicate || undefined}
              >
                {names.map((name) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function ImageCarousel() {
  return (
    <section id="technologies" aria-label="Technologies" className={styles.marqueeMask}>
      <Rows />
      <Rows lit />
    </section>
  );
}
