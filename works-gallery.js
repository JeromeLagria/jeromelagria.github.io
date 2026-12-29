(() => {
  // The native sample links remain available without viewport tracking.
  if (!window.ResizeObserver || !window.IntersectionObserver) return;
  const section = document.getElementById('myworks');
  const gallery = section.querySelector('.video-gallery');
  const grid = gallery.querySelector('.video-grid');
  const template = gallery.querySelector('template');
  const projects = section.querySelector('.works-grid');
  const categoryNav = section.querySelector('.works-filter');
  const categories = [...categoryNav.querySelectorAll('[data-filter]')];
  const filters = [...gallery.querySelectorAll('[data-type]')];
  const items = [...projects.querySelectorAll('.work-item')];
  const extraItems = items.filter(item => item.classList.contains('hidden'));
  const more = section.querySelector('#showMoreBtn');
  const less = section.querySelector('#showLessBtn');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement;

  // Hybrid devices can report :hover after a tap. Use the actual input over the grid.
  function trackPointer(event) {
    if (projects.dataset.pointer !== event.pointerType) projects.dataset.pointer = event.pointerType;
  }
  projects.addEventListener('pointermove', trackPointer);
  projects.addEventListener('pointerdown', trackPointer);
  projects.addEventListener('pointerover', event => {
    // Removing the modal can expose a stationary mouse after a touch dismissal.
    if (event.pointerType !== 'mouse' || !projects.dataset.pointer) trackPointer(event);
    const item = event.target.closest('.work-item');
    if (item && !item.contains(event.relatedTarget)) item.classList.remove('caption-dismissed');
  });
  projects.addEventListener('focusin', event => {
    event.target.closest('.work-item')?.classList.remove('caption-dismissed');
  });
  // A hovered caption can cover artwork even when focus is outside the gallery.
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || imagePreview || expanded || projects.hidden) return;
    projects.querySelectorAll('.work-item:hover, .work-item:focus-within').forEach(item => {
      item.classList.add('caption-dismissed');
    });
  });

  const maxExpandedHeight = 1080;
  const maxUpscale = 1.5;
  // Track display sizes give a stable fit before metadata and a reliable upscale
  // limit. The optional scale frames the inline player and its placeholder only.
  const catalogue = [
    ['1_UGC_Podcast',  'ugc',   'UGC podcast ad', true, 608, 1080],
    ['2_UGC_ShortForm', 'ugc',  'Short-form UGC ad', true, 402, 720, 1.012],
    ['3_UGC_LongForm', 'ugc',   'Long-form UGC product ad', true, 607, 1080, 1.005],
    // The contained background rounds down at some widths. Add 0.003 to the poster scale only.
    ['4_UGC_New',      'ugc',   'UGC outdoor subscriber testimonial', true, 392, 720, 1.037, 0.003],
    ['5_UGC_Reaction', 'ugc',   'UGC founder reaction ad', false, 601, 1080, 1.015],
    ['1_Viral',        'viral', 'Viral reel 1, park bench startup idea', true, 609, 1080, 1.006],
    ['2_Viral',        'viral', 'Viral reel 2, rate my startup idea', true, 608, 1080],
    ['3_Viral',        'viral', 'Viral reel 3, do not show this to a founder', false, 608, 1080, 1.006],
    ['4_Viral',        'viral', 'Viral reel 4, weekend startup idea', false, 778, 1080, 1.012],
  ];
  // Count the full collections before revealing the enhanced controls.
  for (const button of categories) {
    const key = button.dataset.filter;
    const total = key === 'video' ? catalogue.length : items.filter(item => item.dataset.category === key).length;
    const count = button.querySelector('.category-count');
    count.textContent = total + ' ' + count.dataset.unit + (total === 1 ? '' : 's');
  }

  const dialog = gallery.querySelector('.video-lightbox');
  const closeButton = dialog.querySelector('.close-preview');
  const imageDialog = section.querySelector('.image-lightbox');
  const imageClose = imageDialog.querySelector('.close-preview');
  const imageStatus = imageDialog.querySelector('[role="status"]');
  let imagePreview = null;
  let expanded = null;
  const previews = new Map();
  let category = 'video';
  let videoType = 'all';
  let visibleObserver;

  if (imageDialog.showModal) {
    const arrows = template.content.querySelector('.expand-control svg');
    for (const item of items) {
      const thumbnail = item.querySelector('img');
      const title = item.querySelector('h3').textContent;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'image-expand';
      button.setAttribute('aria-label', 'Expand ' + title);
      button.setAttribute('aria-haspopup', 'dialog');
      const cue = document.createElement('span');
      cue.className = 'preview-control image-cue';
      cue.append(arrows.cloneNode(true));
      button.append(cue);
      thumbnail.after(button);

      // Keep native scrolling, pinch zoom and keyboard activation. Ignore clicks
      // synthesized after a drag, even if the pointer returns to its start.
      let origin;
      button.addEventListener('pointerdown', event => {
        origin = { x: event.clientX, y: event.clientY };
      });
      button.addEventListener('pointermove', event => {
        if (origin && Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 10) origin = null;
      });
      button.addEventListener('pointercancel', () => { origin = null; });
      button.addEventListener('click', event => {
        if (!event.detail || origin) openImage(button, thumbnail, title);
        origin = null;
      });
    }
  }

  async function openImage(button, thumbnail, title) {
    if (imagePreview || expanded || !button.getClientRects().length) return;
    const y = window.scrollY;
    imageDialog.setAttribute('aria-label', 'Image preview: ' + title);
    imageDialog.showModal();
    const image = new Image();
    image.alt = thumbnail.alt;
    imagePreview = { button, image, y };
    window.scrollTo({ top: y, behavior: 'instant' });
    root.classList.add('preview-open');
    imageClose.focus({ preventScroll: true });
    imageStatus.textContent = 'Loading image…';
    image.src = thumbnail.currentSrc || thumbnail.src;
    try {
      await image.decode();
      // A slow decode may finish during the exit fade or after another selection.
      if (imagePreview?.image !== image || imagePreview.timer) return;
      imageStatus.textContent = '';
      imageDialog.append(image);
    } catch {
      if (imagePreview?.image === image && !imagePreview.timer) {
        imageStatus.textContent = 'Unable to load this image.';
      }
    }
  }

  function finishImage(restore = true) {
    if (!imagePreview) return;
    const { button, image, y, timer } = imagePreview;
    imagePreview = null;
    clearTimeout(timer);
    imageDialog.close();
    imageDialog.classList.remove('closing');
    image.remove();
    image.removeAttribute('src');
    imageStatus.textContent = '';
    root.classList.remove('preview-open');
    if (restore) {
      const target = button.getClientRects().length && !button.disabled
        ? button : categoryNav.querySelector('[aria-pressed="true"]');
      target.focus({ preventScroll: true });
      if (window.scrollY !== y) window.scrollTo({ top: y, behavior: 'instant' });
    }
  }

  function closeImage() {
    if (!imagePreview || imagePreview.timer) return;
    if (reducedMotion.matches || document.hidden) return finishImage();
    imageDialog.classList.add('closing');
    imagePreview.timer = setTimeout(finishImage, 210);
  }

  imageClose.addEventListener('click', closeImage);
  imageDialog.addEventListener('close', () => {
    if (!imageDialog.open) finishImage();
  });
  imageDialog.addEventListener('cancel', event => {
    event.preventDefault();
    closeImage();
  });
  imageDialog.addEventListener('pointerdown', event => {
    trackPointer(event);
    if (imagePreview) imagePreview.outside = event.target === imageDialog;
  });
  imageDialog.addEventListener('click', event => {
    if (event.target === imageDialog && imagePreview?.outside) closeImage();
  });
  imageDialog.addEventListener('keydown', event => {
    if (event.key === 'Tab') {
      event.preventDefault();
      imageClose.focus({ preventScroll: true });
    }
  });

  function refreshControls(preview) {
    const { card, video, sound, playback, name, intent, blocked } = preview;
    const playing = !video.paused;
    const action = playing ? 'Pause' : 'Play';
    card.classList.toggle('is-playing', playing);
    card.classList.toggle('needs-play', !playing && (blocked || intent === 'pause' || reducedMotion.matches));
    playback.title = action + ' preview';
    playback.setAttribute('aria-label', action + ' ' + name);
    if (sound) {
      sound.title = video.muted ? 'Turn sound on' : 'Mute';
      sound.setAttribute('aria-pressed', String(!video.muted));
    }
  }

  function prepare(preview) {
    const { video, stem, intent } = preview;
    if (!video.hasAttribute('poster')) video.poster = 'img/video-posters/' + stem + '.webp';
    if (!video.hasAttribute('src') && (!reducedMotion.matches || intent === 'play')) {
      video.preload = 'metadata';
      video.src = stem + '.mp4';
    }
  }

  function pause(preview, mute = true) {
    preview.pending = null;
    if (mute) preview.video.muted = true;
    preview.video.pause();
    refreshControls(preview);
  }

  function start(preview) {
    const { video } = preview;
    if ((expanded ? expanded.preview !== preview : !preview.visible) || document.hidden || !preview.active ||
        preview.intent === 'pause' || preview.blocked ||
        (reducedMotion.matches && preview.intent !== 'play')) return;
    prepare(preview);
    if (!video.paused || preview.pending) return;
    const request = video.play();
    preview.pending = request;
    request.catch(() => {
      // A later pause or play owns the card if the view changed during loading.
      if (preview.pending !== request) return;
      preview.blocked = true;
      pause(preview);
    }).finally(() => {
      if (preview.pending === request) preview.pending = null;
    });
  }

  function togglePlayback(preview) {
    if (expanded && expanded.preview !== preview) return;
    if (!preview.video.paused) {
      preview.intent = 'pause';
      pause(preview, !expanded);
      return;
    }
    preview.intent = 'play';
    preview.blocked = false;
    preview.visible = true;
    if (preview.video.error) preview.video.load();
    start(preview);
  }

  function toggleSound(preview) {
    if (expanded && expanded.preview !== preview) return;
    const { video } = preview;
    if (video.muted) {
      for (const other of previews.values()) {
        if (!other.video.muted) {
          other.video.muted = true;
          refreshControls(other);
        }
      }
      video.muted = false;
      // An explicitly paused or reduced-motion preview waits for its Play button.
      if (!expanded && preview.intent !== 'pause' && (!reducedMotion.matches || preview.intent === 'play')) {
        preview.visible = true;
        preview.blocked = false;
        start(preview);
      }
    } else {
      video.muted = true;
    }
    refreshControls(preview);
  }

  for (const [stem, type, name, hasAudio, width, height, scale = 1, posterAdjustment = 0] of catalogue) {
    const slot = template.content.firstElementChild.cloneNode(true);
    const card = slot.querySelector('.video-card');
    const video = card.querySelector('video');
    const sound = card.querySelector('.sound-control');
    const playback = card.querySelector('.playback-control');
    const expand = card.querySelector('.expand-control');
    const preview = { slot, card, video, sound: hasAudio ? sound : null, playback, stem, type, name,
      expand, width, height, scale, posterAdjustment, home: card.parentElement,
      intent: 'auto', active: false, visible: false, blocked: false, pending: null };
    video.setAttribute('aria-label', name);
    if (scale !== 1) video.style.transform = 'scale(' + scale + ')';
    video.muted = true;
    try { video.volume = 0.5; } catch { /* Some devices control volume in hardware. */ }
    if (hasAudio) {
      sound.setAttribute('aria-label', 'Sound for ' + name);
      sound.addEventListener('click', () => toggleSound(preview));
    } else {
      sound.remove();
    }
    expand.setAttribute('aria-label', 'Expand ' + name);
    expand.addEventListener('click', () => openPreview(preview));
    video.addEventListener('resize', () => updateExpansion(preview));
    video.addEventListener('seeked', () => {
      // Some WebKit players pause on the loop seek to zero. Reuse the normal
      // intent, visibility and rejection checks, never force an explicit pause to play.
      if (expanded?.preview === preview && video.loop && video.paused && video.currentTime < .05) {
        start(preview);
      }
    });
    video.addEventListener('click', () => {
      if (expanded) togglePlayback(preview);
      else if (!expand.hidden) openPreview(preview);
      else if (hasAudio) toggleSound(preview);
      else togglePlayback(preview);
    });
    playback.addEventListener('click', () => togglePlayback(preview));
    for (const event of ['play', 'pause', 'volumechange']) {
      video.addEventListener(event, () => refreshControls(preview));
    }
    video.addEventListener('error', () => {
      preview.blocked = true;
      pause(preview);
    });
    card.addEventListener('pointerdown', event => {
      if (event.pointerType === 'mouse') return;
      card.classList.add('touch-controls');
      clearTimeout(preview.touchTimer);
      preview.touchTimer = setTimeout(() => card.classList.remove('touch-controls'), 3500);
    });
    refreshControls(preview);
    previews.set(slot, preview);
    grid.append(slot);
  }

  function expansionSize(preview) {
    const viewport = window.visualViewport;
    const w = viewport?.width ?? root.clientWidth;
    const h = viewport?.height ?? root.clientHeight;
    if (!dialog.showModal || w < 600 || viewport?.scale > 1.01 || preview.slot.hidden || gallery.hidden) return;
    const { video, width, height, scale, slot } = preview;
    const ratio = video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : width / height;
    if (!Number.isFinite(ratio) || ratio <= 0) return;
    const box = slot.getBoundingClientRect();
    // Compare contained images, excluding letterboxing and temporary hover elevation.
    const inlineHeight = Math.min(box.height, box.width / ratio) * scale;
    // Leave room for the 44px close control, its 12px gap and a 16px edge.
    // Limit enlargement by track height, since decoded dimensions can reflect pixel aspect or layout.
    const fit = Math.min(h * .88, h - 32, (w - 144) / ratio, maxExpandedHeight, height * maxUpscale);
    if (inlineHeight && fit >= Math.max(110, inlineHeight * 1.1)) return { width: fit * ratio, height: fit };
  }

  function sizeDialog(size) {
    dialog.style.width = size.width + 'px';
    dialog.style.height = size.height + 'px';
  }

  function updateExpansion(preview) {
    const size = expansionSize(preview);
    const hidden = !size || expanded?.preview === preview;
    if (preview.expand.hidden !== hidden) preview.expand.hidden = hidden;
    if (expanded?.preview === preview) {
      if (size) sizeDialog(size);
      else finishPreview();
    }
  }

  function resizePreviews() {
    for (const preview of previews.values()) updateExpansion(preview);
  }

  // Keep the original player, source, playhead and pending request together.
  function moveCard(preview, destination) {
    const playing = !preview.video.paused;
    if (destination.moveBefore) destination.moveBefore(preview.card, null);
    else destination.append(preview.card);
    // Older engines may pause media during an ordinary DOM insertion.
    if (playing && preview.video.paused) {
      preview.pending = null;
      start(preview);
    }
  }

  function openPreview(preview) {
    if (imagePreview || expanded || !preview.active) return;
    const size = expansionSize(preview);
    if (!size) return;
    const y = window.scrollY;
    sizeDialog(size);
    dialog.setAttribute('aria-label', 'Video preview: ' + preview.name);
    try {
      dialog.showModal();
    } catch {
      preview.expand.hidden = true;
      return;
    }
    expanded = { preview, y };
    // Stop an in-progress smooth anchor scroll before locking the page.
    window.scrollTo({ top: y, behavior: 'instant' });
    root.classList.add('preview-open');
    // The modal owns playback until a fresh intersection sample on exit.
    nearbyObserver.disconnect();
    visibleObserver.disconnect();
    for (const other of previews.values()) {
      if (other !== preview) pause(other);
    }
    prepare(preview);
    preview.home.style.setProperty('--preview-poster', 'url("' + preview.video.poster + '")');
    preview.home.style.setProperty('--preview-scale', String(preview.scale + preview.posterAdjustment));
    preview.home.classList.add('has-preview');
    preview.expand.hidden = true;
    moveCard(preview, dialog);
    closeButton.focus({ preventScroll: true });
  }

  function finishPreview(restore = true) {
    if (!expanded) return;
    const { preview, y, timer } = expanded;
    clearTimeout(timer);
    moveCard(preview, preview.home);
    preview.home.style.removeProperty('--preview-poster');
    preview.home.style.removeProperty('--preview-scale');
    preview.home.classList.remove('has-preview');
    expanded = null;
    dialog.close();
    dialog.classList.remove('closing');
    root.classList.remove('preview-open');
    updateExpansion(preview);
    // Never fight native restoration during history traversal or page exit.
    if (restore) {
      const target = preview.expand.hidden ? preview.playback : preview.expand;
      target.focus({ preventScroll: true });
      if (window.scrollY !== y) window.scrollTo({ top: y, behavior: 'instant' });
    }
    observeViewport();
    if (categoryNav.querySelector('[data-src]')) nearbyObserver.observe(categoryNav);
    for (const other of previews.values()) {
      if (other.active) nearbyObserver.observe(other.slot);
    }
  }

  function closePreview() {
    if (!expanded || expanded.timer) return;
    if (reducedMotion.matches) return finishPreview();
    dialog.classList.add('closing');
    // A transition may be reversed, canceled or suppressed by the browser.
    expanded.timer = setTimeout(finishPreview, 210);
  }

  closeButton.addEventListener('click', closePreview);
  dialog.addEventListener('close', () => {
    if (!dialog.open) finishPreview();
  });
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    closePreview();
  });
  dialog.addEventListener('pointerdown', event => {
    if (expanded) expanded.outside = event.target === dialog;
  });
  dialog.addEventListener('click', event => {
    if (event.target === dialog && expanded?.outside) closePreview();
  });
  dialog.addEventListener('keydown', event => {
    if (!expanded || event.key !== 'Tab') return;
    const last = expanded.preview.playback;
    if (event.shiftKey && (document.activeElement === closeButton || document.activeElement === dialog)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      closeButton.focus();
    }
  });
  for (const event of ['popstate', 'hashchange', 'pagehide']) {
    window.addEventListener(event, () => {
      finishImage(false);
      finishPreview(false);
    });
  }
  window.visualViewport?.addEventListener('resize', resizePreviews);
  window.addEventListener('resize', resizePreviews);

  const navigation = document.querySelector('nav');
  function measureVideoViewport() {
    const navHeight = Math.ceil(navigation.getBoundingClientRect().height);
    const available = Math.max(1, document.documentElement.clientHeight - navHeight);
    const slotHeight = grid.querySelector('.video-slot:not([hidden])')?.getBoundingClientRect().height || available;
    return { navHeight, slotHeight, visibleHeight: Math.min(slotHeight, available) };
  }

  const entrances = section.querySelectorAll('[data-aos]');
  const heading = section.querySelector('.works-heading');
  let headingEligibleAt = Infinity;
  const precedingGroup = new Map();
  const entranceStarts = new Map();

  document.addEventListener('aos:in', ({ detail: element }) => {
    if (!precedingGroup.has(element) || entranceStarts.has(element)) return;
    const now = performance.now();
    const previousStart = entranceStarts.get(precedingGroup.get(element)) ?? -Infinity;
    const delay = reducedMotion.matches ? 0 : Math.max(0, Math.round(previousStart + 120 - now));
    if (delay) element.style.setProperty('--group-delay', delay + 'ms');
    // Groups above the fixed navigation don't hold up a jump into the gallery.
    const box = element.closest('.video-slot') || element;
    const inView = box.getBoundingClientRect().bottom > navigation.getBoundingClientRect().bottom;
    entranceStarts.set(element, inView ? now + delay : -Infinity);
  });

  function measureEntrances() {
    const zoom = parseFloat(getComputedStyle(document.body).zoom) || 1;
    const videoOffset = 0.25 * measureVideoViewport().visibleHeight;
    const deferred = worksIntro || root.dataset.worksEntry === 'reload';
    let lastGroup, firstCard, rowTop;
    let delay = 0;
    for (const element of entrances) {
      if ((deferred && element !== heading) || !element.getClientRects().length) {
        // Keep once-only AOS entrances unconsumed until the first approach or restoration settles.
        element.dataset.aosOffset = Number.MAX_SAFE_INTEGER;
        continue;
      }
      const slot = element.closest('.video-slot');
      let offset = 200; // The site's standard AOS offset.
      if (slot) {
        firstCard ??= element;
        delay = slot.offsetTop === rowTop ? Math.min(delay + 60, 120) : 0;
        rowTop = slot.offsetTop;
        element.style.setProperty('--row-delay', delay + 'ms');
        // Later rows share a predecessor so their delays never accumulate.
        precedingGroup.set(element, rowTop === firstCard.parentElement.offsetTop ? lastGroup : firstCard);
        offset = videoOffset;
      } else if (element.matches('.works-heading, .works-filter, .video-filters')) {
        precedingGroup.set(element, lastGroup);
        lastGroup = element;
        offset = Math.min(videoOffset, 0.25 * element.offsetHeight * zoom);
      } else if (element === more) {
        offset = 50; // Trigger near the viewport edge, before applying body zoom compensation.
      } else if (zoom === 1) {
        element.removeAttribute('data-aos-offset');
        continue;
      }
      if (zoom !== 1 || deferred) {
        // AOS sums unscaled offsets; account for the site's large-screen body zoom.
        let top = 0;
        for (let node = element; node; node = node.offsetParent) top += node.offsetTop;
        offset += top * (zoom - 1);
        if (deferred) {
          // Save the heading's normal AOS crossing before deferring its once-only fade.
          headingEligibleAt = top + Math.round(offset) - window.innerHeight;
          offset = Number.MAX_SAFE_INTEGER;
        }
      }
      element.dataset.aosOffset = Math.round(offset);
    }
  }
  function refreshEntrances() {
    measureEntrances();
    if (document.body.classList.contains('aos-live')) AOS.refresh();
  }

  function coordinateIntro() {
    const impact = document.querySelector('.results-impact');
    const target = location.hash && document.getElementById(location.hash.slice(1).split('?')[0]);
    if (!impact?.getAnimations || !root.hasAttribute('data-reveal-results') ||
        !document.body.classList.contains('aos-live') || reducedMotion.matches ||
        worksAliases[location.hash] || (target && section.contains(target)) || navigationType === 'back_forward') return;

    const rest = 100;
    const maxWait = 400;
    const releaseFraction = .45;
    const listeners = new AbortController();
    const { signal } = listeners;
    let timeout;
    let impactDeadline = Infinity;
    let headingDeadline = Infinity;

    function release() {
      if (signal.aborted) return;
      listeners.abort();
      clearTimeout(timeout);
      worksIntro = null;
      // AOS checks current offsets again, including after a reversal or resize.
      refreshEntrances();
    }

    // One timer for both deadlines. Finishing Impact never extends the heading's budget.
    function scheduleRelease() {
      clearTimeout(timeout);
      const deadline = Math.min(impactDeadline, headingDeadline);
      if (!Number.isFinite(deadline)) return;
      timeout = setTimeout(() => {
        // A jump back to the page top can skip the navigation frame's section loop.
        if (headingDeadline < impactDeadline && window.scrollY < headingEligibleAt) {
          headingDeadline = Infinity;
          scheduleRelease();
        } else {
          release();
        }
      }, deadline - performance.now());
    }

    function trackImpact() {
      // Only the statements panel matters on a stacked layout. Its opacity
      // transition includes the existing desktop stagger when applicable.
      const fade = impact.getAnimations().find(animation => animation.transitionProperty === 'opacity');
      if (!fade?.finished) return release();
      impactDeadline = performance.now() + fade.effect.getComputedTiming().endTime + rest + 200;
      scheduleRelease();
      fade.finished.then(() => {
        if (signal.aborted) return;
        // Count the pause from completion, even if Works is still below the fold.
        impactDeadline = performance.now() + rest;
        scheduleRelease();
      }, release);
    }

    function checkPosition(top, usableTop, bottom) {
      if (top <= usableTop + releaseFraction * (bottom - usableTop)) return release();
      const eligible = window.scrollY >= headingEligibleAt;
      if (eligible === Number.isFinite(headingDeadline)) return;
      // Start once per continuous period of eligibility, even if Impact never starts.
      headingDeadline = eligible ? performance.now() + maxWait : Infinity;
      scheduleRelease();
    }

    worksIntro = { trackImpact, checkPosition, release };
    section.addEventListener('focusin', release, { signal });
    window.addEventListener('popstate', release, { signal });
    reducedMotion.addEventListener('change', release, { signal });
    if (impact.parentElement.classList.contains('is-revealed')) trackImpact();
  }
  window.addEventListener('resize', measureEntrances, { capture: true });
  window.addEventListener('load', refreshEntrances, { once: true });

  const nearbyObserver = new IntersectionObserver(entries => {
    if (expanded) return;
    for (const entry of entries) {
      // Native lazy loading can fetch these posters while the visitor is still on Home.
      if (entry.target === categoryNav) {
        if (entry.isIntersecting) {
          nearbyObserver.unobserve(categoryNav);
          for (const image of categoryNav.querySelectorAll('img[data-src]')) {
            image.src = image.dataset.src;
            delete image.dataset.src;
          }
        }
        continue;
      }
      const preview = previews.get(entry.target);
      if (entry.isIntersecting && preview.active && !document.hidden) prepare(preview);
    }
  }, { rootMargin: '300px 0px' });

  // For tall portrait cards, measure the fraction of a screenful rather than a whole card.
  function observeViewport() {
    if (expanded) return;
    const { navHeight, slotHeight, visibleHeight } = measureVideoViewport();
    const screenful = visibleHeight / slotHeight;
    const enter = 0.30 * screenful;
    const leave = 0.10 * screenful;
    visibleObserver?.disconnect();
    visibleObserver = new IntersectionObserver(entries => {
      if (expanded) return;
      for (const entry of entries) {
        const preview = previews.get(entry.target);
        if (!preview.active || document.hidden) continue;
        if (entry.intersectionRatio >= enter || (preview.visible && entry.intersectionRatio >= leave)) {
          preview.visible = true;
          start(preview);
        } else if (entry.intersectionRatio < leave) {
          preview.visible = false;
          pause(preview);
        }
      }
    }, { rootMargin: '-' + navHeight + 'px 0px 0px', threshold: [0, leave, enter] });
    for (const preview of previews.values()) {
      if (preview.active) visibleObserver.observe(preview.slot);
    }
  }
  section.classList.add('gallery-live');
  nearbyObserver.observe(categoryNav);
  observeViewport();
  const layoutObserver = new ResizeObserver(() => {
    resizePreviews();
    observeViewport();
  });
  layoutObserver.observe(navigation);
  layoutObserver.observe(grid);

  function updateVideos() {
    for (const preview of previews.values()) {
      const shown = category === 'video' && (videoType === 'all' || videoType === preview.type);
      preview.slot.hidden = !shown;
      const active = shown && !document.hidden;
      if (preview.active === active) continue;
      preview.active = active;
      if (expanded) {
        if (expanded.preview === preview) {
          if (!active) {
            expanded.resume = !preview.video.paused;
            pause(preview, false);
          } else if (expanded.resume) start(preview);
        }
        continue;
      }
      if (active) {
        nearbyObserver.observe(preview.slot);
        visibleObserver.observe(preview.slot);
      } else {
        nearbyObserver.unobserve(preview.slot);
        visibleObserver.unobserve(preview.slot);
        preview.visible = false;
        pause(preview);
      }
    }
  }

  function selectCategory(value) {
    finishImage(false);
    finishPreview(false);
    category = value;
    categories.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.filter === value)));
    gallery.hidden = value !== 'video';
    projects.hidden = value === 'video';
    items.forEach(item => item.classList.toggle('filter-hide', item.dataset.category !== value));
    updateVideos();
    resizePreviews();
    refreshEntrances();
  }
  // Restore the same rows before the browser restores the scroll position for this entry.
  function rememberView() {
    history.replaceState({ ...history.state, worksGallery: { category, videoType, expanded: more.hidden } }, '');
  }
  categories.forEach(button => button.addEventListener('click', () => {
    selectCategory(button.dataset.filter);
    rememberView();
  }));
  filters.forEach(button => button.addEventListener('click', () => {
    finishPreview(false);
    videoType = button.dataset.type;
    filters.forEach(filter => filter.setAttribute('aria-pressed', String(filter === button)));
    updateVideos();
    resizePreviews();
    refreshEntrances();
    rememberView();
  }));

  function setExpanded(expanded) {
    extraItems.forEach(item => {
      item.classList.toggle('hidden', !expanded);
    });
    more.hidden = expanded;
    less.hidden = !expanded;
  }
  function expandProjects(expanded) {
    setExpanded(expanded);
    refreshEntrances();
    (expanded ? less : more).focus({ preventScroll: true });
    rememberView();
  }
  more.addEventListener('click', () => expandProjects(true));
  less.addEventListener('click', () => expandProjects(false));

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && imagePreview?.timer) finishImage();
    updateVideos();
  });
  reducedMotion.addEventListener('change', () => {
    if (imagePreview?.timer) finishImage();
    if (expanded?.timer) finishPreview();
    for (const preview of previews.values()) {
      if (preview.intent !== 'pause') preview.intent = 'auto';
      if (reducedMotion.matches) pause(preview);
      else start(preview);
      refreshControls(preview);
    }
  });

  function linkedCategory() {
    if (worksAliases[location.hash]) return worksAliases[location.hash];
    const [anchor, query] = location.hash.split('?');
    if (anchor !== '#myworks') return;
    const value = new URLSearchParams(query).get('filter');
    return categories.find(button => button.dataset.filter === value)?.dataset.filter;
  }
  function restoreGallery(view) {
    // Let the existing entrance measurements settle the restored selection without travel.
    categoryNav.classList.remove('transitions-ready');
    videoType = filters.find(button => button.dataset.type === view?.videoType)?.dataset.type || 'all';
    filters.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.type === videoType)));
    setExpanded(view?.expanded === true);
    const savedCategory = categories.find(button => button.dataset.filter === view?.category);
    selectCategory(savedCategory?.dataset.filter || linkedCategory() || 'video');
    categoryNav.classList.add('transitions-ready');
  }
  coordinateIntro();
  restoreGallery(restoringView ? history.state?.worksGallery : null);
  if (!history.state?.worksGallery) rememberView();

  function scrollToLinkedCategory(behavior) {
    if (!worksAliases[location.hash] && !location.hash.startsWith('#myworks?')) return;
    if (history.state?.worksFragment === location.hash) return;
    // A return to this history entry should use the browser's saved scroll position.
    history.replaceState({ ...history.state, worksFragment: location.hash }, '');
    section.scrollIntoView({ behavior });
  }
  if (root.dataset.worksEntry === 'reload') {
    window.addEventListener('pageshow', async () => {
      await document.fonts.ready;
      requestAnimationFrame(() => {
        // Commit the unanimated start styles before AOS evaluates the restored viewport.
        section.getBoundingClientRect();
        delete root.dataset.worksEntry;
        refreshEntrances();
      });
    }, { once: true });
  } else if (root.dataset.worksEntry) {
    if (root.dataset.worksEntry === 'anchor') scrollToLinkedCategory('instant');
    const landing = new AbortController();
    function presentLanding() {
      if (landing.signal.aborted) return;
      landing.abort();
      const top = navigation.getBoundingClientRect().bottom;
      const bottom = root.clientHeight;
      for (const element of entrances) {
        const box = element.getBoundingClientRect();
        if (box.height && box.bottom > top && box.top < bottom) {
          element.classList.add('aos-animate');
          entranceStarts.set(element, -Infinity);
        }
      }
      // Set the offscreen cards to their starting styles before enabling transitions.
      root.dataset.worksEntry = 'measured';
      refreshEntrances();
      section.getBoundingClientRect();
      delete root.dataset.worksEntry;
    }
    window.addEventListener('pageshow', () => requestAnimationFrame(presentLanding), { once: true });
    // Release the landing immediately if the visitor starts navigating before load.
    for (const event of ['wheel', 'pointerdown', 'keydown']) {
      window.addEventListener(event, presentLanding, { passive: true, signal: landing.signal });
    }
  }
  // Restore the row layout before the browser applies this entry's native scroll offset.
  window.addEventListener('popstate', event => {
    if (event.state?.worksGallery) restoreGallery(event.state.worksGallery);
  });
  window.addEventListener('hashchange', () => {
    if (!history.state?.worksGallery) {
      const value = linkedCategory();
      if (value) selectCategory(value);
      rememberView();
    }
    scrollToLinkedCategory(reducedMotion.matches ? 'instant' : 'smooth');
  });
})();
