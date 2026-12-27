// Use the same fixed-nav viewport and animation frame as the section scrollspy.
function createToolsGallery(section, scheduleUpdate, waitingForPosition, readingPending) {
  if (!section || !window.ResizeObserver || !window.matchMedia) return;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  if (motion.matches) return;

  const heading = section.querySelector('.tools-heading');
  const pending = new Set(section.querySelectorAll('.tools-heading, .tools-category > header, .tools-grid > li'));
  section.classList.add('tools-live');

  // Native fragment navigation and restored positions can settle after pageshow.
  async function settlePosition() {
    waitingForPosition = true;
    await document.fonts?.ready;
    requestAnimationFrame(() => {
      waitingForPosition = false;
      scheduleUpdate();
    });
  }
  window.addEventListener('pageshow', event => {
    if (waitingForPosition || event.persisted) settlePosition();
  });
  window.addEventListener('popstate', settlePosition);
  motion.addEventListener('change', () => {
    if (motion.matches) {
      section.classList.remove('tools-live');
      pending.clear();
    }
  });

  return function updateTools(top, bottom) {
    if (!pending.size || waitingForPosition || bottom <= top) return;
    const sectionBox = section.getBoundingClientRect();
    if (sectionBox.top >= bottom) return;

    let headingDelay = 0;
    let tileDelay = 0;
    let currentList;
    for (const slot of pending) {
      // Measure the stationary wrapper while its child moves independently.
      const box = slot.getBoundingClientRect();
      if (box.top >= bottom) break;
      const visible = Math.min(box.bottom, bottom) - Math.max(box.top, top);
      if (visible > 0 && visible < .18 * Math.min(box.height, bottom - top)) continue;
      if (slot === heading && readingPending?.(section, top, bottom)) return;

      let delay = 0;
      if (visible > 0) {
        if (slot === heading) {
          headingDelay = 40;
        } else if (slot.tagName === 'HEADER') {
          delay = headingDelay;
          currentList = slot.nextElementSibling;
          tileDelay = delay + 60;
        } else {
          if (currentList !== slot.parentElement) tileDelay = 0;
          currentList = slot.parentElement;
          delay = tileDelay;
          tileDelay = Math.min(240, tileDelay + 70);
        }
        if (delay) slot.style.setProperty('--tools-delay', delay + 'ms');
        slot.classList.add('with-entrance');
      }
      slot.classList.add('is-revealed');
      pending.delete(slot);
    }
  };
}
