// Public search metadata only; queries and selection never leave the browser.
const cards = [...document.querySelectorAll('.card')];
const buttons = [...document.querySelectorAll('[data-filter]')];
const query = document.getElementById('query');
const clean = value => value.toLocaleLowerCase('ru').replaceAll('ё', 'е').trim();
let category = 'все';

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
}

for (const button of buttons) {
  button.addEventListener('click', () => { category = button.dataset.filter; render(); });
}
query.addEventListener('input', render);
document.getElementById('reset').addEventListener('click', () => {
  category = 'все'; query.value = ''; render(); query.focus();
});
document.addEventListener('keydown', event => {
  if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && !['INPUT','TEXTAREA'].includes(event.target?.tagName)) {
    event.preventDefault(); query.focus();
  } else if (event.key === 'Escape' && document.activeElement === query) {
    query.value = ''; render();
  }
});
document.getElementById('controls').hidden = false;
render();
