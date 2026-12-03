(() => {
  'use strict';
  const siteRoot = new URL('.', document.currentScript.src);
  if (window.self !== window.top) document.body.classList.add('embedded');
  const menuButton = document.querySelector('.menu-toggle');
  const menu = document.getElementById('mobile-menu');
  const closeMenu = () => {
    if (!menu || !menuButton) return;
    menu.classList.remove('is-open');
    menuButton.setAttribute('aria-expanded', 'false');
    menuButton.setAttribute('aria-label', 'Menu openen');
  };
  menuButton?.addEventListener('click', () => {
    const open = menuButton.getAttribute('aria-expanded') !== 'true';
    menu.classList.toggle('is-open', open);
    menuButton.setAttribute('aria-expanded', String(open));
    menuButton.setAttribute('aria-label', open ? 'Menu sluiten' : 'Menu openen');
  });
  menu?.addEventListener('click', (event) => {
    if (event.target.closest('a')) closeMenu();
  });
  document.addEventListener('click', (event) => {
    if (menu?.classList.contains('is-open') && !menu.contains(event.target) && !menuButton.contains(event.target)) closeMenu();
  });
  window.addEventListener('pageshow', closeMenu);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menu?.classList.contains('is-open')) {
      closeMenu();
      menuButton.focus();
    }
  });
  window.addEventListener('resize', () => { if (window.innerWidth > 960) closeMenu(); });
  const normalise = (value) => value.toLocaleLowerCase('nl').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  document.querySelectorAll('.filter-container').forEach((container) => {
    let category = 'all';
    const items = [...container.querySelectorAll('.filterable')];
    const queryInput = container.querySelector('.filter-search');
    const update = () => {
      const query = normalise(queryInput?.value.trim() || '');
      let count = 0;
      items.forEach((item) => {
        const show = (category === 'all' || item.dataset.category === category) && normalise(item.dataset.search || '').includes(query);
        item.hidden = !show;
        if (show) count++;
      });
      container.querySelector('.results-status').textContent = `${count} ${count === 1 ? 'resultaat' : 'resultaten'}`;
      container.querySelector('.empty-state').hidden = count > 0;
    };
    container.querySelectorAll('[data-filter]').forEach((button) => {
      button.addEventListener('click', () => {
        category = button.dataset.filter;
        container.querySelectorAll('[data-filter]').forEach((chip) => chip.setAttribute('aria-pressed', String(chip === button)));
        update();
      });
    });
    queryInput?.addEventListener('input', update);
  });
  const dialog = document.querySelector('.search-dialog');
  const input = document.getElementById('site-search');
  const results = document.getElementById('search-results');
  let searchIndex;
  let openingButton;
  const status = (message) => {
    results.replaceChildren();
    const p = document.createElement('p');
    p.className = 'search-help';
    p.textContent = message;
    results.append(p);
  };
  const search = () => {
    const query = normalise(input.value.trim());
    if (!searchIndex) return;
    results.replaceChildren();
    let matches;
    if (query) {
      matches = searchIndex.filter((item) => !['/404/', '/voorstel/', '/privacy/', '/toegankelijkheid/'].includes(item.path) && normalise(item.title + ' ' + item.description).includes(query));
      matches.sort((a, b) => Number(normalise(b.title).includes(query)) - Number(normalise(a.title).includes(query)));
    } else {
      matches = ['/standpunten/', '/team/', '/contact/', '/doe-mee/'].map((path) => searchIndex.find((item) => item.path === path)).filter(Boolean);
    }
    const p = document.createElement('p');
    p.className = 'search-help';
    p.textContent = query ? (matches.length ? `${matches.length} ${matches.length === 1 ? 'resultaat' : 'resultaten'} gevonden` : 'Niets gevonden. Probeer bijvoorbeeld “wonen”, “Wouw” of een naam.') : 'Direct naar een veelbezochte pagina';
    results.append(p);
    matches.slice(0, 12).forEach((item) => {
      const a = document.createElement('a');
      a.className = 'search-result';
      a.href = new URL(item.path.slice(1), siteRoot).href;
      const strong = document.createElement('strong');
      strong.textContent = item.title;
      const span = document.createElement('span');
      span.textContent = item.description;
      a.append(strong, span);
      results.append(a);
    });
  };
  document.querySelectorAll('.search-open').forEach((button) => button.addEventListener('click', async () => {
    openingButton = button;
    closeMenu();
    dialog.showModal();
    input.value = '';
    input.focus();
    if (!searchIndex) {
      status('Zoekfunctie laden…');
      try {
        const response = await fetch(new URL('search-index.json', siteRoot));
        if (!response.ok) throw new Error('Search index unavailable');
        searchIndex = await response.json();
      } catch {
        status('Zoeken is op dit moment niet beschikbaar. U kunt de pagina’s bereiken via het menu.');
        return;
      }
    }
    search();
  }));
  input?.addEventListener('input', search);
  input?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') results.querySelector('a')?.click();
  });
  document.querySelector('.search-close')?.addEventListener('click', () => dialog.close());
  dialog?.addEventListener('click', (event) => {
    if (event.target === dialog) {
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
    }
  });
  dialog?.addEventListener('close', () => openingButton?.focus());
  const form = document.getElementById('contact-form');
  if (form) {
    const params = new URLSearchParams(location.search);
    const topic = document.getElementById('onderwerp');
    const name = document.getElementById('naam');
    const message = document.getElementById('bericht');
    const email = document.getElementById('email');
    const place = document.getElementById('plaats');
    const preview = document.getElementById('message-preview');
    const details = document.getElementById('preview-details');
    if ([...topic.options].some((option) => option.value === params.get('onderwerp'))) topic.value = params.get('onderwerp');
    if (params.get('persoon') === 'martijn-verbeek') {
      topic.value = 'anders';
      message.placeholder = 'Uw vraag aan de VLP-fractie, ter attentie van Martijn Verbeek…';
    }
    message.addEventListener('input', () => {
      document.getElementById('char-count').textContent = `${message.value.length} / 3000 tekens`;
      message.setCustomValidity('');
    });
    name.addEventListener('input', () => name.setCustomValidity(''));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (!name.value.trim()) { name.setCustomValidity('Vul uw naam in.'); name.reportValidity(); return; }
      if (!message.value.trim()) { message.setCustomValidity('Vertel kort wat u bezighoudt.'); message.reportValidity(); return; }
      if (!form.reportValidity()) return;
      details.replaceChildren();
      [['Naam', name.value.trim()], ['E-mailadres', email.value.trim()], ['Woonplaats', place.value || 'Niet ingevuld'], ['Onderwerp', topic.selectedOptions[0].textContent], ['Uw bericht', message.value.trim()]].forEach(([label, value]) => {
        const dt = document.createElement('dt'); dt.textContent = label;
        const dd = document.createElement('dd'); dd.textContent = value;
        details.append(dt, dd);
      });
      form.hidden = true;
      preview.hidden = false;
      preview.focus();
      preview.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    });
    document.getElementById('edit-message').addEventListener('click', () => {
      preview.hidden = true;
      details.replaceChildren();
      form.hidden = false;
      message.focus();
    });
  }
  document.getElementById('print-proposal')?.addEventListener('click', () => window.print());
})();
