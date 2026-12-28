// The map sheet: the stage that is chosen, surveyed from the ground the game has really built. Contours, woods, water and the
// road are read from the world itself, so no two stages have the same sheet and none is a decoration.
// Dragging along the road, or along the height profile under it, sends the menu's camera there: a look at the road before driving it.
// Produced by Jack Orville Rose Jr
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const INK = '#16242e', PAPER = '#fbfcf8', CONTOUR = '#b98153', WOOD = '#d3e5c2', WATER = '#2b7cb3', ROAD = '#d3222a', MINOR = '#ffd541';
// a road is drawn by what it is made of, as on any road map
export const SURFACE = { tarmac: ROAD, gravel: '#ef8a1d', snow: WATER, ice: WATER };
const roadColor = (w) => SURFACE[w.loc.surface] || SURFACE.gravel;

function frame(world, W, H, pad) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = world.startIdx; i <= world.finishIdx; i += 2) { const x = -world.X[i], z = -world.Z[i]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const k = Math.min((W - pad[1] - pad[3]) / Math.max(80, x1 - x0), (H - pad[0] - pad[2]) / Math.max(80, z1 - z0)), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, ox = (pad[3] + W - pad[1]) / 2, oy = (pad[0] + H - pad[2]) / 2;
  return { k, to: (x, z) => [ox + (-x - cx) * k, oy + (-z - cz) * k], from: (a, b) => [-((a - ox) / k + cx), -((b - oy) / k + cz)] };
}

// the ground: woods, water and contour lines
function ground(g, world, F, W, H, dpr) {
  const T = world.T, inside = (x, z) => x > T.x0 && x < T.x1 && z > T.z0 && z < T.z1; // past the edge of the course the land goes on as the far hills do
  const step = 5, nx = Math.ceil(W / step) + 1, ny = Math.ceil(H / step) + 1, h = new Float32Array(nx * ny); let lo = 1e9, hi = -1e9;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const [x, z] = F.from(i * step, j * step), v = inside(x, z) ? world.height(x, z) : world.low(x, z); h[j * nx + i] = v; if (v < lo) lo = v; if (v > hi) hi = v; }
  // woods: where the trees of the course stand close together
  const c = 9, wx = Math.ceil(W / c), wy = Math.ceil(H / c), n = new Uint16Array(wx * wy);
  for (const a of (world.treeHash || new Map()).values()) for (let k = 0; k < a.length; k += 3) { const [p, q] = F.to(a[k], a[k + 1]), i = Math.floor(p / c), j = Math.floor(q / c); if (i >= 0 && j >= 0 && i < wx && j < wy) n[j * wx + i]++; }
  const lush = world.loc.trees && world.loc.trees.density > 0.25 && world.loc.surface !== 'snow', S = new Float32Array(wx * wy);
  for (let j = 0; j < wy; j++) for (let i = 0; i < wx; i++) { let s = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) s += n[clamp(j + b, 0, wy - 1) * wx + clamp(i + a, 0, wx - 1)]; const [x, z] = F.from((i + 0.5) * c, (j + 0.5) * c); S[j * wx + i] = lush && !inside(x, z) ? 9 : Math.min(9, s); }
  wash(g, W, H, WOOD, (x, y) => at(S, wx, wy, x / c - 0.5, y / c - 0.5) - (lush ? 1.2 : 4));
  if (world.wl > -1e8) wash(g, W, H, '#bcdcee', (x, y) => (world.wl - at(h, nx, ny, x / step, y / step)) * 2);
  const span = hi - lo, gap = [2, 5, 10, 20, 25, 50, 100, 200].find(v => span / v <= 15) || 400, seg = (v) => {
    g.beginPath();
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = h[j * nx + i] - v, b = h[j * nx + i + 1] - v, d = h[(j + 1) * nx + i] - v, e = h[(j + 1) * nx + i + 1] - v, m = (a > 0) | (b > 0) << 1 | (e > 0) << 2 | (d > 0) << 3; if (m === 0 || m === 15) continue;
      const x = i * step, y = j * step, P = [[x + step * a / (a - b), y], [x + step, y + step * b / (b - e)], [x + step * d / (d - e), y + step], [x, y + step * a / (a - d)]];
      const L = { 1: [3, 0], 2: [0, 1], 3: [3, 1], 4: [1, 2], 5: [3, 0, 1, 2], 6: [0, 2], 7: [3, 2], 8: [2, 3], 9: [0, 2], 10: [0, 1, 2, 3], 11: [1, 2], 12: [1, 3], 13: [0, 1], 14: [3, 0] }[m];
      for (let k = 0; k < L.length; k += 2) { g.moveTo(P[L[k]][0], P[L[k]][1]); g.lineTo(P[L[k + 1]][0], P[L[k + 1]][1]); }
    }
    g.stroke();
  };
  g.strokeStyle = CONTOUR; g.lineCap = 'round';
  for (let v = Math.ceil(lo / gap) * gap; v < hi; v += gap) { const main = Math.round(v / gap) % 5 === 0; g.lineWidth = main ? 1.3 : 0.6; g.globalAlpha = main ? 0.95 : 0.7; seg(v); }
  g.globalAlpha = 1; return { gap, lo, hi };
}

