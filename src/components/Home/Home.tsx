'use client';

import Image from 'next/image';
import Link from 'next/link';
import { goToSection } from '@/lib/goToSection';
import styles from './Home.module.scss';

/** The ring around the portrait: a soft glow, three dashed circles, and dots and ticks on the rim. */
function Ring() {
  const onRim = (index: number, count: number, radius: number, offset = 0) => {
    const angle = (index / count) * Math.PI * 2 + offset;
    return [200 + Math.cos(angle) * radius, 200 + Math.sin(angle) * radius].map((n) => n.toFixed(3));
  };

  return (
    <svg viewBox="0 0 400 400" className={styles.ring} aria-hidden="true">
      <defs>
        <radialGradient id="ringGlow">
          <stop offset="60%" stopColor="currentColor" stopOpacity="0" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0.3" />
        </radialGradient>
      </defs>
      <circle cx="200" cy="200" r="198" fill="url(#ringGlow)" />
      <g fill="none" stroke="currentColor" strokeWidth="0.5">
        {[197, 193, 189].map((r, i) => (
          <circle key={r} cx="200" cy="200" r={r} opacity={0.6 - i * 0.12} strokeDasharray={`${4 + i * 8} ${20 + i * 4}`} />
        ))}
        {Array.from({ length: 10 }, (_, i) => {
          const [x1, y1] = onRim(i, 10, 191, 0.2);
          const [x2, y2] = onRim(i, 10, 200, 0.2);
          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} opacity="0.6" />;
        })}
      </g>
      {Array.from({ length: 18 }, (_, i) => {
        const [cx, cy] = onRim(i, 18, 197);
        return <circle key={i} cx={cx} cy={cy} r="1.1" fill="currentColor" fillOpacity="0.85" />;
      })}
    </svg>
  );
}

export default function Home() {
  return (
    <section id="home" className={styles.pin}>
      <div className={styles.away}>
        <h1 className={`${styles.title} enter`}>
          Hi, I&apos;m Juan<span className={styles.accentDot}>.</span>
        </h1>
        <p className={`${styles.blurb} enter d1`}>
          Backend software engineer based in Brisbane. I work primarily in Java and Spring Boot,
          building APIs and integrations that quietly do their job.
        </p>
        <div className={`${styles.actions} enter d2`}>
          {/* next/link even for hashes: Back does not restore the page after a plain <a href="#..."> */}
          <Link href="#projects" className={`${styles.primary} press`} onNavigate={() => goToSection('projects')}>
            See my work
          </Link>
          <a href="https://github.com/juanE98" target="_blank" rel="noopener noreferrer">
            GitHub
          </a>
          <a href="https://www.linkedin.com/in/juan-espares/" target="_blank" rel="noopener noreferrer">
            LinkedIn
          </a>
        </div>
      </div>
      <div className={styles.sink}>
        <div className={`${styles.badge} enter d2`}>
          <Ring />
          <div className={styles.disc} />
          <div className={styles.figure}>
            <Image
              src="/website-portfolio/assets/juan-cutout.webp"
              alt="Juan Espares, smiling, in a navy quarter-zip jumper"
              className={styles.portrait}
              width={557}
              height={1012}
              preload
            />
          </div>
        </div>
      </div>
    </section>
  );
}
