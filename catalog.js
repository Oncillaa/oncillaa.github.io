(() => {
  'use strict';
  const cards = Array.from(document.querySelectorAll('.card'));
  const controls = Array.from(document.querySelectorAll('[data-filter]'));
  const search = document.querySelector('#search');
  const output = document.querySelector('#result-count');
  const empty = document.querySelector('#empty');
  const reset = document.querySelector('#reset');
  const validFilters = new Set(controls.map(button => button.dataset.filter));
  let type = 'all';
  const normalize = value => String(value).trim().toLocaleLowerCase('ru').replace(/ё/g, 'е');
  function update() {
    const terms = normalize(search.value).split(/\s+/).filter(Boolean);
    let visible = 0;
    for (const card of cards) {
      const haystack = normalize(`${card.textContent} ${card.dataset.keywords || ''}`);
      const show = (type === 'all' || card.dataset.type === type) && terms.every(term => haystack.includes(term));
      card.hidden = !show;
      if (show) visible += 1;
    }
    controls.forEach(button => {
      const active = button.dataset.filter === type;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    output.textContent = `Показано ${visible} из ${cards.length}`;
    empty.hidden = visible !== 0;
  }
  controls.forEach(button => button.addEventListener('click', () => {
    if (!validFilters.has(button.dataset.filter)) return;
    type = button.dataset.filter;
    update();
  }));
  search.addEventListener('input', update);
  search.addEventListener('keydown', event => {
    if (event.key === 'Escape' && search.value) {
      search.value = '';
      update();
    }
  });
  reset.addEventListener('click', () => {
    type = 'all'; search.value = ''; update(); search.focus();
  });
  document.addEventListener('keydown', event => {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    if (event.target instanceof HTMLElement && (event.target.matches('input,textarea,select,button, [contenteditable]') || event.target.isContentEditable)) return;
    event.preventDefault(); search.focus();
  });
  update();
})();
