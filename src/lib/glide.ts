// Script-driven motion on phones. The easing matches $ease-out in _motion.scss.
export const GLIDE_EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';
export const glides = () =>
  window.matchMedia('(max-width: 768px) and (prefers-reduced-motion: no-preference)').matches;
