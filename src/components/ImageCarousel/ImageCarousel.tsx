'use client';

import { useState, type CSSProperties } from 'react';
import { useOffScreen } from '@/hooks/useOffScreen';
import { TECHNOLOGY_ROWS, type Technology } from './technologies';
import styles from './ImageCarousel.module.scss';

const ALL = TECHNOLOGY_ROWS.flatMap((row) => row.technologies);

const GLIDE = { duration: 700, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' };

const middle = (element: Element) => {
  const { left, width } = element.getBoundingClientRect();
  return left + width / 2;
};

/** A name's button in the middle copy, the one that rests in the middle of the strip. */
const middleCopy = (track: Element, index: number) =>
  track.children[1].children[index].firstElementChild as HTMLElement;

/** Glides a row until this name is in the middle of the strip. */
function centre(name: HTMLElement, row: number, index: number) {
  const strip = name.closest(`.${styles.marqueeMask}`)!;
  const distance = middle(name) - middle(strip);
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Both layers, so they stay in step.
  strip.querySelectorAll<HTMLElement>(`[data-row="${row}"]`).forEach((track) => {
    // Wind the drift to where the middle copy of the name is centred. The copies look alike, so
    // starting `distance` away from there is exactly where the row was.
    const { left, width } = track.getBoundingClientRect();
    const wound = ((middle(middleCopy(track, index)) - left) / width) * 3 - 1;
    track.getAnimations().forEach((drift) => {
      const { delay, duration } = drift.effect!.getComputedTiming();
      // A turn later than need be: a time below zero counts as not started, and the delay is negative.
      drift.currentTime = delay! + (1 + (row === 0 ? wound : 1 - wound)) * Number(duration);
    });
    const from = `translateX(${distance}px)`;
    if (!still) track.parentElement!.animate([{ transform: from }, { transform: 'none' }], GLIDE);
  });
}

/** Lets a centred row go: it eases back to wherever scrolling would have pushed it. */
function release(strip: Element, row: number) {
  strip.querySelectorAll<HTMLElement>(`[data-row="${row}"]`).forEach(({ parentElement: nudge }) => {
    nudge!.animate([{ transform: getComputedStyle(nudge!).transform, offset: 0 }], GLIDE);
  });
}

interface RowsProps {
  selected: Technology;
  /** The row standing still with the chosen name in the middle; null until one is chosen. */
  held: number | null;
  /** Left out for the lit copy, which is only seen. */
  onSelect?: (technology: Technology, row: number) => void;
}

/** The rows as one layer. Two are stacked: a quiet one, and a lit one that shows only in the centre. */
function Rows({ selected, held, onSelect }: RowsProps) {
  return (
    <div className={onSelect ? styles.quiet : styles.lit} aria-hidden={!onSelect || undefined}>
      {TECHNOLOGY_ROWS.map(({ label, technologies }, row) => (
        <div
          key={label}
          className={`${styles.nudge} ${row === held ? styles.held : ''}`}
          // Tabbing through a held row moves it, so put the chosen name back on the way out.
          onBlur={({ currentTarget, relatedTarget }) => {
            if (row !== held || currentTarget.contains(relatedTarget)) return;
            const index = technologies.indexOf(selected);
            centre(middleCopy(currentTarget.firstElementChild!, index), row, index);
          }}
        >
          <div className={styles.marqueeTrack} data-row={row}>
            {/* Three copies: one in the middle, and one to show on each side of it. */}
            {[true, false, true].map((duplicate, copy) => (
              <ul
                key={copy}
                className={styles.marqueeGroup}
                aria-label={label}
                aria-hidden={!onSelect || duplicate || undefined}
              >
                {technologies.map((technology, index) => {
                  const isSelected = technology === selected;
                  const className = `${styles.name} ${isSelected ? styles.selected : ''}`;
                  return (
                    <li key={technology.name}>
                      {onSelect ? (
                        <button
                          type="button"
                          className={className}
                          aria-pressed={isSelected}
                          tabIndex={duplicate ? -1 : undefined}
                          onClick={({ currentTarget, detail }) => {
                            // The second half of a double click lands on whatever has moved there.
                            if (detail > 1) return;
                            centre(currentTarget, row, index);
                            onSelect(technology, row);
                            // Another copy ends up out of sight, so it must not keep the focus.
                            if (duplicate && document.activeElement === currentTarget) {
                              const track = currentTarget.closest('[data-row]')!;
                              middleCopy(track, index).focus({ preventScroll: true });
                            }
                          }}
                          // The keyboard can reach a name that has drifted out of sight.
                          onFocus={({ currentTarget }) => {
                            if (currentTarget.matches(':focus-visible')) centre(currentTarget, row, index);
                          }}
                        >
                          {technology.name}
                        </button>
                      ) : (
                        <span className={className}>{technology.name}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function ImageCarousel() {
  const [selected, setSelected] = useState(ALL[0]);
  const [held, setHeld] = useState<number | null>(null);
  const strip = useOffScreen();
  const { name, tag, icon, color, blurb } = selected;

  const choose = (technology: Technology, row: number) => {
    if (held !== null && held !== row) release(strip.current!, held);
    setSelected(technology);
    setHeld(row);
  };

  return (
    <section id="technologies" aria-label="Technologies" className={styles.technologies}>
      <div ref={strip} className={`${styles.marqueeMask} ${held === null ? '' : styles.focused}`}>
        <Rows selected={selected} held={held} onSelect={choose} />
        <Rows selected={selected} held={held} />
      </div>
      <div aria-live="polite">
        <div key={name} className={styles.card} style={{ '--brand': color } as CSSProperties}>
          <div className={styles.icon}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={icon} alt="" width={36} height={36} />
          </div>
          <div>
            <p className={styles.tag}>{tag}</p>
            <p className={styles.title}>{name}</p>
          </div>
          <p className={styles.blurb}>{blurb}</p>
          <span className={styles.count} aria-hidden="true">
            {String(ALL.indexOf(selected) + 1).padStart(2, '0')} / {ALL.length}
          </span>
        </div>
      </div>
      <p className={styles.hint}>Select a technology to see how I use it.</p>
    </section>
  );
}
