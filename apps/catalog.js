// Public search metadata only. Link fragments never go into the HTTP request.
const cards = [...document.querySelectorAll('.card')];
const buttons = [...document.querySelectorAll('[data-filter]')];
const categories = new Set(buttons.map(button => button.dataset.filter));
const query = document.getElementById('query');
const bridge = document.getElementById('search-demos');
const clean = value => value.toLocaleLowerCase('ru').replaceAll('ё', 'е').trim();
const key = '#collection?';
let category = 'все';
let timer;

function persist() {
  clearTimeout(timer);
  const params = new URLSearchParams();
  if (query.value) params.set('q', query.value.slice(0, 120));
  if (category !== 'все') params.set('category', category);
  const hash = params.size ? key + params : location.hash.startsWith(key) ? '#collection' : location.hash;
  if (hash !== location.hash) {
    const url = new URL(location.href);
    url.hash = hash;
    try { history.replaceState(history.state, '', url.href); } catch { /* Filters stay usable. */ }
  }
}
function render() {
  const tokens = clean(query.value).split(/\s+/).filter(Boolean);
  let count = 0;
  for (const card of cards) {
    const haystack = clean(card.dataset.search);
    const matches = (category === 'все' || card.dataset.category === category) && tokens.every(term => haystack.includes(term));
    card.hidden = !matches;
    if (matches) count++;
  }
  for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.filter === category));
  document.getElementById('empty').hidden = count !== 0;
  document.getElementById('status').textContent = 'Приложений найдено: ' + count;
  if (bridge) {
    const q = query.value.trim();
    bridge.href = '../' + (q ? '#catalog?' + new URLSearchParams({ q }) : '#catalog');
  }
}
function restore() {
  clearTimeout(timer);
  const params = new URLSearchParams(location.hash.startsWith(key) ? location.hash.slice(key.length) : '');
  query.value = (params.get('q') || '').slice(0, 120);
  const savedCategory = params.get('category');
  category = categories.has(savedCategory) ? savedCategory : 'все';
  render();
}
for (const button of buttons) {
  button.addEventListener('click', () => {
    category = button.dataset.filter;
    render();
    persist();
  });
}
query.addEventListener('input', () => {
  render();
  clearTimeout(timer);
  timer = setTimeout(persist, 160);
});
document.getElementById('reset').addEventListener('click', () => {
  category = 'все';
  query.value = '';
  render();
  persist();
  query.focus();
});
document.addEventListener('keydown', event => {
  if (event.isComposing) return;
  if (event.key === 'Escape' && document.activeElement === query) {
    event.preventDefault();
    query.value = '';
    render();
    persist();
  } else if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
    if (event.target instanceof HTMLElement && (event.target.matches('input,textarea,select,button') || event.target.isContentEditable)) return;
    event.preventDefault();
    query.focus();
  }
});
document.addEventListener('click', event => { if (event.target.closest?.('a[href]')) persist(); }, true);
addEventListener('popstate', restore);
addEventListener('hashchange', restore);
addEventListener('pageshow', () => requestAnimationFrame(restore));
document.getElementById('controls').hidden = false;
restore();
