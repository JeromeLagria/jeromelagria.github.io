// The navigation's scroll frame supplies visual viewport coordinates below the fixed bar.
function createProcessTimeline(section, scheduleUpdate, navigationType) {
  if (!section || !window.ResizeObserver) return;

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const heading = section.querySelector('.process-heading');
  const timeline = section.querySelector('.process-timeline');
  const structure = timeline.querySelector('.process-structure');
  const line = timeline.querySelector('.process-progress');
  const steps = Array.from(timeline.querySelectorAll('.process-step'));
  const delivery = steps[steps.length - 1];
  const marks = structure?.querySelectorAll('.process-mark');
  if (marks?.length !== steps.length) return;
  const sharesGridRows = CSS.supports('grid-template-rows', 'subgrid');
  let headingStart = -Infinity;
  let structureStart = -Infinity;
  let geometry;
  let activeIndex;
  let previousProgress;
  let settleHistory = navigationType === 'back_forward';
  let reloadEntry = navigationType === 'reload';
  let waitingForPosition = reloadEntry || settleHistory;
  let deliveryEntering = false;

  function trackDelivery() {
    const card = delivery.querySelector('.process-card');
    const entrance = card.getAnimations?.().find(animation => animation.animationName === 'process-fade-up');
    if (!entrance?.finished) return;
    deliveryEntering = true;
    function finish() {
      clearTimeout(fallback);
      if (!deliveryEntering) return;
      deliveryEntering = false;
      scheduleUpdate();
    }
    // A cancelled or stalled animation must never block the next section.
    const fallback = setTimeout(finish, 1200);
    entrance.finished.then(finish, finish);
  }

  function invalidate() {
    geometry = null;
    scheduleUpdate();
  }

  function measure(timelineBox) {
    // The visual rail shares these grid rows. Only the rows stay stationary during its entrance.
    function bounds(element) {
      const box = element.getBoundingClientRect();
      return { top: box.top - timelineBox.top, bottom: box.bottom - timelineBox.top };
    }
    const rows = steps.map(bounds);
    const centers = rows.map(row => (row.top + row.bottom) / 2);
    const start = centers[0];
    const length = centers[centers.length - 1] - start;
    if (!(length > 0 && timelineBox.height > 0)) return;

    const layout = { height: timelineBox.height, heading: bounds(heading), rows, centers, start, length };
    // Percentages carry rendered distances back into the zoomed timeline's local CSS space.
    if (!sharesGridRows) {
      structure.style.gridTemplateRows = rows.map(row => (100 * (row.bottom - row.top) / layout.height) + '%').join(' ');
    }
    line.style.top = (100 * start / layout.height) + '%';
    line.style.height = (100 * length / layout.height) + '%';
    return layout;
  }

  function reveal(slot, animate, delay = 0) {
    if (slot.classList.contains('is-revealed')) return;
    slot.classList.add('is-revealed');
    if (animate) {
      if (delay > 0) slot.style.setProperty('--process-delay', delay + 'ms');
      slot.classList.add('with-entrance');
      if (slot === delivery) trackDelivery();
    }
  }

  function syncMotion() {
    if (motion.matches) {
      section.classList.remove('process-live');
      for (const slot of [heading, structure, ...steps]) {
        reveal(slot, false);
        slot.classList.remove('with-entrance');
      }
    }
    invalidate();
  }

  async function finishRestoration() {
    await document.fonts?.ready;
    // Native scroll restoration can follow pageshow/popstate. Read fresh bounds in
    // the shared frame after the browser has had a chance to lay out that position.
    requestAnimationFrame(() => {
      waitingForPosition = false;
      invalidate();
    });
  }

  const sizes = new ResizeObserver(invalidate);
  sizes.observe(heading);
  steps.forEach(step => sizes.observe(step));
  document.fonts?.ready.then(invalidate);
  motion.addEventListener('change', syncMotion);
  window.addEventListener('popstate', () => {
    if (waitingForPosition) return;
    waitingForPosition = true;
    settleHistory = true;
    finishRestoration();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) {
      waitingForPosition = true;
      settleHistory = true;
    }
    if (waitingForPosition) finishRestoration();
  });
  if (motion.matches) syncMotion();

  return function updateProcess(usableTop, viewportBottom) {
    if (motion.matches) return;
    // One shared origin read handles root/body scrolling and height changes above the section.
    const box = timeline.getBoundingClientRect();
    if (!geometry || geometry.height !== box.height) geometry = measure(box);
    if (!geometry || viewportBottom <= usableTop) {
      section.classList.remove('process-live');
      return;
    }

    const top = usableTop - box.top;
    const bottom = viewportBottom - box.top;
    const reference = top + .60 * (bottom - top);
    const progress = Math.max(0, Math.min(1, (reference - geometry.start) / geometry.length));
    if (progress !== previousProgress) {
      line.style.transform = 'scaleY(' + progress + ')';
      previousProgress = progress;
    }

    let reached = -1;
    for (const center of geometry.centers) {
      if (center > reference) break;
      reached++;
    }
    if (reached !== activeIndex) {
      steps.forEach((step, index) => {
        const state = index === reached ? 'active' : index < reached ? 'completed' : 'upcoming';
        if (step.dataset.state !== state) {
          step.dataset.state = state;
          marks[index].dataset.state = state;
        }
      });
      activeIndex = reached;
    }

    if (!section.classList.contains('process-live')) section.classList.add('process-live');
    if (waitingForPosition) return true;

    function visibleHeight(bounds) {
      return Math.max(0, Math.min(bottom, bounds.bottom) - Math.max(top, bounds.top));
    }
    function eligible(bounds, fraction) {
      const enough = fraction * Math.min(bounds.bottom - bounds.top, bottom - top);
      return visibleHeight(bounds) >= enough || bounds.bottom <= top;
    }
    // Stagger an approach from below the reading line. A jump into the content
    // uses the actual position immediately. Time spent slowly scrolling counts toward each delay.
    const stagger = !reloadEntry && !settleHistory && reference < geometry.heading.top;
    const now = performance.now();
    if (!heading.classList.contains('is-revealed') && eligible(geometry.heading, .18)) {
      if (stagger) {
        headingStart = now;
        heading.style.setProperty('--subheadline-delay', '100ms');
      }
      reveal(heading, !settleHistory && visibleHeight(geometry.heading) > 0);
    }
    const first = geometry.rows[0];
    if (!structure.classList.contains('is-revealed') && bottom > first.top) {
      const nearStart = reached < 2 && top < geometry.start;
      const delay = stagger ? Math.max(0, headingStart + 200 - now) : 0;
      structureStart = now + delay;
      reveal(structure, !settleHistory && nearStart, delay);
    }
    if (reached >= 0 || eligible(first, .22)) {
      const delay = stagger ? Math.max(0, structureStart + 100 - now) : 0;
      reveal(steps[0], !settleHistory && visibleHeight(first) > 0, delay);
    }
    // A new document animates visible crossings. Passed offscreen cards settle directly.
    for (let index = 1; index <= reached; index++) {
      reveal(steps[index], !settleHistory && visibleHeight(geometry.rows[index]) > 0);
    }
    reloadEntry = false;
    settleHistory = false;

    // Defer Expertise only while approaching or reading the final card.
    // Jumps past it and fast scrolling clear the wait in this same frame.
    const last = geometry.rows[steps.length - 1];
    return last.bottom > top + .40 * (bottom - top) &&
      (deliveryEntering || !delivery.classList.contains('is-revealed'));
  };
}
