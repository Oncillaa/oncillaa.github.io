let lang=navigator.language.startsWith('ru')?'ru':'en';
try{const saved=localStorage.getItem('frameproof.lang');if(['ru','en'].includes(saved))lang=saved;}catch{}
const texts=[...document.querySelectorAll('[data-ru]')].map(e=>[e,e.textContent,e.dataset.ru]);
const arias=[...document.querySelectorAll('[data-aria-ru]')].map(e=>[e,e.getAttribute('aria-label'),e.dataset.ariaRu]);
const titles=[...document.querySelectorAll('[data-title-ru]')].map(e=>[e,e.title,e.dataset.titleRu]);
export function t(en,ru){return lang==='ru'?ru:en;}
export function localize(){
  document.documentElement.lang=lang;
  for(const [el,en,ru] of texts)el.textContent=t(en,ru);
  for(const [el,en,ru] of arias)el.setAttribute('aria-label',t(en,ru));
  for(const [el,en,ru] of titles)el.title=t(en,ru);
  $('lang').textContent=t('RU','EN');$('lang').lang=t('ru','en');$('lang').setAttribute('aria-label',t('Switch to Russian','Переключить на английский'));
}
const $=id=>document.getElementById(id);
export function toggleLanguage(){lang=t('ru','en');try{localStorage.setItem('frameproof.lang',lang);}catch{}localize();}
const errors={
  'Image dimensions must be 1–4096 px.':'Ширина и высота: от 1 до 4096 px.',
  'Image needs ≤ 4,194,304 pixels.':'Максимум 4 194 304 пикселя.',
  'Choose a static PNG, JPEG or WebP.':'Выбери статичный PNG, JPEG или WebP.',
  'Image file exceeds 12 MiB.':'Файл больше 12 МиБ.',
  'Animated images are not supported.':'Анимированные изображения не поддерживаются.',
  'Image dimensions do not match its header.':'Размеры изображения не совпадают с заголовком.',
  'Cover needs whole pixel coordinates inside the image.':'Координаты маски должны быть целыми и находиться внутри изображения.',
  'Drag a visible area.':'Протяни инструмент, чтобы выделить область.',
  'Drag a visible arrow.':'Протяни стрелку.',
  'Stroke must be 1–32 px.':'Толщина от 1 до 32 px.',
  'Font size must be 10–80 px.':'Размер текста от 10 до 80 px.',
  'Enter label text first.':'Сначала напиши текст подписи.',
  'The browser could not decode this image.':'Браузер не смог открыть изображение.',
  'PNG export failed.':'Не удалось сохранить PNG.',
  'Image checksum failed.':'Контрольная сумма изображения неверна.',
  'Image container is truncated.':'Файл изображения записан не до конца.',
  'Mark limit reached (256).':'Лимит разметки: 256 элементов.',
};
export function errorText(error){
  const msg=String(error?.message??error);
  if(errors[msg])return t(msg,errors[msg]);
  if(/JPEG|WebP|PNG/.test(msg))return t('Image container is malformed or unsupported.','Контейнер изображения повреждён или не поддерживается.');
  return t('The operation failed.','Не удалось выполнить действие.');
}
