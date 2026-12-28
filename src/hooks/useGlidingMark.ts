import { useLayoutEffect, useRef } from 'react';
import { GLIDE_EASE, glides } from '@/lib/glide';

/**
 * For a group of `aria-pressed` buttons marked by their `::before` (with `transform-origin: 0 0`,
 * present but clear on the others): on phones the newly pressed button's marker slides from the last one.
 */
export function useGlidingMark<T extends HTMLElement = HTMLDivElement>(duration: number) {
  const ref = useRef<T>(null);
  const last = useRef<HTMLElement | null>(null);
  const sliding = useRef<Animation | null>(null);

  // Every render, with no dependencies: the group can mount later than the hook.
  useLayoutEffect(() => {
    const on = ref.current?.querySelector<HTMLElement>('[aria-pressed="true"]') ?? null;
    const from = last.current;
    last.current = on;
    if (!on || !from || from === on || !from.isConnected || !glides()) return;

    // Read before cancelling: part way through a slide this is where the marker has got to.
    const { transform } = getComputedStyle(from, '::before');
    const previous = sliding.current;
    sliding.current = on.animate(
      [
        {
          transform: [
            `translate(${from.offsetLeft - on.offsetLeft}px, ${from.offsetTop - on.offsetTop}px)`,
            transform === 'none' ? '' : transform,
            `scaleX(${from.offsetWidth / on.offsetWidth})`,
          ].join(' '),
        },
        { transform: 'none' },
      ],
      { duration, easing: GLIDE_EASE, pseudoElement: '::before' },
    );
    previous?.cancel();
  });

  return ref;
}
