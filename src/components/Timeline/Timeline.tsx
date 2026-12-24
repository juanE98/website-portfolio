'use client';

import { useScrollVisibility } from '@/hooks/useScrollVisibility';
import { timelineEvents } from '@/data/timelineEvents';
import layout from '@/app/page.module.scss';
import styles from './Timeline.module.scss';

export default function Timeline() {
  const containerRef = useScrollVisibility({ selector: '.reveal, .unmask', visibilityThreshold: 0.2 });

  return (
    <section id="experience" className={`${layout.section} ${styles.experience}`} ref={containerRef}>
      <div className={`${layout.title} ${styles.aside}`}>
        <h2 className="unmask">
          <span>Experience</span>
        </h2>
        {/* The year each entry began, rolling along with it. Every entry gives its own dates. */}
        <div className={styles.years} aria-hidden="true">
          <div className={styles.reel}>
            {timelineEvents.map((event) => (
              <span key={event.title}>{event.period.slice(0, 4)}</span>
            ))}
          </div>
        </div>
      </div>
      <div className={`${layout.column} ${styles.track}`}>
        <div className={styles.rail} aria-hidden="true">
          <div className={styles.line} />
        </div>
        {timelineEvents.map((event) => (
          <div key={event.title} className={`${styles.timelineItem} reveal`}>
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
