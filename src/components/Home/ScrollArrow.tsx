'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { goToSection } from '@/lib/goToSection';
import styles from './Home.module.scss';

/** The circled arrow under the first screen, gone as soon as the page is scrolled. */
export default function ScrollArrow() {
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const fade = () => setGone(window.scrollY > 0);
    window.addEventListener('scroll', fade, { passive: true });
    fade();
    return () => window.removeEventListener('scroll', fade);
  }, []);

  return (
    <Link
      href="#technologies"
      className={gone ? `${styles.down} ${styles.gone}` : styles.down}
      aria-label="Scroll to technologies"
      onNavigate={() => goToSection('technologies')}
    >
      <svg width="30" height="30" viewBox="0 0 30 30" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="15" cy="15" r="13" />
        <path d="M15 9v12m0 0l-5-5m5 5l5-5" />
      </svg>
    </Link>
  );
}
