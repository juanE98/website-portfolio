'use client';

import { useEffect, useRef } from 'react';

interface UseScrollVisibilityOptions {
  selector?: string;
  visibilityThreshold?: number;
}

export const INSIDE = 60; // px onto the screen before a block starts; less, and it finishes unseen
const FAST = 2; // px per ms; past this nobody can follow the motion

/**
 * Adds `in-view` to each match once, when it is first seen, and `now` beside it when it should be
 * shown finished rather than move. Without `visibilityThreshold` a block starts INSIDE px onto the
 * screen; with it, when that share of the block is visible.
 */
export function useScrollVisibility({
  selector = '.reveal, .unmask',
  visibilityThreshold
}: UseScrollVisibilityOptions = {}) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const parentElement = containerRef.current;
    if (!parentElement) return;

    const elements = Array.from(
      parentElement.querySelectorAll<HTMLElement>(selector)
    );
    if (elements.length === 0) return;

    // Reveals are pure decoration: under reduced motion just show
    // everything and skip the observers entirely.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      elements.forEach((element) => element.classList.add('in-view'));
      return;
    }

    const waiting = new Set(
      elements.filter((element) => !element.classList.contains('in-view'))
    );

    let speed = 0;
    let lastY = window.scrollY;
    let lastAt = performance.now();
    const fast = () => speed > FAST && performance.now() - lastAt < 120;

    const show = (element: HTMLElement, atOnce: boolean, place = 0) => {
      element.style.setProperty('--b', String(Math.min(place, 2)));
      element.classList.toggle('now', atOnce);
      element.classList.add('in-view');
      waiting.delete(element);
      seen.unobserve(element);
      ahead.unobserve(element);
    };

    // An entry can be shown by one observer and still be queued in the other.
    const stillWaiting = (entries: IntersectionObserverEntry[]) =>
      entries.filter(
        (entry) => entry.isIntersecting && waiting.has(entry.target as HTMLElement)
      );

    const seen = new IntersectionObserver(
      (entries) => {
        stillWaiting(entries)
          // A browser's first report counts any overlap, whatever the threshold.
          .filter((entry) => entry.intersectionRatio >= (visibilityThreshold ?? 0))
          // Entries need not come in the order they sit on the screen.
          .sort(
            (a, b) =>
              a.boundingClientRect.top - b.boundingClientRect.top ||
              a.boundingClientRect.left - b.boundingClientRect.left
          )
          .forEach((entry, place) =>
            show(
              entry.target as HTMLElement,
              fast() || entry.boundingClientRect.top < 0,
              place
            )
          );
      },
      visibilityThreshold === undefined
        ? { rootMargin: `0px 0px -${INSIDE}px 0px` }
        : { threshold: visibilityThreshold }
    );

    // A flick shows what it is about to reach, so nothing is met blank.
    const ahead = new IntersectionObserver(
      (entries) => {
        if (!fast()) return;
        stillWaiting(entries).forEach((entry) =>
          show(entry.target as HTMLElement, true)
        );
      },
      { rootMargin: '120px 0px' }
    );

    // A block in the last INSIDE px of the page can never be scrolled further in,
    // and a page too short to scroll is at its end from the start.
    const showRestAtEnd = () => {
      if (waiting.size === 0) return;
      const { scrollHeight } = document.documentElement;
      if (window.scrollY + window.innerHeight < scrollHeight - 4) return;
      let place = 0;
      waiting.forEach((element) => {
        const atOnce = fast() || element.getBoundingClientRect().top < 0;
        show(element, atOnce, atOnce ? 0 : place++);
      });
    };

    const track = () => {
      const now = performance.now();
      // Capped, or a jump after a pause would be measured over the whole pause and read as slow.
      speed = Math.abs(window.scrollY - lastY) / Math.min(Math.max(now - lastAt, 1), 100);
      lastY = window.scrollY;
      lastAt = now;
      showRestAtEnd();
    };

    waiting.forEach((element) => {
      seen.observe(element);
      ahead.observe(element);
    });
    window.addEventListener('scroll', track, { passive: true });
    // Turning the phone can bring the end of the page on screen without a scroll.
    window.addEventListener('resize', showRestAtEnd);
    showRestAtEnd();

    return () => {
      seen.disconnect();
      ahead.disconnect();
      window.removeEventListener('scroll', track);
      window.removeEventListener('resize', showRestAtEnd);
    };
  }, [selector, visibilityThreshold]);

  return containerRef;
}