// a value between the points of a grid
function at(A, w, h, x, y) { x = clamp(x, 0, w - 1.001); y = clamp(y, 0, h - 1.001); const i = x | 0, j = y | 0, u = x - i, v = y - j, k = j * w + i, r = w > 1 ? 1 : 0, d = h > 1 ? w : 0; return (A[k] * (1 - u) + A[k + r] * u) * (1 - v) + (A[k + d] * (1 - u) + A[k + d + r] * u) * v; }
// fills the sheet with one flat colour wherever f is above nought
function wash(g, W, H, color, f) {
  const cv = document.createElement('canvas'), w = cv.width = Math.ceil(W / 1.5), h = cv.height = Math.ceil(H / 1.5), q = cv.getContext('2d'), im = q.createImageData(w, h), v = parseInt(color.slice(1), 16), D = im.data;
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k += 4) { D[k] = v >> 16; D[k + 1] = v >> 8 & 255; D[k + 2] = v & 255; D[k + 3] = clamp(f(i * 1.5, j * 1.5) * 2 + 0.5, 0, 1) * 255; }
  q.putImageData(im, 0, 0); g.drawImage(cv, 0, 0, w * 1.5, h * 1.5); cv.width = 0;
}

function road(g, world, F, w) {
  const line = () => { g.beginPath(); for (let i = world.startIdx; i <= world.finishIdx; i += 2) { const [a, b] = F.to(world.X[i], world.Z[i]); i === world.startIdx ? g.moveTo(a, b) : g.lineTo(a, b); } };
  g.lineJoin = 'round'; g.lineCap = 'butt'; line(); g.strokeStyle = PAPER; g.lineWidth = w + 5; g.stroke(); g.strokeStyle = INK; g.lineWidth = w + 2; g.stroke(); g.strokeStyle = roadColor(world); g.lineWidth = w; g.stroke();
}

const unit = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--u')) || 1; // very large screens draw everything bigger
const fit = (cv) => { const k = unit(), W = cv.clientWidth / k, H = cv.clientHeight / k, d = Math.min(2.5, Math.max(1, devicePixelRatio || 1) * k); if (!W || !H) return null; cv.width = Math.round(W * d); cv.height = Math.round(H * d); const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H); return { g, W, H }; };

export function facts(world) {
  const a = world.startIdx, b = world.finishIdx; let up = 0, top = -1e9, low = 1e9, last = world.Y[a];
  for (let i = a; i <= b; i++) { const y = world.Y[i]; top = Math.max(top, y); low = Math.min(low, y); if (Math.abs(y - last) > 1) { if (y > last) up += y - last; last = y; } }
  const N = world.notes.filter(n => n.dir !== 'C'); return { km: (world.finishS - world.startS) / 1000, up: Math.round(up), corners: N.length, tight: N.filter(n => n.sev <= 2).length, crests: world.notes.length - N.length, top, low };
}

