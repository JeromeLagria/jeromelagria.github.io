(() => {
  const section = document.getElementById('contact-me');
  const form = section.querySelector('form');
  const status = document.getElementById('contactStatus');
  const button = form.querySelector('[type="submit"]');
  const buttonLabel = button.querySelector('span');

  if (window.IntersectionObserver && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-revealed');
        observer.unobserve(entry.target);
      }
    }, { threshold: 0.05 });

    section.classList.add('contact-live');
    // Observe stationary wrappers once the browser has restored its scroll position.
    function observeContact() {
      section.querySelectorAll('[data-contact-reveal]').forEach(slot => observer.observe(slot));
    }
    if (restoringView || location.hash) {
      window.addEventListener('pageshow', async () => {
        await document.fonts.ready;
        requestAnimationFrame(observeContact);
      }, { once: true });
    } else {
      observeContact();
    }
  }

  if (navigator.clipboard?.writeText) {
    const emailRow = section.querySelector('.contact-email-method');
    const link = emailRow.querySelector('a');
    const address = link.pathname;
    const feedback = emailRow.querySelector('.contact-copy-status');
    const copyButton = document.createElement('button');
    copyButton.type = 'button';
    copyButton.className = 'contact-copy-button';
    copyButton.title = 'Copy email address';
    copyButton.setAttribute('aria-label', `Email Me, copy ${address} to clipboard`);
    const icon = document.createElement('span');
    const copyIcon = 'contact-copy-icon fa-regular fa-copy';
    icon.className = copyIcon;
    icon.setAttribute('aria-hidden', 'true');
    copyButton.append(...link.childNodes, icon);
    link.replaceWith(copyButton);

    let resetTimer;
    let copying = false;
    function resetFeedback() {
      icon.className = copyIcon;
      feedback.textContent = '';
    }

    copyButton.addEventListener('click', async () => {
      if (copying) return;
      copying = true;
      try {
        await navigator.clipboard.writeText(address);
        clearTimeout(resetTimer);
        icon.className = 'contact-copy-icon fa-solid fa-check';
        feedback.textContent = 'Copied!';
        resetTimer = setTimeout(resetFeedback, 2000);
      } catch {
        clearTimeout(resetTimer);
        resetFeedback();
        window.location.assign(link.href);
      } finally {
        copying = false;
      }
    });
  }

  if (!window.fetch) return;
  const cooldownMs = 5 * 60 * 1000;
  const storageKey = 'contactLastSubmit';
  let lastSuccess = 0;
  let cooldownTimer;
  let sending = false;

  function setStatus(state, message) {
    status.dataset.state = state;
    status.textContent = message;
  }

  function remainingCooldown() {
    // Keep the page-local timestamp usable when browser storage is unavailable.
    let last = lastSuccess;
    try {
      last = Math.max(last, Number(localStorage.getItem(storageKey)) || 0);
    } catch { /* Storage can be disabled in this browsing context. */ }
    const elapsed = Date.now() - last;
    return elapsed >= 0 ? Math.max(0, cooldownMs - elapsed) : 0;
  }

  function showCooldown() {
    clearTimeout(cooldownTimer);
    const remaining = remainingCooldown();
    if (!remaining) {
      if (status.dataset.state === 'cooldown') setStatus('', '');
      return false;
    }
    const minutes = Math.ceil(remaining / 60000);
    setStatus('cooldown', `You recently sent a message. Please try again in about ${minutes} minute${minutes === 1 ? '' : 's'}.`);
    cooldownTimer = setTimeout(showCooldown, remaining - (minutes - 1) * 60000);
    return true;
  }

  showCooldown();
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (sending || showCooldown()) return;

    sending = true;
    button.disabled = true;
    buttonLabel.textContent = 'Sending...';
    setStatus('', '');
    form.setAttribute('aria-busy', 'true');

    try {
      const endpoint = new URL(form.action);
      endpoint.pathname = '/ajax' + endpoint.pathname;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
        signal: window.AbortSignal?.timeout?.(45000)
      });
      if (!response.ok) throw new Error('FormSubmit HTTP error');
      const result = await response.json();
      if (result?.success !== true && result?.success !== 'true') {
        throw new Error('FormSubmit did not confirm success');
      }

      lastSuccess = Date.now();
      try {
        localStorage.setItem(storageKey, String(lastSuccess));
      } catch { /* The in-memory cooldown still applies to this page. */ }
      form.reset();
      setStatus('success', 'Message sent successfully! Thank you for reaching out.');
    } catch {
      setStatus('error', 'Unable to send your message. Please try again or contact me directly by email.');
    } finally {
      form.removeAttribute('aria-busy');
      buttonLabel.textContent = 'Send Message';
      button.disabled = false;
      sending = false;
    }
  });
})();
