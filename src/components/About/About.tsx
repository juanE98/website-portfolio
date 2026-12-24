'use client';

import { useScrollVisibility } from '@/hooks/useScrollVisibility';
import layout from '@/app/page.module.scss';
import styles from './About.module.scss';

export default function About() {
  const containerRef = useScrollVisibility({ selector: '.reveal, .unmask', visibilityThreshold: 0.2 });

  return (
    <section id="about" className={layout.section} ref={containerRef}>
      <h2 className={`${layout.title} unmask`}>
        <span>About</span>
      </h2>
      <div className={`${layout.column} ${styles.proseColumn} reveal`}>
        <p>
          <span className={styles.lit}>
            I&apos;m a software engineer with over 4 years of experience. I studied Computer Science
            at the University of Queensland after a detour through pharmacy, which is probably why I
            still gravitate toward health-related work. I picked up my{' '}
            <span className={styles.highlight}>AWS Solutions Architect Associate</span> along the
            way.
          </span>
        </p>
        <p>
          <span className={`${styles.lit} ${styles.lit2}`}>
            I&apos;ve worked across healthcare and government sectors, optimising API integrations
            and automating manual workflows. I enjoy taking something messy or painful and making it
            quiet and reliable.
          </span>
        </p>
        <p>
          <span className={`${styles.lit} ${styles.lit3}`}>
            Outside of work, you&apos;ll find me on the padel courts, tinkering with side projects,
            or diving into football and health analytics.
          </span>
        </p>
      </div>
    </section>
  );
}
