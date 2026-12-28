// Script-driven motion on phones. The easing matches $ease-out in _motion.scss.
export const GLIDE_EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';
export const glides = () =>
  window.matchMedia('(max-width: 768px) and (prefers-reduced-motion: no-preference)').matches;

/**
 * Turning a phone can cross 768px, which swaps phone animations for desktop ones, and a new name
 * plays from its start. This ends them before they are painted, so nothing seen plays twice.
 */
export function settleOnTurn() {
  const phone = window.matchMedia('(max-width: 768px)');
  const settle = () =>
    document.getAnimations().forEach((animation) => {
      // Not what is paused until it is seen, nor what scrolling drives, nor loops, which have no end.
      const plays = animation.playState === 'running' && animation.timeline === document.timeline;
      if (plays && animation.effect?.getComputedTiming().endTime !== Infinity) animation.finish();
    });
  phone.addEventListener('change', settle);
  return () => phone.removeEventListener('change', settle);
}
