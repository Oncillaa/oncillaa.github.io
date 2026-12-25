let lang = navigator.language.startsWith('ru')?'ru':'en';
try{const saved=localStorage.getItem('assetinspector.lang');if(['ru','en'].includes(saved))lang=saved;}catch{}
const texts=[...document.querySelectorAll('[data-ru]')].map(e=>[e,e.textContent,e.dataset.ru]);
const arias=[...document.querySelectorAll('[data-aria-ru]')].map(e=>[e,e.getAttribute('aria-label'),e.dataset.ariaRu]);
const placeholders=[...document.querySelectorAll('[data-placeholder-ru]')].map(e=>[e,e.placeholder,e.dataset.placeholderRu]);
export function t(en,ru){return lang==='ru'?ru:en;}
export function locale(){return lang;}
export function localize(){
  document.documentElement.lang=lang;
  for(const [el,en,ru] of texts)el.textContent=t(en,ru);
  for(const [el,en,ru] of arias)el.setAttribute('aria-label',t(en,ru));
  for(const [el,en,ru] of placeholders)el.placeholder=t(en,ru);
  const b=document.getElementById('lang');b.textContent=t('RU','EN');b.lang=t('ru','en');b.setAttribute('aria-label',t('Switch to Russian','Переключить на английский'));
}
export function switchLanguage(){lang=t('ru','en');try{localStorage.setItem('assetinspector.lang',lang);}catch{}localize();}
const translated={
 'Choose a static PNG, JPEG or WebP image.':'Выбери обычный PNG, JPEG или WebP.',
 'File is larger than 12 MiB.':'Файл больше 12 МиБ.',
 'Image needs ≤ 8,388,608 pixels.':'Максимум 8 388 608 пикселей.',
 'Decoded image dimensions do not match the header.':'Размеры изображения не совпадают с заголовком.',
 'Animated images are not supported.':'Анимированные изображения не поддерживаются.',
 'Animated PNG is not supported. Use a static sheet.':'APNG не поддерживается. Нужен статичный PNG.',
 'Select between 1 and 48 assets.':'Выбери от 1 до 48 изображений.',
 'The browser could not decode this image.':'Браузер не смог открыть изображение.',
 'PNG export failed.':'Не удалось сохранить PNG.',
 'Image width must be a whole number from 1 to 4096.':'Ширина изображения: от 1 до 4 096 px.',
 'Image height must be a whole number from 1 to 4096.':'Высота изображения: от 1 до 4 096 px.',
};
export function errorText(error,target=lang){
  const tr=(en,ru)=>target==="ru"?ru:en;
  const msg=String(error?.message??error);
  if(translated[msg])return tr(msg,translated[msg]);
  if(/JPEG|WebP|PNG/.test(msg))return tr('Image container is malformed or unsupported.','Контейнер изображения повреждён или не поддерживается.');
  return tr('Analysis failed. Try another image.','Не удалось проанализировать. Попробуй другое изображение.');
}
