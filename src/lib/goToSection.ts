/**
 * For next/link's onNavigate on same-page links, to do what a plain anchor does: scroll even when the
 * hash is already in the URL (Next scrolls only when it changes), and move focus to the section so the
 * next Tab carries on from there. `top` has no element.
 */
export function goToSection(id: string) {
  const target = document.getElementById(id);
  if (window.location.hash === `#${id}`) (target ?? document.body).scrollIntoView();
  if (!target) return;
  target.tabIndex = -1;
  target.focus({ preventScroll: true });
}
