(() => {
  'use strict';
  const siteRoot = new URL('.', document.currentScript.src);
  const assetUrl = (path) => new URL(path.replace(/^\//, ''), siteRoot).href;
  const reader = document.getElementById('program-reader');
  if (!reader) return;
  const host = document.getElementById('book-host');
  const stage = document.getElementById('book-stage');
  const previous = document.getElementById('book-previous');
  const next = document.getElementById('book-next');
  const select = document.getElementById('book-page');
  const status = document.getElementById('book-status');
  const hint = document.getElementById('book-loading');
  const toc = document.getElementById('book-contents');
  const tocButton = document.getElementById('book-toc-toggle');
  const fullscreenButton = document.getElementById('book-fullscreen');
  const zoomDialog = document.getElementById('book-zoom');
  const zoomImage = document.getElementById('zoom-image');
  const zoomTitle = document.getElementById('zoom-title');
  const zoomOut = document.getElementById('zoom-out');
  const zoomIn = document.getElementById('zoom-in');
  const zoomPercent = document.getElementById('zoom-percent');
  const zoomPrevious = document.getElementById('zoom-previous');
  const zoomNext = document.getElementById('zoom-next');
  const zoomButtons = [document.getElementById('book-zoom-left'), document.getElementById('book-zoom-right')];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let book;
  let manifest;
  let ready = false;
  let busy = false;
  let current = 0;
  let zoomPage = 1;
  let zoom = 1;
  let lastZoomButton;
  const pageFromUrl = () => {
    const raw = new URLSearchParams(location.search).get('pagina') || '1';
    const page = /^\d+$/.test(raw) ? Number(raw) : 1;
    return Math.max(0, Math.min(manifest.count - 1, page - 1));
  };
  const pagesVisible = () => {
    if (!book || book.getOrientation() === 'portrait' || current === 0 || current === manifest.count - 1) return [current + 1];
    return [current + 1, Math.min(current + 2, manifest.count)];
  };
  const sync = () => {
    if (!ready || !book || !manifest) return;
    current = book.getCurrentPageIndex();
    const visible = pagesVisible();
    const portrait = book.getOrientation() === 'portrait';
    previous.disabled = !ready || current === 0;
    next.disabled = !ready || current >= manifest.count - (portrait ? 1 : 2);
    // With a separate cover the back cover is reachable as the final single page.
    if (!portrait && current === manifest.count - 2) next.disabled = false;
    select.disabled = !ready;
    select.value = String(visible[0]);
    status.textContent = `Pagina ${visible.join('–')} van ${manifest.count}`;
    stage.setAttribute('aria-label', `Partijprogramma, pagina ${visible.join(' en ')}. Blader met de toetsen links en rechts of sleep een paginahoek.`);
    zoomButtons.forEach((button, index) => {
      button.hidden = !visible[index];
      button.disabled = !ready;
      if (visible[index]) button.textContent = `Vergroot pagina ${visible[index]}`;
    });
    toc.querySelectorAll('[data-book-page]').forEach((a) => {
      if (visible.includes(Number(a.dataset.bookPage))) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    const url = new URL(location.href);
    if (current === 0) url.searchParams.delete('pagina');
    else url.searchParams.set('pagina', String(current + 1));
    history.replaceState(null, '', url.pathname + url.search + url.hash);
    document.getElementById('book-progress').value = visible[visible.length - 1];
  };
  const turn = (direction) => {
    if (!ready || busy) return;
    if (direction < 0 && current === 0) return;
    if (direction > 0 && current >= manifest.count - 1) return;
    if (reducedMotion.matches) {
      try { direction > 0 ? book.turnToNextPage() : book.turnToPrevPage(); } catch { /* End of book. */ }
      sync();
    } else direction > 0 ? book.flipNext('bottom') : book.flipPrev('bottom');
  };
  const goTo = (number) => {
    if (!ready || busy) return;
    const index = Math.max(0, Math.min(manifest.count - 1, number - 1));
    try { book.turnToPage(index); sync(); } catch { status.textContent = 'Deze pagina kon niet worden geopend. Probeer het opnieuw of open de PDF.'; }
  };
  const resizeBook = () => {
    if (!ready) return;
    requestAnimationFrame(() => { book.getUI().update(); book.update(); sync(); });
  };
  previous.addEventListener('click', () => turn(-1));
  next.addEventListener('click', () => turn(1));
  select.addEventListener('change', () => goTo(Number(select.value)));
  stage.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault(); turn(event.key === 'ArrowRight' ? 1 : -1);
    }
  });
  tocButton.addEventListener('click', () => {
    const open = toc.hidden;
    toc.hidden = !open;
    tocButton.setAttribute('aria-expanded', String(open));
    reader.classList.toggle('has-contents', open);
    resizeBook();
  });
  toc.querySelectorAll('[data-book-page]').forEach((link) => link.addEventListener('click', (event) => {
    if (!ready) return;
    event.preventDefault(); goTo(Number(link.dataset.bookPage));
    if (window.matchMedia('(max-width: 760px)').matches) {
      toc.hidden = true; tocButton.setAttribute('aria-expanded', 'false'); reader.classList.remove('has-contents'); resizeBook();
    }
    stage.focus({ preventScroll: true });
  }));
  const syncFullscreen = () => {
    const expanded = !!document.fullscreenElement || reader.classList.contains('reader-expanded');
    fullscreenButton.textContent = expanded ? 'Sluit volledig scherm' : 'Volledig scherm';
    fullscreenButton.setAttribute('aria-pressed', String(expanded));
    resizeBook();
  };
  fullscreenButton.addEventListener('click', async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (reader.classList.contains('reader-expanded')) {
      reader.classList.remove('reader-expanded'); document.body.classList.remove('reading-fullscreen');
    } else {
      try {
        if (!reader.requestFullscreen) throw new Error('Fullscreen unavailable');
        await reader.requestFullscreen();
      } catch {
        reader.classList.add('reader-expanded'); document.body.classList.add('reading-fullscreen');
      }
    }
    syncFullscreen();
  });
  document.addEventListener('fullscreenchange', syncFullscreen);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && reader.classList.contains('reader-expanded') && !zoomDialog.open) {
      reader.classList.remove('reader-expanded'); document.body.classList.remove('reading-fullscreen'); syncFullscreen(); fullscreenButton.focus();
    }
  });
  const updateZoom = () => {
    zoomImage.src = manifest.pages[zoomPage - 1].src;
    zoomImage.alt = `Originele pagina ${zoomPage} uit het VLP-programma 2026–2030`;
    zoomImage.style.width = `${zoom * 100}%`;
    zoomTitle.textContent = `Pagina ${zoomPage} van ${manifest.count}`;
    zoomDialog.setAttribute('aria-label', `Partijprogramma: pagina ${zoomPage} vergroot`);
    zoomPercent.textContent = `${Math.round(zoom * 100)}%`;
    zoomIn.disabled = zoom >= 3; zoomOut.disabled = zoom <= 1;
    zoomPrevious.disabled = zoomPage <= 1; zoomNext.disabled = zoomPage >= manifest.count;
    document.getElementById('zoom-pdf').href = `${manifest.pdf}#page=${zoomPage}`;
  };
  zoomButtons.forEach((button, index) => button.addEventListener('click', () => {
    zoomPage = pagesVisible()[index]; zoom = 1; lastZoomButton = button;
    updateZoom(); zoomDialog.showModal(); document.getElementById('zoom-scroll').scrollTo(0, 0);
  }));
  zoomOut.addEventListener('click', () => { zoom = Math.max(1, zoom - .5); updateZoom(); });
  zoomIn.addEventListener('click', () => { zoom = Math.min(3, zoom + .5); updateZoom(); });
  const changeZoomPage = (direction) => {
    zoomPage = Math.max(1, Math.min(manifest.count, zoomPage + direction)); zoom = 1; updateZoom();
    document.getElementById('zoom-scroll').scrollTo(0, 0);
  };
  zoomPrevious.addEventListener('click', () => changeZoomPage(-1));
  zoomNext.addEventListener('click', () => changeZoomPage(1));
  document.getElementById('zoom-close').addEventListener('click', () => zoomDialog.close());
  zoomDialog.addEventListener('close', () => lastZoomButton?.focus());
  zoomDialog.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault(); changeZoomPage(event.key === 'ArrowRight' ? 1 : -1);
    }
  });
  window.addEventListener('popstate', () => { if (ready) goTo(pageFromUrl() + 1); });
  const initialise = async () => {
    try {
      const response = await fetch(assetUrl('assets/programma/pages.json'));
      if (!response.ok) throw new Error('Document unavailable');
      manifest = await response.json();
      manifest.pdf = assetUrl(manifest.pdf);
      manifest.pages.forEach((page) => { page.src = assetUrl(page.src); });
      if (!window.St?.PageFlip) throw new Error('Reader unavailable');
      book = new St.PageFlip(host, { width: 420, height: 594, size: 'stretch', minWidth: 280, maxWidth: 520, minHeight: 150, maxHeight: 735, startPage: pageFromUrl(), autoSize: true, usePortrait: true, showCover: true, drawShadow: true, maxShadowOpacity: .3, flippingTime: 800, mobileScrollSupport: true, showPageCorners: !reducedMotion.matches, useMouseEvents: !reducedMotion.matches });
      book.on('flip', sync);
      book.on('changeOrientation', sync);
      book.on('changeState', (event) => { busy = event.data === 'flipping' || event.data === 'user_fold'; });
      book.on('init', () => {
        ready = true; hint.hidden = true; reader.classList.add('reader-ready'); sync();
        if (new URLSearchParams(location.search).has('pagina')) stage.scrollIntoView({ block: 'center', behavior: 'instant' });
      });
      book.loadFromImages(manifest.pages.map((page) => page.src));
      reducedMotion.addEventListener('change', () => {
        // Turning through buttons always honours the current reduced-motion preference.
        book.getSettings().showPageCorners = !reducedMotion.matches;
        book.getSettings().useMouseEvents = !reducedMotion.matches;
      });
    } catch {
      hint.textContent = 'De bladerweergave kon niet laden. U kunt het volledige programma hierboven als PDF openen of downloaden.';
      hint.classList.add('reader-error');
    }
  };
  initialise();
})();
