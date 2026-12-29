// Кошторис на аркуші А4: фото саме того дому, що в калькуляторі, обсяги, етапи й платежі.
// Аркуш малюємо самі, а PDF збираємо без бібліотек: одна сторінка з одним зображенням.
import { inkOn, OWN, drawMark, wide } from './brand.js';

const W = 1654, H = 2339, M = 116, F = "'Finlandica Seven', 'Finlandica', 'Segoe UI', sans-serif", INK = '#15181b', MUTE = '#555c63', LINE = '#c6cccd';

export function drawPaper({ brand, shot, title, sub, facts, stages, volumes, notes, link }) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { alpha: false }), color = '#' + brand.color;
  const text = (t, x, y, size, { w = 400, col = INK, right = false, max } = {}) => { g.font = `${w} ${size}px ${F}`; g.fillStyle = col; g.textAlign = right ? 'right' : 'left'; g.fillText(t, x, y, max); return g.measureText(t).width; };
  const wrap = (t, x, y, size, max, step, o) => { g.font = `${o?.w || 400} ${size}px ${F}`; let row = ''; for (const word of t.split(' ')) { if (row && g.measureText(row + ' ' + word).width > max) { text(row, x, y, size, o); y += step; row = word; } else row = row ? row + ' ' + word : word; } text(row, x, y, size, o); return y + step; };
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H); g.textBaseline = 'alphabetic';
  // фото
  const PH = 800; if (shot) { const k = Math.max(W / shot.width, PH / shot.height), sw = W / k, sh = PH / k; g.imageSmoothingQuality = 'high'; g.drawImage(shot, (shot.width - sw) / 2, (shot.height - sh) / 2, sw, sh, 0, 0, W, PH); } else { g.fillStyle = INK; g.fillRect(0, 0, W, PH); }
  const top = g.createLinearGradient(0, 0, 0, 260); top.addColorStop(0, 'rgba(8,12,18,.72)'); top.addColorStop(1, 'rgba(8,12,18,0)'); g.fillStyle = top; g.fillRect(0, 0, W, 260);
  const mw = drawMark(g, brand, brand.logo ? M : M - 6, brand.logo ? 104 : 97, brand.logo ? 96 : 60, color, 620); if (!wide(brand)) text(brand.name, M + mw + (brand.logo ? 24 : 12), brand.logo ? 121 : 114, 50, { w: 700, col: '#fff', max: 760 });
  text('Попередній кошторис', W - M, 94, 32, { w: 600, col: '#fff', right: true }); text(new Date().toLocaleDateString('uk-UA', { day: 'numeric', month: 'long', year: 'numeric' }), W - M, 134, 30, { col: 'rgba(255,255,255,.86)', right: true });
  // заголовок і три головні числа
  text(title, M, PH + 112, 84, { w: 700, max: W - 2 * M }); text(sub, M, PH + 168, 34, { col: MUTE, max: W - 2 * M });
  const cw = [600, 380, 442]; let x = M; facts.forEach(([v, n], i) => { text(v, x, PH + 288, i ? 58 : 72, { w: 700, max: cw[i] - 24 }); text(n, x, PH + 332, 28, { col: MUTE }); x += cw[i]; });
  // етапи
  let y = PH + 430; text('Етапи й платежі', M, y, 40, { w: 700 }); y += 24; const total = stages.reduce((s, r) => s + r.v, 0), bx = M + 560, bw = 520; let at = 0;
  for (const r of stages) {
    g.fillStyle = LINE; g.fillRect(M, y, W - 2 * M, 2); text(r.name, M, y + 41, 32, { w: 600 }); text(r.when, M + 270, y + 41, 29, { col: MUTE }); text(r.sum, W - M, y + 41, 32, { w: 600, right: true });
    g.fillStyle = '#eceeed'; g.fillRect(bx, y + 20, bw, 22); g.fillStyle = color === '#e9e4da' ? INK : color; g.fillRect(bx + bw * at / total, y + 20, Math.max(6, bw * r.v / total), 22); at += r.v; y += 60;
  }
  g.fillStyle = INK; g.fillRect(M, y, W - 2 * M, 3);
  // обсяги: у дві колонки
  y += 78; text('Що закладено', M, y, 40, { w: 700 }); y += 24; const half = (W - 2 * M - 80) / 2, rows = Math.ceil(volumes.length / 2);
  volumes.forEach(([n, v], i) => { const cx = M + (i < rows ? 0 : half + 80), cy = y + (i % rows) * 54; g.fillStyle = LINE; g.fillRect(cx, cy, half, 2); text(n, cx, cy + 38, 30, { col: MUTE }); text(v, cx + half, cy + 38, 30, { w: 600, right: true, max: half * .66 }); });
  // примітки
  let ny = H - 178; for (const n of notes) ny = wrap(n, M, ny, 26, W - 2 * M, 34, { col: MUTE });
  g.fillStyle = color; g.fillRect(0, H - 64, W, 64); const on = inkOn(brand.color); text(link, M, H - 22, 27, { w: 600, col: on, max: 1000 }); text(brand.name === OWN ? 'Приклад сайту забудовника' : `Приклад сайту для ${brand.name}`, W - M, H - 22, 27, { col: on, right: true, max: 440 });
  return c;
}

/** Одна сторінка А4 з готовим зображенням аркуша. */
export async function makePdf(canvas, title) {
  const jpg = new Uint8Array(await (await new Promise((r) => canvas.toBlob(r, 'image/jpeg', .9))).arrayBuffer()), enc = new TextEncoder(), parts = [], at = []; let size = 0;
  const put = (d) => { const b = typeof d === 'string' ? enc.encode(d) : d; parts.push(b); size += b.length; }, obj = (n, d, s) => { at[n] = size; put(`${n} 0 obj\n${d}\n`); if (s) { put('stream\n'); put(s); put('\nendstream\n'); } put('endobj\n'); };
  const hex = 'FEFF' + [...title].map((ch) => ch.charCodeAt(0).toString(16).padStart(4, '0')).join('').toUpperCase(), draw = enc.encode('q 595.28 0 0 841.89 0 0 cm /P Do Q');
  put('%PDF-1.4\n'); put(new Uint8Array([37, 226, 227, 207, 211, 10]));
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>'); obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /P 5 0 R >> >> /Contents 4 0 R >>');
  obj(4, `<< /Length ${draw.length} >>`, draw);
  obj(5, `<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>`, jpg);
  obj(6, `<< /Title <${hex}> >>`);
  const x = size; put(`xref\n0 7\n0000000000 65535 f \n${at.slice(1).map((v) => String(v).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n${x}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}
