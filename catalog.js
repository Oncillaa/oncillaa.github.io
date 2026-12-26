(() => {
  'use strict';
  const cards = [...document.querySelectorAll('.card')];
  const controls = [...document.querySelectorAll('[data-filter]')];
  const search = document.querySelector('#search');
  const output = document.querySelector('#result-count');
  const empty = document.querySelector('#empty');
  const bridge = document.querySelector('#search-workshop');
  const types = new Set(controls.map(button => button.dataset.filter));
  const normalize = value => String(value).trim().toLocaleLowerCase('ru').replace(/ё/g, 'е');
  let type = 'all';
  let timer;

  // Fragments survive navigation and sharing without sending searches to the web server.
  const key = '#catalog?';
  function persist() {
    clearTimeout(timer);
    const params = new URLSearchParams();
    if (search.value) params.set('q', search.value.slice(0, 120));
    if (type !== 'all') params.set('type', type);
    const hash = params.size ? key + params : location.hash.startsWith(key) ? '#catalog' : location.hash;
    if (hash !== location.hash) {
      const url = new URL(location.href);
      url.hash = hash;
      try { history.replaceState(history.state, '', url.href); } catch { /* Filters still work locally. */ }
    }
  }
  function update() {
    const terms = normalize(search.value).split(/\s+/).filter(Boolean);
    let visible = 0;
    for (const card of cards) {
      const haystack = normalize(`${card.textContent} ${card.dataset.keywords || ''}`);
      const show = (type === 'all' || card.dataset.type === type) && terms.every(term => haystack.includes(term));
      card.hidden = !show;
      if (show) visible++;
    }
    for (const button of controls) {
      const active = button.dataset.filter === type;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    }
    output.textContent = `Показано ${visible} из ${cards.length}`;
    empty.hidden = visible !== 0;
    if (bridge) {
      const q = search.value.trim();
      bridge.href = './apps/' + (q ? '#collection?' + new URLSearchParams({ q }) : '#collection');
    }
  }
  function restore() {
    clearTimeout(timer);
    const params = new URLSearchParams(location.hash.startsWith(key) ? location.hash.slice(key.length) : '');
    search.value = (params.get('q') || '').slice(0, 120);
    const savedType = params.get('type');
    type = types.has(savedType) ? savedType : 'all';
    update();
  }
  function change() {
    update();
    clearTimeout(timer);
    timer = setTimeout(persist, 160);
  }
  controls.forEach(button => button.addEventListener('click', () => {
    type = button.dataset.filter;
    update();
    persist();
  }));
  search.addEventListener('input', change);
  search.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.isComposing) {
      event.preventDefault();
      search.value = '';
      update();
      persist();
    }
  });
  document.querySelector('#reset').addEventListener('click', () => {
    type = 'all';
    search.value = '';
    update();
    persist();
    search.focus();
  });
  document.addEventListener('keydown', event => {
    if (event.key !== '/' || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    if (event.target instanceof HTMLElement && (event.target.matches('input,textarea,select,button') || event.target.isContentEditable)) return;
    event.preventDefault();
    search.focus();
  });
  // Flush a pending keystroke before following a real link; don't add one history entry per key.
  document.addEventListener('click', event => { if (event.target.closest?.('a[href]')) persist(); }, true);
  addEventListener('popstate', restore);
  addEventListener('hashchange', restore);
  addEventListener('pageshow', () => requestAnimationFrame(restore));
  document.getElementById('controls').hidden = false;
  restore();
})();
