// Чий це сайт. Назва й колір беруться з адреси (?firma=UA+HOME&kolir=2f6b4f) або з поля внизу сторінки
// і з'являються скрізь: у шапці, на вивісці на майданчику, у підвалі.

const HEX = /^#?([0-9a-f]{6})$/i;
const lum = (h) => { const [r, g, b] = [0, 2, 4].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2); return r * .2126 + g * .7152 + b * .0722; };
export const clean = (s) => String(s || '').replace(/[<>"\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 26);
export const OWN = 'ОСНОВА', AMBER = 'ffb65c';
export const COLORS = [[AMBER, 'Бурштин'], ['e2553d', 'Цегла'], ['3f8f5f', 'Ліс'], ['3c78c8', 'Небо'], ['c9a24a', 'Латунь'], ['e9e4da', 'Льон']];

export function readBrand() {
  const q = new URLSearchParams(location.search), c = HEX.exec(q.get('kolir') || ''); return { name: clean(q.get('firma')) || OWN, color: c ? c[1].toLowerCase() : AMBER };
}
/** Чим писати по кольору компанії: темним чи білим. */
export const inkOn = (hex) => (lum(hex) > .22 ? '#15181b' : '#ffffff');
export function paintBrand({ name, color }) {
  const r = document.documentElement.style, own = name === OWN, mixW = (k) => '#' + [0, 2, 4].map((i) => { const v = parseInt(color.slice(i, i + 2), 16); return Math.round(v + (255 - v) * k).toString(16).padStart(2, '0'); }).join('');
  if (color === AMBER) for (const p of ['--light', '--light-2', '--on']) r.removeProperty(p); else { r.setProperty('--light', '#' + color); r.setProperty('--light-2', mixW(.22)); r.setProperty('--on', inkOn(color)); }
  for (const e of document.querySelectorAll('[data-brand]')) e.textContent = name;
  for (const e of document.querySelectorAll('[data-for]')) { e.hidden = own; e.querySelector('b').textContent = name; }
  document.title = own ? 'ОСНОВА: будуємо дім за 28 тижнів' : `${name}: приклад сайту з 3D-будинком`;
}
export const linkFor = ({ name, color }) => { const u = new URL(location.href); u.hash = ''; u.search = ''; if (name !== OWN) u.searchParams.set('firma', name); if (color !== AMBER) u.searchParams.set('kolir', color); return u.href; };

/** Малюнок для вивісок: зверху довга на побутівку, знизу щит біля ділянки. */
export function signArt({ name, color }, home) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const g = c.getContext('2d', { willReadFrequently: true }), F = "'Finlandica Seven', 'Finlandica', 'Segoe UI', sans-serif", accent = '#' + color, on = inkOn(color);
  const mark = (x, y, s, col) => { g.save(); g.translate(x, y); g.scale(s / 24, s / 24); g.fillStyle = col; g.fill(new Path2D('M3 21V11l9-8 9 8v10h-6.4v-6.6H9.4V21z')); g.restore(); };
  const fit = (t, max, size, w = 700) => { let s = size; do { g.font = `${w} ${s}px ${F}`; if (g.measureText(t).width <= max) break; s -= 4; } while (s > 26); return s; };
  g.textBaseline = 'middle'; g.fillStyle = accent; g.fillRect(0, 0, 1024, 256);
  let s = fit(name, 740, 150), w = g.measureText(name).width, x = (1024 - w - s * 1.1) / 2; mark(x - s * .06, 128 - s * .58, s * 1.06, on); g.fillStyle = on; g.fillText(name, x + s * 1.14, 136);
  g.fillStyle = '#f4f3ef'; g.fillRect(0, 256, 1024, 768); g.fillStyle = accent; g.fillRect(0, 256, 1024, 250); s = fit(name, 800, 132); mark(56, 381 - s * .56, s, on); g.fillStyle = on; g.fillText(name, 56 + s * 1.12, 389);
  g.fillStyle = '#15181b'; g.font = `700 118px ${F}`; g.fillText('Тут будується дім', 56, 612, 912); g.font = `500 74px ${F}`; g.fillStyle = '#555c63'; g.fillText(`${home.area} м², ${home.floors > 1 ? 'два поверхи' : 'один поверх'}`, 56, 730); g.fillText(`Від кілочків до ключів: ${home.weeks}`, 56, 826, 912);
  g.fillStyle = '#c6cccd'; g.fillRect(56, 896, 912, 3); g.fillStyle = '#555c63'; g.font = `500 52px ${F}`; g.fillText('Приклад сайту, не справжній об\'єкт', 56, 954, 912); g.fillStyle = '#15181b'; g.fillRect(0, 1006, 1024, 18); return c;
}
