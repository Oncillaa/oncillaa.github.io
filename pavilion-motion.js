'use strict';

(() => {
  const root = document.documentElement;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const toggle = document.getElementById('rainToggle');
  const state = document.getElementById('rainState');
  let raining = !motion.matches;

  function setRain(enabled) {
    raining = enabled;
    root.dataset.rain = raining ? 'on' : 'off';
    toggle.setAttribute('aria-pressed', String(raining));
    state.textContent = raining ? 'идёт' : 'выключен';
  }

  toggle.addEventListener('click', () => setRain(!raining));
  motion.addEventListener('change', () => setRain(!motion.matches));
  setRain(raining);
  toggle.hidden = false;

  const list = document.getElementById('projects');
  const switcher = document.querySelector('.view-switch');
  if (!list || !switcher) return;

  const buttons = [...switcher.querySelectorAll('button')];
  const setView = view => {
    list.dataset.view = view;
    buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.view === view)));
  };
  for (const button of buttons) {
    button.addEventListener('click', () => setView(button.dataset.view));
  }
  switcher.hidden = false;
})();
