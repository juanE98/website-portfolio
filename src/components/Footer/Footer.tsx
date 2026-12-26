'use client';

import { useScrollVisibility } from '@/hooks/useScrollVisibility';
import styles from './Footer.module.scss';

export default function Footer() {
  const containerRef = useScrollVisibility({ selector: '.reveal, .unmask', visibilityThreshold: 0.2 });

  return (
    <footer id="contact" className={styles.footer} ref={containerRef}>
      <p className={`${styles.heading} unmask`}>
        <span>Let&apos;s connect.</span>
      </p>
      <div className={`${styles.links} reveal`}>
        <a href="https://www.linkedin.com/in/juan-espares/" target="_blank" rel="noopener noreferrer">
          LinkedIn
        </a>
        <a href="https://github.com/juanE98" target="_blank" rel="noopener noreferrer">
          GitHub
        </a>
      </div>
    </footer>
  );
}