export function makeSheet(E) { // E: { map, over, prof, read, go(i or -1), world(), on() }
  let F = null, P = null, at = -1, held = false, drawn = '';
  const S = {
    get at() { return at; },
    // drawn once for a stage (and again when the panel changes size); the marker lives on a sheet of its own above it
    draw(force) {
      const w = E.world(); if (!w || !w.T || !w.notes) return; const key = [w.seed, w.loc.id, w.n, E.map.clientWidth, E.map.clientHeight].join(); if (!force && key === drawn) { S.mark(); return; } const c = fit(E.map); if (!c) return; drawn = key; at = -1;
      const { g, W, H } = c; g.fillStyle = PAPER; g.fillRect(0, 0, W, H); F = frame(w, W, H, [58, 26, 24, 26]); ground(g, w, F, W, H); road(g, w, F, 4.5);
      const u = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 / unit(); g.font = `700 ${11.5 * u}px "Barlow Condensed", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      const a = w.startIdx, b = w.finishIdx, every = [1, 2, 5, 10].find(k => (w.finishS - w.startS) / 1000 / k <= 9);
      for (let km = every; km * 1000 < w.finishS - w.startS - 200; km += every) { const i = Math.round((w.startS + km * 1000) / 2), [x, y] = F.to(w.X[i], w.Z[i]), r = 7.5 * u; g.fillStyle = PAPER; g.strokeStyle = INK; g.lineWidth = 1.2; g.beginPath(); g.rect(x - r, y - r, r * 2, r * 2); g.fill(); g.stroke(); g.fillStyle = INK; g.fillText(km, x, y + 0.5); }
      // start is a triangle and the finish two rings, as on a map for finding your way on foot
      const [sx, sy] = F.to(w.X[a], w.Z[a]), t = w.HD[a], [fx, fy] = F.to(w.X[b], w.Z[b]), r = 11 * u, dir = Math.atan2(-Math.cos(t), -Math.sin(t)); g.lineJoin = 'miter';
      for (const [col, lw] of [[PAPER, 6], [ROAD, 2.6]]) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); for (let k = 0; k < 3; k++) { const q = dir + k * Math.PI * 2 / 3; g.lineTo(sx + Math.cos(q) * r, sy + Math.sin(q) * r); } g.closePath(); g.stroke(); g.beginPath(); g.arc(fx, fy, r * 0.95, 0, 7); g.stroke(); g.beginPath(); g.arc(fx, fy, r * 0.52, 0, 7); g.stroke(); }
      S.profile(); S.mark();
    },
    profile() {
      const w = E.world(), c = fit(E.prof); if (!c) return; const { g, W, H } = c, a = w.startIdx, b = w.finishIdx, f = facts(w), top = 20, base = H - 2, y = v => base - 4 - (v - f.low) / Math.max(12, f.top - f.low) * (base - 8 - top); P = { x: s => (s - w.startS) / (w.finishS - w.startS) * W, W };
      g.beginPath(); g.moveTo(0, base); for (let i = a; i <= b; i += 2) g.lineTo(P.x(w.S[i]), y(w.Y[i])); g.lineTo(W, base); g.closePath(); g.fillStyle = '#ead9c6'; g.fill();
      g.beginPath(); for (let i = a; i <= b; i += 2) g.lineTo(P.x(w.S[i]), y(w.Y[i])); g.strokeStyle = CONTOUR; g.lineWidth = 1.6; g.stroke();
      // every pace note, standing as tall as it is tight; the ones to brake for are red
      for (const n of w.notes) { const x = P.x(n.s), t = n.dir === 'C' ? 3 : 4 + (6 - Math.min(6, n.sev)) * 2; g.fillStyle = n.dir !== 'C' && n.sev <= 2 ? ROAD : n.dir === 'C' ? CONTOUR : INK; g.fillRect(x, 0, n.dir !== 'C' && n.sev <= 2 ? 2.4 : 1.4, t); }
    },
    mark() {
      const c = fit(E.over), w = E.world(); if (!c || !F) return; const { g, W, H } = c; if (at < 0) { E.read(null); return; }
      const [x, y] = F.to(w.X[at], w.Z[at]); g.fillStyle = MINOR; g.strokeStyle = INK; g.lineWidth = 2.5; g.beginPath(); const h = w.HD[at], d = Math.atan2(-Math.cos(h), -Math.sin(h)); g.moveTo(x + Math.cos(d) * 15, y + Math.sin(d) * 15); g.lineTo(x + Math.cos(d + 2.4) * 13, y + Math.sin(d + 2.4) * 13); g.lineTo(x + Math.cos(d + Math.PI) * 5, y + Math.sin(d + Math.PI) * 5); g.lineTo(x + Math.cos(d - 2.4) * 13, y + Math.sin(d - 2.4) * 13); g.closePath(); g.fill(); g.stroke();
      E.prof.parentNode.style.setProperty('--at', P.x(w.S[at]) / P.W * 100 + '%');
      const s = w.S[at], nt = w.notes.find(n => n.end > s && n.s < s + 60); E.read({ km: (s - w.startS) / 1000, note: nt ? nt.text : 'straight on' });
    },
    set(i) { const w = E.world(); at = i < 0 ? -1 : clamp(Math.round(i), w.startIdx, w.finishIdx - 1); E.prof.parentNode.classList.toggle('at', at >= 0); S.mark(); E.go(at); },
    move(d) { const w = E.world(); if (!w || !w.T) return; S.set(at < 0 ? (d > 0 ? w.startIdx + 10 : w.finishIdx - 10) : at + d * 25); },
    reset() { if (at >= 0) S.set(-1); }, stale() { drawn = ''; at = -1; E.prof.parentNode.classList.remove('at'); E.go(-1); },
  };
  const nearest = (e) => { const w = E.world(), r = E.over.getBoundingClientRect(), k = unit(), p = (e.clientX - r.left) / k, q = (e.clientY - r.top) / k; let b = 1e9, bi = -1; for (let i = w.startIdx; i < w.finishIdx; i += 2) { const [x, y] = F.to(w.X[i], w.Z[i]), d = (x - p) ** 2 + (y - q) ** 2; if (d < b) { b = d; bi = i; } } return bi; };
  const along = (e) => { const w = E.world(), r = E.prof.getBoundingClientRect(); return w.startIdx + clamp((e.clientX - r.left) / r.width, 0, 1) * (w.finishIdx - w.startIdx); };
  for (const [el, pick] of [[E.over, nearest], [E.prof, along]]) {
    el.addEventListener('pointerdown', e => { if (!F || !E.on()) return; held = true; try { el.setPointerCapture(e.pointerId); } catch (x) { /* gone */ } S.set(pick(e)); e.preventDefault(); });
    el.addEventListener('pointermove', e => { if (held && F && E.on()) S.set(pick(e)); }); for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, () => { held = false; });
  }
  return S;
}

// the cover of the folded map: the same ground, larger, without the lettering
export function drawCover(cv, world) { const c = fit(cv); if (!c || !world.T) return; const { g, W, H } = c; g.fillStyle = PAPER; g.fillRect(0, 0, W, H); const F = frame(world, W, H, [H * 0.1, W * 0.1, H * 0.12, W * 0.1]); ground(g, world, F, W, H); road(g, world, F, 6); }

// ---------- what each choice looks like ----------
const box = (s, vb = '0 0 44 26') => `<svg class="pv" viewBox="${vb}" aria-hidden="true">${s}</svg>`, I = `fill="none" stroke="currentColor" stroke-width="2"`;
export function timePic(t, k) {
  if (!t) return box(`<rect width="44" height="26" fill="#a9cbe4"/><path d="M0 20L12 12L22 19L31 10L44 20V26H0Z" fill="${WOOD}" stroke="${INK}" stroke-width="1.4"/>`);
  const night = t.el < -4, low = t.el < 14, s = (k + ' ' + t.label).toLowerCase(), wet = /rain|storm|drizzle|wet|shower/.test(s), snow = /snow|blizzard|winter|frost/.test(s), fog = /fog|mist|haze/.test(s), sky = night ? '#101a2c' : wet || fog ? '#8fa0ac' : low ? t.fog : '#8fc1e6', land = snow ? '#f4f8fb' : /autumn|fall/.test(s) ? '#d38a3a' : night ? '#22333a' : /spring/.test(s) ? '#a7d67f' : '#86ad68', sy = night ? 7 : 20 - Math.min(14, Math.max(2, t.el * 0.26));
  let o = `<rect width="44" height="26" fill="${sky}"/><circle cx="33" cy="${sy}" r="${night ? 3 : 4.2}" fill="${night ? '#e8eefc' : wet || fog ? '#c9d2d8' : t.sun}"/><path d="M0 20Q10 13 20 18T44 17V26H0Z" fill="${land}"/>`;
  if (wet) o += '<path d="M6 3l-2 6M14 6l-2 6M22 2l-2 6M29 8l-2 6M38 4l-2 6" stroke="#dcecf6" stroke-width="1.6"/>'; if (snow) o += '<path d="M6 4h2v2h-2zM15 9h2v2h-2zM23 4h2v2h-2zM29 11h2v2h-2zM38 6h2v2h-2z" fill="#fff"/>'; if (fog) o += '<path d="M0 11h30M10 15h34" stroke="#e7ecef" stroke-width="2.4"/>'; if (/storm|thunder/.test(s)) o += '<path d="M20 0l-4 9h5l-4 9" fill="none" stroke="#fff3b0" stroke-width="2"/>'; return box(o);
}
const bars = n => box([0, 1, 2, 3].map(i => `<rect x="${4 + i * 10}" y="${19 - i * 5}" width="7" height="${5 + i * 5}" ${i < n ? 'fill="currentColor"' : `fill="none" stroke="currentColor" stroke-width="1.4" opacity=".5"`}/>`).join(''));
export const PICS = {
  level: v => bars({ off: 0, rookie: 1, club: 2, pro: 3, elite: 4 }[v] ?? 2),
  mode: v => v === '2d' ? box(`<path d="M6 21H38V9H27L23 5H15L13 9H6Z" ${I}/>`) : box(`<path d="M6 10L22 4L38 9V19L22 25L6 20ZM6 10L22 15L38 9M22 15V25" ${I} stroke-linejoin="round"/>`),
  help: v => { const n = { off: 0, some: 1, full: 2 }[v] ?? 1; return box(`<path d="M10 25V1M34 25V1" stroke="currentColor" stroke-width="1.6"/><path d="${['M22 25Q34 18 27 11T40 2', 'M22 25Q29 17 22 11T24 1', 'M22 25V1'][n]}" ${I} stroke-dasharray="4 2.6"/>`); },
  units: () => '', tcMode: v => v === 'stick' ? box(`<rect x="3" y="9" width="38" height="9" ${I}/><rect x="18" y="6" width="9" height="15" fill="currentColor"/>`) : box(`<path d="M18 5V21L5 13ZM26 5V21L39 13Z" fill="currentColor"/>`),
  length: (v, o) => box(`<path d="M4 ${o.n > 5 ? 20 : 16}Q22 ${o.n > 5 ? -6 : 0} 40 14" ${I}/>` + Array.from({ length: o.n }, (_, i) => { const t = i / (o.n - 1), y0 = o.n > 5 ? 20 : 16, c = o.n > 5 ? -6 : 0; return `<circle cx="${4 + 36 * t}" cy="${(1 - t) ** 2 * y0 + 2 * t * (1 - t) * c + t * t * 14}" r="2.6" fill="${ROAD}"/>`; }).join('')),
};
