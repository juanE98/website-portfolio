'use client';

import type { CSSProperties } from 'react';
import { useScrollVisibility } from '@/hooks/useScrollVisibility';
import { useTallScene } from '@/hooks/useTallScene';
import layout from '@/app/page.module.scss';
import styles from './About.module.scss';

// Asterisks mark the phrases that stay brightest.
const PARAGRAPHS = [
  "I'm a software engineer with over 4 years of experience. I studied Computer Science at the University of Queensland after a detour through pharmacy, which is probably why I still gravitate toward health-related work. I picked up my *AWS Solutions Architect Associate* along the way.",
  "I've worked across *healthcare and government* sectors, optimising API integrations and automating manual workflows. I enjoy taking something messy or painful and making it *quiet and reliable*.",
  "Outside of work, you'll find me on the *padel courts*, tinkering with side projects, or diving into football and health analytics.",
];

interface Word {
  text: string;
  bright: boolean;
  /** Its place in the whole section, which is when it lights. */
  place: number;
}

let count = 0;
const WORDS: Word[][] = PARAGRAPHS.map((paragraph) =>
  paragraph
    .split('*')
    .flatMap((phrase, i) => (phrase.match(/\s*\S+\s*/g) ?? []).map((text) => ({ text, bright: i % 2 === 1, place: count++ })))
);

export default function About() {
  const containerRef = useScrollVisibility({ selector: `.reveal, .unmask, .${styles.words}`, visibilityThreshold: 0.2 });
  const sceneRef = useTallScene();

  return (
    <section id="about" className={styles.about} ref={containerRef}>
      <div className={`${layout.section} ${styles.stage}`} ref={sceneRef}>
        <h2 className={`${layout.title} unmask`}>
          <span>About</span>
        </h2>
        <div className={`${layout.column} ${styles.proseColumn} reveal`}>
          {WORDS.map((words) => (
            <p
              key={words[0].place}
              role="text" // WebKit's own: VoiceOver on iPhone would otherwise stop at every word
              className={styles.words}
              style={{ '--first': words[0].place } as CSSProperties}
            >
              {words.map(({ text, bright, place }) => (
                <span
                  key={place}
                  className={`${styles.word} ${bright ? styles.bright : ''}`}
                  style={{ '--place': place } as CSSProperties}
                >
                  {text}
                </span>
              ))}
            </p>
          ))}
        </div>
      </div>
    </section>
  );
}
