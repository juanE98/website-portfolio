'use client';

import Link from 'next/link';
import { useScrollVisibility } from '@/hooks/useScrollVisibility';
import layout from '@/app/page.module.scss';
import styles from './Projects.module.scss';

export default function Projects() {
  const containerRef = useScrollVisibility({ selector: '.reveal', visibilityThreshold: 0.2 });

  return (
    <section id="projects" className={layout.section} ref={containerRef}>
      <h2 className={layout.title}>Projects</h2>
      <div className={layout.column}>
        <article className={`${styles.project} rise reveal`}>
          <h3>Court Weather</h3>
          <p>
            Tells me when to play padel at two Brisbane courts over the next 14 days. A Java service
            on Lambda pulls in forecasts, station observations and rain radar every 15 minutes, then
            marks each hour play, caution or cancel.
          </p>
          <Link href="/padel" className={styles.live} aria-label="See it live: Court Weather">
            See it live
          </Link>
        </article>
        <article className={`${styles.project} rise reveal`}>
          <h3>Auto-Haaland</h3>
          <p>
            A Fantasy Premier League prediction system in Python. XGBoost trained on SageMaker, with
            a Lambda pipeline turning fixtures and form into predictions.
          </p>
          <div className={styles.links}>
            <Link href="/fpl" className={styles.live} aria-label="See it live: Auto-Haaland">
              See it live
            </Link>
            <a href="https://github.com/juanE98/auto-haaland" target="_blank" rel="noopener noreferrer">
              Code on GitHub
            </a>
          </div>
        </article>
      </div>
    </section>
  );
}
