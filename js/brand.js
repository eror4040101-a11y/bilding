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
export function paintBrand({ name, color, logo }) {
  const r = document.documentElement.style, own = name === OWN, mixW = (k) => '#' + [0, 2, 4].map((i) => { const v = parseInt(color.slice(i, i + 2), 16); return Math.round(v + (255 - v) * k).toString(16).padStart(2, '0'); }).join('');
  if (color === AMBER) for (const p of ['--light', '--light-2', '--on']) r.removeProperty(p); else { r.setProperty('--light', '#' + color); r.setProperty('--light-2', mixW(.22)); r.setProperty('--on', inkOn(color)); }
  for (const e of document.querySelectorAll('[data-brand]')) e.textContent = name;
  for (const e of document.querySelectorAll('.logo')) { e.querySelector('canvas')?.remove(); e.classList.toggle('has-pic', !!logo); e.classList.toggle('is-wide', !!logo && logo.ar > 1.9); if (logo) { const c = document.createElement('canvas'), h = 96; c.height = h; c.width = Math.round(Math.min(5, logo.ar) * h); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(logo.cv, 0, 0, c.width, c.height); c.style.background = logo.plate; e.prepend(c); } }
  for (const e of document.querySelectorAll('[data-for]')) { e.hidden = own; e.querySelector('b').textContent = name; }
  document.title = own ? 'ОСНОВА: будуємо дім за 28 тижнів' : `${name}: приклад сайту з 3D-будинком`;
}
export const linkFor = ({ name, color }) => { const u = new URL(location.href); u.hash = ''; u.search = ''; if (name !== OWN) u.searchParams.set('firma', name); if (color !== AMBER) u.searchParams.set('kolir', color); return u.href; };

/** Логотип із файла: обрізаємо порожні краї й дістаємо головний колір. Файл нікуди не надсилаємо. */
export async function readLogo(file) {
  if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type) || file.size > 8e6) throw new Error('file'); const url = URL.createObjectURL(file), i = new Image(); i.src = url; try { await i.decode(); } finally { URL.revokeObjectURL(url); }
  const w0 = i.naturalWidth || 512, h0 = i.naturalHeight || 512, k = Math.min(1, 640 / Math.max(w0, h0)) * (file.type === 'image/svg+xml' ? Math.max(1, 640 / Math.max(w0, h0)) : 1), w = Math.max(1, Math.round(w0 * k)), h = Math.max(1, Math.round(h0 * k)), c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data, bg = [d[0], d[1], d[2], d[3]], empty = (p) => d[p + 3] < 24 || (bg[3] > 200 && Math.abs(d[p] - bg[0]) + Math.abs(d[p + 1] - bg[1]) + Math.abs(d[p + 2] - bg[2]) < 36);
  let x0 = w, x1 = -1, y0 = h, y1 = -1; const bins = {}; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = (y * w + x) * 4; if (empty(p)) continue; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); const [r, q, b] = [d[p], d[p + 1], d[p + 2]], hi = Math.max(r, q, b), sat = hi ? (hi - Math.min(r, q, b)) / hi : 0; if (sat < .28 || hi < 60) continue; const key = [r, q, b].map((v) => v >> 5).join(), e = (bins[key] ||= [0, 0, 0, 0]), m = sat * sat; e[0] += r * m; e[1] += q * m; e[2] += b * m; e[3] += m; }
  if (x1 < 0) throw new Error('empty'); const solid = bg[3] > 200, o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1; o.getContext('2d').drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
  const top = Object.values(bins).sort((a, b) => b[3] - a[3])[0], color = top && top[3] > w * h * .002 ? top.slice(0, 3).map((v) => Math.round(v / top[3]).toString(16).padStart(2, '0')).join('') : ''; return { cv: o, ar: o.width / o.height, plate: solid ? `rgb(${bg[0]},${bg[1]},${bg[2]})` : '#ffffff', color };
}
/** Широкий логотип зазвичай уже містить назву: поруч її не повторюємо. */
export const wide = (brand) => !!brand.logo && brand.logo.ar > 1.9;
/** Знак компанії: логотип на світлій плашці або наш дім. y: середина. Повертає ширину. */
export function drawMark(g, brand, x, y, s, col, max = 9e9) {
  const L = brand.logo; if (!L) { g.save(); g.translate(x, y - s * .52); g.scale(s / 24, s / 24); g.fillStyle = col; g.fill(new Path2D('M3 21V11l9-8 9 8v10h-6.4v-6.6H9.4V21z')); g.restore(); return s; }
  let h = s, w = (h * .8) * L.ar + h * .2; if (w > max) { h *= max / w; w = max; } g.fillStyle = L.plate; g.beginPath(); g.roundRect ? g.roundRect(x, y - h / 2, w, h, h * .12) : g.rect(x, y - h / 2, w, h); g.fill(); g.imageSmoothingQuality = 'high'; g.drawImage(L.cv, x + h * .1, y - h * .4, w - h * .2, h * .8); return w;
}

