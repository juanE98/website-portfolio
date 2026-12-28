'use client';

import Link from 'next/link';
import type { CSSProperties } from 'react';
import { goToSection } from '@/lib/goToSection';
import Portrait from './Portrait';
import ScrollArrow from './ScrollArrow';
import Typewriter from './Typewriter';
import styles from './Home.module.scss';

const FACTS = [
  { big: '4+', small: 'years shipping', delay: '0.8s' },
  { big: 'AWS', small: 'SAA certified', delay: '0.9s' },
  { big: 'UQ', small: 'CompSci grad', delay: '1s' },
];

// --at is the entrance delay, which phones halve.
const at = (delay: string) => ({ '--at': delay }) as CSSProperties;

export default function Home() {
  return (
    <section id="home" className={styles.hero}>
      <div className={styles.words}>
        <div className={styles.away}>
          <div className={styles.boot} aria-hidden="true">
            <div>[ <span className={styles.ok}>OK</span> ] mounted /dev/brain</div>
            <div>[ <span className={styles.info}>INFO</span> ] loaded modules: java, spring, aws</div>
            <div>[ <span className={styles.ok}>OK</span> ] coffee.service active (running)</div>
          </div>
          <h1 className={`${styles.title} enter`} style={at('0.25s')}>
            Hi, I&apos;m Juan<span className={styles.accentDot}>.</span>
          </h1>
          <Typewriter />
          <p className={`${styles.blurb} enter`} style={at('0.45s')}>
            Backend software engineer based in Brisbane. I work primarily in Java and Spring Boot,
            building APIs and integrations that quietly do their job.
          </p>
          <div className={`${styles.actions} enter`} style={at('0.55s')}>
            {/* next/link even for hashes: Back does not restore the page after a plain <a href="#..."> */}
            <Link href="#projects" className={`${styles.cmd} ${styles.go}`} aria-label="See my work" onNavigate={() => goToSection('projects')}>
              ./see-my-work
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                <path d="M3 7h8m0 0L7.5 3.5M11 7L7.5 10.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Link>
            <Link href="#about" className={`${styles.cmd} ${styles.cat}`} aria-label="cat about.md (about me)" onNavigate={() => goToSection('about')}>
              cat about.md
            </Link>
            <a href="https://github.com/juanE98" target="_blank" rel="noopener noreferrer" className={styles.text}>
              GitHub
            </a>
            <a href="https://www.linkedin.com/in/juan-espares/" target="_blank" rel="noopener noreferrer" className={styles.text}>
              LinkedIn
            </a>
          </div>
        </div>
      </div>
      <div className={styles.portrait}>
        <div className={styles.sink}>
          <Portrait />
        </div>
      </div>
      {/* role: Safari forgets that an unmarked list is a list. */}
      <ul className={styles.facts} role="list">
        {FACTS.map(({ big, small, delay }) => (
          <li key={big} className="enter" style={at(delay)}>
            <strong>{big}</strong> <span>{small}</span>
          </li>
        ))}
      </ul>
      <ScrollArrow />
    </section>
  );
}
