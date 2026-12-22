// Майстерня меблів: сітки, затінення в кутках, плями тіней на підлозі й аркуш картинок.
// Працює в окремому потоці, тож сторінка в цей час гортається вільно.
// Якщо браузер окремих потоків не дає, той самий код виконується на сторінці (див. props.js).

import { Mesh } from './mesh.js';
import { MODELS } from './models.js';
import { MODELS2 } from './models2.js';
import { drawArt } from './art.js';
import { HOLES } from './surfaces.js';

const ALL = { ...MODELS, ...MODELS2 };

/** Одне замовлення: модель в одній густоті або аркуш картинок. move: що віддати без копіювання. */
export function forge(j) {
  const o = { id: j.id }; o.move = [];
  if (j.art) {
    const c = drawArt(j.art), px = c.getContext('2d').getImageData(0, 0, j.art, j.art).data; c.width = c.height = 1;
    o.art = new Uint8Array(px.buffer); o.size = j.art; o.move.push(px.buffer); return o;
  }
  if (!ALL[j.m]) { o.none = j.m; return o; }
  const m = new Mesh(j.q); ALL[j.m](m, j.args); m.bake({ res: j.l ? 40 : 64, floor: j.wall ? 0 : 1 });
  if (j.tile) { o.g = m.ground(j.tile, j.pad); o.move.push(o.g.px.buffer); }
  const d = m.pack(); Object.assign(o, { lo: d.lo, hi: d.hi, v: d.v, i: d.i, n: d.n, k: d.k, holes: m.mat.a.subarray(0, m.nv).some((v) => HOLES.has(v)) }); o.move.push(d.v, d.i.buffer); return o;
}

if (typeof document === 'undefined') {
  self.onmessage = (e) => { let o; try { o = forge(e.data); } catch (x) { o = { id: e.data.id, fail: String(x) }; } const { move = [] } = o; delete o.move; postMessage(o, move); };
} else self.__forge = forge;
