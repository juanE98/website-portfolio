'use client';

import Link from 'next/link';
import SystemMap from '@/components/SystemMap/SystemMap';
import { useScrollVisibility } from '@/hooks/useScrollVisibility';
import { useTallScene } from '@/hooks/useTallScene';
import layout from '@/app/page.module.scss';
import styles from './Projects.module.scss';

export default function Projects() {
  const containerRef = useScrollVisibility({ selector: '.reveal, .unmask', visibilityThreshold: 0.2 });
  const sceneRef = useTallScene();

  return (
    <section id="projects" className={styles.projects} ref={containerRef}>
      <div className={styles.scene} ref={sceneRef}>
        <h2 className={`${styles.heading} unmask`}>
          <span>Projects</span>
        </h2>
        <article className={styles.project}>
          <div className={styles.stage}>
            <div className={`${styles.intro} rise reveal`}>
              <h3 className={layout.title}>Court Weather</h3>
              <div className={layout.column}>
                <p>
                  Tells me when to play padel at two Brisbane courts over the next 14 days. A Java
                  service on Lambda pulls in forecasts, station observations and rain radar every 15
                  minutes, then marks each hour play, caution or cancel.
                </p>
                <div className={styles.links}>
                  <Link href="/padel" className={styles.live} aria-label="See it live: Court Weather">
                    See it live
                  </Link>
                </div>
              </div>
            </div>
            <SystemMap
              label="How Court Weather works"
              sources={['Forecasts', 'Station observations', 'Rain radar']}
              steps={[
                { name: 'Java service', detail: 'Lambda, every 15 min' },
                { name: 'DynamoDB', detail: 'stores each day' },
                { name: 'API Gateway', detail: 'GET /outlook' },
                { name: 'This site', detail: '/padel' },
              ]}
            />
          </div>
        </article>
        <article className={styles.project}>
          <div className={styles.stage}>
            <div className={`${styles.intro} rise reveal`}>
              <h3 className={layout.title}>Auto-Haaland</h3>
              <div className={layout.column}>
                <p>
                  A Fantasy Premier League prediction system in Python. XGBoost trained on SageMaker,
                  with a Lambda pipeline turning fixtures and form into predictions.
                </p>
                <div className={styles.links}>
                  <Link href="/fpl" className={styles.live} aria-label="See it live: Auto-Haaland">
                    See it live
                  </Link>
                  <a href="https://github.com/juanE98/auto-haaland" target="_blank" rel="noopener noreferrer">
                    Code on GitHub
                  </a>
                </div>
              </div>
            </div>
            <SystemMap
              label="How Auto-Haaland works"
              sources={['Fixtures', 'Player form']}
              steps={[
                { name: 'Python pipeline', detail: 'Lambda' },
                { name: 'XGBoost', detail: 'on SageMaker' },
                { name: 'DynamoDB', detail: 'predictions' },
                { name: 'This site', detail: '/fpl' },
              ]}
            />
          </div>
        </article>
      </div>
    </section>
  );
}
