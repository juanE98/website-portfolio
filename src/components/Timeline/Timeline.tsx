'use client';

import { useScrollVisibility } from '@/hooks/useScrollVisibility';
import { timelineEvents } from '@/data/timelineEvents';
import layout from '@/app/page.module.scss';
import styles from './Timeline.module.scss';

export default function Timeline() {
  const containerRef = useScrollVisibility({ selector: '.reveal', visibilityThreshold: 0.2 });

  return (
    <section id="experience" className={layout.section} ref={containerRef}>
      <h2 className={layout.title}>Experience</h2>
      <div className={`${layout.column} ${styles.track}`}>
        <div className={styles.rail} aria-hidden="true">
          <div className={styles.line} />
        </div>
        {timelineEvents.map((event) => (
          <div key={event.title} className={`${styles.timelineItem} rise reveal`}>
            <div className={styles.head}>
              <h3>
                {event.role}, {event.company}
              </h3>
              <span className={styles.period}>{event.period}</span>
            </div>
            <p>{event.description}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
