'use client';

import { useState, type CSSProperties, type FocusEvent } from 'react';
import { TECHNOLOGY_ROWS, type Technology } from './technologies';
import styles from './ImageCarousel.module.scss';

const ALL = TECHNOLOGY_ROWS.flatMap((row) => row.technologies);

/**
 * Keyboard focus can land on a name that has drifted out of sight, so wind its row until the name is
 * as near the centre as the drift can bring it.
 */
function bringIntoView({ currentTarget: name }: FocusEvent<HTMLElement>, row: number) {
  if (!name.matches(':focus-visible')) return;
  const strip = name.closest(`.${styles.marqueeMask}`)!;
  const from = name.getBoundingClientRect();
  const to = strip.getBoundingClientRect();
  const distance = from.left + from.width / 2 - (to.left + to.width / 2);

  // Both layers, so they stay in step.
  strip.querySelectorAll<HTMLElement>(`[data-row="${row}"]`).forEach((track) => {
    track.getAnimations().forEach((drift) => {
      const { progress, delay, duration } = drift.effect!.getComputedTiming();
      // Progress 0 to 1 moves the track left by half its width, whichever way it is running.
      const wound = Math.min(Math.max((progress ?? 0) + distance / (track.offsetWidth / 2), 0.001), 0.999);
      // A turn later than need be: a time below zero counts as not started, and the delay is negative.
      drift.currentTime = delay! + (1 + (row === 0 ? wound : 1 - wound)) * Number(duration);
    });
  });
}

interface RowsProps {
  selected: Technology;
  /** Left out for the lit copy, which is only seen. */
  onSelect?: (technology: Technology) => void;
}

/** The rows as one layer. Two are stacked: a quiet one, and a lit one that shows only in the centre. */
function Rows({ selected, onSelect }: RowsProps) {
  return (
    <div className={onSelect ? styles.quiet : styles.lit} aria-hidden={!onSelect || undefined}>
      {TECHNOLOGY_ROWS.map(({ label, technologies }, row) => (
        <div key={label} className={styles.nudge}>
          <div className={styles.marqueeTrack} data-row={row}>
            {/* Two explicit halves so translate(-50%) loops; iOS WebKit miscomputes a single track. */}
            {[false, true].map((duplicate) => (
              <ul
                key={String(duplicate)}
                className={styles.marqueeGroup}
                aria-label={label}
                aria-hidden={!onSelect || duplicate || undefined}
              >
                {technologies.map((technology) => {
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
                          onClick={() => onSelect(technology)}
                          onFocus={(event) => bringIntoView(event, row)}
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
  const { name, tag, icon, color, blurb } = selected;

  return (
    <section id="technologies" aria-label="Technologies" className={styles.technologies}>
      <div className={styles.marqueeMask}>
        <Rows selected={selected} onSelect={setSelected} />
        <Rows selected={selected} />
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
