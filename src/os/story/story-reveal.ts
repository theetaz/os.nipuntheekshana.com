import { reducedMotion } from '../lib/motion-preferences';

/* Desktop objects and story blocks animate out as they leave the viewport and
   back in every time they return. Each element owns one Web Animation that runs
   forward to reveal and backward to hide, so a change of scroll direction
   mid-animation retargets from wherever it is instead of restarting. Only
   opacity, scale and translate move, which stay on the compositor and never
   touch the transform, rotate or drag offsets these elements already use. */

// Small, self-contained objects pop like stickers being put down.
const POP = [
  '.k-hello > *', '.k-tag', '.k-props > li > .k-prop', '.k-scroll-cue',
  '.k-inline-sticker', '.k-skills > li', '.k-polaroid', '.k-sticky',
  '.k-card', '.k-stats > *', '.k-orgs > *', '.k-board-compose', '.k-contacts > *',
].join(',');
// Text and windows rise into place; scaling a paragraph or a window reads as a zoom.
const RISE = [
  '.k-prompt', '.k-sec h2:not(.sr-only)', '.k-intro', '.k-story-window', '.k-heatmap',
  '.k-archive-title', '.k-archive', '.k-footer-brand', '.k-logout', '.k-footer-counter',
].join(',');

/** Animation id, so tests and tools can tell reveals from other motion. */
export const REVEAL = 'k-reveal';
const EASE_POP = 'cubic-bezier(0.34, 1.56, 0.64, 1)'; // --ease-pop
const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)'; // --ease-out
const STAGGER = 55;
const MAX_STAGGER = 8;
// Exits run the same path backward, faster, so leaving never holds up scrolling.
const EXIT_RATE = -1.6;

interface Motion { animation?: Animation; rise?: boolean; timer?: ReturnType<typeof setTimeout> }

// Hidden text sits offset away from the edge it crossed. Offsetting toward the
// viewport would carry it back into the trigger band and make it flicker.
const riseFrames = (above: boolean): Keyframe[] => [{ opacity: 0, translate: `0 ${above ? -32 : 32}px` }, { opacity: 1, translate: '0 0' }];

function create(el: Element, motion: Motion, above: boolean): Animation {
  if (reducedMotion()) return el.animate([{ opacity: 0 }, { opacity: 1 }], { id: REVEAL, duration: 200, easing: 'ease', fill: 'both' });
  // An element that already uses translate (dragged props, the card deck) pops instead of rising.
  motion.rise = !el.matches(POP) && getComputedStyle(el).translate === 'none';
  // Scaling down only ever shrinks away from the band edge, so pops cannot flicker.
  return motion.rise
    ? el.animate(riseFrames(above), { id: REVEAL, duration: 560, easing: EASE_OUT, fill: 'both' })
    : el.animate([{ opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1 }], { id: REVEAL, duration: 420, easing: EASE_POP, fill: 'both' });
}

export function start(_root: Element): () => void {
  const motions = new WeakMap<Element, Motion>();
  const targets = new Set<Element>();
  const motionFor = (el: Element) => { let motion = motions.get(el); if (!motion) motions.set(el, motion = {}); return motion; };
  const animationFor = (el: Element, above: boolean) => {
    const motion = motionFor(el);
    if (!motion.animation) {
      const animation = create(el, motion, above);
      // Drop a finished reveal so nothing keeps overriding the element's own styles.
      animation.addEventListener('finish', () => { if (animation.playbackRate > 0 && motion.animation === animation) { animation.cancel(); motion.animation = undefined; } });
      motion.animation = animation;
    }
    return motion.animation;
  };
  const aim = (motion: Motion, above: boolean) => {
    if (motion.rise) (motion.animation!.effect as KeyframeEffect).setKeyframes(riseFrames(above));
  };
  const hide = (el: Element, instant: boolean, above: boolean) => {
    const motion = motionFor(el); clearTimeout(motion.timer);
    const fresh = !motion.animation;
    const animation = animationFor(el, above); aim(motion, above);
    // Park hidden elements as a finished reverse at the start, never paused, so
    // anything awaiting document.getAnimations() still settles.
    if (instant) { animation.playbackRate = EXIT_RATE; animation.currentTime = 0; return; }
    if (fresh) animation.currentTime = Number(animation.effect!.getComputedTiming().duration);
    animation.updatePlaybackRate(EXIT_RATE); animation.play();
  };
  const show = (el: Element, delay: number, above: boolean) => {
    const motion = motionFor(el); clearTimeout(motion.timer);
    if (!motion.animation) return; // never hidden, already in place
    const animation = motion.animation;
    // Fully hidden text can swap sides invisibly, so it always rises from the edge it enters by.
    if (animation.playState !== 'running') aim(motion, above);
    motion.timer = setTimeout(() => { animation.updatePlaybackRate(1); animation.play(); }, delay);
  };

  const seen = new WeakSet<Element>();
  const observer = new IntersectionObserver(entries => {
    const above = (entry: IntersectionObserverEntry) => entry.boundingClientRect.top + entry.boundingClientRect.height / 2 < innerHeight / 2;
    const entering = entries.filter(entry => entry.isIntersecting)
      .sort((a, b) => a.target.compareDocumentPosition(b.target) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
    entering.forEach((entry, i) => show(entry.target, Math.min(i, MAX_STAGGER) * STAGGER, above(entry)));
    // The first time an element is seen off screen it starts hidden without animating.
    for (const entry of entries) if (!entry.isIntersecting) hide(entry.target, !seen.has(entry.target), above(entry));
    for (const entry of entries) seen.add(entry.target);
  }, { rootMargin: '-6% 0px -6% 0px' });

  const scan = () => {
    for (const el of document.querySelectorAll(`${POP},${RISE}`)) if (!targets.has(el)) { targets.add(el); observer.observe(el); }
  };
  scan();
  // The message board and project cards render more items after load.
  const mutations = new MutationObserver(scan);
  const story = document.getElementById('story');
  if (story) mutations.observe(story, { childList: true, subtree: true });

  return () => {
    observer.disconnect(); mutations.disconnect();
    for (const el of targets) { const motion = motions.get(el); clearTimeout(motion?.timer); motion?.animation?.cancel(); }
    targets.clear();
  };
}
