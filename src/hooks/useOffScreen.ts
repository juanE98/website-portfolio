import { useEffect, useRef } from 'react';

/** Sets `data-off` on the element while it is off screen, so stylesheets can rest its loops. */
export function useOffScreen<T extends Element = HTMLDivElement>() {
  const ref = useRef<T>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    // The last entry of a batch is the current state.
    const observer = new IntersectionObserver((entries) => {
      element.toggleAttribute('data-off', !entries[entries.length - 1].isIntersecting);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return ref;
}
