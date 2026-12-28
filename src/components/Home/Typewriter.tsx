'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { useOffScreen } from '@/hooks/useOffScreen';
import styles from './Typewriter.module.scss';

const PHRASES = [
  'I write code',
  'I build software',
  'I fix software',
  'I optimise systems',
  'I design system architecture',
  'I solve problems',
  'I secure systems',
];

/** A shell prompt that types what I do, one phrase after another. Decoration only. */
export default function Typewriter() {
  const [typed, setTyped] = useState('');
  const line = useOffScreen<HTMLParagraphElement>();

  useEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    let phrase = 0;
    let length = 0;
    let deleting = false;
    let timer: ReturnType<typeof setTimeout>;

    const tick = () => {
      if (still.matches) {
        setTyped(PHRASES[1]);
        return;
      }
      // Rests off screen, and looks again shortly.
      if (line.current?.hasAttribute('data-off')) {
        timer = setTimeout(tick, 400);
        return;
      }
      const text = PHRASES[phrase];
      length += deleting ? -1 : 1;
      setTyped(text.slice(0, length));
      // Uneven, as typing is.
      let wait = deleting ? 28 : 62 + ((length * 37) % 40);
      if (!deleting && length === text.length) {
        deleting = true;
        wait = 1900;
      } else if (deleting && length === 0) {
        deleting = false;
        phrase = (phrase + 1) % PHRASES.length;
        wait = 380;
      }
      timer = setTimeout(tick, wait);
    };
    const restart = () => {
      clearTimeout(timer);
      tick();
    };

    timer = setTimeout(tick, still.matches ? 0 : 900);
    still.addEventListener('change', restart);
    return () => {
      clearTimeout(timer);
      still.removeEventListener('change', restart);
    };
  }, [line]);

  return (
    <p ref={line} className={`${styles.line} enter`} style={{ '--at': '0.35s' } as CSSProperties} aria-hidden="true">
      <span className={styles.prompt}>$</span> <span className={styles.typed}>{typed}</span>
      <span className={styles.caret} />
    </p>
  );
}