/** Малюнок для вивісок: зверху довга на побутівку, знизу щит біля ділянки. */
export function signArt(brand, home) {
  const { name, color } = brand;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const g = c.getContext('2d', { willReadFrequently: true }), F = "'Finlandica Seven', 'Finlandica', 'Segoe UI', sans-serif", accent = '#' + color, on = inkOn(color);
  const solo = wide(brand);
  const fit = (t, max, size, w = 700) => { let s = size; do { g.font = `${w} ${s}px ${F}`; if (g.measureText(t).width <= max) break; s -= 4; } while (s > 26); return s; };
  g.textBaseline = 'middle'; g.fillStyle = accent; g.fillRect(0, 0, 1024, 256);
  let s = fit(name, 740, 150), w = g.measureText(name).width;
  if (solo) { const lw = Math.min(900, 200 * .8 * brand.logo.ar + 40); drawMark(g, brand, (1024 - lw) / 2, 128, 200, on, 900); }
  else { const lh = brand.logo ? 176 : s * 1.06, lw = brand.logo ? lh * .8 * brand.logo.ar + lh * .2 : s, gap = s * .2; if (brand.logo) { s = fit(name, 860 - lw, 150); w = g.measureText(name).width; } const x = (1024 - w - lw - gap) / 2; drawMark(g, brand, x, 128, lh, on); g.font = `700 ${s}px ${F}`; g.fillStyle = on; g.fillText(name, x + lw + gap, 136); }
  g.fillStyle = '#f4f3ef'; g.fillRect(0, 256, 1024, 768); g.fillStyle = accent; g.fillRect(0, 256, 1024, 250); if (solo) drawMark(g, brand, 56, 381, 196, on, 912); else { const lh = brand.logo ? 170 : 0, lw = brand.logo ? lh * .8 * brand.logo.ar + lh * .2 : 0; s = fit(name, 800 - lw * .8, 132); const mw = drawMark(g, brand, 56, 381, brand.logo ? lh : s, on); g.fillStyle = on; g.font = `700 ${s}px ${F}`; g.fillText(name, 56 + mw + s * .16, 389); }
  g.fillStyle = '#15181b'; g.font = `700 118px ${F}`; g.fillText('Тут будується дім', 56, 612, 912); g.font = `500 74px ${F}`; g.fillStyle = '#555c63'; g.fillText(`${home.area} м², ${home.floors > 1 ? 'два поверхи' : 'один поверх'}`, 56, 730); g.fillText(`Від кілочків до ключів: ${home.weeks}`, 56, 826, 912);
  g.fillStyle = '#c6cccd'; g.fillRect(56, 896, 912, 3); g.fillStyle = '#555c63'; g.font = `500 52px ${F}`; g.fillText('Приклад сайту, не справжній об\'єкт', 56, 954, 912); g.fillStyle = '#15181b'; g.fillRect(0, 1006, 1024, 18); return c;
}
