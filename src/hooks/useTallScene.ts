import { useEffect, useRef } from 'react';

/**
 * For a sticky scene that holds still while it plays. Its media query knows the window's size but not
 * the text's, which a visitor can enlarge. When the scene would not fit, its parent gets `data-tall`:
 * the scene then scrolls by as usual, already played (globals.scss).
 */
export function useTallScene() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const scene = ref.current!;
    const check = () => {
      // Where it does not hold, `top` is auto: not a number, so never too tall.
      const bottom = parseFloat(getComputedStyle(scene).top) + scene.offsetHeight;
      // 1px spare: zoomed out, offsetHeight rounds up while innerHeight rounds down.
      scene.parentElement!.toggleAttribute('data-tall', bottom > window.innerHeight + 1);
    };
    const observer = new ResizeObserver(check);
    observer.observe(scene);
    window.addEventListener('resize', check);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', check);
    };
  }, []);

  return ref;
}
