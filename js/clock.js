// Година доби й пора року: один стан на калькулятор і прогулянку, кілька однакових панелей керування.
// Поки ніхто нічого не чіпав, світло лишається таким, як поставлене в сценарії (k = 0).

import { sunAt, lampsAt } from './winter.js';

const mix = (a, b, t) => a + (b - a) * t;
const NOON = [{}, {}, {}, {}].map(() => ({ sun: [1, 1, 1], zen: [0, 0, 0], hor: [0, 0, 0], glow: [0, 0, 0], amb: [1, 1, 1], gnd: [0, 0, 0], fog: 0, exp: 1, cloud: 0, tight: 1, az: 0, el: 0 }));
export const FROM = 5, TO = 23;

export function makeClock({ wake, reduced, onNight }) {
  const c = { h: 9, k: 0, tk: 0, win: 0, twin: 0, base: 1.62, baseN: 0, play: false, views: [], shown: '' };
  const show = () => {
    const m = Math.round(c.h * 12) * 5, t = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`, key = [t, c.play, c.twin].join(); if (key === c.shown) return; c.shown = key;
    for (const v of c.views) {
      v.range.value = c.h; v.range.style.setProperty('--v', `${(c.h - FROM) / (TO - FROM) * 100}%`); v.range.setAttribute('aria-valuetext', t); v.time.textContent = t;
      v.play.setAttribute('aria-pressed', c.play); v.play.setAttribute('aria-label', c.play ? 'Зупинити' : 'Прокрутити день'); for (const b of v.season) b.setAttribute('aria-pressed', +b.dataset.season === c.twin);
    }
  };
  c.night = () => (c.k > 0 ? mix(c.baseN, lampsAt(sunAt(NOON, c.h, c.win).e), c.k) : c.baseN);
  /** Поставити настрій зі сценарію: з нього починається калькулятор або прогулянка. */
  c.preset = (day, night, win, h) => { c.base = day; c.baseN = night; c.win = c.twin = win; c.k = c.tk = 0; c.h = h; c.play = false; show(); };
  c.set = (h) => { c.h = h; c.tk = 1; c.play = false; if (reduced) c.k = 1; show(); wake(); if (c.night() > .3) onNight(); };
  c.season = (w) => { c.twin = w; c.tk = 1; if (reduced) { c.win = w; c.k = 1; } show(); wake(); };
  c.run = (on) => { c.play = on; c.tk = 1; if (on) { onNight(); if (c.h > 19.5 || c.h < 5) c.h = 5; } show(); wake(); };
  /** Крок часу. Повертає, чи щось ще міняється. */
  c.step = (dt) => {
    const e = 1 - Math.exp(-dt * 4), w = 1 - Math.exp(-dt * 1.15); c.k = Math.abs(c.tk - c.k) < .002 ? c.tk : mix(c.k, c.tk, e); c.win = Math.abs(c.twin - c.win) < .004 ? c.twin : mix(c.win, c.twin, w);
    if (c.play) { const end = c.twin ? 19 : 21.4; c.h += dt * 1.45; if (c.h >= end) { c.h = end; c.play = false; } }
    show(); return c.play || c.k !== c.tk || c.win !== c.twin;
  };
  /** Панель керування в готовий елемент. */
  c.mount = (el) => {
    el.innerHTML = `<button type="button" class="clock__play" aria-pressed="false" aria-label="Прокрутити день"><svg viewBox="0 0 20 20" aria-hidden="true"><path class="p" d="M6 3.5v13l10.5-6.5z"/><path class="s" d="M5 4h3.6v12H5zM11.4 4H15v12h-3.6z"/></svg></button><output class="clock__time">09:00</output><input type="range" min="${FROM}" max="${TO}" step="any" value="9" aria-label="Година доби"><div class="clock__season" role="group" aria-label="Пора року"><button type="button" data-season="0" aria-pressed="true">Літо</button><button type="button" data-season="1" aria-pressed="false">Зима</button></div>`;
    const v = { range: el.querySelector('input'), time: el.querySelector('output'), play: el.querySelector('.clock__play'), season: [...el.querySelectorAll('[data-season]')] }; c.views.push(v); c.shown = '';
    v.range.addEventListener('input', () => c.set(+v.range.value)); v.play.addEventListener('click', () => c.run(!c.play)); for (const b of v.season) b.addEventListener('click', () => c.season(+b.dataset.season));
    v.range.addEventListener('keydown', (e) => { const d = { ArrowLeft: -.25, ArrowDown: -.25, ArrowRight: .25, ArrowUp: .25, PageUp: 1, PageDown: -1 }[e.key]; if (d) { e.preventDefault(); c.set(Math.min(TO, Math.max(FROM, c.h + d))); } });
    for (const n of ['pointerdown', 'pointermove', 'wheel', 'dblclick', 'touchstart', 'keydown']) el.addEventListener(n, (e) => { if (e.key !== 'Escape') e.stopPropagation(); }, { passive: true }); show();
  };
  return c;
}
