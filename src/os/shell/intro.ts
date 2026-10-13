/** Clears the home load-in flag once the last element lands, so elements that are
 *  hidden and shown again later (simple view, mode switches) never replay it. */
export function settleIntro(): () => void {
  const html = document.documentElement;
  if (!html.dataset.intro) return () => {};
  const done = (event?: AnimationEvent) => {
    if (event && !(event.target instanceof Element && event.target.matches('.k-scroll-cue'))) return;
    delete html.dataset.intro; cleanup();
  };
  const timer = setTimeout(done, 10_000);
  const cleanup = () => { clearTimeout(timer); document.removeEventListener('animationend', done); };
  // Hydration can land after the sequence already finished.
  const running = document.getAnimations().some(animation => (animation as CSSAnimation).animationName?.startsWith('k-intro'));
  if (!running) { done(); return () => {}; }
  document.addEventListener('animationend', done);
  return cleanup;
}
