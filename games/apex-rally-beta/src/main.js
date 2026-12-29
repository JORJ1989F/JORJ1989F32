// Apex Rally: renderer, atmosphere, menus, race flow, pace notes, ghosts, replays, adaptive quality.
import * as THREE from 'three/webgpu';
import { Fn, uv, texture, time, sin, pass, mrt, normalWorld, cameraViewMatrix, output, normalView, screenUV, vec2, vec3, vec4, float, uniform, luminance, mix, dot, min, max, select, renderOutput, fog, positionWorld, positionView, cameraPosition, normalize, exp, pow, smoothstep } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
import { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import { LOCATIONS, TIMES, CLASSES, CARS, QUALITY, WV_TARMAC } from './data.js';
import { World } from './world.js';
import { buildCar, STYLES } from './car.js';
import { buildModelCar, loadModel, modelReady, isModelCar, trimModels } from './models.js';
import { SunMoon } from './sky.js';
import { classModel, estimateTop, countParameters } from './realism.js';
import { Vehicle } from './physics.js';
import { help, HELP } from './help.js';
import { makeSheet, drawCover, facts, PICS } from './sheet.js';
import { Particles, Skids, Snowfall, Rain, makeStars } from './fx.js';
import { AudioFX, SOUND_DEFAULTS } from './audio.js';
import { setupOffline } from './offline.js';
import { initGPU } from './gpu.js';
import { CAMS, CAM_GROUPS } from './cameras.js';
import { LEVELS, SEASONS as CUPS, parTimes, makeField, order, newSeason, stageOf, record, rallyTable, pointsTable } from './rivals.js';
import { Flat2D, VIEWS2D } from './flat2d.js';
import { CarPicture, LAYER_CAR, LAYER_HIDDEN, LAYER_GHOST, skyLight, flatSkidMaterial } from './sprites.js';
import { clamp, lerp, hashStr, wrapAngle } from './util.js';
import { LIGHT } from './region.js';
import { GROUND } from './surfaces.js';
import { crew } from './crew.js';
import { makeSettings, rowHTML, step, TABS } from './settings.js';
import { Clouds } from './clouds.js';
import { evened } from './mason.js';

const $ = id => document.getElementById(id);

const tidy = [];
const bootProg = (p, t) => { if (!$('bootBar')) return; $('bootBar').style.width = (30 + p * 70) + '%'; if (t) $('bootTxt').textContent = t; };

const store = {
  get(k, d) { try { const v = localStorage.getItem('apexrallybeta.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('apexrallybeta.' + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
};
// the first start copies best times, ghosts and the season over from Apex Rally; the old save is only read
if (!store.get('moved', false)) { store.set('moved', true); try { for (const k of Object.keys(localStorage)) if (/^apexrally\.(best\.|ghostKeys$|season$)/.test(k)) { const n = 'apexrallybeta.' + k.slice(10); if (localStorage.getItem(n) == null) localStorage.setItem(n, localStorage.getItem(k)); } } catch (e) { /* storage is blocked or full */ } }
// a settings record that was damaged is put right piece by piece, so the game always starts
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {}, mend = v => { const o = { ...obj(v) }, whole = (k, max) => { if (k in o && !(Number.isInteger(o[k]) && o[k] >= 0 && o[k] < max)) delete o[k]; }; whole('loc', LOCATIONS.length); whole('car', CARS.length); whole('stage', 4000); whole('county', 4000); whole('cam', CAMS.length); whole('v2', 4000); for (const k of ['snd', 'acc', 'pad', 'tc', 'pic', 'keys', 'gfxo', 'countyBy']) if (k in o) { o[k] = { ...obj(o[k]) }; for (const j in o[k]) if (o[k][j] === null || Number.isNaN(o[k][j])) delete o[k][j]; } for (const j in o.gfxo || {}) if (typeof o.gfxo[j] === 'number' && !(o.gfxo[j] >= 0)) delete o.gfxo[j]; for (const k of ['quality', 'time', 'level', 'look', 'renderer', 'units', 'mode']) if (k in o && typeof o[k] !== 'string') delete o[k]; if (o.seed != null && !Number.isFinite(o.seed)) o.seed = null; if (o.fpsCap && !(o.fpsCap >= 20)) o.fpsCap = 0; return o; };
const S = Object.assign({ renderer: 'webgl', loc: 0, stage: 0, county: 19, seed: null, time: 'auto', car: 0, quality: 'clean', voice: false, sound: true, units: 'kmh', level: 'club', blur: true, cam: 0, look: 'off', mode: '3d', v2: 0 }, mend(store.get('settings', {})));
{ const q = new URLSearchParams(location.search); if (q.has('2d')) S.mode = '2d'; else if (q.has('3d')) S.mode = '3d'; } // links can open either mode: ?2d or ?3d
const is2D = () => S.mode === '2d';
// 2D mode has every 3D view, in the same order, followed by the flat ones seen from above
const ALL2D = [...CAMS, ...VIEWS2D.map(v => ({ ...v, group: 'Flat map' }))];
const isFlat = () => is2D() && S.v2 >= CAMS.length;      // a flat view from above (flat2d.js)
const isDrawn = () => is2D() && !isFlat();                // one of the 3D views, drawn with flat pictures (sprites.js)
const flatView = () => VIEWS2D[S.v2 - CAMS.length] || VIEWS2D[0];
const camNow = () => isDrawn() ? S.v2 : S.cam;            // which of the shared views is on
// new defaults (v2): a rally car rather than the motorhome, co-driver voice off, Low graphics. Applied once to saved settings too.
if ((S.defv || 0) < 2) { S.defv = 2; S.voice = false; if (CARS[S.car]?.cls === 'rv' || !CARS[S.car]) S.car = 0; store.set('settings', S); }
// v3: the default stage is the road from the Kanawha River up Hillcrest Drive East in Charleston, WV. Applied once to saved settings too.
if ((S.defv || 0) < 3) { const i = LOCATIONS.findIndex(l => l.id === 'chs'); if (i >= 0) { S.defv = 3; S.loc = i; S.county = 0; S.stage = 0; S.seed = null; S.countyBy = { ...(S.countyBy || {}), chs: 0 }; store.set('settings', S); } }
let leaving = false; // a restored save or a reset must not be written over by the page that is closing
// v4: 4K without effects is what the game starts with. Applied once to saved settings too; the levels are all still there.
const plain = on => { S.blur = !on; S.glare = on ? 0 : 1; S.pic = { ...(S.pic || {}), v: on ? 0 : 1 }; if (on) S.look = 'off'; };
if ((S.defv || 0) < 4) { S.defv = 4; if (!matchMedia('(pointer:coarse)').matches) { S.quality = 'clean'; S.gfxo = {}; } if (S.quality === 'clean') plain(true); store.set('settings', S); }
const saveSettings = () => { if (!leaving) store.set('settings', S); };
S.acc = { shake: 100, flash: 1, hv: false, cv: 'off', txt: 1, hud: 1, still: matchMedia('(prefers-reduced-motion: reduce)').matches, ...(S.acc || {}) }; S.pic = { b: 100, c: 100, s: 100, v: 1, ...(S.pic || {}) };
S.pad = { map: {}, dz: 10, sens: 100, trig: 4, swap: false, inv: false, rumble: 1, glyph: 'auto', ...(S.pad || {}) }; S.tc = { mode: 'btn', size: 100, op: 70, left: false, ...(S.tc || {}) }; S.keys = S.keys || {}; S.gfxo = S.gfxo || {}; if (!HELP[S.help]) S.help = 'some';
// film looks (Lemo-Opuscar): off by default, chosen in Settings
const Looks = window.OpuscarLooks || null;
function useLook(id) { if (!Looks) return; fresh(); S.look = Looks.set(id) || 'off'; saveSettings(); }
if (Looks) Looks.set(S.look);
const isTouch = matchMedia('(pointer:coarse)').matches;
const timeId = () => S.time !== 'auto' && TIMES[S.time] ? S.time : LOCATIONS[S.loc].time;
// on "Rally default" each rally has a light of its own (region.js); picked by hand, the hour is the one picked
const todNow = (loc = LOCATIONS[S.loc]) => { const id = S.time !== 'auto' && TIMES[S.time] ? S.time : loc.time, L = LIGHT[loc.id]; return S.time === 'auto' && L ? { ...TIMES[id], ...L } : TIMES[id]; };
const timeKey = () => todNow().base || timeId(); // morning, noon, sunset or night: what the lighting code builds on
const wxNow = () => todNow().wx || {};
// season: tints the ground, grass and verges when the stage is built (snow rallies keep their snow); weather changes grip
const SEASONS = {
  spring: { g1: '#4f7d2c', g2: '#7a953e', verge: '#857a52', grass: ['#2f5a1a', '#b4d060'], k: 0.5 },
  summer: { g1: '#6b7334', g2: '#9d9748', verge: '#9a8660', grass: ['#4a5520', '#d2c272'], k: 0.45 },
  autumn: { g1: '#6e5a28', g2: '#a06c2c', verge: '#8a6a40', grass: ['#4b3a1a', '#cc8a36'], k: 0.6 },
  winter: { g1: '#e6ebf0', g2: '#d2dae2', verge: '#dde3e8', grass: null, k: 0.85, snowy: true },
};
const mixHex = (a, b, k) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();
function seasonLoc(loc) {
  const T = todNow(loc), se = SEASONS[T.season], wx = T.wx || {};
  if (!se && !wx.grip) return loc;
  const out = { ...loc, col: { ...loc.col }, grass: { ...loc.grass }, trees: { ...loc.trees } };
  if (se && loc.surface !== 'snow') {
    for (const c of ['g1', 'g2', 'verge']) out.col[c] = mixHex(loc.col[c], se[c], se.k);
    if (se.grass && out.grass.base) { out.grass.base = mixHex(out.grass.base, se.grass[0], se.k); out.grass.tip = mixHex(out.grass.tip, se.grass[1], se.k); }
    out.trees.season = T.season;
    if (se.snowy) { out.trees.snowy = true; out.grass.density = (out.grass.density || 0) * 0.2; out.col.bed = mixHex(loc.col.bed, '#d8e2ea', 0.6); out.road = { ...loc.road, light: mixHex(loc.road.light, '#eef2f6', 0.4) }; }
  }
  if (wx.grip) { out.mu = loc.mu * wx.grip; out.offMu = loc.offMu * (0.5 + wx.grip / 2); }
  if (wx.rain) out.wet = true; // rain soaks the road: darker, shinier, with standing water
  return out;
}
const groundKey = () => { const T = todNow(); return (T.season || '') + ':' + ((T.wx || {}).grip || 1); };

// ---------------- renderer (WebGPU, with three.js's automatic WebGL 2 fallback) ----------------
if (!S.glFirst) { S.glFirst = 1; S.renderer = 'webgl'; store.set('settings', S); } // WebGL for everybody once; WebGPU stays a choice in the settings
const renderer = new THREE.WebGPURenderer({ antialias: false, powerPreference: 'high-performance', forceWebGL: S.renderer === 'webgl' });
renderer.toneMapping = THREE.AgXToneMapping; // one filmic curve for the whole game: it holds colour in a bright sky and detail in deep shade
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
$('view').appendChild(renderer.domElement);
renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); lostGfx(); }); renderer.onDeviceLost = () => lostGfx();
function lostGfx() { if (lostGfx.on) return; lostGfx.on = true; try { saveSettings(); store.set('starting', 1); store.set('noask', false); } catch (e) { /* blocked */ } ask('The graphics stopped', 'The graphics chip gave up this page. Your best times, season and settings are saved. Start again on a lighter level?', 'Start again', '', () => location.reload(), { safe: false }); }
const scene = new THREE.Scene();
const drone = window.RallyDrone ? window.RallyDrone.create(THREE) : null; // the TV drone that follows the car
// the low-sun dazzle belongs to a sun you can see: when a hill stands between it and the camera, it fades away
let sunHide = 0;
function sunHidden() {
  if (lightDir.y > 0.55 || lightDir.y < -0.03) return 0;
  const p = camera.position;
  for (const t of [12, 30, 60, 110, 180, 280, 420, 600]) if (world.height(p.x + lightDir.x * t, p.z + lightDir.z * t) > p.y + lightDir.y * t + 0.5) return 1;
  return 0;
}
// the bales, walls, hedges, logs, stones, heaps and fords along the road (rallylife.js) wear the same photographs as the land
const DRESS = {}; const dressReady = Promise.all(['wrockg', 'wstrata', 'wallstone2', 'wmoss', 'wgravel', 'thatch2', 'leaf/b_oak'].map(async n => { DRESS[n] = (await evened(n)).c; }));
const DRESSED = { 0xa0583a: ['wstrata', 4], 0xb86a44: ['wstrata', 4], 0x8a4a30: ['wstrata', 4], 0x55585c: ['wrockg', 3.4], 0x6a6c70: ['wrockg', 3.4], 0x4a4c50: ['wrockg', 3.4], 0x7a756a: ['wallstone2', 2.2], 0x8a8478: ['wallstone2', 2.2], 0x9a9488: ['wallstone2', 2.2], 0x6a655c: ['wrockg', 3.4], 0x7a7468: ['wrockg', 2.4], 0x3e6a26: ['wmoss', 1.7], 0x4a7a2c: ['wmoss', 1.7], 0xd8b860: ['thatch2', 1.6], 0x6a4a2e: ['leaf/b_oak', 1.6] };
window.RallyLifeDress = (c, rough) => {
  if (c === 0x3c4a52 && rough < 0.1) { const m = new THREE.MeshStandardNodeMaterial({ color: 0x24343a, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.82, envMapIntensity: 1.3 }), w = positionWorld.xz, t = time; const r = vec3(sin(w.x.mul(3.1).add(w.y.mul(1.7)).add(t.mul(2.2))).add(sin(w.x.mul(-5.3).add(w.y.mul(7.1)).add(t.mul(3.1)))).mul(0.05), 1, sin(w.y.mul(3.7).sub(w.x.mul(2.3)).add(t.mul(2.6))).add(sin(w.y.mul(8.9).add(w.x.mul(4.1)).sub(t.mul(2.9)))).mul(0.05)); m.normalNode = normalize(cameraViewMatrix.mul(vec4(normalize(r), 0)).xyz); return m; }
  const d = DRESSED[c] || (rough > 0.97 ? ['wgravel', 2.2] : null); if (!d || !DRESS[d[0]]) return null; const T = DRESS[d[0]], p = positionWorld, n = normalWorld.abs(), k = smoothstep(0.45, 0.7, n.y), per = uniform(d[1]), side = texture(T, vec2(p.x.add(p.z), p.y).div(per)).rgb, top = texture(T, p.xz.div(per)).rgb; // size and colour are handed over as numbers, so every prop shares one shader
  const m = new THREE.MeshStandardNodeMaterial({ roughness: rough, metalness: 0, envMapIntensity: 0.5 }), C = new THREE.Color(c).lerp(new THREE.Color(0x5a5548), c === 0x3e6a26 || c === 0x4a7a2c ? 0.35 : 0), base = mix(side, top, k).mul(1.95).mul(uniform(new THREE.Vector3(C.r, C.g, C.b))); m.colorNode = vec4(base, 1); m.emissiveNode = base.mul(world.fillNode()); return m;
};
// what the extras throw up: soft puffs in place of little cubes
{ const LOOK = { snow: [0.75, 0.42, 0xf4f8fc], water: [0.42, 0.34, 0xd6e4ec], dust: [0.9, 0.22, 0xb8a888], mud: [0.16, 0.9, 0x6a5844], mote: [0.035, 0.5, 0xfff6c8], leaf: [0.11, 1, 0x5a6a30], leaf2: [0.1, 1, 0x8a6a2c] }, mats = {}; let leafT = null;
  window.RallyPuff = kind => { const L = LOOK[kind]; if (!L || !particles) return null; if (kind[0] === 'l' && !leafT) { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 32; x.fillStyle = '#fff'; x.beginPath(); x.moveTo(3, 29); x.quadraticCurveTo(3, 6, 29, 3); x.quadraticCurveTo(27, 27, 3, 29); x.fill(); x.strokeStyle = '#999'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(3, 29); x.lineTo(26, 7); x.stroke(); leafT = new THREE.CanvasTexture(c); }
    if (!mats[kind]) mats[kind] = kind[0] === 'l' ? new THREE.SpriteMaterial({ map: leafT, color: L[2], alphaTest: 0.5, rotation: kind === 'leaf' ? 0.4 : 2.2 }) : new THREE.SpriteMaterial({ map: particles.puff, color: L[2], transparent: true, opacity: L[1], depthWrite: false }); const m = new THREE.Sprite(mats[kind]); m.scale.setScalar(L[0]); return m; }; }
// earth dragged onto the tarmac by cut corners: thin, ragged, and gone at the edges
{ let mat = null, geo = null;
  window.RallyDirt = k => { if (!DRESS.wgravel) return null; if (!mat) { geo = new THREE.PlaneGeometry(2.6, 7).rotateX(-Math.PI / 2); mat = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const w = positionWorld.xz, c = texture(DRESS.wgravel, w.div(1.7)).rgb, e = uv().sub(0.5).mul(2), n = texture(DRESS.wgravel, w.div(9.3)).g.mul(0.75).add(texture(DRESS.wgravel, w.div(2.9)).r.mul(0.35)), base = c.mul(vec3(0.21, 0.15, 0.095)); mat.colorNode = vec4(base, 1); mat.emissiveNode = base.mul(world.fillNode()); mat.opacityNode = smoothstep(0.3, 0.75, float(1).sub(e.dot(e)).add(n.sub(0.55).mul(1.7))).mul(smoothstep(1.0, 0.7, e.dot(e))).mul(0.8); }
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.renderOrder = 1; return m; }; }
window.RallyCrew = () => crew(() => world.fillNode());
let life = null, lifeRoad = null, lifeX = null; // birds, animals, marshals, the media helicopter and more, from rallylife.js
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.15, 16000);
scene.fog = new THREE.FogExp2(0xbcd0e2, 0.0005);
// Haze with depth to it: thickest in the valleys and thinning with height, so far ridges stand clear above it,
// and glowing towards the sun. scene.fog keeps the colour and density; this node is what is drawn.
const fogU = { c: uniform(new THREE.Color(0xbcd0e2)), sun: uniform(new THREE.Color(0xbcd0e2)), d: uniform(0.0005), dir: uniform(new THREE.Vector3(0, 1, 0)), base: uniform(0), fall: uniform(1 / 170) };
{ const dist = positionView.z.negate(), thin = exp(max(positionWorld.y.sub(fogU.base), 0).mul(fogU.fall).negate()).mul(0.72).add(0.28);
  const k = dist.mul(fogU.d).mul(thin), glow = pow(max(dot(normalize(positionWorld.sub(cameraPosition)), fogU.dir), 0), 8);
  scene.fogNode = fog(mix(fogU.c, fogU.sun, glow), float(1).sub(exp(k.mul(k).negate()))); }
const flat = new Flat2D(); // the camera for 2D mode
const viewCam = () => isFlat() ? flat.cam : camera;

// integrated Intel graphics (HD, UHD and older Iris) can't hold a steady frame rate on Low: start those on Lowest, once
const gpuName = (() => { try { const g = document.createElement('canvas').getContext('webgl2'), d = g && g.getExtension('WEBGL_debug_renderer_info'); return d ? String(g.getParameter(d.UNMASKED_RENDERER_WEBGL)) : ''; } catch (e) { return ''; } })();
const weakGPU = /Intel/i.test(gpuName) && !/Arc|Iris\(R\) Xe|Iris Xe/i.test(gpuName) || /Mali|Adreno [1-5]|PowerVR/i.test(gpuName);
if (weakGPU && S.liteCars === undefined) { S.liteCars = true; store.set('settings', S); } // light versions of the vehicles, on those chips
const autoQ = () => S.autoAt && QUALITY[S.autoAt] ? S.autoAt : weakGPU || isTouch ? 'low' : 'medium';
let qKey = S.quality === 'auto' ? autoQ() : (QUALITY[S.quality] ? S.quality : 'low');
const makeQ = k => ({ ...QUALITY[k], ...(weakGPU && k === 'low' && !S.gfxo.px ? { px: 0.92 } : {}), ...S.gfxo });
let Q = makeQ(qKey);
// each level has a budget of pixels; 4K Ultra draws 3840 x 2160 whatever the screen
const prFor = q => { const want = Math.sqrt(q.px * 1e6 / Math.max(1, innerWidth * innerHeight)); return clamp(q.px > 8 ? want : Math.min(want, devicePixelRatio || 1), 0.4, 4); };
// what automatic resolution settled on last time is where the next start begins
if (!(S.resK >= 0.25 && S.resK <= 1)) S.resK = 1;
let prMax = prFor(Q), pr = S.autoRes !== false ? prMax * S.resK : prMax;

// post-processing graph in TSL: scene (+normals) -> ambient occlusion -> bloom fed by a firefly filter -> grade -> tone map -> FXAA
const texelU = uniform(new THREE.Vector2(1 / 1280, 1 / 720)), satU = uniform(1.08), vigU = uniform(0.32), tintU = uniform(new THREE.Color(1, 1, 1)), conU = uniform(1.16), userU = uniform(new THREE.Vector3(1, 1, 1)), cvU = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(v => uniform(new THREE.Vector3(...v)));
let pipeline = null, bloomNode = null, aoNode = null, freshUntil = 0; const fresh = (ms = 1500) => { freshUntil = performance.now() + ms; }; // while paused the picture is only drawn again when something changed
 const blurU = uniform(0);
function clean(tex) {
  // isolated super-bright pixels (sun glints, specular sparkles) would bloom into squares: pull them down to their neighbours
  const f = o => min(tex.sample(screenUV.add(texelU.mul(vec2(o[0], o[1])))).rgb, vec3(64));
  const c = f([0, 0]), mx = max(max(f([1, 0]), f([-1, 0])), max(f([0, 1]), f([0, -1])));
  const lc = luminance(c);
  return select(lc.greaterThan(2).and(lc.greaterThan(luminance(mx).mul(3).add(0.5))), mx, c);
}
// the sky is much brighter at midday: keep image-based light and the bloom threshold in proportion
const TOD_ENV = { morning: 0.45, noon: 0.22, sunset: 0.6, night: 1.0 }, TOD_BLOOM = { morning: 4.5, noon: 7, sunset: 3.5, night: 1.8 };
function bloomThreshold() { const tk = timeKey(); return (TOD_BLOOM[tk] ?? 2) * (LOCATIONS[S.loc].overcast ? 1.4 : 1); }
// the library only frees the last sheet of the picture: the scene, glow, shade and smoothing sheets are given back here
// Three.js keeps a record of every object for every kind of drawing it was ever part of. When the kind changes (corner shading on or
// off, other edges), the old records and their buffers would stay for good: they are thrown away once the new kind has been drawn.
const TWO = mrt({ output, normal: normalView }); let drawn = 0, sweepAt = 0;
function sweep() {
  const all = renderer._objects && renderer._objects._renderObjects; if (!all) return;
  for (const o of [...all]) if (o.context && o.context.drawn !== undefined && o.context.drawn < sweepAt) o.dispose();
  sweepAt = 0;
}
// The same goes for flocks, hedges and marshals left behind along the road: once one has been out of the scene for a while its records go too, a few at a time
let tidyAt = 0, gone = new WeakSet();
function clearGone(now) {
  if (now < tidyAt) return; tidyAt = now + 4000;
  const all = renderer._objects && renderer._objects._renderObjects; if (!all) return; const next = new WeakSet(); let n = 0;
  for (const o of [...all]) { let p = o.object; if (!p) continue; while (p.parent) p = p.parent; if (p === scene || !p.isGroup || p.name === 'warm') continue; if (gone.has(o) && n < 80) { n++; o.dispose(); } else next.add(o); }
  gone = next;
}
function watchContexts() { const R = renderer._renderContexts; if (!R || R.watched) return; const get = R.get; R.watched = true; R.get = function (...a) { const c = get.apply(this, a); c.drawn = drawn; return c; }; }
function freePipeline() { if (!pipeline) return; const seen = new Set(); try { pipeline.outputNode.traverse(n => { if (seen.has(n)) return; seen.add(n); if (n.isPassNode || n.isRTTNode || n === bloomNode || n._aoRenderTarget || n._renderTargetBright) n.dispose(); }); if (aoNode) aoNode.dispose(); } catch (e) { console.warn('picture not freed', e); } pipeline.dispose(); pipeline = null; aoNode = null; }
function makePipeline() {
  freePipeline(); fresh(); watchContexts(); sweepAt = drawn + 1;
  renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight);
  texelU.value.set(1 / (innerWidth * pr), 1 / (innerHeight * pr));
  const useAO = Q.ao && !is2D(); // ambient occlusion is for the 3D picture
  const scenePass = pass(scene, viewCam(), { samples: useAO ? 0 : Q.ao ? 4 : Q.msaa });
  if (useAO) scenePass.setMRT(TWO);
  const col = scenePass.getTextureNode('output');
  let c = col.rgb;
  if (Q.bloom && !is2D()) { // speed blur: the edges of the picture streak away from the middle, more the faster you go; the car and the road ahead stay sharp
    const off = screenUV.sub(vec2(0.5, 0.5)), k = smoothstep(0.24, 0.72, off.mul(vec2(1.15, 1)).length()).mul(blurU); let s = col.sample(screenUV).rgb;
    for (let i = 1; i < 6; i++) s = s.add(col.sample(screenUV.sub(off.mul(k.mul(i / 5)))).rgb); c = s.div(6);
  }
  if (useAO) {
    const aoPass = ao(scenePass.getTextureNode('depth'), scenePass.getTextureNode('normal'), camera);
    aoNode = aoPass; aoPass.resolutionScale = Q.aoScale; aoPass.radius.value = 1.1; aoPass.thickness.value = 1.5; aoPass.samples.value = 12;
    // contact shade matters near the car; far away it only speckles the hillsides, so it fades out with distance
    const near = float(1).sub(smoothstep(160, 420, scenePass.getViewZNode().negate()));
    c = c.mul(mix(float(1), aoPass.getTextureNode().sample(screenUV).r, near.mul(0.85)));
  }
  if (Q.bloom) { bloomNode = bloom(clean(col), 0.16 * (Q.bloomK ?? 1), 0.5, bloomThreshold()); c = c.add(bloomNode.rgb); } else bloomNode = null;
  c = c.mul(tintU);
  const d = screenUV.sub(0.5);
  c = c.mul(float(1).sub(dot(d, d).mul(2.2).mul(vigU)));
  let out = renderOutput(vec4(c, 1));
  { // the grade, on the finished picture: contrast about middle grey, colour, then the player's own brightness, contrast and colour
    let g = out.rgb; const l0 = luminance(g); g = mix(vec3(l0), g, satU.mul(userU.z)); g = g.sub(0.46).mul(conU.mul(userU.y)).add(0.46); g = max(g, vec3(0)).pow(vec3(userU.x)); g = vec3(dot(g, cvU[0]), dot(g, cvU[1]), dot(g, cvU[2])); out = vec4(g.clamp(0, 1), 1); }
  if (Q.fxaa) out = fxaa(out);
  pipeline = new THREE.RenderPipeline(renderer); pipeline.scenePass = scenePass;
  pipeline.outputColorTransform = false;
  pipeline.outputNode = out;
}
makePipeline();
function applyPR() { renderer.setPixelRatio(pr); texelU.value.set(1 / (innerWidth * pr), 1 / (innerHeight * pr)); }

// ---------------- sky, lights, environment ----------------
const sky = new SkyMesh(); sky.scale.setScalar(12000); scene.add(sky);
const envScene = new THREE.Scene(); const envSky = new SkyMesh(); envSky.scale.setScalar(1000); envScene.add(envSky);
// the glow round a low sun is a hundred times brighter than the rest of the sky. It is eased down to a level that still shines
// without wiping out the road ahead; the sun's own disc keeps its full strength
for (const s of [sky, envSky]) { const c = s.material.colorNode; s.material.colorNode = Fn(() => { const v = vec4(c).toVar(), l = max(v.r, max(v.g, v.b)).toVar(), x = max(l.sub(0.5), 0); return vec4(v.rgb.mul(l.min(0.5).add(x.div(x.div(0.62).add(1))).div(max(l, 1e-4))), 1); })(); }
const pmrem = new THREE.PMREMGenerator(renderer); let envRT = null;
const stars = makeStars(); stars.visible = false; scene.add(stars);
sky.showSunDisc.value = 0; // the sky shader's sun is twice the real size: sky.js draws a true-size, limb-darkened one
const sunMoon = new SunMoon(scene);
const clouds = new Clouds(); scene.add(clouds.build(Q.clouds || 1));
const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true; scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0xbcd3ee, 0x4a4030, 0.5); scene.add(hemi);
const lightDir = new THREE.Vector3(0, 1, 0);
const expo = { base: 1, now: 1 }, EXPO = { morning: 1.22, noon: 1.22, sunset: 1.22, night: 1.7 };
const lightInfo = { sun: new THREE.Color(), amb: new THREE.Color(), fogC: new THREE.Color(), fogD: 0.0005 };
function setupShadow() {
  // seen from above, shadows have to reach the edges of the screen
  const size = isFlat() ? Math.max(2048, Q.shadow) : Q.shadow;
  sun.shadow.mapSize.set(size, size);
  const sc = sun.shadow.camera, R = isFlat() ? Flat2D.reach(flatView()) : Q.shadowR;
  sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.near = 1; sc.far = 900; sc.updateProjectionMatrix();
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = isFlat() ? 0.12 : 0.05; sun.shadow.radius = 2;
}
setupShadow();
let nightLevel = 0;

function applyAtmosphere() {
  fresh();
  const wx = wxNow(), loc0 = LOCATIONS[S.loc], tk = timeKey(), T = todNow(), plan = LIGHT[loc0.id] || {}, own = S.time === 'auto', D = Math.PI / 180;
  const loc = { ...loc0, overcast: loc0.overcast || !!wx.overcast, fog: loc0.fog * (wx.fog || 1), clouds: wx.clouds ?? (own ? plan.cloud : loc0.clouds) };
  snowfall.points.visible = !!(loc0.snowfall || wx.snow); rain.points.visible = !!wx.rain && !isFlat(); rain.amount.value = wx.rain || 0;
  snowfall.size.value = isFlat() ? 0.2 : wx.snow > 0.8 ? 0.1 : 0.07;
  const az = (own ? T.az : T.az + ((loc.id.charCodeAt(1) * 13) % 50) - 25) * D, el = T.el * D;
  const sdir = new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
  for (const s of [sky, envSky]) {
    // under cloud the sun is only a brighter patch: a hazy sky with a strong halo round the sun whited out the whole picture
    s.turbidity.value = loc.overcast ? 9 : loc.sky.t;
    s.rayleigh.value = loc.overcast ? 2.4 : tk === 'sunset' ? loc.sky.r * 1.7 : loc.sky.r;
    s.mieCoefficient.value = loc.overcast ? 0.004 : 0.005;
    s.mieDirectionalG.value = loc.overcast ? 0.6 : T.mie;
    s.sunPosition.value.copy(sdir);
    s.cloudCoverage.value = loc.overcast ? 0.85 : tk === 'night' ? 0.15 : loc.clouds ?? 0.38;
    s.cloudDensity.value = loc.overcast ? 0.75 : 0.45;
  }
  if (!loc.overcast && Q.clouds) sky.cloudCoverage.value = 0; clouds.mesh.visible = !!Q.clouds && !loc.overcast && !isFlat();
  const mspec = T.moon || T.moonSky, mdir = mspec ? new THREE.Vector3(Math.cos(mspec.el * D) * Math.sin((mspec.az + ((loc.id.charCodeAt(2) * 7) % 20) - 10) * D), Math.sin(mspec.el * D), Math.cos(mspec.el * D) * Math.cos((mspec.az + ((loc.id.charCodeAt(2) * 7) % 20) - 10) * D)) : null;
  if (T.moon) lightDir.copy(mdir);
  else lightDir.copy(sdir);
  const bakeDir = lightDir.clone(); // the true direction, before the flat views lift it
  // straight down, a sun on the horizon leaves the ground black: 2D keeps its colour and direction but lifts it
  const flatLight = isFlat() ? { morning: [38, 1.15, 1.8], noon: [58, 0.95, 1.1], sunset: [36, 1.9, 3.6], night: [48, 3, 9] }[tk] : null;
  if (flatLight) { const y = Math.max(lightDir.y, Math.sin(flatLight[0] * D)), m = Math.sqrt(1 - y * y) / Math.max(1e-3, Math.hypot(lightDir.x, lightDir.z)); lightDir.set(lightDir.x * m, y, lightDir.z * m); }
  sunMoon.set(sdir, mdir, tk === 'night', !!loc.overcast, tk === 'sunset' || tk === 'morning');
  // Under a clear sky most of the light on the ground is the sun's own, and that is what gives shadows their weight.
  // It used to be about a third, with the rest from the sky, so the shade of trees, hills and clouds hardly showed.
  const clear = !loc.overcast && tk !== 'night', sunK = own ? 1.5 : clear ? (tk === 'noon' ? 1.6 : 1.5) : 1, skyK = 1;
  sun.color.set(T.sun); sun.intensity = T.sunI * (loc.overcast ? (own ? 1 : 0.6) : 1) * sunK;
  hemi.color.set(T.hemi); hemi.groundColor.set(loc.col.g1).multiplyScalar(0.45); // cloud spreads the light: with the sun low an overcast morning is nearly as bright as an overcast noon, so the sky makes up what the low sun loses (rain cloud stays dark)
  const grey = loc.overcast ? (tk === 'night' ? 2.0 : 2.3 + 1.6 * (1 - Math.max(0, bakeDir.y)) * (1 - Math.min(1, wx.rain || 0))) : 1;
  hemi.intensity = own ? T.hemiI * (loc.overcast ? 1 : 0.62) : T.hemiI * grey * (tk === 'night' ? 1.6 : 1.45);
  sun.shadow.intensity = clear ? 0.86 : 1; // leaves let some sun through: shade under trees is deep, not black
  if (loc.overcast && tk !== 'night') hemi.color.lerp(new THREE.Color('#d9dcdd'), 0.7); // cloud light is grey-white, not sky blue
  if (flatLight) { const soft = loc.overcast && tk !== 'night'; sun.intensity *= soft ? 1 : flatLight[1]; hemi.intensity *= soft ? 0.6 + flatLight[2] * 0.1 : flatLight[2]; }
  // grass and leaves are lit by hand from these: set them from this time of day's sun, not the one before it
  world.grassSun.value.copy(sun.color).multiplyScalar(sun.intensity * 0.3 * Math.max(0.15, lightDir.y + 0.35)); world.grassAmbC.value.copy(hemi.color).multiplyScalar(hemi.intensity * 0.55).addScalar(tk === 'night' ? 0 : 0.04);
  const fogc = new THREE.Color(T.fog);
  if (loc.overcast && tk !== 'night' && !own) fogc.set('#9aa2a6').multiplyScalar(1 - 0.45 * (wx.rain || 0)); // rain cloud is darker than plain overcast
  if (loc.surface === 'snow' && tk !== 'night') fogc.lerp(new THREE.Color('#dfe8f0'), 0.4);
  scene.fog.color.copy(fogc);
  { const k = tk === 'night' ? 0.05 : 1; clouds.cover.value = clamp(loc.clouds ?? 0.38, 0, 1); clouds.sun.value.copy(bakeDir); clouds.lit.value.set(T.sun).lerp(new THREE.Color('#ffffff'), 0.35).multiplyScalar(k * (1.0 + 0.8 * Math.max(0.1, bakeDir.y)) / Math.max(0.5, T.exp)); clouds.shade.value.set(T.hemi).lerp(fogc, 0.35).multiplyScalar(k * 0.5 / Math.max(0.5, T.exp)); clouds.haze.value.copy(fogc).multiplyScalar(k * 0.8); }
  scene.fog.density = 0.00042 * (own ? plan.fogK : loc.fog) * (tk === 'night' ? 1.5 : 1); fogU.fall.value = 1 / (own ? plan.fall || 170 : 170);
  fogU.c.value.copy(fogc); fogU.d.value = scene.fog.density * 1.25; fogU.dir.value.copy(lightDir);
  // towards a low sun the haze takes the sun's colour; under cloud or at night it stays even
  { const warm = loc.overcast || tk === 'night' ? 0 : tk === 'noon' ? 0.25 : 0.45; fogU.sun.value.copy(fogc).lerp(new THREE.Color(T.sun), warm); }
  expo.base = T.exp * (loc.surface === 'snow' ? 0.82 : 1) * (loc.overcast && tk !== 'night' ? 0.88 - 0.28 * (wx.rain || 0) : 1) * EXPO[tk] * (own && loc.surface === 'snow' ? 1 / 0.82 : 1) * (own && loc.overcast ? 1 / 0.88 : 1); expo.now = expo.base; renderer.toneMappingExposure = expo.now;
  stars.visible = tk === 'night' && !isFlat();
  world.nightU.value = tk === 'night' ? 1 : tk === 'sunset' ? 0.35 : 0;
  nightLevel = tk === 'night' ? 1 : T.el < 0 ? 0.7 : tk === 'sunset' ? 0.25 : wx.snow > 0.8 || wx.rain > 0.8 ? 0.6 : 0;
  envRT = pmrem.fromScene(envScene, 0.04, 1, 3000, envRT ? { renderTarget: envRT } : {}); // drawn into the same sheet every time: a new one left 36 drawing surfaces behind
  scene.environment = envRT.texture;
  scene.environmentIntensity = (TOD_ENV[tk] ?? 0.5) * 0.85 * (loc.overcast ? 0.45 : 1) // under cloud the light comes from the hemisphere light: a bright grey sky mirrored in the ground washed every colour out
     * (loc.surface === 'snow' && tk !== 'night' ? 0.8 : 1) * (Q.refl ?? 1);
  if (bloomNode) bloomNode.threshold.value = bloomThreshold();
  scene.background = null;
  const tint = { morning: [1.02, 1, 0.97], noon: [1, 1, 1], sunset: [1.05, 0.99, 0.92], night: [0.9, 0.97, 1.1] }[tk];
  tintU.value.setRGB(...tint);
  satU.value = own ? plan.sat * 0.98 : loc.overcast ? 1.02 : 1.08;
  lightInfo.sun.copy(sun.color).multiplyScalar(sun.intensity * (clear ? 0.25 : 0.32) * Math.max(0, lightDir.y + 0.15));
  lightInfo.amb.copy(hemi.color).multiplyScalar(hemi.intensity * 0.6);
  rimC.value.copy(hemi.color).lerp(sun.color, 0.3).multiplyScalar(tk === 'night' ? 0.35 : 1 / Math.max(0.6, T.exp)); applyWeather();
  particles.light.value.copy(lightInfo.sun).multiplyScalar(1.6).add(lightInfo.amb).addScalar(nightLevel * 0.05);
  snowfall.light.value.copy(lightInfo.amb).multiplyScalar(2).add(lightInfo.sun).addScalar(0.15);
  rain.light.value.copy(lightInfo.amb).multiplyScalar(1.4).add(lightInfo.sun).addScalar(0.08);
  { const k = { morning: [0.4, 0.43, 0.5], noon: [0.36, 0.46, 0.62], sunset: [0.46, 0.28, 0.2], night: [0.02, 0.026, 0.045] }[tk]; skyLight.value.setRGB(k[0], k[1], k[2]).multiplyScalar(loc.overcast && tk !== 'night' ? 2.6 : 1); if (tk !== 'night') { const h = new THREE.Color(hemi.color); skyLight.value.copy(h).multiplyScalar(0.4 * (own ? T.hemiI : loc.overcast ? 1.6 : 0.8)); } }
  updateHeadlights();
  world.bakeSun(bakeDir); // the hills' and the forests' shadows, right out to the horizon
  world.sunU.value.copy(lightDir); world.bounceU.value.copy(sun.color).multiplyScalar(sun.intensity * Math.max(0, lightDir.y) * 0.7 / Math.PI).multiply(new THREE.Color(loc.col.g1).lerp(new THREE.Color(loc.col.verge), 0.4).multiplyScalar(loc.surface === 'snow' ? 0.8 : 0.42)); world.cloudK.value = loc.overcast || tk === 'night' ? 0 : Math.min(0.5, (loc.clouds ?? 0.38) * 1.25); // broken cloud throws moving shadows; a full overcast or a clear sky throws none
}

// ---------------- world, car, effects ----------------
const world = new World(scene, renderer); world.flatFocus = flat.focus;
const particles = new Particles(QUALITY.ultra.particles); scene.add(particles.points);
// dust hangs behind the car, not over it: thinner than it was, and it clears right in front of the camera
particles.mat.opacityNode = particles.mat.opacityNode.mul(0.5).mul(smoothstep(1.5, 7, positionView.z.negate()));
const skids = new Skids(6000); scene.add(skids.mesh); skids.gloss = skids.mesh.material; const flatSkids = flatSkidMaterial();
const snowfall = new Snowfall(isTouch ? 2000 : 4000); snowfall.points.visible = false; scene.add(snowfall.points);
const rain = new Rain(isTouch ? 3000 : 6000); rain.points.visible = false; scene.add(rain.points);
let stageGround = '';
const audio = new AudioFX();
function updatePointScale() { /* sprites are sized in world units now */ }

let carDef, carCls, carMesh, veh, carIdx = 0, ghostMesh = null, ghostDefIdx = -1;
const headL = [new THREE.SpotLight(0xfff1dc, 0, 180, 0.42, 0.55, 1.5), new THREE.SpotLight(0xfff1dc, 0, 180, 0.42, 0.55, 1.5), new THREE.SpotLight(0xfff6ea, 0, 140, 0.95, 0.7, 1.5)];
headL[0].castShadow = true; headL[0].shadow.mapSize.set(512, 512); headL[0].shadow.bias = -0.0008;
function disposeObj(o) {
  o.traverse(c => { if (c.userData.keep) { if (c.material && c.material.userData.own) c.material.dispose(); return; } /* a loaded model's shape and pictures are shared; its paint is not */ if (c.geometry) c.geometry.dispose(); if (c.material) { const ms = Array.isArray(c.material) ? c.material : [c.material]; ms.forEach(m => { if (m.map) m.map.dispose(); m.dispose(); }); } });
}
let lightsSet = null; // null: automatic
let cutOn = false, dashT = 0;
// snow studs on the tyres for snow, ice and winter weather
function setStuds() { if (!carMesh || !window.RallyParts) return; const l = LOCATIONS[S.loc], T = TIMES[timeId()] || {}; RallyParts.studs(carMesh.model, l.surface === 'snow' || !!l.ice || !!(T.wx && T.wx.snow) || T.season === 'winter'); }
function updateHeadlights() {
  if (!carMesh) return;
  const on = lightsSet ?? nightLevel > 0.5;
  headL[0].intensity = headL[1].intensity = on ? (LOCATIONS[S.loc].surface === 'snow' ? 520 : 1000) : 0;
  headL[2].intensity = on ? (LOCATIONS[S.loc].surface === 'snow' ? 320 : 650) : 0;
  // the lights stay in the scene with their shadow switched on and only their brightness changes: adding or removing
  // a light, or a shadow, recompiles every shader in view, which was a visible stutter on L or at dusk
  headL[0].visible = headL[1].visible = headL[2].visible = true; headL[0].castShadow = true;
  headL[0].shadow.autoUpdate = on; if (on) headL[0].shadow.needsUpdate = true; // no shadow map work while they're off
  carMesh.pod.visible = on;
  carMesh.headMat.emissiveIntensity = on ? 3 : 0.25;
}
// cars built from a 3D model load their file first; anything chosen meanwhile wins
let spawnTok = 0;
async function spawnCar() {
  const tok = ++spawnTok, def = CARS[S.car];
  let fromModel = false;
  if (isModelCar(def)) {
    if (!modelReady(def)) { if (carMesh) showMsg(`<small>LOADING ${esc(def.name).toUpperCase()}</small>`, 1500); try { await loadModel(def); } catch (e) { console.warn('model', e); } }
    if (tok !== spawnTok) return;
    fromModel = modelReady(def);
  }
  if (carMesh) { scene.remove(carMesh.root); disposeObj(carMesh.root); }
  carDef = def; carCls = CLASSES[carDef.cls];
  const fwdBias = classModel(carCls.key).fwdBias;
  carMesh = fromModel ? buildModelCar(carDef, { fwdBias }) : buildCar(carDef, { fwdBias });
  // light versions: the whole body becomes one mesh per material, tiny parts left out; the wheels still turn and steer
  if (S.liteCars && window.RallyLife) {
    const vis = () => { let n = 0; carMesh.root.traverse(o => { if (!o.isMesh) return; for (let p = o; p; p = p.parent) if (!p.visible) return; n++; }); return n; }, before = vis(), L = window.RallyLife.liteVehicle;
    const keep = new Set([carMesh.pod, ...(carMesh.moving || []), ...carMesh.wheels.map(w => w.pivot)].filter(Boolean)); L(THREE, carMesh.model, (o) => keep.has(o));
    for (const w of carMesh.wheels) { if (w.spin) L(THREE, w.spin, () => false, 0.03); if (w.pivot) L(THREE, w.pivot, (o) => o === w.spin, 0.03); }
    carMesh.lite = { before, after: vis() };
  }
  scene.add(carMesh.root);
  veh = new Vehicle(carDef, carCls, carMesh.dims);
  veh.pitchMul = carCls.pitch || 1;
  if (audio.ctx) audio.setEngine(carCls.sound, carCls);
  const d = carMesh.dims;
  headL.forEach((l, k) => {
    const x = k === 2 ? 0 : (k ? -1 : 1) * d.W * 0.32;
    l.position.set(x, k === 2 ? d.frontY + 0.3 : d.frontY, d.frontZ + 0.1);
    l.target.position.set(x * 0.6, k === 2 ? -1.6 : -1.2, d.frontZ + 30);
    carMesh.root.add(l, l.target);
  });
  updateHeadlights(); cutOn = false; setStuds(); mudSetup(); trimModels([def.model, ghostDefIdx >= 0 && CARS[ghostDefIdx] ? CARS[ghostDefIdx].model : null]);
  if (world.T) placeAtStart();
}
// mud (or slush) that builds up on the bodywork over a stage: the paint fades towards the colour of the road
// a soft edge of sky light round the player's car, so it stands clear of whatever is behind it; "High visibility" turns it up
const rimU = uniform(0.22), rimC = uniform(new THREE.Color(1, 1, 1));
const rimNode = m => { const v = normalize(cameraPosition.sub(positionWorld)), f = float(1).sub(max(dot(normalWorld, v), 0)); return vec3(m.emissive.r, m.emissive.g, m.emissive.b).mul(m.emissiveIntensity ?? 1).add(rimC.mul(f.mul(f).mul(f).mul(normalWorld.y.mul(0.35).add(0.65))).mul(rimU)); };
let mud = { level: 0, mats: [] };
function mudSetup() {
  mud = { level: 0, mats: [] }; const seen = new Set();
  carMesh.root.traverse((o) => { const m = o.material; if (!o.isMesh || !m || Array.isArray(m) || seen.has(m) || !m.color) return; seen.add(m);
    if (m.transparent || m.userData.clean || m === carMesh.headMat || m === carMesh.tailMat || (m.emissiveIntensity > 0.3) || (m.metalness > 0.8 && m.roughness < 0.25)) return; // not the glass, lights or chrome
    o.material = m.clone(); o.material.userData.own = true; o.material.emissiveNode = rimNode(m); seen.add(o.material); mud.mats.push({ m: o.material, base: o.material.color.clone() }); });
}
const _mudC = new THREE.Color();
function mudTick(dt) {
  if (!mud.mats.length || !veh) return;
  const loc = world.loc || LOCATIONS[S.loc], sp = Math.abs(veh.speed), dirt = loc.surface !== 'tarmac' || loc.wet || (wxNow().rain || 0) > 0.2;
  if (state === 'race' && sp > 4) mud.level = Math.min(0.62, mud.level + dt * sp * (dirt ? 0.00045 : 0.00006));
  _mudC.set(loc.surface === 'snow' ? '#c9d0d6' : (loc.road && loc.road.dark) || '#5a4a38');
  if (Math.abs((mud.shown || 0) - mud.level) < 0.004) return; mud.shown = mud.level;
  for (const e of mud.mats) e.m.color.copy(e.base).lerp(_mudC, mud.level);
}
function placeAtStart(idx = world.startIdx - 5) {
  const i = idx, h = world.HD[i], x = world.X[i], z = world.Z[i];
  ip.on = false;
  veh.place(x, world.height(x, z) + veh.dims.cogH + 0.2, z, h);
  carIdx = i;
  const hold = { steer: 0, throttle: 0, brake: 1, hb: true, hold: true };
  for (let k = 0; k < 180; k++) { veh.prepare(1 / 240, hold, world, carIdx); veh.step(1 / 240, world); }
  veh.vel.set(0, 0, 0); veh.ang.set(0, 0, 0);
  ip.prevP.copy(veh.pos); ip.prevQ.copy(veh.q); acc = 0;
  syncCar(0);
}
// the dark under a car: the sky cannot get in beneath the tyres and the floor. Costs one draw, and keeps the car on the road when corner shading is off
const under = (() => {
  const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
  const q = uv().sub(0.5).mul(2).abs(), e = smoothstep(0.25, 1, q.x).oneMinus().mul(smoothstep(0.25, 1, q.y).oneMinus()); m.colorNode = vec3(0, 0, 0); m.opacityNode = e.mul(0.72);
  const o = new THREE.InstancedMesh(g, m, 5); o.renderOrder = 1.6; o.frustumCulled = false; o.castShadow = o.receiveShadow = false; scene.add(o); return o;
})(), underM = new THREE.Matrix4(), underS = new THREE.Vector3(), underP = new THREE.Vector3(), underQ = new THREE.Quaternion();
function syncUnder() {
  const o = under, W = carMesh.wheels; o.visible = carMesh.root.visible && !isFlat(); if (!o.visible) return;
  o.position.copy(carMesh.root.position); o.quaternion.copy(carMesh.root.quaternion); let y = 0, x = 0, z0 = 1e9, z1 = -1e9, on = 0;
  for (let k = 0; k < 4; k++) { const p = W[k].pivot.position, c = veh.wheels[k].contact; if (c) { on++; y += p.y - veh.r; } x = Math.max(x, Math.abs(p.x)); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z);
    o.setMatrixAt(k, underM.compose(underP.set(p.x, p.y - veh.r + 0.025, p.z), underQ, underS.set(c ? 0.62 : 0, 1, c ? 0.95 : 0))); }
  o.setMatrixAt(4, underM.compose(underP.set(0, on ? y / on + 0.02 : 0, (z0 + z1) / 2), underQ, underS.set(on > 1 ? x * 2 + 1.1 : 0, 1, on > 1 ? z1 - z0 + 2.2 : 0))); o.instanceMatrix.needsUpdate = true;
}
function syncCar(dt, steerVis) {
  carMesh.root.position.copy(veh.pos); carMesh.root.quaternion.copy(veh.q);
  veh.animate(dt);
  upV.set(0, 1, 0).applyQuaternion(veh.q);
  const upY = Math.max(upV.y, 0.3);
  for (let k = 0; k < 4; k++) {
    const w = veh.wheels[k], m = carMesh.wheels[k];
    let y = m.baseY + (veh.rest - 0.13 - w.len);
    // tyres in contact sit exactly on the ground you can see (no sinking, no floating over physics-only bumps)
    tmpV.copy(w.mount).applyQuaternion(veh.q).add(veh.pos).addScaledVector(upV, -w.len);
    const gap = (tmpV.y - veh.r) - world.surfaceY(tmpV.x, tmpV.z, w.ri || carIdx);
    if (w.contact || gap < 0) y -= clamp(gap / upY, -0.2, 0.2);
    m.pivot.position.y = y;
    m.pivot.rotation.y = w.front ? (steerVis ?? veh.steerAngle) : 0;
    m.spin.rotation.x = w.spin;
  }
  syncUnder();
  if (carMesh.steer) { carMesh.steer((steerVis ?? veh.steerAngle) * 2.6); if ((dashT -= dt) <= 0) { dashT = 0.08; const v = Math.abs(veh.speed); carMesh.dash(String(Math.round(v * (S.units === 'mph' ? 2.237 : 3.6))), veh.gear < 0 || veh.speed < -0.5 ? 'R' : String(veh.gear), clamp((veh.rpm || 0) / (veh.redline || 8000), 0, 1)); } }
  carMesh.tailMat.emissiveIntensity = veh.brakeIn > 0.1 ? 4 : nightLevel > 0.5 ? 1.4 : 0.5;
}

// ---------------- stage loading ----------------
// ---- West Virginia: 220 real roads, four per county, loaded one county at a time
let WV = null; const wvCache = new Map(), REAL = {}; // REAL: each state's county index, by its data folder; WV: the one in use
const isWV = () => LOCATIONS[S.loc].real === true;
const realKey = () => LOCATIONS[S.loc].id; // 'wva' for West Virginia, so its saved best times still match
const realDir = () => LOCATIONS[S.loc].dir || 'wv';
// the county index of the chosen state; each state remembers its own county
function useReal(prev) {
  S.countyBy = S.countyBy || {};
  if (prev && LOCATIONS[prev] && LOCATIONS[prev].real === true) S.countyBy[LOCATIONS[prev].id] = S.county;
  if (!isWV()) return;
  WV = REAL[realDir()] || null;
  const c = S.countyBy[realKey()]; if (prev != null) S.county = c != null ? c : realKey() === 'wva' ? 19 : 0;
  if (WV && !WV[S.county]) S.county = 0;
}
const isWVI = () => LOCATIONS[S.loc].real === 'interstate';
let WVI = null; const wviCache = new Map();
const keepFew = (map, k, v, n) => { map.set(k, v); while (map.size > n) map.delete(map.keys().next().value); };
async function loadWVIndex() {
  for (const d of [...new Set(LOCATIONS.filter(l => l.real === true).map(l => l.dir || 'wv'))]) { try { const r = await fetch(`data/${d}/index.json`); if (r.ok) REAL[d] = await r.json(); } catch (e) { /* that state is missing */ } }
  useReal();
  try { const r = await fetch('data/wvi/index.json'); if (r.ok) WVI = await r.json(); } catch (e) { WVI = null; }
}
const decodeRoute = r => { if (!r.pts) { const d = r.d, pts = []; let x = d[0], z = d[1]; pts.push([x / 10, z / 10]); for (let k = 2; k < d.length; k += 2) { x += d[k]; z += d[k + 1]; pts.push([x / 10, z / 10]); } r.pts = pts; } return r; };
async function wviStage() {
  const f = WVI[S.stage].file;
  let r = wviCache.get(f);
  if (!r) { r = await (await fetch('data/wvi/' + f)).json(); keepFew(wviCache, f, r, 4); }
  return decodeRoute(r);
}
async function wvStage() {
  const c = WV[S.county], key = realDir() + '/' + c.file;
  let recs = wvCache.get(key);
  if (!recs) { recs = await (await fetch('data/' + key)).json(); keepFew(wvCache, key, recs, 5); }
  const r = recs[S.stage] || recs[0];
  if (!r.pts) { const d = r.d, pts = []; let x = d[0], z = d[1]; pts.push([x / 10, z / 10]); for (let k = 2; k < d.length; k += 2) { x += d[k]; z += d[k + 1]; pts.push([x / 10, z / 10]); } r.pts = pts; }
  return r;
}
const stageSeed = () => isWVI() ? (hashStr('wvi:' + S.stage) % 90000) + 10000 : isWV() ? (hashStr(realKey() + ':' + S.county + ':' + S.stage) % 90000) + 10000 : S.seed != null ? S.seed : (hashStr(LOCATIONS[S.loc].id + ':' + S.stage) % 90000) + 10000;
const stageName = () => isWVI() ? (WVI ? WVI[S.stage]?.name ?? '' : 'Interstate') : isWV() ? (WV ? `${WV[S.county].county}: ${WV[S.county].stages[S.stage]?.name ?? ''}` : LOCATIONS[S.loc].name) : S.seed != null ? `Stage ${S.seed}` : LOCATIONS[S.loc].stages[S.stage];
const stageKey = () => isWVI() ? `wvi-${S.stage}` : isWV() ? `${realKey()}-${S.county}-${S.stage}` : LOCATIONS[S.loc].id + '-' + stageSeed();
let building = false, pending = false, loadFails = 0;
// a stage that cannot be built is tried once more, then the first stage of Finland is loaded, and only then is the player asked
async function loadStage() {
  if (building) { pending = true; return; }
  try { await buildStage(); loadFails = 0; }
  catch (e) {
    console.warn('the stage could not be built', e); building = false; pending = false; loadFails++;
    if (loadFails === 1) return loadStage();
    if (loadFails === 2) { S.loc = 0; S.stage = 0; S.seed = null; if (champ) leaveChamp(); renderMenu(); return loadStage(); }
    $('gen').hidden = true; wantStart = false; goLabel(); if (carMesh) carMesh.root.visible = true; $('map').classList.remove('wait');
    ask('This stage did not load', 'The game could not build the road. Try again, or start the page afresh; your times and season are kept.', 'Try again', 'Reload the page', () => { loadFails = 0; loadStage(); }, () => location.reload());
  }
}
async function buildStage() {
  $('map').classList.add('wait'); $('survey').textContent = 'Drawing the map'; $('mapT').textContent = stageName(); sheet.stale();
  const mid = race && ['race', 'countdown', 'finished'].includes(state) ? { i: carIdx, t: rec.length } : null; // a graphics change in the middle of a stage
  building = true; toLoad = false; goLabel(); $('gen').hidden = false; under.visible = false; if (carMesh) carMesh.root.visible = false;
  let loc = LOCATIONS[S.loc], route = null;
  if (loc.real === 'interstate') {
    try { route = (await wviStage()).pts; }
    catch (e) { console.warn('Interstate run failed to load', e); S.loc = 0; loc = LOCATIONS[0]; renderMenu(); }
  } else if (loc.real) {
    try { const r = await wvStage(); route = r.pts; if (r.surface === 'tarmac') loc = { ...loc, ...WV_TARMAC }; }
    catch (e) { console.warn(LOCATIONS[S.loc].name + ' stage failed to load', e); S.loc = 0; loc = LOCATIONS[0]; renderMenu(); }
  }
  loc = seasonLoc(loc);
  await world.build({ loc, seed: stageSeed(), quality: Q, route }, (p, t) => { $('genBar').style.width = (p * 100) + '%'; $('genTxt').textContent = t; if (!booted) bootProg(0.25 + p * 0.7, t); });
  if (pending) { pending = false; building = false; return loadStage(); }
  // put the car on the new start line before anything simulates again; physics stays frozen until then
  skids.clear(); particles.clear();
  world.setArt(artNow()); stageGround = groundKey();
  applyAtmosphere();
  buildMinimap();
  if (mid) { carIdx = clamp(mid.i, 2, world.n - 3); resetCar(0); syncCar(0); } else placeAtStart();
  rig.init = false; flat.reset(); carMesh.root.visible = true;
  // settings changes held back during the last stage happen now, behind the loading screen
  if (pendingStep) { pendingStep = false; stepDown(); }
  if (S.quality === 'auto' && state !== 'boot') { const L = ['low', 'medium', 'high', 'ultra'], i = L.indexOf(qKey); if (!slowStage && goodSecs >= 45 && pr >= prMax - 0.01 && i >= 0 && i < (isTouch || weakGPU ? 1 : 2) && S.autoTop !== qKey) { S.autoAt = L[i + 1]; autoNext = true; } else if (slowStage && pr <= 0.75 * prMax && i > 0) { S.autoAt = S.autoTop = L[i - 1]; autoNext = true; } }
  if (S.autoRes !== false) if (slowStage) fewer(); else if (goodSecs >= 20 && pr < prMax) { pr = Math.min(prMax, pr + prMax * 0.08); S.resK = pr / prMax; applyPR(); } goodSecs = 0; sinceRes = 99; slowStage = false;
  // the drone and the people, animals and props along the road are compiled now too, so nothing stalls when they first appear
  if (window.RallyLife && !life) { life = window.RallyLife.create(THREE, scene); window.__apexLife = life; }
  if (life) { const p = camera.position, d = _v1.set(0, 0, -6).applyQuaternion(camera.quaternion); life.warm(p.x + d.x, p.y - 90, p.z + d.z); } // far under the ground: the stage can be seen beside the menu while this happens
  if (drone) { drone.attach(scene); drone.group.visible = true; drone.group.position.copy(veh.pos).y -= 90; drone.group.traverse(o => { o.frustumCulled = false; }); }
  try { await renderer.compileAsync(scene, viewCam()); } catch (e) {}
  if (life) life.unwarm(); if (drone) { drone.group.visible = false; drone.group.traverse(o => { o.frustumCulled = true; }); }
  building = false; if (!$('title').hidden || !$('menu').hidden) requestAnimationFrame(() => drawSheet(true));
  if (pending) { pending = false; return loadStage(); }
  $('gen').hidden = true; goLabel();
  renderSelInfo(); if (autoNext) { autoNext = false; if (state === 'menu') refreshQ(true); }
  if (wantStart && !toLoad) { wantStart = false; goLabel(); if (state === 'menu' && !champTab() && padUI() === $('menu')) startRace(); }
}

// ---------------- input ----------------
const input = {
  keys: new Set(), steer: 0, throttle: 0, brake: 0, hb: false, touch: {}, analog: false, gpPrev: [], camX: 0, camY: 0, lookBack: false,
  update(dt) {
    const k = this.keys, t = this.touch;
    let left = k.has('ArrowLeft') || k.has('KeyA') || t.left, right = k.has('ArrowRight') || k.has('KeyD') || t.right;
    let up = k.has('ArrowUp') || k.has('KeyW') || t.gas, down = k.has('ArrowDown') || k.has('KeyS') || t.brake;
    let hb = k.has('Space') || t.hb;
    let gs = 0, gt = 0, gb = 0, ga = false;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p || !p.connected) continue;
      const pressed = i => p.buttons[i]?.pressed && !this.gpPrev[i], released = i => !p.buttons[i]?.pressed && this.gpPrev[i];
      if (!padSeen) { padSeen = true; }
      const btn = i => !!p.buttons[i]?.pressed, dz = (v, d = 0.15) => Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d);
      if (p.buttons.some(b => b.pressed) || p.axes.some(a => Math.abs(a) > 0.5)) { padId = p.id; useDev('pad'); }
      const ui = padUI(), M = padMap(), DZ = S.pad.dz / 100, ST = S.pad.swap ? [2, 3, 0, 1] : [0, 1, 2, 3], act = n => pressed(M[n]), val = n => p.buttons[M[n]]?.value || 0;
      this.camX = 0; this.camY = 0; this.lookBack = false;
      if (bindOn) padBind(p, pressed);
      else if (state === 'replay' && !paused) padReplay(p, pressed, dt);
      else if (photo) padPhoto(p, pressed, dt, dz);
      else if (ui) padMenu(p, ui, pressed, dt);
      else {
        // driving, laid out as the original has it; every button can be moved in Settings, Controls
        const ax = p.axes[ST[0]] || 0, m = Math.abs(ax) > DZ ? (Math.abs(ax) - DZ) / (1 - DZ) : 0; gs = -Math.sign(ax) * Math.pow(m, 100 / S.pad.sens);
        gt = val('gas'); gb = val('brake'); const tz = S.pad.trig / 100;
        if (gt < tz) gt = 0; if (gb < tz) gb = 0; // resting triggers on some pads report a little pressure
        if (btn(M.hb)) hb = true;
        if (act('up')) shiftGear(1); if (act('down')) shiftGear(-1);
        // change view (hold it to go back to the first view); stopped with a puncture, it fits the spare instead
        if (act('view')) { if (veh && veh.flatTyre && state === 'race' && Math.abs(veh.speed) < 2) changeTyre(); else onKey('KeyC'); }
        if (btn(M.view)) { this.yT = (this.yT || 0) + dt; if (this.yT > 0.7 && !this.yDone) { this.yDone = true; firstView(); } } else { this.yT = 0; this.yDone = false; }
        this.camX = dz(p.axes[ST[2]] || 0); this.camY = dz(p.axes[ST[3]] || 0) * (S.pad.inv ? -1 : 1);
        this.lookBack = btn(M.back);
        for (const [n, c] of [['lights', 'KeyL'], ['wipe', 'KeyI'], ['reset', 'KeyR'], ['pause', 'Escape'], ['hud', 'KeyH'], ['mode', 'KeyT']]) if (act(n)) onKey(c);
        if (act('next')) stepCam(1); if (act('prev')) stepCam(-1); if (act('first')) firstView();
        if (Math.abs(gs) > 0.01 || gt > 0.02 || gb > 0.02) this.analog = true;
      }
      this.gpPrev = p.buttons.map(b => b.pressed);
      break;
    }
    if (t.slide) { gs = t.slide; this.analog = true; }
    const digital = (left ? 1 : 0) - (right ? 1 : 0);
    if (digital !== 0) this.analog = false; else if (this.analog && !ga && !gs && !pads.length && !t.slide) gs = 0;
    if (this.analog) this.steer += (gs - this.steer) * Math.min(1, dt * 20);
    else {
      const quick = veh ? 1 - (HELP[S.help] || HELP.some).keys * clamp((Math.abs(veh.speed) - 9) / 24, 0, 1) : 1; // keys go over more gently at speed
      const target = digital, rate = target === 0 ? 7 : (Math.sign(target) !== Math.sign(this.steer) ? 9 : 4.2 * quick);
      this.steer += clamp(target - this.steer, -rate * dt, rate * dt);
    }
    const thrT = Math.max(up ? 1 : 0, gt), brkT = Math.max(down ? 1 : 0, gb);
    this.throttle += clamp(thrT - this.throttle, -dt * 8, dt * 6);
    this.brake += clamp(brkT - this.brake, -dt * 10, dt * 8);
    this.hb = hb;
  },
};
addEventListener('keydown', e => {
  useDev('kbd'); const code = S.keys[e.code] || e.code, root = padUI();
  if (bindOn) { e.preventDefault(); keyBind(e.code); return; }
  if (/INPUT|TEXTAREA/.test(e.target.tagName) && !['Escape', 'Enter', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.code)) return;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) e.preventDefault();
  if (root && !photo) { if (menuKey(root, e.code, e.repeat)) { e.preventDefault(); return; } }
  if (!e.repeat) onKey(code);
  input.keys.add(code);
});
addEventListener('keyup', e => { input.keys.delete(S.keys[e.code] || e.code); input.keys.delete(e.code); });
addEventListener('blur', () => input.keys.clear());
for (const b of document.querySelectorAll('#touch button')) {
  const k = b.dataset.k;
  const on = e => { e.preventDefault(); useDev('touch'); input.touch[k] = true; b.classList.add('on'); try { b.setPointerCapture(e.pointerId); } catch (x) {} };
  const off = e => { input.touch[k] = false; b.classList.remove('on'); };
  b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off);
}

{ // the slider: as gentle as a stick
  const el = $('tS'), nub = el.firstElementChild, mv = e => { const r = el.getBoundingClientRect(); let v = clamp((e.clientX - r.left - r.width / 2) / (r.width * 0.34), -1, 1); if (S.tc.left) v = v; input.touch.slide = -Math.sign(v) * Math.pow(Math.abs(v), 1.3) || 0; nub.style.transform = `translateX(${v * r.width * 0.33}px)`; };
  el.addEventListener('pointerdown', e => { e.preventDefault(); useDev('touch'); try { el.setPointerCapture(e.pointerId); } catch (x) {} mv(e); }); el.addEventListener('pointermove', e => { if (e.buttons) mv(e); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, () => { input.touch.slide = 0; nub.style.transform = ''; });
}
// ---------------- who holds what: the prompts follow the last thing that was touched ----------------
const PADMAP = { gas: 7, brake: 6, hb: 1, up: 0, down: 2, view: 3, next: 12, prev: 13, first: 14, lights: 5, wipe: 4, back: 11, reset: 10, pause: 9, hud: 8, mode: 15 };
const PADNAMES = { gas: 'Throttle', brake: 'Brake, reverse', hb: 'Handbrake', up: 'Shift up', down: 'Shift down', view: 'Change view, fit the spare', next: 'Next view', prev: 'Previous view', first: 'First view', lights: 'Headlights', wipe: 'Wipers', back: 'Look back', reset: 'Reset to the road', pause: 'Pause', hud: 'Show or hide the readouts', mode: '2D or 3D' };
const padMap = () => ({ ...PADMAP, ...S.pad.map });
let dev = isTouch ? 'touch' : 'mouse', padId = '';
function useDev(d) { if (d === dev) return; dev = d; document.body.classList.toggle('touch', d === 'touch'); const driving = ['race', 'countdown', 'finished'].includes(state); $('touch').hidden = !(d === 'touch' && driving && !$('hud').hidden); if (d !== 'mouse' && d !== 'touch' && padUI() && !padFocus) padSetFocus(padStart(padUI())); }
addEventListener('pointerdown', e => useDev(e.pointerType === 'mouse' ? 'mouse' : 'touch'), true); addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) useDev('mouse'); });
document.body.classList.toggle('touch', dev === 'touch');
const brand = () => S.pad.glyph !== 'auto' ? S.pad.glyph : /054c|dualsense|dualshock|playstation|wireless controller/i.test(padId) ? 'ps' : /057e|nintendo|joy-con|pro controller/i.test(padId) ? 'nin' : 'xbox';
const SHAPE = { 0: '<path d="M2 2L13 13M13 2L2 13"/>', 1: '<circle cx="7.5" cy="7.5" r="5.8"/>', 2: '<path d="M2.2 2.2H12.8V12.8H2.2Z"/>', 3: '<path d="M7.5 1.8L13.6 12.6H1.4Z"/>' }, ARR = { 12: 'M7.5 2L13 9H2Z', 13: 'M7.5 13L2 6H13Z', 14: 'M2 7.5L9 2V13Z', 15: 'M13 7.5L6 13V2Z' };
const NAMES = { xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'LS', 'RS'], ps: ['', '', '', '', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3'], nin: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '+', 'LS', 'RS'] };
function glyph(i) { const b = brand(); if (ARR[i]) return `<i><svg viewBox="0 0 15 15" style="fill:currentColor;stroke:none"><path d="${ARR[i]}"/></svg></i>`; if (i < 4) return `<i class="o">${b === 'ps' ? `<svg viewBox="0 0 15 15">${SHAPE[i]}</svg>` : NAMES[b][i]}</i>`; return `<i>${NAMES[b][i] || i}</i>`; }
const capOf = c => { const k = Object.keys(S.keys).find(x => S.keys[x] === c) || c; return k.replace(/^Key|^Digit/, '').replace('ArrowUp', '↑').replace('ArrowDown', '↓').replace('ArrowLeft', '←').replace('ArrowRight', '→').replace('Escape', 'Esc').replace('ShiftLeft', 'Shift').replace('BracketLeft', '[').replace('BracketRight', ']'); }, cap = c => `<i>${capOf(c)}</i>`;
let promptKey = '';
function prompts() {
  const r = photo ? 'photo' : padUI()?.id || (state === 'replay' ? 'replay' : ''), k = [r, dev, brand(), pauseSet, champTab(), $('menu').hidden].join(); if (k === promptKey) return; promptKey = k; const P = dev === 'pad', row = (a, t) => `<span>${a}${t}</span>`; let h = '';
  if (dev === 'touch' || r === 'title' || !r) h = '';
  else if (r === 'photo') h = P ? row(glyph(2), 'Free camera') + row(glyph(3), 'Reset') + row(glyph(1), 'Back') : row(cap('Escape'), 'Back');
  else if (r === 'replay') h = P ? row(glyph(0), 'Pause') + row(glyph(6) + glyph(7), 'Rewind, forward') + row(glyph(1), 'Done') : row(cap('Escape'), 'Done');
  else { h = row(P ? glyph(0) : cap('Enter'), 'Select') + (r === 'menu' ? row(P ? glyph(4) + glyph(5) : cap('KeyQ') + cap('KeyE'), 'Pages') + row(P ? glyph(9) : cap('KeyF').replace('>F<', '>G<'), champTab() ? 'Drive' : 'Start') : row(P ? glyph(1) : cap('Escape'), r === 'pause' && !pauseSet ? 'Resume' : 'Back')); if (dev === 'mouse') h = ''; }
  $('prompts').innerHTML = h;
}
setInterval(prompts, 120);
function rumble(k, ms = 120) {window.Rumble&&Rumble.phone(k,ms); if (!S.pad.rumble || dev !== 'pad') return; try { const p = [...navigator.getGamepads()].find(x => x && x.connected); p?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: clamp(k, 0, 1) * S.pad.rumble, weakMagnitude: clamp(k * 0.7, 0, 1) * S.pad.rumble }); } catch (e) { /* no motors */ } }
addEventListener('gamepaddisconnected', () => { if (dev !== 'pad') return; useDev(isTouch ? 'touch' : 'kbd'); if (['race', 'countdown'].includes(state) && !paused) { setPaused(true); $('pauseSub').textContent = 'The controller is gone. Plug it back in, or carry on with the keyboard.'; } });

// ---------------- moving round the menus: controller, arrow keys and mouse share one focus ----------------
let padSeen = false, padFocus = null;
const padNav = { dir: null, t: 0 };
function padUI() {
  for (const id of ['ask', 'bind', 'credits', 'title', 'results', 'pause']) if (!$(id).hidden) return $(id);
  if (state === 'menu' && !$('menu').hidden) return $('menu');
  return null;
}
function padItems(root) { return [...root.querySelectorAll('button, input, textarea')].filter(b => !b.disabled && b.offsetParent !== null && b.getClientRects().length); }
function padSetFocus(el, quiet) {
  if (padFocus && padFocus !== el) padFocus.classList.remove('padf');
  padFocus = el; if (!el) return;
  el.classList.add('padf'); if (!quiet) { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } note(el);
}
const byPlace = (a, b) => { const r = a.getBoundingClientRect(), q = b.getBoundingClientRect(); return (r.top - q.top) || (r.left - q.left); };
function padTop(box) { const pane = box.querySelector('.pane:not([hidden])') || box; for (const p of pane.querySelectorAll('.page')) p.scrollTop = 0; const on = pane.querySelector('.loc.on, .car.on, .pick .on, .set'); return on && on.offsetParent ? on : padItems(pane).filter(b => !b.closest('#tabs, #setTabs')).sort(byPlace)[0] || null; }
function padStart(root) { if (root.id === 'menu') return padTop($('menu')) || $('goBtn'); if (root.id === 'pause' && pauseSet) return padTop($('pSet')) || $('pSetBack'); return root.querySelector('.go') || padItems(root).sort(byPlace)[0]; }
function padMove(root, dx, dy) {
  const items = padItems(root);
  if (!padFocus || !root.contains(padFocus) || padFocus.offsetParent === null) { padSetFocus(padStart(root)); return; }
  if (dx && padFocus.id === 'survey') { sheet.move(dx); return; }
  if (dx && padFocus.classList.contains('set') && !padFocus.classList.contains('act')) { change(padFocus, dx); return; }
  const a = padFocus.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2; let best = null, bs = Infinity;
  for (const b of items) {
    if (b === padFocus) continue;
    const r = b.getBoundingClientRect(), bx = r.left + r.width / 2, by = r.top + r.height / 2, gapA = dx ? (dx > 0 ? r.left - a.right : a.left - r.right) : (dy > 0 ? r.top - a.bottom : a.top - r.bottom);
    if (gapA < -6) continue; const over = dx ? Math.min(a.bottom, r.bottom) - Math.max(a.top, r.top) : Math.min(a.right, r.right) - Math.max(a.left, r.left), across = over > 2 ? 0 : dx ? Math.abs(by - ay) : Math.abs(bx - ax);
    const sc = Math.max(0, gapA) + across * 2.6 + (dx ? Math.abs(by - ay) : Math.abs(bx - ax)) * 0.15 + (b.closest('.page') === padFocus.closest('.page') ? 0 : 60);
    if (sc < bs) { bs = sc; best = b; }
  }
  if (best) padSetFocus(best);
}
function padTab(d) {
  if (pauseSet || (!$('tab-opts').hidden && $('menu').contains($('tab-opts')) && padFocus && padFocus.closest('#setList, #setTabs'))) { const T = [...$('setTabs').children], i = T.findIndex(t => t.classList.contains('on')), n = i + d; if (pauseSet || (n >= 0 && n < T.length)) { T[(n + T.length) % T.length].click(); padSetFocus($('setList').querySelector('.set')); return; } }
  const tabs = [...$('tabs').children], i = tabs.findIndex(t => t.classList.contains('on')), t = tabs[(i + d + tabs.length) % tabs.length]; t.click();
  padSetFocus(padTop($('tab-' + t.dataset.tab)) || t);
}
function padPress(el) {
  if (el.tagName !== 'BUTTON') { if (el.id === 'seed' && dev === 'pad') keypad(); else el.focus(); return; }
  const parent = el.parentElement, data = { ...el.dataset }, keys = Object.keys(data), id = el.id;
  el.click();
  if (!document.contains(el) && parent && keys.length) { // the list was redrawn: find the same choice again
    const again = [...(document.contains(parent) ? parent : document).querySelectorAll('button')].find(b => keys.every(k => b.dataset[k] === data[k]));
    if (again) padSetFocus(again);
  }
}
function goBack(root) {
  if (root.id === 'ask') $('askN').click(); else if (root.id === 'credits') closeCredits(); else if (root.id === 'bind') $('bindDone').click(); else if (root.id === 'pause') { if (pauseSet) pauseSettings(false); else { padSetFocus(null); setPaused(false); } }
  else if (root.id === 'results') { padSetFocus(null); $('rMenu').click(); } else if (root.id === 'menu') padSetFocus([...$('tabs').children].find(t => t.classList.contains('on')));
}
const DIRS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
function menuKey(root, code, again) {
  if (root.id === 'title') { if (!again) titleGo(); return true; }
  const typing = /INPUT|TEXTAREA/.test(document.activeElement?.tagName || '');
  if (DIRS[code]) { if (typing) { if (DIRS[code][0]) return false; document.activeElement.blur(); } padMove(root, ...DIRS[code]); return true; }
  if (again) return code === 'Enter' || code === 'Space';
  if (code === 'Enter' || (code === 'Space' && !typing)) { if (typing) { document.activeElement.blur(); return true; } if (padFocus && root.contains(padFocus) && padFocus.offsetParent) padPress(padFocus); else padSetFocus(padStart(root)); return true; }
  if (code === 'Escape' || (code === 'Backspace' && !typing)) { if (typing) document.activeElement.blur(); goBack(root); return true; }
  if (root.id === 'menu' && !typing) { if (code === 'KeyQ') { padTab(-1); return true; } if (code === 'KeyE') { padTab(1); return true; } if (code === 'KeyG') { padSetFocus(null); $('goBtn').click(); return true; } if (code === 'KeyT') return false; }
  if (root.id === 'pause' && pauseSet && (code === 'KeyQ' || code === 'KeyE')) { padTab(code === 'KeyQ' ? -1 : 1); return true; }
  return root.id !== 'menu' && root.id !== 'pause';
}
function padMenu(p, root, pressed, dt) {
  if (root.id === 'title') { if (p.buttons.some((b, i) => pressed(i))) titleGo(); return; }
  const ax = p.axes[0] || 0, ay = p.axes[1] || 0; let dir = null;
  if (p.buttons[12]?.pressed || ay < -0.55) dir = 'u'; else if (p.buttons[13]?.pressed || ay > 0.55) dir = 'd';
  else if (p.buttons[14]?.pressed || ax < -0.55) dir = 'l'; else if (p.buttons[15]?.pressed || ax > 0.55) dir = 'r';
  const go = d => padMove(root, d === 'l' ? -1 : d === 'r' ? 1 : 0, d === 'u' ? -1 : d === 'd' ? 1 : 0);
  if (dir !== padNav.dir) { padNav.dir = dir; padNav.t = 0.36; if (dir) go(dir); } else if (dir) { padNav.t -= dt; if (padNav.t <= 0) { padNav.t = 0.1; go(dir); } }
  const ry = p.axes[3] || 0; if (Math.abs(ry) > 0.2) { const pane = padFocus?.closest('.page') || root.querySelector('.page, .card'); if (pane) pane.scrollTop += ry * dt * 1100; }
  const fresh = !padFocus || !root.contains(padFocus) || padFocus.offsetParent === null;
  if (fresh && (pressed(0) || pressed(1))) { padSetFocus(padStart(root)); return; } // the first press only shows where you are
  if (pressed(0) && !fresh) { padPress(padFocus); return; }
  if (pressed(1)) { goBack(root); return; }
  if (root.id === 'menu') { if (padFocus && padFocus.id === 'survey' && Math.abs(p.axes[2] || 0) > 0.3) sheet.move(Math.sign(p.axes[2]) * dt * 3); if (pressed(4)) padTab(-1); if (pressed(5)) padTab(1); if (pressed(9)) { padSetFocus(null); $('goBtn').click(); } if (pressed(3)) $('randBtn').click(); }
  else if (root.id === 'pause') { if (pauseSet) { if (pressed(4)) padTab(-1); if (pressed(5)) padTab(1); } if (pressed(9)) { padSetFocus(null); setPaused(false); } }
  else if (root.id === 'results' && pressed(9)) { padSetFocus(null); (champLast ? $('rNext') : $('rRetry')).click(); }
}
addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const b = e.target.closest && e.target.closest('button'); if (b && b !== padFocus && padUI()?.contains(b)) padSetFocus(b, true); });

// ---------------- questions, the controller page, the number pad ----------------
let askYes = null, askNo = null;
function ask(title, text, yes, no, go, o = {}) { $('askT').textContent = title; $('askP').textContent = text; $('askY').textContent = yes; $('askN').textContent = no; $('askN').hidden = !no; $('askX').hidden = o.text == null; $('askX').value = o.text || ''; askYes = go; askNo = o.no; $('ask').hidden = false; const back = padFocus; ask.back = back; padSetFocus(o.safe === false ? $('askY') : $('askN')); if (o.text) { $('askX').select(); } }
const askEnd = f => { $('ask').hidden = true; const v = $('askX').value; padSetFocus(ask.back && document.contains(ask.back) ? ask.back : null); f && f(v); };
$('askY').onclick = () => { const f = askYes; if (f && f.keep) { f($('askX').value); return; } askEnd(f); }; $('askN').onclick = () => askEnd(askNo);
let bindOn = false, bindWhat = null, bindKind = 'pad', bindIdle = null;
const KEYNAMES = { KeyW: 'Throttle', KeyS: 'Brake, reverse', KeyA: 'Steer left', KeyD: 'Steer right', Space: 'Handbrake', KeyE: 'Shift up', KeyQ: 'Shift down', KeyV: 'Next view', Digit0: 'First view', KeyB: 'Look back', KeyR: 'Reset to the road (+5 s)', KeyL: 'Headlights', KeyI: 'Wipers', KeyJ: 'Change a tyre (stopped)', KeyK: 'Cutaway', KeyT: '2D or 3D', KeyH: 'Show or hide the readouts', KeyF: 'Frame rate', BracketLeft: 'Previous film look', BracketRight: 'Next film look', KeyP: 'Pause' };
function bindDraw() {
  const P = bindKind === 'pad', M = padMap(); $('bindT').textContent = P ? 'Controller' : 'Keys'; $('bindP').textContent = bindWhat ? (P ? 'Press the button for: ' + PADNAMES[bindWhat] : 'Press the key for: ' + KEYNAMES[bindWhat]) : P ? (padId ? padId.slice(0, 70) : 'Press any button on the controller.') : 'Pick an action, then press its new key. Two keys change places.';
  $('bindBody').innerHTML = (P ? '<div class="test" id="padTest"></div>' : '') + Object.entries(P ? PADNAMES : KEYNAMES).map(([k, n]) => `<button class="set${bindWhat === k ? ' on' : ''}" data-b="${k}"><span class="sn">${n}</span><span class="sv" style="display:block">${bindWhat === k ? '…' : P ? glyph(M[k]) : cap(k)}</span></button>`).join('');
}
function openBind(kind) { bindKind = kind; bindWhat = null; $('bind').hidden = false; bindDraw(); padSetFocus($('bindBody').querySelector('.set')); clearInterval(bindIdle); bindIdle = setInterval(padShow, 50); }
function padShow() { const el = $('padTest'); if (!el) return; const p = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find(x => x && x.connected); if (!p) { el.textContent = 'No controller is answering yet. Press any button on it.'; return; } const st = (x, y) => `<span class="stick"><i style="transform:translate(${x * 26}px,${y * 26}px)"></i></span>`; el.innerHTML = st(p.axes[0] || 0, p.axes[1] || 0) + st(p.axes[2] || 0, p.axes[3] || 0) + p.buttons.map((b, i) => `<span class="${b.pressed || b.value > 0.1 ? 'dn' : ''}">${i < 16 ? glyph(i).replace(/<\/?i[^>]*>/g, '') : i}${b.value > 0.02 && b.value < 0.98 ? ' ' + Math.round(b.value * 100) : ''}</span>`).join(''); }
$('bindBody').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.n != null) { padKey(b.dataset.n); return; } setTimeout(() => { bindWhat = b.dataset.b; bindOn = true; bindDraw(); }, 0); });
function padBind(p, pressed) { if (bindKind !== 'pad' || !bindWhat) return; const i = p.buttons.findIndex((b, k) => pressed(k)); if (i < 0) return; const M = padMap(), other = Object.keys(M).find(k => M[k] === i && k !== bindWhat); if (other) S.pad.map[other] = M[bindWhat]; S.pad.map[bindWhat] = i; endBind(); }
function keyBind(code) { const k = bindWhat; if (code === 'Escape') return endBind(); if (bindKind !== 'key') return; /* the key pressed now does what k does; the old key takes over what this one did */ const was = Object.keys(S.keys).find(x => S.keys[x] === k) || k, did = S.keys[code] || code; if (code !== was) { S.keys[code] = k; S.keys[was] = did; for (const x of Object.keys(S.keys)) if (S.keys[x] === x) delete S.keys[x]; } endBind(); }
function endBind() { const k = bindWhat; bindWhat = null; bindOn = false; saveSettings(); bindDraw(); padSetFocus($('bindBody').querySelector(`[data-b="${k}"]`)); }
$('bindDone').onclick = () => { if (bindKind === 'num') { S.seed = clamp(parseInt(num || '0', 10) || 0, 0, 999999999); saveSettings(); renderStageList(); renderSelInfo(); scheduleLoad(); } $('bind').hidden = true; $('bindReset').hidden = false; clearInterval(bindIdle); bindWhat = null; bindOn = false; padSetFocus(padStart(padUI() || $('menu'))); promptKey = ''; };
$('bindReset').onclick = () => { if (bindKind === 'pad') S.pad.map = {}; else S.keys = {}; saveSettings(); bindDraw(); };
let num = ''; function keypad() { bindKind = 'num'; num = ''; $('bind').hidden = false; $('bindT').textContent = 'Stage code'; $('bindP').textContent = '–'; $('bindReset').hidden = true; $('bindBody').innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(n => `<button class="ghostbtn" data-n="${n}">${n}</button>`).join('') + '<button class="ghostbtn" data-n="x">Delete</button>'; padSetFocus($('bindBody').querySelector('button')); }
function padKey(n) { num = n === 'x' ? num.slice(0, -1) : (num + n).slice(0, 9); $('bindP').textContent = num || '–'; }
function closeCredits() { $('credits').hidden = true; padSetFocus(credits.back && document.contains(credits.back) ? credits.back : null); }
function credits(html) { credits.back = padFocus; $('crBody').innerHTML = html + '<div class="btns"><button class="go">Back</button></div>'; $('credits').hidden = false; $('crBody').scrollTop = 0; $('crBody').querySelector('.go').onclick = closeCredits; padSetFocus($('crBody').querySelector('.go'), true); }

// ---------------- camera rig ----------------
// ---------------- camera rig: 324 views from cameras.js ----------------
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q1 = new THREE.Quaternion(), _m1 = new THREE.Matrix4(), _o = new THREE.Vector3(), _upY = new THREE.Vector3(0, 1, 0);
const rig = {
  pos: new THREE.Vector3(), yaw: 0, shake: 0, init: false, orbit: 0, mountQ: new Map(), trk: null,
  update(dt, idx) {
    const spec = CAMS[idx] || CAMS[0];
    const p = veh.pos, q = veh.q, vv = veh.vel;
    const fw = _v1.set(0, 0, 1).applyQuaternion(q);
    const yawCar = Math.atan2(fw.x, fw.z), sp = Math.hypot(vv.x, vv.z);
    const yawVel = sp > 3 ? Math.atan2(vv.x, vv.z) : yawCar;
    const target = yawCar + wrapAngle(yawVel - yawCar) * (spec.follow ?? 0.38) * clamp(sp / 12, 0, 1);
    if (!this.init) this.yaw = target;
    this.yaw += wrapAngle(target - this.yaw) * Math.min(1, dt * 5);
    const sh = this.shake * S.acc.shake / 100; this.shake *= Math.exp(-dt * 6);
    const n = performance.now() / 1000;
    const jx = (Math.sin(n * 37) + Math.sin(n * 53)) * 0.5 * sh, jy = (Math.sin(n * 41) + Math.sin(n * 29)) * 0.5 * sh;
    const rush = clamp(sp / 55, 0, 1), turnR = clamp((this.turn = (this.turn || 0) + ((veh.ang ? veh.ang.y : 0) - (this.turn || 0)) * Math.min(1, dt * 4)), -1.2, 1.2);
    const push = this.push = (this.push || 0) + (clamp(((sp - (this.lastSp ?? sp)) / Math.max(dt, 1e-3)) / 12, -1, 1) - (this.push || 0)) * Math.min(1, dt * 2.5); this.lastSp = sp;
    let fov = 58 + Math.pow(rush, 0.8) * 20;
    const dx = Math.sin(this.yaw), dz = Math.cos(this.yaw);
    const sk = Math.max(1, veh.dims.L / 4.2); // big vehicles: pull the outside cameras back and up
    const follow = (want, k, ky = k * 0.5) => {
      if (!this.init) this.pos.copy(want);
      const a = 1 - Math.exp(-dt * k), b = 1 - Math.exp(-dt * ky);
      this.pos.x += (want.x - this.pos.x) * a; this.pos.z += (want.z - this.pos.z) * a; this.pos.y += (want.y - this.pos.y) * b;
      const g = world.height(this.pos.x, this.pos.z) + 0.45; if (this.pos.y < g) this.pos.y = g;
      camera.position.copy(this.pos);
    };
    switch (spec.t) {
      case 'chase': {
        // the camera drops back under power and closes up on the brakes, looks into the bend, leans with it, and trembles with the road
        const D = spec.d * (1 + push * 0.07 + rush * 0.05), rough = rush * (world.loc && world.loc.surface === 'tarmac' ? 0.35 : 1);
        follow(_v2.set(p.x - dx * D * sk - dz * (spec.side || 0) * sk, p.y + spec.h * sk, p.z - dz * D * sk + dx * (spec.side || 0) * sk), spec.k);
        camera.position.x += jx * 0.05; camera.position.y += jy * 0.05;
        camera.position.y += Math.sin(n * 61) * Math.sin(n * 23) * rough * 0.014 * S.acc.shake / 100; { const side = turnR * rush * 2.4; camera.lookAt(p.x + dx * 3 * sk + dz * side, p.y + 0.85 * sk * Math.min(1, spec.h / 1.5), p.z + dz * 3 * sk - dx * side); } camera.rotateZ(-turnR * rush * 0.05);
        if (spec.fov) fov = spec.fov + clamp(sp / 55, 0, 1) * 6;
        break;
      }
      case 'orbit': {
        const yw = this.yaw + spec.yaw;
        follow(_v2.set(p.x - Math.sin(yw) * spec.d * sk, p.y + spec.h * sk, p.z - Math.cos(yw) * spec.d * sk), 9);
        camera.lookAt(p.x, p.y + (spec.lookH ?? 0.35), p.z); fov = spec.fov || 52;
        break;
      }
      case 'heli': {
        const rx = -dz, rz = dx; // right of travel
        follow(_v2.set(p.x - dx * spec.back + rx * spec.side, p.y + spec.h, p.z - dz * spec.back + rz * spec.side), 2.5, 1.5);
        camera.lookAt(p.x, p.y, p.z); fov = spec.fov || 45;
        break;
      }
      case 'drone':
        if (drone) { fov = drone.view(camera, { x: p.x, y: p.y, z: p.z, yaw: yawCar }); break; }
        follow(_v2.set(p.x - dx * 10, p.y + 6, p.z - dz * 10), 3); camera.lookAt(p.x, p.y, p.z); fov = 50;
        break;
      case 'top':
        follow(_v2.set(p.x, p.y + spec.h, p.z), 6, 6);
        camera.up.set(dx, 0, dz); camera.lookAt(p.x + dx * 0.01, p.y, p.z + dz * 0.01); camera.up.set(0, 1, 0);
        fov = 50;
        break;
      case 'track': {
        const s = world.along(p.x, p.z, carIdx), k = Math.floor((s + spec.spacing * 0.3) / spec.spacing);
        if (!this.trk || this.trk.k !== k || this.trk.spacing !== spec.spacing) {
          const cs = clamp(k * spec.spacing + spec.spacing * 0.4, 0, world.S[world.n - 1]), i = clamp(Math.round(cs / 2), 0, world.n - 1);
          const sideS = k % 2 ? 1 : -1, h = world.HD[i], lat = sideS * (world.hw + 2.6 + (k % 3) * 1.2); // inside the tree line
          const x = world.X[i] - Math.cos(h) * lat, z = world.Z[i] + Math.sin(h) * lat;
          this.trk = { k, spacing: spec.spacing, pos: new THREE.Vector3(x, world.height(x, z) + 1.5 + (k % 4) * 0.9, z) };
        }
        camera.position.copy(this.trk.pos); camera.lookAt(p.x, p.y + 0.3, p.z);
        fov = clamp(2 * Math.atan(spec.zoom / camera.position.distanceTo(p)) * 180 / Math.PI, 6, 60);
        break;
      }
      default: { // onboard mounts, rigid to the body
        let mq = this.mountQ.get(spec);
        if (!mq) {
          _m1.lookAt(_o.set(0, 0, 0), _v2.set(spec.look[0], spec.look[1], spec.look[2]), _upY); // camera looks along +look
          mq = new THREE.Quaternion().setFromRotationMatrix(_m1); this.mountQ.set(spec, mq);
        }
        const off = spec.p(veh.dims);
        camera.position.set(off[0], off[1], off[2]).applyQuaternion(q).add(p);
        camera.quaternion.copy(q).multiply(mq);
        camera.rotateX(jy * 0.004); camera.rotateZ(jx * 0.004);
        fov = (spec.fov || 64) + clamp(sp / 55, 0, 1) * 8;
      }
    }
    this.init = true;
    this.setFov(lerp(camera.fov, fov, Math.min(1, dt * 3)));
  },
  setFov(f) { if (Math.abs(f - camera.fov) > 0.05) { camera.fov = f; camera.updateProjectionMatrix(); updatePointScale(); } },
};

// ---------------- game state ----------------
let testLook = null; // test hook: point the camera along a direction
let state = 'boot', booted = false, paused = false, photo = false, hudOff = false;
let oobT = 0, flyT = 0, lastFly = '', race = null, rec = [], recT = 0, ghost = null, replay = null, cdT = 0, noteIdx = 0, finT = 0, flipT = 0, lastBeep = 0;
const DT = 1 / 240, REC_MAX = 11 * 20 * 60 * 15; // a run is recorded for up to 15 minutes
let acc = 0, clockT = 0;
// render interpolation: physics runs at a fixed 240 Hz, the screen at whatever the display does (60, 120, 144...).
// Each frame shows the car where it is between the last two physics steps, so it moves the same distance every
// frame instead of 3 steps one frame and 5 the next. The physics state is put back before the next steps.
const ip = { prevP: new THREE.Vector3(), prevQ: new THREE.Quaternion(), physP: new THREE.Vector3(), physQ: new THREE.Quaternion(), shownP: new THREE.Vector3(), shownQ: new THREE.Quaternion(), on: false };
function restorePhysics() {
  if (!ip.on || !veh) return; ip.on = false;
  if (veh.pos.equals(ip.shownP) && veh.q.equals(ip.shownQ)) { veh.pos.copy(ip.physP); veh.q.copy(ip.physQ); } // unless something placed the car meanwhile
}
function showInterpolated() {
  const a = acc / DT;
  if (ip.disabled || ip.prevP.distanceToSquared(veh.pos) > 25) return; // a reset or teleport: show where it is now
  ip.physP.copy(veh.pos); ip.physQ.copy(veh.q);
  veh.pos.lerpVectors(ip.prevP, ip.physP, a); veh.q.slerpQuaternions(ip.prevQ, ip.physQ, a);
  ip.shownP.copy(veh.pos); ip.shownQ.copy(veh.q); ip.on = true;
}
const fmt = t => { if (t == null || !isFinite(t)) return '–'; const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`; };
const fmtD = d => (d < 0 ? '−' : '+') + Math.abs(d).toFixed(2);

function showMsg(html, ms = 1200) { const el = $('hMsg'); el.innerHTML = html; clearTimeout(showMsg.t); if (ms) showMsg.t = setTimeout(() => { el.innerHTML = ''; }, ms); }

// a damaged best time or ghost is left out instead of breaking the stage
function bestFor(key) {
  const b = store.get('best.' + key, null); if (!b || typeof b !== 'object' || !(b.t > 0) || !Number.isFinite(b.t)) return null;
  if (b.g && !(Array.isArray(b.g) && b.g.length >= 22 && b.g.length % 11 === 0 && b.g.every(Number.isFinite) && CARS[b.car])) b.g = null;
  if (b.splits && !Array.isArray(b.splits)) b.splits = null; return b;
}
const seasonNow = () => { const v = store.get('season', null); if (!v) return null; try { if (v.done || (CARS[v.car] && Array.isArray(v.rounds) && Array.isArray(v.results) && v.rally && v.rounds.every(r => LOCATIONS.some(l => l.id === r.loc)) && stageOf(v))) { if (v.done) pointsTable(v); return v; } } catch (e) { /* damaged */ } store.set('season', null); return null; };
const GHOSTS = 8; // ghosts are the big part of a save, and every game on the site shares the same few megabytes
function saveBest(key, data) {
  const had = store.get('ghostKeys', []), list = (Array.isArray(had) ? had : []).filter(k => k !== key); list.push(key);
  // the oldest ghosts go; the times themselves always stay
  const drop = () => { const old = list.shift(), b = store.get('best.' + old, null); if (b && b.g) { b.g = null; store.set('best.' + old, b); } };
  while (list.length > GHOSTS) drop();
  while (!store.set('best.' + key, data)) { if (list.length > 1) drop(); else if (data.g) data.g = null; else break; }
  store.set('ghostKeys', list);
}

// ---- rivals: a field of eleven on every stage, and the championship they are fought over in (rivals.js)
let field = null, posT = 0, champ = null, champLast = null, prevPick = null;
const medal = (p) => p === 1 ? 'gold' : p === 2 ? 'silver' : p === 3 ? 'bronze' : '';
const board = (rows, val) => `<table class="board">${rows.map(r => `<tr class="${r.id === 'me' ? 'me' : ''}"><td class="p ${medal(r.p)}">${r.p}</td><td>${r.name}</td><td class="nat">${r.nat || ''}</td><td class="v">${val(r)}</td></tr>`).join('')}</table>`;
const timeBoard = (rows) => board(rows, r => r.p === 1 ? fmt(r.t) : '+' + (r.t - rows[0].t).toFixed(2));
const stageRows = (t) => order([...field.list.map(d => ({ id: d.id, name: d.name, nat: d.nat, t: d.time })), { id: 'me', name: 'You', nat: '', t }]);
function renderChamp() {
  const sv = seasonNow(), C = $('champBody'); if (!C) return;
  const seg = (id, val, opts) => `<div class="pick" id="${id}">${opts.map(([v, n, t, p]) => `<button class="chip${v === val ? ' on' : ''}" data-v="${v}">${p}<span><b>${n}</b><small>${t}</small></span></button>`).join('')}</div>`;
  if (!sv) { S.season = CUPS[S.season] ? S.season : 'sprint'; C.innerHTML = `<div class="lbl">Length</div>${seg('chLen', S.season, Object.entries(CUPS).map(([k, v]) => [k, v.name, v.note, PICS.length(k, { n: parseInt(v.note, 10) || 4 })]))}<div class="lbl">Rivals</div>${seg('chLvl', LEVELS[S.level] ? S.level : 'club', Object.entries(LEVELS).map(([k, v]) => [k, v.name, `Quickest is ${Math.round((v.k - 1) * 100)}% off a perfect run`, PICS.level(k)]))}<div class="lbl">Your car</div><div class="pick"><button class="chip" id="chCar"><span class="car-pic">${outline(CARS[S.car], 's')}</span><span><b>${esc(CARS[S.car].name)}</b><small>You keep it all season, and your rivals drive the same class. Choose here to change it.</small></span></button></div><p class="hint">Times add up over each rally. The ten quickest score 25, 18, 15, 12, 10, 8, 6, 4, 2 and 1 points. Your place is saved after every stage.</p>`; return; }
  const nx = !sv.done && stageOf(sv), pt = pointsTable(sv);
  C.innerHTML = `<div class="lbl">${sv.done ? 'Final standings' : 'Rounds'}</div><ol class="rounds">${sv.rounds.map((r, i) => { const l = LOCATIONS.find(x => x.id === r.loc), done = sv.results[i]; return `<li class="${done ? 'done' : i === sv.round && !sv.done ? 'now' : ''}"><b>${esc(l.name)}</b><span>${done ? 'P' + done.p : i === sv.round ? `Stage ${sv.stage + 1} of ${r.n} next` : ''}</span></li>`; }).join('')}</ol>${Object.keys(sv.rally).length ? `<div class="lbl">This rally so far</div>${timeBoard(rallyTable(sv))}` : ''}<div class="lbl">Championship</div>${board(pt, r => r.pts + ' pts')}<div class="chips" style="margin-top:12px"><button class="chip" id="chDrop">${sv.done ? 'Start a new season' : 'Abandon this season'}</button></div>`;
}
const champTab = () => $('tabs').querySelector('[data-tab="champ"]').classList.contains('on');
// Start can be pressed while the stage is still being made: the race then begins as soon as it is ready. A second press takes it back
let toLoad = false, wantStart = false;
function goLabel() { const sv = seasonNow(); if (champTab()) wantStart = false; $('goBtn').disabled = champTab() && building; $('goBtn').classList.toggle('wait', wantStart); $('goBtn').textContent = !champTab() ? (wantStart ? 'Starting soon' : 'Start stage') : !sv ? 'Start season' : sv.done ? 'New season' : 'Drive ' + LOCATIONS.find(x => x.id === sv.rounds[sv.round].loc).name; }
async function champGo() {
  let sv = seasonNow();
  if (sv && sv.done) { store.set('season', null); renderChamp(); goLabel(); return; }
  if (!sv) { sv = newSeason(S.season || 'sprint', LEVELS[S.level] ? S.level : 'club', S.car); store.set('season', sv); }
  const st = stageOf(sv); if (!prevPick) prevPick = { loc: S.loc, stage: S.stage, seed: S.seed, time: S.time, car: S.car };
  champ = sv; const prev = S.loc; S.loc = LOCATIONS.findIndex(l => l.id === st.loc); useReal(prev); S.stage = st.stage % LOCATIONS[S.loc].stages.length; S.seed = null; S.time = st.tod;
  $('results').hidden = true; $('menu').hidden = true;
  if (S.car !== sv.car && CARS[sv.car]) { S.car = sv.car; await spawnCar(); }
  await loadStage(); while (building) await new Promise(r => setTimeout(r, 60));
  if (!champ || !$('ask').hidden) { $('menu').hidden = false; return; }
  startRace();
}
function leaveChamp() { champ = null; champLast = null; if (!prevPick) return; const c = S.car, p = prevPick; prevPick = null; Object.assign(S, p); saveSettings(); if (c !== S.car) spawnCar(); useReal(-1); scheduleLoad(); }

function startRace() {
  sheet.reset();
  mud.level = 0; mud.shown = -1; mudTick(0);
  audio.init(); audio.setMuted(!S.sound); audio.voice = S.voice; audio.setEngine(carCls.sound, carCls);
  $('menu').hidden = true; $('results').hidden = true; $('pause').hidden = true; $('replayBar').hidden = true;
  $('title').hidden = true; $('hud').hidden = false; $('touch').hidden = dev !== 'touch'; padSetFocus(null); promptKey = '';
  camera.clearViewOffset();
  skids.clear(); particles.clear();
  placeAtStart();
  race = { t: 0, pen: 0, splits: [], top: 0, s: world.startS - 10, resets: 0 };
  rec = []; recT = 0; noteIdx = 0; finT = 0; flipT = 0;
  field = null; $('hPos').hidden = true; posT = 0;
  if (S.level !== 'off' || champ) try { const par = parTimes(world, carCls, carDef, (wxNow().grip || 1) * (world.loc.wet || (wxNow().rain || 0) > 0.2 ? 0.95 : 1)); field = makeField(par, world, champ ? champ.level : S.level, stageSeed() + (champ ? champ.seed : 0)); race.par = par.total; $('hPos').hidden = false; $('hPos').textContent = ''; } catch (e) { console.warn('rivals', e); }
  const b = bestFor(stageKey());
  ghost = b && b.g ? b : null;
  if (ghost) {
    if (ghostDefIdx !== ghost.car || !ghostMesh) {
      if (ghostMesh) { scene.remove(ghostMesh.root); disposeObj(ghostMesh.root); }
      { const gd = CARS[ghost.car] || CARS[0], gopt = { ghost: true, fwdBias: classModel(gd.cls).fwdBias }, ok = isModelCar(gd) && modelReady(gd);
        ghostMesh = ok ? buildModelCar(gd, gopt) : buildCar(gd, gopt); ghostDefIdx = isModelCar(gd) && !ok ? -1 : ghost.car; if (isModelCar(gd) && !ok) loadModel(gd).catch(() => {}); }
      scene.add(ghostMesh.root);
    }
    ghostMesh.root.visible = true;
  } else if (ghostMesh) ghostMesh.root.visible = false;
  $('hGhost').style.display = ghost ? 'block' : 'none';
  $('hStage').textContent = `${LOCATIONS[S.loc].name} · ${stageName()}`;
  $('hDelta').textContent = ''; $('hNotes').innerHTML = ''; lastNotesKey = '';
  for (const u of $('hProg').querySelectorAll('u')) u.remove();
  for (const s of world.splits) { const u = document.createElement('u'); u.style.left = ((s - world.startS) / (world.finishS - world.startS) * 100) + '%'; $('hProg').appendChild(u); }
  $('hHint').innerHTML = dev === 'touch' ? '' : dev === 'pad' ? 'B handbrake · Y camera · RB lights · Left stick click: reset · Menu pause' : `${capOf('Space')} handbrake · ${capOf('KeyV')} camera · ${capOf('Digit0')} first view · ${capOf('BracketLeft')} ${capOf('BracketRight')} style · ${capOf('KeyT')} 2D / 3D · ${capOf('KeyR')} reset · Esc pause`; $('hHint').classList.remove('gone'); $('hHint').style.display = $('hHint').innerHTML ? '' : 'none'; clearTimeout(startRace.h); startRace.h = setTimeout(() => $('hHint').classList.add('gone'), 14000);
  rig.init = false; flat.reset(); state = 'countdown'; cdT = 3.6; lastBeep = 4;
  // the first time a stage is driven, a camera flies down the opening stretch towards the start before the countdown
  flyT = 0; if (!isFlat() && lastFly !== stageKey()) { lastFly = stageKey(); flyT = 4.2; cdT += flyT; } paused = false;
  if (world.notes[0]) setTimeout(() => state === 'countdown' && audio.say('Stage ' + stageName() + '. ' + world.notes[0].text), 300);
}

function finishRace() {
  state = 'finished'; finT = 0;
  const total = race.t + race.pen;
  audio.beep(1320, 0.4);
  showMsg(`${fmt(total)}<small>FLYING FINISH</small>`, 2400);
  const key = stageKey(), best = bestFor(key);
  const isBest = !best || total < best.t, whole = rec.length < REC_MAX;
  race.total = total; race.best = best; race.isBest = isBest;
  if (isBest) {
    const g = [];
    for (let k = 0; k < rec.length; k += 11 * 2) for (let j = 0; j < 11; j++) g.push(Math.round(rec[k + j] * 100) / 100);
    saveBest(key, { t: total, splits: race.splits, car: S.car, g: whole ? g : null, rate: 10 });
  }
  champLast = null; if (champ && field) { champLast = record(champ, field, total); champLast.points = pointsTable(champ); store.set('season', champ); }
  setTimeout(showResults, 2600);
}
function showResults() {
  if (state !== 'finished') return;
  state = 'results';
  const r = race, b = r.best;
  $('resStage').textContent = `${LOCATIONS[S.loc].name} · ${stageName()} · ${CARS[S.car].name}`;
  $('resTime').textContent = fmt(r.total);
  $('resDelta').innerHTML = !b ? '<span class="good">First time on this stage</span>' : r.isBest ? `<span class="good">New stage record ${fmtD(r.total - b.t)}</span>` : `<span class="bad">${fmtD(r.total - b.t)} off your best ${fmt(b.t)}</span>`;
  const rows = [];
  r.splits.forEach((t, k) => rows.push([`Split ${k + 1}`, fmt(t) + (b && b.splits && b.splits[k] ? ` <span class="${t <= b.splits[k] ? 'good' : 'bad'}">${fmtD(t - b.splits[k])}</span>` : '')]));
  rows.push(['Top speed', spdText(r.top)]); rows.push(['Penalties', r.pen ? `+${r.pen} s (${r.resets} reset${r.resets > 1 ? 's' : ''})` : 'None']);
  rows.push(['Damage', veh.damage > 0.005 ? Math.round(veh.damage * 100) + '%' : 'None']);
  rows.push(['Stage length', (world.finishS - world.startS > 0 ? ((world.finishS - world.startS) / 1000).toFixed(2) : '0') + ' km']);
  $('resRows').innerHTML = rows.map(([a, c]) => `<div><span>${a}</span><span>${c}</span></div>`).join('');
  // the timing screen: this stage, and in a championship the rally and the season too
  const tabs = []; let title = 'Stage complete';
  if (field) { const rows2 = stageRows(r.total), me = rows2.find(x => x.id === 'me'); tabs.push(['Stage', timeBoard(rows2)]); title = me.p === 1 ? 'Stage win' : `P${me.p} on this stage`; }
  if (champLast) { const L = champLast, me = L.rally.find(x => x.id === 'me'); tabs.push([L.ended ? 'Rally result' : 'Rally so far', timeBoard(L.rally)]); tabs.push(['Championship', board(L.points, x => x.pts + ' pts')]); if (L.ended) title = me.p === 1 ? `You won ${LOCATIONS[S.loc].name}` : `P${me.p} in ${LOCATIONS[S.loc].name}`; if (champ.done) { const c = L.points.find(x => x.id === 'me'); title = c.p === 1 ? 'You are the champion' : `P${c.p} in the championship`; } }
  $('resTitle').textContent = title; let at = champLast ? (champ.done ? 2 : 1) : 0;
  const draw = () => { $('resTabs').innerHTML = tabs.length > 1 ? tabs.map(([n], i) => `<button class="chip${i === at ? ' on' : ''}" data-i="${i}">${n}</button>`).join('') : ''; $('resBoard').innerHTML = tabs[at] ? tabs[at][1] : ''; const mine = $('resBoard').querySelector('.me'); if (mine) $('resBoard').scrollTop = Math.max(0, mine.offsetTop - $('resBoard').clientHeight / 2); };
  $('resTabs').onclick = (e) => { const b2 = e.target.closest('button'); if (b2) { at = +b2.dataset.i; draw(); } }; draw();
  $('rRetry').hidden = !!champLast; $('rNext').className = champLast ? 'go' : 'ghostbtn'; $('rNext').textContent = !champLast ? 'Next stage' : champ.done ? 'Season finished' : champLast.ended ? 'Next rally' : 'Next stage';
  $('results').hidden = false; $('touch').hidden = true; promptKey = ''; if (dev === 'pad' || dev === 'kbd') padSetFocus(champLast ? $('rNext') : $('rRetry'));
  renderStageList();
}
const spdText = v => S.units === 'mph' ? Math.round(v * 2.237) + ' mph' : Math.round(v * 3.6) + ' km/h';

let resetAt = -9; // put back again within two seconds: something is wrong with the spot, so the car goes a little further on and no more time is added
function resetCar(pen = 5) {
  const again = pen && clockT - resetAt < 2; if (pen) resetAt = clockT; if (again) pen = 0;
  const i = clamp(world.nearestIdx(veh.pos.x, veh.pos.z, carIdx, 60) + (again ? 8 : 0), 2, world.n - 3);
  const h = world.HD[i];
  restorePhysics(); ip.on = false;
  veh.place(world.X[i], world.Y[i] + veh.dims.cogH + 0.35, world.Z[i], h, true);
  ip.prevP.copy(veh.pos); ip.prevQ.copy(veh.q); acc = 0;
  carIdx = i; flipT = 0;
  for (let w = 0; w < 4; w++) skids.lift(w);
  if (race && state === 'race' && pen) { race.pen += pen; race.resets++; showMsg(`+${pen}s<small>RESET</small>`, 1200); }
}

function toMenu() {
  wantStart = false;
  tyreT = 0;
  if (pauseSet) pauseSettings(false);
  state = 'menu'; paused = false; photo = false;
  $('hud').hidden = true; $('touch').hidden = true; $('pause').hidden = true; $('results').hidden = true; $('replayBar').hidden = true; $('photoHint').hidden = true;
  $('menu').hidden = false; audio.stopVoice(); setTimeout(() => { drawSheet(); showLoc(); }, 0);
  if (ghostMesh) ghostMesh.root.visible = false;
  placeAtStart(); rig.init = false; flat.reset();
  if (champ) leaveChamp();
  renderMenu(); padSetFocus(dev === 'pad' || dev === 'kbd' ? $('goBtn') : null); promptKey = '';
}

let pauseSet = false;
function pauseSettings(on) {
  const pane = $('tab-opts'); pauseSet = on;
  if (on) { $('pSetBody').appendChild(pane); pane.hidden = false; drawSets(); }
  else { $('tab-car').after(pane); pane.hidden = menuTab !== 'opts'; }
  $('pMain').hidden = on; $('pSet').hidden = !on; $('pause').classList.toggle('set', on); promptKey = '';
  padSetFocus(dev === 'pad' || dev === 'kbd' ? (on ? padStart($('pause')) : $('pSettings')) : null); // the place is kept
}
function setPaused(p) {
  if (!['race', 'countdown', 'finished'].includes(state)) return;
  if (!p && building) return; // the stage is being rebuilt after a graphics change
  if (pauseSet) pauseSettings(false);
  paused = p; $('pause').hidden = !p; fresh();
  if (p) { $('pauseSub').textContent = `${stageName()} · ${fmt(race.t + race.pen)}`; syncChips(); audio.stopVoice(); }
  photo = false; $('photoHint').hidden = true; promptKey = ''; if (p) { if (dev === 'pad' || dev === 'kbd') padSetFocus($('pResume')); } else padSetFocus(null);
}

function setCam(i) {
  fresh();
  if (is2D()) {
    const was = isFlat(), n = ALL2D.length;
    S.v2 = (i + n) % n; saveSettings();
    if (was !== isFlat()) applyMode(); else if (was) { setupShadow(); flat.reset(); } else { rig.init = false; rig.trk = null; }
    if (state !== 'menu') showMsg(`<small>2D · ${esc(ALL2D[S.v2].name.toUpperCase())} · ${S.v2 + 1}/${n}</small>`, 1100);
    renderCams(); return;
  }
  S.cam = (i + CAMS.length) % CAMS.length; saveSettings(); rig.init = false; rig.trk = null;
  if (state !== 'menu') showMsg(`<small>${esc(CAMS[S.cam].name.toUpperCase())} · ${S.cam + 1}/${CAMS.length}</small>`, 1100);
  renderCams();
}
function stepCam(d) { if (!paused) setCam((is2D() ? S.v2 : S.cam) + d); }
// back to the first view (Chase) in one go: 0 or Home on the keyboard, hold Y on a controller, hold the CAM button
function firstView() { setCam(0); camTurn.yaw = 0; camTurn.pitch = 0; }
// the drone flies during a run and in replays, and is hidden in its own view and on the flat map
function lifeRegion(loc) {
  if (loc.surface === 'snow' || loc.ice) return 'snow';
  const tr = loc.trees || {}, ty = tr.types || [];
  if (ty.includes('eucalyptus') && (loc.grass || {}).density > 1) return 'tropical';
  if ((tr.density || 0) < 0.25 && (loc.rocks || 0) > 0.5) return 'desert';
  if ((loc.amp || 0) >= 100) return 'mountain';
  if ((tr.density || 0) < 0.7) return 'farm';
  return loc.water > 0.18 ? 'coast' : 'forest';
}
function flyLife(dt) {
  mudTick(dt);
  if (!window.RallyLife || !world.X) return;
  const on = !isFlat() && !!veh && ['race', 'countdown', 'finished', 'replay'].includes(state);
  if (!life) { life = window.RallyLife.create(THREE, scene); window.__apexLife = life; }
  if (!on) { life.visible = false; return; }
  if (lifeX !== world.X) { lifeX = world.X; lifeRoad = window.RallyLife.polyRoad(world.X, world.Z, (x, z, s) => s != null && world.surfaceY ? world.surfaceY(x, z, clamp(Math.round(s / 2), 0, world.n - 1)) : world.height(x, z)); life.setRoad(lifeRoad); }
  life.visible = true;
  const fw = _v1.set(0, 0, 1).applyQuaternion(veh.q), loc = world.loc || LOCATIONS[S.loc], wx = wxNow();
  life.update(dt, { x: veh.pos.x, y: veh.pos.y - 0.35, z: veh.pos.z, yaw: Math.atan2(fw.x, fw.z), v: state === 'replay' ? Math.abs(pose.speed) : Math.abs(veh.speed), air: !!veh.airborne, scrape: veh.scrape || 0, L: veh.dims.L, W: veh.dims.W },
    { hw: world.hw, wet: !!loc.wet || (wx.rain || 0) > 0.2, storm: (wx.rain || 0) >= 0.7, night: nightLevel, region: lifeRegion(loc), roadLift: 0.12, surface: loc.surface === 'tarmac' ? 'tarmac' : 'gravel', gravelCol: parseInt(String((loc.road || {}).base || '#a08a6c').slice(1), 16), wind: (wx.rain || 0) > 0.5 ? 1 : 0.5, camera: isFlat() || photo ? null : camera, sunDir: [lightDir.x, lightDir.y, lightDir.z], sunHide: (sunHide += (sunHidden() - sunHide) * Math.min(1, dt * 6)), forest: lifeRegion(loc) === 'forest', fog: (wx.fog || 1) > 1.5, lite: Q.extras === 'light' });
  if (life.rumble && state === 'race') rig.shake = Math.min(3, rig.shake + life.rumble * dt * 4);
  if (world.grassCar) { world.grassCar.value.set(veh.pos.x, veh.pos.z, 1); const w = life.washAt; world.grassWash.value.set(w ? w[0] : 0, w ? w[1] : 0, w ? w[2] : 0); }
}
function flyDrone(dt) {
  flyLife(dt);
  if (!drone) return;
  const on = !isFlat() && !!veh && ['race', 'countdown', 'finished', 'replay'].includes(state);
  if (!on) { drone.group.visible = false; drone.reset(); return; }
  if (drone.group.parent !== scene) drone.attach(scene);
  const fw = _v1.set(0, 0, 1).applyQuaternion(veh.q);
  drone.update(dt, { x: veh.pos.x, y: veh.pos.y, z: veh.pos.z, yaw: Math.atan2(fw.x, fw.z) }, (x, z) => world.height(x, z));
  drone.group.visible = !(state !== 'replay' && CAMS[camNow()] && CAMS[camNow()].t === 'drone');
}
function stepLook(d) {
  if (!Looks || paused) return;
  const n = Looks.list.length + 1, i = (Looks.list.findIndex(l => l.id === Looks.id) + 1 + d + n) % n - 1, l = Looks.list[i]; // wraps round, with Off between the last and the first
  useLook(l ? l.id : 'off');
  if (state !== 'menu') showMsg(`<small>STYLE · ${l ? `${esc(l.name.toUpperCase())} · ${i + 1}/${Looks.list.length}` : 'OFF'}</small>`, 1100);
}
// switch between 3D and 2D at any time, even in the middle of a stage
const artNow = () => isFlat() ? 'flat' : is2D() ? '2d' : '3d';
function applyMode() {
  const on = isFlat();
  sky.visible = !on; stars.visible = !on && timeKey() === 'night';
  skids.mesh.material = isDrawn() ? flatSkids : skids.gloss;
  snowfall.spread.value = on ? 2.6 : 1; snowfall.size.value = on ? 0.2 : 0.07;
  if (world.T) { world.setArt(artNow()); applyAtmosphere(); }
  rig.init = false; rig.trk = null; flat.reset();
  makePipeline(); setupShadow();
}
function setMode(m) {
  if (m === S.mode) return;
  if (m === '2d') S.v2 = S.cam; else if (S.v2 < CAMS.length) S.cam = S.v2; // the same view carries over
  S.mode = m; saveSettings(); applyMode(); renderModes(); renderCams();
  if (state !== 'menu') showMsg(`<small>${is2D() ? '2D' : '3D'} MODE</small>`, 1100);
}
// manual gears: the first shift switches the car from automatic
function shiftGear(d) {
  if (!veh || paused || !['race', 'countdown'].includes(state)) return;
  const was = veh.manual; veh.shift(d);
  showMsg(`<small>${was ? '' : 'MANUAL GEARS · '}GEAR ${veh.gear === -1 ? 'R' : veh.gear}</small>`, 800);
}
// punctures: stop, then Y on a controller (or J) to fit the spare; it takes 8 seconds and the clock keeps running
let tyreT = 0;
function changeTyre() {
  if (tyreT) return;
  const w = veh.flatTyre;
  if (!w) { showMsg('<small>NO PUNCTURE</small>', 900); return; }
  if (veh.spares <= 0) { showMsg('<small>NO SPARE TYRES LEFT</small>', 1400); return; }
  if (Math.abs(veh.speed) > 2) { showMsg('<small>STOP TO CHANGE THE TYRE</small>', 1200); return; }
  tyreT = 8;
}
const tyreName = w => `${w.front ? 'front' : 'rear'} ${w.left ? 'left' : 'right'}`;
function tyreTick(dt) {
  const X = window.RallyExtras; if (!X || !veh) return;
  if (veh.flatJust) { const w = veh.flatJust; veh.flatJust = null; showMsg(`PUNCTURE<small>${tyreName(w).toUpperCase()}</small>`, 1800); }
  if (tyreT > 0) {
    tyreT -= dt; X.badge('Changing the tyre', `${Math.ceil(Math.max(0, tyreT))} s`);
    if (tyreT <= 0) { tyreT = 0; veh.changeTyre(); showMsg(`<small>SPARE FITTED · ${veh.spares} LEFT</small>`, 1400); }
    return;
  }
  const w = state === 'race' ? veh.flatTyre : null;
  X.badge(w ? `Puncture · ${tyreName(w)}` : '', w ? (veh.spares > 0 ? 'Stop, then Y or J to fit the spare' : 'No spares left') : '');
}
// replays: A pauses, LT / RT rewind and fast-forward, D-pad left / right slower / faster, B or Menu leaves
const RATES = [0.25, 0.5, 1, 2, 4];
function padReplay(p, pressed, dt) {
  if (pressed(0)) replay.hold = !replay.hold;
  if (pressed(14) || pressed(15)) { replay.ri = clamp((replay.ri ?? 2) + (pressed(15) ? 1 : -1), 0, RATES.length - 1); }
  replay.scrub = ((p.buttons[7]?.value || 0) - (p.buttons[6]?.value || 0)) * 6;
  if (pressed(1) || pressed(9)) endReplay();
  replayLabel();
}
function replayLabel() { if (!replay) return; $('replayCam').textContent = `${replay.kind || ''} · ${replay.hold ? 'paused' : RATES[replay.ri ?? 2] + '×'}`; }
// photo mode: left stick moves, right stick looks, LT / RT down / up, LB / RB roll, X camera mode, Y reset, View hides the help, B or Menu leaves
function padPhoto(p, pressed, dt, dz) {
  const o = photoCam, lx = dz(p.axes[0] || 0), ly = dz(p.axes[1] || 0), rx = dz(p.axes[2] || 0), ry = dz(p.axes[3] || 0);
  const up = (p.buttons[7]?.value || 0) - (p.buttons[6]?.value || 0);
  o.yaw -= rx * dt * 1.8; o.pitch = clamp(o.pitch - ry * dt * 1.2, -0.6, 1.45);
  const fx = -Math.sin(o.yaw), fz = -Math.cos(o.yaw), sp = dt * (o.free ? 6 : 4); // the way the camera faces, and its right
  if (o.free) { o.off.x += (fx * -ly - fz * lx) * sp; o.off.z += (fz * -ly + fx * lx) * sp; }
  else { o.dist = clamp(o.dist + ly * dt * 8, 2.5, 40); o.off.x += -fz * lx * sp; o.off.z += fx * lx * sp; }
  o.off.y = clamp(o.off.y + up * dt * 3, -1, 25);
  if (p.buttons[4]?.pressed) o.roll -= dt * 0.8; if (p.buttons[5]?.pressed) o.roll += dt * 0.8;
  if (pressed(2)) { o.free = !o.free; showMsg(`<small>${o.free ? 'FREE CAMERA' : 'ORBIT CAMERA'}</small>`, 900); }
  if (pressed(3)) photoReset();
  if (pressed(13)) onKey('KeyK'); // D-pad down: cutaway
  if (pressed(8)) $('photoHint').hidden = !$('photoHint').hidden;
  if (pressed(1) || pressed(9)) onKey('Escape');
}
function photoReset() { const o = photoCam, fw = veh.fwdFlat; o.yaw = Math.atan2(fw.x, fw.z) + 2.4; o.pitch = 0.2; o.dist = 7.5; o.roll = 0; o.free = false; o.off.set(0, 0, 0); }
// right stick turns the driving camera round the car; clicking it looks straight back
const camTurn = { yaw: 0, pitch: 0 }, _cq = new THREE.Quaternion(), _cv = new THREE.Vector3(), _cy = new THREE.Vector3(0, 1, 0), _cr = new THREE.Vector3();
function turnCamera(dt) {
  const back = input.lookBack || input.keys.has('KeyB'), ty = back ? Math.PI : -(input.camX || 0) * Math.PI * 0.85, tp = back ? 0 : (input.camY || 0) * 0.5;
  if (!Number.isFinite(camTurn.yaw)) camTurn.yaw = 0; if (!Number.isFinite(camTurn.pitch)) camTurn.pitch = 0;
  camTurn.yaw = back ? ty : camTurn.yaw + (ty - camTurn.yaw) * Math.min(1, dt * 9);
  camTurn.pitch += (tp - camTurn.pitch) * Math.min(1, dt * 9);
  if (Math.abs(camTurn.yaw) < 1e-3 && Math.abs(camTurn.pitch) < 1e-3) return;
  const c = _cv.copy(veh.pos); c.y += 0.6;
  const off = camera.position.clone().sub(c);
  _cq.setFromAxisAngle(_cy, camTurn.yaw); off.applyQuaternion(_cq); camera.quaternion.premultiply(_cq);
  _cr.crossVectors(_cy, off).normalize();
  if (_cr.lengthSq() > 0.5) { _cq.setFromAxisAngle(_cr, camTurn.pitch); off.applyQuaternion(_cq); camera.quaternion.premultiply(_cq); }
  camera.position.copy(c).add(off);
  const g = world.height(camera.position.x, camera.position.z) + 0.35; if (camera.position.y < g) camera.position.y = g;
}
function onKey(code) {
  if (code === 'Escape' || code === 'KeyP') {
    if (photo) { photo = false; $('photoHint').hidden = true; $('pause').hidden = false; $('hud').classList.toggle('off', hudOff); return; }
    if (state === 'replay') { endReplay(); return; }
    if (pauseSet) { pauseSettings(false); return; }
    if (['race', 'countdown', 'finished'].includes(state)) setPaused(!paused);
    return;
  }
  if (code === 'KeyC' || code === 'KeyV') stepCam(input.keys.has('ShiftLeft') || input.keys.has('ShiftRight') ? -1 : 1);
  if ((code === 'Digit0' || code === 'Numpad0' || code === 'Home') && !paused) firstView();
  if (code === 'BracketRight') stepLook(1); if (code === 'BracketLeft') stepLook(-1);
  if (code === 'KeyR' && state === 'race' && !paused && !tyreT) resetCar(5);
  if (code === 'KeyK' && carMesh && carMesh.fromModel) showMsg('<small>NO CUTAWAY FOR THIS CAR</small>', 900);
  else if (code === 'KeyK' && carMesh && window.RallyParts) { cutOn = !cutOn; RallyParts.cutaway(carMesh.model, cutOn); showMsg(`<small>CUTAWAY ${cutOn ? 'ON' : 'OFF'}</small>`, 900); }
  if (code === 'KeyE') shiftGear(1); if (code === 'KeyQ') shiftGear(-1);
  if (code === 'KeyL' && veh && !paused && state !== 'menu') { lightsSet = !(lightsSet ?? nightLevel > 0.5); updateHeadlights(); showMsg(`<small>HEADLIGHTS ${lightsSet ? 'ON' : 'OFF'}</small>`, 900); }
  if (code === 'KeyI' && !paused && state !== 'menu' && window.RallyExtras) RallyExtras.toggleWipers();
  if (code === 'KeyJ' && state === 'race' && !paused) changeTyre();
  if (code === 'KeyH') { hudOff = !hudOff; $('hud').classList.toggle('off', hudOff); }
  if (code === 'KeyT' && !building && !paused) setMode(is2D() ? '3d' : '2d');
  if (code === 'KeyF') { S.showFps = !S.showFps; saveSettings(); $('hFps').hidden = !S.showFps; }
}

// ---------------- ghost & replay ----------------
function samplePose(data, rate, t, out) {
  const stride = 11, n = Math.floor(data.length / stride);
  if (!n) return false;
  const f = t * rate, i = Math.floor(f);
  if (i >= n - 1) return false;
  const a = i * stride, b = a + stride, u = f - i;
  out.p.set(lerp(data[a + 1], data[b + 1], u), lerp(data[a + 2], data[b + 2], u), lerp(data[a + 3], data[b + 3], u));
  out.q.set(data[a + 4], data[a + 5], data[a + 6], data[a + 7]); out.q2.set(data[b + 4], data[b + 5], data[b + 6], data[b + 7]);
  out.q.slerp(out.q2, u).normalize();
  out.steer = lerp(data[a + 8], data[b + 8], u); out.speed = lerp(data[a + 9], data[b + 9], u); out.s = lerp(data[a + 10], data[b + 10], u);
  return true;
}
const pose = { p: new THREE.Vector3(), q: new THREE.Quaternion(), q2: new THREE.Quaternion(), steer: 0, speed: 0, s: 0 };

function startReplay() {
  if (!rec.length) return;
  state = 'replay'; replay = { t: 0, data: rec, cam: -1, spin: 0 };
  $('results').hidden = true; $('hud').hidden = true; $('replayBar').hidden = false;
  if (ghostMesh) ghostMesh.root.visible = false;
  particles.clear();
}
function endReplay() { replay = null; $('replayBar').hidden = true; state = 'finished'; showResults(); }

function replayCamera(dt) {
  const s = pose.s, idx = Math.floor((s + 40) / 130);
  const kind = idx % 6 === 4 ? 'heli' : idx % 6 === 2 ? 'onboard' : 'trackside';
  if (idx !== replay.cam) {
    replay.cam = idx;
    const cs = clamp(idx * 130 + 50, 0, world.S[world.n - 1]), i = clamp(Math.round(cs / 2), 0, world.n - 1);
    const side = (idx % 2 ? 1 : -1), h = world.HD[i], lat = side * (world.hw + 2.6 + (idx % 3) * 1.2);
    const x = world.X[i] - Math.cos(h) * lat, z = world.Z[i] + Math.sin(h) * lat;
    replay.camPos = new THREE.Vector3(x, world.height(x, z) + 1.4 + (idx % 4) * 1.2, z);
    replay.kind = kind === 'heli' ? 'Helicopter' : kind === 'onboard' ? 'Onboard' : 'Trackside'; replayLabel();
  }
  if (kind === 'onboard') { rig.update(dt, 2); return; }
  if (kind === 'heli') {
    replay.spin += dt * 0.15;
    camera.position.set(pose.p.x + Math.sin(replay.spin) * 26, pose.p.y + 16, pose.p.z + Math.cos(replay.spin) * 26);
    camera.lookAt(pose.p); rig.setFov(42); return;
  }
  camera.position.copy(replay.camPos);
  camera.lookAt(pose.p.x, pose.p.y + 0.4, pose.p.z);
  const d = camera.position.distanceTo(pose.p);
  rig.setFov(clamp(2 * Math.atan(5.5 / d) * 180 / Math.PI, 8, 55));
}

// ---------------- pace notes HUD ----------------
let lastNotesKey = '';
function noteSVG(nt) {
  if (nt.dir === 'C') {
    const jump = nt.sev === 'jump';
    return `<svg viewBox="0 0 100 100"><path d="M8 74 Q50 ${jump ? 12 : 34} 92 74" stroke="#1a1917" stroke-width="9" fill="none" stroke-linecap="round"/>${jump ? '<path d="M50 50 V18 M37 31 L50 17 L63 31" stroke="#d8210f" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' : ''}</svg>`;
  }
  const ang = [178, 128, 104, 84, 64, 46, 30][nt.sev] * Math.PI / 180, L = nt.dir === 'L', R = 22;
  const sx = L ? 66 : 34, cy = 60, cx = L ? sx - R : sx + R;
  const ex = L ? cx + R * Math.cos(ang) : cx - R * Math.cos(ang), ey = cy - R * Math.sin(ang);
  const tx = L ? -Math.sin(ang) : Math.sin(ang), ty = -Math.cos(ang), nx = -ty, ny = tx;
  const tip = [ex + tx * 13, ey + ty * 13], b1 = [ex + nx * 9, ey + ny * 9], b2 = [ex - nx * 9, ey - ny * 9];
  const col = nt.sev <= 2 ? '#d8210f' : '#1a1917';
  return `<svg viewBox="0 0 100 100"><path d="M${sx} 92 L${sx} ${cy} A${R} ${R} 0 0 ${L ? 0 : 1} ${ex.toFixed(1)} ${ey.toFixed(1)}" stroke="${col}" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M${tip[0].toFixed(1)} ${tip[1].toFixed(1)} L${b1[0].toFixed(1)} ${b1[1].toFixed(1)} L${b2[0].toFixed(1)} ${b2[1].toFixed(1)} Z" fill="${col}"/></svg>`;
}
function updateNotes(s, speed) {
  const notes = world.notes, lead = Math.max(75, speed * 3 + 35) * (S.snd.notes === 'early' ? 1.35 : S.snd.notes === 'late' ? 0.7 : 1);
  while (noteIdx < notes.length && notes[noteIdx].s - s < lead) { const nt = notes[noteIdx++]; if (nt.s > s - 10) audio.say(nt.text); }
  const show = [];
  for (let k = 0; k < noteIdx && show.length < 2; k++) if (notes[k].end > s) show.push(notes[k]);
  const key = show.map(n => n.i).join(',');
  if (key === lastNotesKey) return;
  lastNotesKey = key;
  $('hNotes').innerHTML = show.map((nt, k) => {
    const num = nt.dir === 'C' ? '' : nt.sev === 0 ? 'HP' : nt.sev;
    const mods = nt.dir === 'C' ? (nt.sev === 'jump' ? 'Jump' : 'Crest') : nt.mods.join(' ');
    return `<div class="note${k ? ' next' : ''}${nt.dir !== 'C' && nt.sev <= 2 ? ' slow' : ''}">${noteSVG(nt)}<b>${num}</b><span>${mods}</span></div>`;
  }).join('');
}

// ---------------- minimap ----------------
let mini = null;
function buildMinimap() {
  const X = world.X, Z = world.Z;
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
  for (let i = 0; i < world.n; i++) { minX = Math.min(minX, X[i]); maxX = Math.max(maxX, X[i]); minZ = Math.min(minZ, Z[i]); maxZ = Math.max(maxZ, Z[i]); }
  const sc = 86 / Math.max(maxX - minX, maxZ - minZ), cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  mini = { f: (x, z) => [50 - (x - cx) * sc, 50 - (z - cz) * sc] };
  let d = '';
  for (let i = world.startIdx; i <= world.finishIdx; i += 6) { const [a, b] = mini.f(X[i], Z[i]); d += (d ? 'L' : 'M') + a.toFixed(1) + ' ' + b.toFixed(1); }
  $('hMiniPath').setAttribute('d', d);
}

// ---------------- effects per frame ----------------
const tmpV = new THREE.Vector3(), upV = new THREE.Vector3(), rtV = new THREE.Vector3(), dustC = new THREE.Color(), debrisC = new THREE.Color(), skidC = new THREE.Color(), smokeC = new THREE.Color('#d8d8d8'), snowC = new THREE.Color('#f4f8ff');
const emit = [0, 0, 0, 0], debrisEmit = [0, 0, 0, 0];
function wheelFx(dt, replaying) {
  const loc = world.loc;
  dustC.set(loc.dust); debrisC.set(loc.road.dark).multiplyScalar(0.6);
  upV.set(0, 1, 0).applyQuaternion(veh.q); rtV.set(-1, 0, 0).applyQuaternion(veh.q);
  const sp = Math.abs(replaying ? pose.speed : veh.speed), budget = Q.particles;
  for (let k = 0; k < 4; k++) {
    const w = veh.wheels[k];
    if (!replaying && !w.contact) { skids.lift(k); continue; }
    tmpV.copy(w.mount).applyQuaternion(veh.q).add(veh.pos).addScaledVector(upV, -(w.len + veh.r * 0.9));
    const surf = replaying ? (Math.abs(world.lateral(tmpV.x, tmpV.z, world.nearestIdx(tmpV.x, tmpV.z, carIdx, 10))) < world.hw ? loc.surface : 'grass') : w.surf;
    const slip = replaying ? Math.abs(pose.steer) * sp * 0.25 : w.slip;
    const loose = surf !== 'tarmac';
    let inten = loose ? clamp(sp / 28, 0, 1) * 0.55 + clamp(slip / 7, 0, 1) * 0.8 : clamp((slip - 3) / 5, 0, 1);
    if (surf === 'grass') inten *= 0.4;
    inten *= w.front ? 0.45 : 1;
    if (particles.count < budget) {
      emit[k] += inten * (loose ? 20 : 26) * dt;
      while (emit[k] >= 1) {
        emit[k] -= 1;
        const snow = surf === 'snow' || surf === 'snowbank' || (loc.surface === 'snow' && surf === 'verge');
        const c = !loose ? smokeC : snow ? snowC : dustC;
        const back = -0.12;
        particles.spawn(tmpV.x + (Math.random() - 0.5) * 0.6, tmpV.y + 0.25, tmpV.z + (Math.random() - 0.5) * 0.6,
          veh.vel.x * back + (Math.random() - 0.5) * 2.5, 0.6 + Math.random() * 1.8, veh.vel.z * back + (Math.random() - 0.5) * 2.5,
          snow ? 1.1 + Math.random() * 0.8 : loose ? 2.2 + Math.random() * 2.2 : 1.6 + Math.random(),
          0.7, snow ? 3.5 : loose ? 5 + Math.random() * 4 : 3.5, snow ? 0.55 : loose ? 0.38 : 0.3, c, 0);
      }
      if (loose && !w.front && surf !== 'grass' && surf !== 'snowbank') {
        debrisEmit[k] += clamp((slip + sp * 0.15) / 8, 0, 1.5) * 14 * dt;
        while (debrisEmit[k] >= 1) {
          debrisEmit[k] -= 1;
          particles.spawn(tmpV.x, tmpV.y + 0.15, tmpV.z, veh.vel.x * 0.3 + (Math.random() - 0.5) * 3, 2 + Math.random() * 3.5, veh.vel.z * 0.3 + (Math.random() - 0.5) * 3, 1.4, 0.06, 0.06, 1, debrisC, 1);
        }
      }
    }
    if (replaying) continue;
    // tyre marks
    let a = 0;
    if (loose && sp > 2 && surf !== 'grass') { a = 0.16 + clamp(slip / 8, 0, 0.4); skidC.set(loc.surface === 'snow' ? '#7f766c' : loc.road.dark).multiplyScalar(0.75); }
    else if (!loose && slip > 3.5) { a = clamp((slip - 3.5) / 6, 0, 0.75); skidC.set('#0c0c0c'); }
    else if (surf === 'grass' && sp > 2) { a = 0.3; skidC.set(loc.col.g1).multiplyScalar(0.45); }
    if (a > 0) skids.add(k, tmpV.x, world.surfaceY(tmpV.x, tmpV.z, carIdx) + 0.035, tmpV.z, rtV.x, rtV.z, veh.dims.tw * 0.9, skidC, a);
    else skids.lift(k);
  }
  skids.flush();
}

// ---------------- main loop ----------------
const was = {}, put = (id, v) => { v = String(v); const e = $(id); if (was[id] !== v || e.textContent !== v) e.textContent = was[id] = v; }, tint = (id, c) => { if (was['c' + id] !== c) $(id).style.color = was['c' + id] = c; };
let last = performance.now(), ftAcc = 0, ftN = 0, adaptT = 0, goodSecs = 0, hudT = 0;
const steerIn = { steer: 0, throttle: 0, brake: 0, hb: false, hold: false };

// 2D mode: the cars are flat pictures, except on board, where you sit inside the model
const carPic = new CarPicture(scene, LAYER_CAR), ghostPic = new CarPicture(scene, LAYER_GHOST, 384, true);
for (const l of [sun, hemi]) { l.layers.enable(LAYER_CAR); l.layers.enable(LAYER_GHOST); }
function drawCars() {
  const on = isDrawn(), shadows = [sun.shadow, headL[0].shadow];
  const aboard = photo || state === 'menu' || state === 'results' ? false : state === 'replay' ? replay && Math.floor((pose.s + 40) / 130) % 6 === 2 : CAMS[camNow()].t === 'mount';
  for (const l of headL) { l.layers.enable(LAYER_CAR); l.layers.enable(LAYER_GHOST); }
  for (const s of shadows) s.camera.layers.mask = on ? 1 | 1 << LAYER_CAR | 1 << LAYER_HIDDEN : 1;
  carPic.use(carMesh.root, on && !aboard); ghostPic.use(ghostMesh ? ghostMesh.root : null, on && !!ghostMesh);
  if (!on) return;
  carPic.draw(renderer, camera, veh.dims, shadows);
  if (ghostMesh && ghostMesh.root.visible) ghostPic.draw(renderer, camera, ghostMesh.dims || veh.dims, shadows); else ghostPic.mesh.visible = false;
}

let manual = false, menuV = [8.2, 0.7, 0.9, 46];
const sound = v => { const { pos: p, vel: u, ang: a, q } = v; return Number.isFinite(p.x + p.y + p.z + u.x + u.y + u.z + a.x + a.y + a.z + q.x + q.y + q.z + q.w + v.steerAngle); };
// the frame limit keeps to a timetable. Waiting "long enough since the last picture" gave 48 pictures a second for 60 on a 144 Hz screen.
const pacer = () => { let next = 0; return (now, cap) => { if (!cap) return true; const d = 1000 / cap; if (now < next - 0.5) return false; next = now - next > d ? now + d : next + d; return true; }; }, due = pacer();
window.__pace = (hz, cap) => { const p = pacer(); let n = 0; for (let i = 1; i <= hz * 4; i++) if (p(i * 1000 / hz, cap)) n++; return n / 4; }; // for tools/audit.py
let lastDrawn = 0;
function frame(now) {
  // the menus never need more than 60 pictures a second
  if (!due(now, state === 'menu' || state === 'results' ? Math.min(S.fpsCap || 60, 60) : S.fpsCap)) return;
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  // one frame at a time on the graphics card: while the last one is still being drawn, this one only moves the game on.
  // Without this a slow graphics chip queues frames up until the browser stops for about a second to catch up.
  if (gpuBusy && now - gpuBusy > 400) gpuBusy = 0;
  if (manual) return;
  const rest = paused && !photo && now > freshUntil && now - lastDrawn < 1000; if (!rest) lastDrawn = now;
  tick(dt, !gpuBusy && !rest);
}
let gpuBusy = 0;
function tick(dt, draw) {
  clockT += dt;
  blurU.value = S.blur !== false && (state === 'race' || state === 'finished') && !paused && veh ? clamp((Math.abs(veh.speed) - 16) / 45, 0, 1) * ((CAMS[camNow()] || {}).t === 'mount' ? 0.03 : 0.075) : 0;
  input.update(dt); tyreTick(dt); audio.setInside(!isFlat() && !photo && state !== 'menu' && (CAMS[camNow()] || {}).t === 'mount');
  if (window.RallyExtras) RallyExtras.setInside(!isFlat() && state !== 'menu' && !photo && (CAMS[camNow()] || {}).t === 'mount' && !/back|rear/i.test((CAMS[camNow()] || {}).name || '') && !camTurn.yaw);
  const loc = world.loc;
  if (!world.T || !veh || building) { if (draw) { behindMenu(); pipeline.render(); } return; }

  if (state === 'replay' && !paused) {
    replay.t = Math.max(0, replay.t + dt * (replay.hold ? 0 : RATES[replay.ri ?? 2]) + dt * (replay.scrub || 0));
    if (!samplePose(replay.data, 20, replay.t, pose)) { endReplay(); }
    else {
      veh.pos.copy(pose.p); veh.q.copy(pose.q); veh.vel.set(0, 0, 0);
      carIdx = world.nearestIdx(pose.p.x, pose.p.z, carIdx, 30);
      for (const w of veh.wheels) { w.vl = pose.speed; w.len = veh.rest - 0.13; w.contact = true; }
      veh.vel.copy(tmpV.set(0, 0, pose.speed).applyQuaternion(pose.q));
      syncCar(dt, pose.steer); wheelFx(dt, true);
      flyDrone(dt); replayCamera(dt);
    }
  } else if (!paused && state !== 'boot') {
    // inputs for this frame
    steerIn.hold = state !== 'race';
    if (state === 'race' && tyreT) { steerIn.steer = 0; steerIn.throttle = 0; steerIn.brake = 1; steerIn.hb = true; }
    else if (state === 'race') { steerIn.steer = input.steer; steerIn.throttle = input.throttle; steerIn.brake = input.brake; steerIn.hb = input.hb; }
    else if (state === 'countdown') { steerIn.steer = input.steer; steerIn.throttle = input.throttle; steerIn.brake = 1; steerIn.hb = true; }
    else if (state === 'finished' || state === 'results') { steerIn.steer = 0; steerIn.throttle = 0; steerIn.brake = 0.35; steerIn.hb = false; }
    else { steerIn.steer = 0; steerIn.throttle = 0; steerIn.brake = 1; steerIn.hb = true; }
    restorePhysics();
    if (!sound(veh)) { carIdx = clamp(carIdx || 0, 2, world.n - 3); veh.pos.set(world.X[carIdx], world.Y[carIdx] + 1, world.Z[carIdx]); veh.q.identity(); veh.vel.set(0, 0, 0); veh.ang.set(0, 0, 0); veh.steerAngle = 0; rig.init = false; rig.turn = rig.push = 0; rig.lastSp = undefined; camera.fov = 58; if (state === 'menu') placeAtStart(); else resetCar(0); }
    carIdx = world.nearestIdx(veh.pos.x, veh.pos.z, carIdx, 40);
    const gy = world.height(veh.pos.x, veh.pos.z);
    if ( veh.pos.y < gy - 3 || veh.pos.y > gy + 80) {
      if (state === 'menu') placeAtStart(); else resetCar(state === 'race' ? 5 : 0);
    }
    if (state === 'race' && !tyreT) help(veh, steerIn, dt, S.help);
    veh.prepare(dt, steerIn, world, carIdx);
    acc += dt;
    let steps = 0;
    if (!ip.started) { ip.prevP.copy(veh.pos); ip.prevQ.copy(veh.q); ip.started = true; }
    while (acc >= DT && steps < 40) { ip.prevP.copy(veh.pos); ip.prevQ.copy(veh.q); veh.step(DT, world); acc -= DT; steps++; }
    if (steps >= 40) acc = 0;
    const hit = Math.max(world.collide(veh), world.trafficHit(veh));
    showInterpolated();
    if (hit > 3) { rumble(hit / 14, 180); audio.impact(hit); if (life) life.impact(hit); rig.shake = Math.min(3, rig.shake + hit * 0.15); }
    // suspension jolts feed the camera shake
    let jolt = 0; for (const w of veh.wheels) jolt = Math.max(jolt, Math.abs(w.compVel));
    rig.shake = Math.min(3, rig.shake + Math.max(0, jolt - 0.6) * 0.04 + veh.scrape * 2); if (jolt > 2.4 && state === 'race') rumble(jolt / 7, 90);
    syncCar(dt);
    if (state !== 'menu') wheelFx(dt, false);

    if (state === 'countdown') {
      cdT -= dt;
      const n = Math.ceil(cdT - 0.6);
      if (n < lastBeep && n >= 1 && n <= 3) { lastBeep = n; audio.beep(660, 0.16); showMsg(String(n), 0); }
      if (cdT <= 0.6) { state = 'race'; audio.beep(1320, 0.35); showMsg('GO', 700); }
    } else if (state === 'race') {
      race.t += dt;
      const sp = Math.abs(veh.speed); race.top = Math.max(race.top, sp);
      const s = world.along(veh.pos.x, veh.pos.z, carIdx);
      if (Math.abs(s - race.s) < 30) race.s = Math.max(race.s, s);
      recT += dt;
      while (recT >= 0.05) { recT -= 0.05; if (rec.length < REC_MAX) rec.push(race.t, veh.pos.x, veh.pos.y, veh.pos.z, veh.q.x, veh.q.y, veh.q.z, veh.q.w, veh.steerAngle, veh.speed, race.s); }
      for (let k = race.splits.length; k < world.splits.length; k++) {
        if (race.s >= world.splits[k]) {
          const t = race.t + race.pen; race.splits.push(t);
          const b = race.best || bestFor(stageKey());
          if (b && b.splits && b.splits[k] != null) { const d = t - b.splits[k]; $('hDelta').innerHTML = `<span class="${d <= 0 ? 'good' : 'bad'}">${fmtD(d)}</span>`; showMsg(`<span class="${d <= 0 ? 'good' : 'bad'}">${fmtD(d)}</span><small>SPLIT ${k + 1}</small>`, 1600); }
          else if (field) { const q = field.place(world.splits[k], t); $('hDelta').innerHTML = `<span class="${q.p === 1 ? 'good' : 'bad'}">${q.p === 1 ? 'Leading' : '+' + q.lead.toFixed(2)}</span>`; showMsg(`P${q.p}<small>SPLIT ${k + 1} · ${q.p === 1 ? 'FASTEST SO FAR' : '+' + q.lead.toFixed(2) + ' TO THE LEADER'}</small>`, 1800); }
          else showMsg(`${fmt(t)}<small>SPLIT ${k + 1}</small>`, 1600);
        } else break;
      }
      updateNotes(race.s, sp);
      if (field && (posT -= dt) <= 0 && race.s > world.startS + 60) { posT = 0.3; const q = field.place(race.s, race.t + race.pen); $('hPos').innerHTML = `<b>P${q.p}</b><span>of ${q.of}</span><i>${q.p === 1 ? 'Leading' : '+' + q.ahead.toFixed(1) + ' to P' + (q.p - 1)}</i>`; }
      if (race.s >= world.finishS) finishRace();
      // stuck, flipped or drowned
      const up = tmpV.set(0, 1, 0).applyQuaternion(veh.q).y;
      if ((up < 0.35 && sp < 2) || (world.wl > -1e8 && veh.pos.y < world.wl - 0.3)) { flipT += dt; if (flipT > 2.2) resetCar(5); } else flipT = 0;
      // out of bounds: well off the stage for a moment (or far off at once) puts the car back on the road, with the usual penalty
      { const off = Math.abs(world.lateral(veh.pos.x, veh.pos.z, carIdx)) - world.hw; if (off > 30 || (off > 14 && (oobT += dt) > 1.5)) { oobT = 0; resetCar(5); showMsg('<small>OFF THE STAGE · BACK ON THE ROAD +5 s</small>', 1600); } else if (off <= 14) oobT = 0; }
      if (ghost) {
        if (samplePose(ghost.g, ghost.rate || 10, race.t, pose)) {
          ghostMesh.root.visible = true; ghostMesh.root.position.copy(pose.p); ghostMesh.root.quaternion.copy(pose.q);
          for (const w of ghostMesh.wheels) w.spin.rotation.x += pose.speed / 0.33 * dt;
          $('hGhost').style.left = clamp((pose.s - world.startS) / (world.finishS - world.startS) * 100, 0, 100) + '%';
        } else ghostMesh.root.visible = false;
      }
    } else if (state === 'finished') finT += dt;

    flyDrone(dt);
    // camera
    if (state === 'menu') {
      const showCam = !$('title').hidden ? false : menuTab === 'opts' && setTab === 'cam' && !isFlat(), dtO = $('title').hidden ? 0.12 : 0.05;
      if (recce >= 0 && $('title').hidden && !isFlat()) { // looking along the road from the map
        recceAt += (recce - recceAt) * Math.min(1, dt * 5); const i = clamp(Math.floor(recceAt), 0, world.n - 3), t = clamp(recceAt - i, 0, 1), j = clamp(i + 16, 0, world.n - 2), k = Math.min(1, dt * 6), at = _v1.set(world.X[i] + (world.X[i + 1] - world.X[i]) * t, world.Y[i] + (world.Y[i + 1] - world.Y[i]) * t + 2.7, world.Z[i] + (world.Z[i + 1] - world.Z[i]) * t);
        camera.position.copy(at); recceLook.lerp(_v2.set(world.X[j], world.Y[j] + 1.2, world.Z[j]), recceNew ? 1 : k); recceNew = false; camera.lookAt(recceLook); rig.setFov(52);
      } else if (showCam) rig.update(dt, camNow());
      else {
      rig.orbit += dt * dtO;
      const V = { stage: [9.4, 1.9, 0.5, 42], champ: [15, 6.2, 0.2, 40], car: [6.6, 0.55, 0.05, 36], opts: [11, 3.4, 0.3, 40] }[$('title').hidden ? menuTab : 'title'] || [8.2, 0.7, 0.9, 46], p = veh.pos, k = Math.min(1, dt * 2.4); menuV = menuV.map((v, i) => v + (V[i] - v) * k); const sz = Math.max(1, veh.dims.L / 4.4), r = menuV[0] * sz * (!sideMenu() && $('title').hidden ? 1.45 : 1); const _f = veh.fwdFlat, road = Math.atan2(_f.x, _f.z), a = menuTab === 'car' && $('title').hidden ? rig.orbit : road + Math.sin(rig.orbit) * Math.min(0.62, Math.asin(Math.min(0.9, (world.hw + (r < 10 * sz ? 2.2 : -0.5)) / r))) + (Math.cos(rig.orbit * 0.5) > 0 ? 0 : Math.PI); // up and down the road, never out among the trees
      camera.position.set(p.x + Math.sin(a) * r, p.y + menuV[1] * sz + Math.sin(a * 0.7) * 0.3, p.z + Math.cos(a) * r);
      const g = world.height(camera.position.x, camera.position.z) + 0.6; if (camera.position.y < g) camera.position.y = g;
      camera.lookAt(p.x, p.y + menuV[2], p.z); rig.setFov(menuV[3]);
      }
    } else if (state === 'results') {
      rig.orbit += dt * 0.1;
      const p = veh.pos; camera.position.set(p.x + Math.sin(rig.orbit) * 9, p.y + 2.5, p.z + Math.cos(rig.orbit) * 9); camera.lookAt(p); rig.setFov(45);
    } else if (state === 'countdown' && cdT > 3.6 && flyT > 0 && world.X) {
      const u = (cdT - 3.6) / flyT, i0 = clamp(Math.round(world.startS / 2), 0, world.n - 1), i = clamp(i0 + Math.round((20 + 260 * u) / 2), 0, world.n - 1), j = clamp(i - 30, 0, world.n - 1);
      const x = world.X[i], z = world.Z[i], y = world.height(x, z) + 9 + 22 * u;
      camera.position.set(x, y, z); camera.lookAt(world.X[j], world.height(world.X[j], world.Z[j]) + 1, world.Z[j]); rig.setFov(50); rig.init = false;
      if (input.keys.has('Space') || input.throttle > 0.5) cdT = Math.min(cdT, 3.6); // throttle or Space skips it
    } else { rig.update(dt, camNow()); if (!isFlat() && ['race', 'countdown', 'finished'].includes(state)) turnCamera(dt); }
    if (testLook) { camera.lookAt(camera.position.x + testLook[0], camera.position.y + testLook[1], camera.position.z + testLook[2]); rig.setFov(testLook[3] || camera.fov); }
  } else if (paused && !rig.init && state !== 'replay') rig.update(1, camNow()); // show a camera picked in the pause menu
  else if (photo) {
    const o = photoCam, p = _cv.copy(veh.pos).add(o.off);
    if (o.free) { camera.position.copy(p); camera.position.y += 1.2; camera.lookAt(p.x - Math.sin(o.yaw) * Math.cos(o.pitch), p.y + 1.2 - Math.sin(o.pitch), p.z - Math.cos(o.yaw) * Math.cos(o.pitch)); }
    else {
      camera.position.set(p.x + Math.sin(o.yaw) * Math.cos(o.pitch) * o.dist, p.y + Math.sin(o.pitch) * o.dist + 0.4, p.z + Math.cos(o.yaw) * Math.cos(o.pitch) * o.dist);
      const g = world.height(camera.position.x, camera.position.z) + 0.3; if (camera.position.y < g) camera.position.y = g;
      camera.lookAt(p.x, p.y + 0.3, p.z);
    }
    if (o.roll) camera.rotateZ(o.roll);
    rig.setFov(o.fov);
  }

  if (window.__apexCam) { camera.position.fromArray(window.__apexCam.pos); camera.lookAt(...window.__apexCam.look); rig.setFov(35); }
  // menu framing: push the car into the space right of the panel
  const wide = sideMenu(), panelW = state === 'menu' && wide ? (($('menu').hidden ? $('title') : $('menu')).offsetWidth) : 0;
  if (state === 'menu' && wide) camera.setViewOffset(innerWidth, innerHeight, -panelW * 0.5, 0, innerWidth, innerHeight);
  else if (state === 'menu') camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight * ($('title').hidden ? 0.3 : 0.12), innerWidth, innerHeight);
  else if (camera.view && camera.view.enabled) camera.clearViewOffset();

  if (isFlat()) {
    const fw = _v1.set(0, 0, 1).applyQuaternion(veh.q), q = { pos: veh.pos, yaw: Math.atan2(fw.x, fw.z), speed: veh.speed, vel: veh.vel };
    if (state === 'replay') q.speed = pose.speed;
    const still = state === 'menu' || state === 'results', i = Math.min(world.n - 1, carIdx + 6 + Math.round(Math.abs(q.speed) * 0.35));
    const off = state !== 'menu' ? null : wide ? [-panelW * 0.5, 0] : [0, innerHeight * 0.2];
    if (!paused || photo || !flat.init) flat.update(dt, flatView(), q, { state: photo ? 'photo' : still ? 'menu' : 'drive', roadYaw: world.HD[i], shake: still || photo ? 0 : rig.shake,
      scale: Math.max(1, veh.dims.L / 4.2), spin: photo ? photoCam.yaw : world.HD[carIdx] + Math.sin(rig.orbit * 0.5) * 0.5, zoom: photoCam.dist }, innerWidth / innerHeight, off);
    if (state === 'replay') $('replayCam').textContent = '2D · ' + flatView().name;
  }

  // sun & shadow follow the car, snapped to texels to stop shimmering
  const mid = isFlat() ? flat.focus : veh.pos, texel = 2 * sun.shadow.camera.right / sun.shadow.mapSize.x;
  const tx = Math.round(mid.x / texel) * texel, tz = Math.round(mid.z / texel) * texel;
  sun.target.position.set(tx, veh.pos.y, tz);
  world.shadowC.value.set(tx, tz); world.shadowR.value = sun.shadow.camera.right;
  fogU.base.value += ((veh.pos.y - 12) - fogU.base.value) * Math.min(1, dt * 0.5);
  sun.position.copy(sun.target.position).addScaledVector(lightDir, 400);
  sun.target.updateMatrixWorld();

  if (!paused || photo) particles.update(dt, world);
  if (isFlat()) snowfall.cam.value.copy(flat.focus).setY(flat.focus.y + 20); else snowfall.cam.value.copy(camera.position); snowfall.time.value = clockT; rain.cam.value.copy(camera.position); rain.time.value = clockT;
  world.update(clockT, camera);
  if (!paused || photo) {
    const ps = race && state !== 'menu' ? race.s : world.startS ?? 0;
    world.updateTraffic(state === 'replay' ? 0 : dt, ps, world.T ? world.lateral(veh.pos.x, veh.pos.z, carIdx) : 0, veh ? veh.speed : 0, veh.pos.x, veh.pos.z);
  }
  sky.position.copy(camera.position); clouds.mesh.position.copy(camera.position);
  stars.position.copy(camera.position); sunMoon.update(camera);
  audio.update(veh, dt, state === 'race' || state === 'countdown' || state === 'finished' || state === 'replay');

  // HUD
  if (!$('hud').hidden) {
    const sp = Math.abs(veh.speed), t = race ? race.t + race.pen : 0;
    put('hTime', fmt(t)); put('hSpd', S.units === 'mph' ? Math.round(sp * 2.237) : Math.round(sp * 3.6)); put('hGear', veh.gear === -1 ? 'R' : veh.gear);
    const rp = clamp((veh.rpm - 900) / (veh.redline - 900), 0, 1);
    const dash = Math.round(100 - rp * 100); if (dash !== was.dash) $('hRpmArc').style.strokeDashoffset = was.dash = dash;
    // shift lights: green, then amber, then red; all red at the limiter
    const lit = Math.round(rp * 10), cells = $('hShift').children;
    for (let k = 0; k < 10; k++) { const c = rp > 0.96 ? 'r' : k < lit ? (k < 5 ? 'g' : k < 8 ? 'a' : 'r') : ''; if (cells[k].className !== c) cells[k].className = c; }
    if (race) { const w = clamp((race.s - world.startS) / (world.finishS - world.startS) * 100, 0, 100).toFixed(1); if (w !== was.bar) $('hBar').style.width = (was.bar = w) + '%'; }
    hudT += dt;
    if (hudT > 0.1) {
      const col = t => t < 0.45 ? '#5aa9ff' : t < 0.55 ? '#8fd0ff' : t <= 0.9 ? '#3fd07a' : t < 1.05 ? '#ffb000' : '#ff4b4b';
      for (let k = 0; k < 4; k++) { const c = col(veh.wheels[k].temp - veh.wheels[k].tempOff); if (was['t' + k] !== c) $('hT' + k).setAttribute('fill', was['t' + k] = c); }
      const bt = Math.max(veh.brakeT[0], veh.brakeT[1]);
      put('hBrk', veh.fade < 0.97 ? 'Brakes fading' : bt > 0.45 ? 'Brakes hot' : 'Brakes OK');
      tint('hBrk', veh.fade < 0.97 ? 'var(--bad)' : bt > 0.45 ? '#ffb000' : '');
      put('hDmg', veh.damage > 0.005 ? `Damage ${Math.round(veh.damage * 100)}%` : 'No damage'); tint('hDmg', veh.damage > 0.1 ? 'var(--bad)' : '');
    }
    if (hudT > 0.1 && mini) { hudT = 0; const [a, b] = mini.f(veh.pos.x, veh.pos.z); const c = $('hMiniC'); c.setAttribute('cx', a); c.setAttribute('cy', b); if (ghost && ghostMesh.root.visible) { const [ga, gb] = mini.f(ghostMesh.root.position.x, ghostMesh.root.position.z); $('hMiniG').setAttribute('cx', ga); $('hMiniG').setAttribute('cy', gb); } else $('hMiniG').setAttribute('cx', -20); }
  }

  if (!draw) return;
  drawCars();
  drawn++; behindMenu(); pipeline.render(); if (sweepAt && drawn > sweepAt + 1) sweep(); clearGone(performance.now());
  if (renderer.backend.isWebGPUBackend && !manual) { const t = gpuBusy = performance.now(); renderer.backend.device.queue.onSubmittedWorkDone().then(() => { if (gpuBusy === t) gpuBusy = 0; }, () => { gpuBusy = 0; }); }
  Looks && Looks.frame(renderer.domElement); // Lemo-Opuscar film look, drawn over the frame just rendered

  // adaptive resolution: hold frame rate by trading pixels
  ftAcc += dt; ftN++; adaptT += dt;
  if (adaptT > 1) {
    const avg = ftAcc / ftN; ftAcc = 0; ftN = 0; adaptT = 0;
    fpsNow = Math.round(1 / avg);
    if ($('hFps')) $('hFps').textContent = `${fpsNow} fps · ${renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2'} · ${Math.round(pr * 100)}% res · ${Q.label}${autoSteps ? ' (auto-lowered)' : ''}`;
    if (avg > 1 / 40 && pr <= 0.65 * Math.min(1, prMax) && S.quality === 'auto' && state !== 'menu') { if (++slowSecs >= 2) { slowSecs = 0; if (['race', 'countdown', 'finished'].includes(state)) pendingStep = true; else stepDown(); } } else slowSecs = 0; // a lighter tier rebuilds the shaders: wait for the next stage
    // resolution: every change reallocates the render targets (a hitch) and visibly pumps sharpness, so change
    // only after two slow seconds in a row, climb back only after eight good ones, and never straight after a drop
    sinceRes++;
    // during a stage it only ever steps down, in bigger steps and at most every six seconds, so it settles at once instead of
    // pumping up and down (each change is a hitch); it climbs back between stages, while the next one loads
    // the resolution is never changed in the middle of a stage: on a slow machine that was a black frame and up to a second's freeze.
    // a slow stage is remembered, and the next one loads a step lower (and a fast one a step higher)
    if (state === 'menu') settle++; else settle = 0;
    if (avg > 1 / 50 && document.visibilityState === 'visible' && !manual && !paused && (state !== 'menu' || settle > 3)) { slowFps = Math.min(slowFps, 1 / avg); if (++slowRes >= 3) { slowRes = 0; goodSecs = 0; if (state === 'menu') { settle = 0; if (S.autoRes !== false) fewer(); } else slowStage = true; } } // in the menu it is put right at once, before the first stage
    else if (avg < 1 / 58) { slowRes = 0; goodSecs++; }
    else { slowRes = 0; goodSecs = Math.max(0, goodSecs - 2); }
  }
}

let autoNext = false; let fpsNow = 0, slowSecs = 0, autoSteps = 0, slowRes = 0, sinceRes = 99, pendingStep = false, slowStage = false;
// a slow picture gets as many pixels as the graphics chip showed it can draw, in one step
let slowFps = 60, settle = 0;
function fewer() { const k = clamp(Math.sqrt(slowFps / 60), 0.5, 0.93); pr = Math.max(prMax * 0.25, 0.45, pr * k); pr = Math.min(pr, prMax); S.resK = clamp(pr / prMax, 0.25, 1); slowFps = 60; saveSettings(); applyPR(); fresh(); }
function stepDown() {
  if (Q.ao) { Q.ao = false; Q.fxaa = true; Q.msaa = 0; makePipeline(); }
  else if (Q.bloom) { Q.bloom = false; makePipeline(); }
  else if (Q.shrubD > 0) { Q.shrubD = 0; world.shrubD.value = 0.01; Q.treeLod = Math.max(50, Q.treeLod * 0.6); if (!isFlat()) world.lodD.value = Q.treeLod; } // undergrowth off, near tree models closer in
  else if (world.grass && world.grass.visible) world.grass.visible = false;
  else if (Q.shadow > 1024) { Q.shadow = 1024; Q.shadowR = 32; setupShadow(); }
  else return;
  Q.label = Q.label.replace(/ \(lighter\)$/, '') + ' (lighter)';
  autoSteps++;
}

// ---------------- photo mode input ----------------
const photoCam = { yaw: 0.8, pitch: 0.25, dist: 8, fov: 40, roll: 0, free: false, off: new THREE.Vector3() };
const ptrs = new Map(); let pinch0 = 0;
renderer.domElement.addEventListener('pointerdown', e => { if (!photo) return; ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); renderer.domElement.setPointerCapture(e.pointerId); });
renderer.domElement.addEventListener('pointermove', e => {
  if (!photo || !ptrs.has(e.pointerId)) return;
  const p = ptrs.get(e.pointerId);
  if (ptrs.size === 1) { photoCam.yaw -= (e.clientX - p.x) * 0.006; photoCam.pitch = clamp(photoCam.pitch + (e.clientY - p.y) * 0.004, -0.05, 1.4); }
  p.x = e.clientX; p.y = e.clientY;
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch0) photoCam.dist = clamp(photoCam.dist * pinch0 / d, 3, 40); pinch0 = d; }
});
const ptrUp = e => { ptrs.delete(e.pointerId); pinch0 = 0; };
renderer.domElement.addEventListener('pointerup', ptrUp); renderer.domElement.addEventListener('pointercancel', ptrUp);
renderer.domElement.addEventListener('wheel', e => { if (!photo) return; e.preventDefault(); photoCam.dist = clamp(photoCam.dist * (1 + Math.sign(e.deltaY) * 0.08), 3, 40); }, { passive: false });

// ---------------- menu ----------------
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
let setTab = 'gfx', camGroup = null;
// ---------------- the map sheet ----------------
if (isTouch) $('titleGo').textContent = 'Tap to start';
// The title and the menus are solid, so the part of the picture behind them is not drawn at all. A little past the edge still is, for effects
// that look at their neighbours. Nothing in the part you see changes
let clipped = 0;
function behindMenu() {
  const box = $('menu').hidden ? $('title') : $('menu'), W = box.hidden || !sideMenu() || window.__noclip ? 0 : Math.max(0, box.offsetWidth - 48), pass = pipeline.scenePass;
  const k = renderer.getPixelRatio(); if (W) pass.setScissor(Math.floor(W * k), 0, Math.ceil((innerWidth - W) * k) + 1, Math.ceil(innerHeight * k)); else if (clipped || pass._scissor) pass.setScissor(null);
  if (W || clipped) { renderer.setScissor(W, 0, innerWidth - W, innerHeight); renderer.setScissorTest(W > 0); } clipped = W;
}
const sideMenu = () => !matchMedia('(max-width: 700px) and (orientation: portrait)').matches;
let recce = -1, recceAt = 0, recceNew = false; const recceLook = new THREE.Vector3();
const sheet = makeSheet({ map: $('mapG'), over: $('mapO'), prof: $('mapP'), world: () => world, on: () => !building && state === 'menu', go: i => { if (i >= 0 && (recce < 0 || Math.abs(i - recceAt) > 220)) { recceAt = i; recceNew = true; } recce = i; },
  read: r => { const w = world; if (!w.T || building) return; if (r) { $('survey').innerHTML = `<b>${r.km.toFixed(1)} km</b><span>${esc(r.note)}</span>`; return; } const f = facts(w), mi = S.units === 'mph'; $('survey').innerHTML = `<b>${mi ? (f.km * 0.6214).toFixed(2) + ' miles' : f.km.toFixed(2) + ' km'}</b><span>climbs ${mi ? Math.round(f.up * 3.281) + ' ft' : f.up + ' m'}</span><span>${f.corners} corners, ${f.tight} tight</span><span>${w.loc.surface}</span>`; } });
$('survey').title = 'Drag along the road on the map to look at it. With the keys: left and right here, Enter to come back.'; $('survey').onclick = () => { if (sheet.at >= 0) sheet.reset(); else sheet.move(1); };
function drawSheet(force) { if (!world.T || building || state !== 'menu') return; $('map').classList.remove('wait'); $('mapT').textContent = stageName(); if (!$('title').hidden) { drawCover($('coverC'), world); $('coverT').textContent = LOCATIONS[S.loc].name; $('coverS').textContent = stageName(); } if (!$('menu').hidden && menuTab === 'stage') sheet.draw(force); }
const SETS = makeSettings({ S, store, LEVELS, TIMES, HELP, Q: () => Q, ...{
  override: (o, build) => { Object.assign(S.gfxo, o); refreshQ(build); }, setQuality: k => { if (k === 'clean' || S.quality === 'clean') { plain(k === 'clean'); if (S.look === 'off') useLook('off'); grade(); window.RallyGlare = S.glare; } S.quality = k; S.gfxo = {}; S.autoAt = null; S.resK = 1; refreshQ(true); }, resetGfx: () => { S.gfxo = {}; S.pic = { b: 100, c: 100, s: 100, v: 1 }; plain(S.quality === 'clean'); S.wxK = 1; S.fpsCap = 0; S.resK = 1; useLook('off'); grade(); refreshQ(true); },
  setTime: v => { S.time = v; if (!world.T) return; applyAtmosphere(); if (groundKey() !== stageGround) { if (state === 'menu') scheduleLoad(); else showMsg('<small>GROUND AND GRIP CHANGE ON THE NEXT STAGE</small>', 1800); } },
  setMode: v => { if (!building) setMode(v); }, setLite: async v => { S.liteCars = v; saveSettings(); await spawnCar(); }, voice: () => { audio.voice = S.voice; audio.setMuted(!S.sound); if (!S.voice) audio.stopVoice(); }, fps: () => { $('hFps').hidden = !S.showFps; }, reload: () => { saveSettings(); store.set('starting', 0); location.reload(); },
  glare: () => { window.RallyGlare = S.glare ?? 1; }, weather: () => applyWeather(), grade: () => grade(), looks: () => Looks ? Looks.list.map(l => [l.id, String(l.num).padStart(2, '0') + ' · ' + l.name]) : [], useLook: v => useLook(v),
  camGroups: () => is2D() ? [...CAM_GROUPS, 'Flat map'] : CAM_GROUPS, camGroup: () => camGroup || camAll()[camIdx()].group, setCamGroup: g => { camGroup = g; const i = camAll().findIndex(c => c.group === g); if (i >= 0) setCam(i); }, camList: () => { const g = camGroup || camAll()[camIdx()].group; return camAll().map((c, i) => [i, c.name, c.group]).filter(c => c[2] === g); }, camAt: () => camIdx(), setCam: i => setCam(i), firstView: () => { camGroup = null; firstView(); },
  mix: () => audio.setMix(S.snd), soundTest: () => { audio.init(); audio.setMix(S.snd); audio.test(); }, soundReset: () => { S.snd = { ...SOUND_DEFAULTS }; audio.setMix(S.snd); }, voices: () => audio.voices().map(v => [v.name, v.name]), say: () => audio.say('Voice check. Left three, long.', true),
  bindPad: () => openBind('pad'), bindKeys: () => openBind('key'), rumble: (k, ms) => rumble(k, ms), touch: () => touchLook(), acc: () => accLook(), hudOff: () => hudOff, setHud: v => { hudOff = !v; $('hud').classList.toggle('off', hudOff); }, units: () => { $('hUnit').textContent = S.units === 'mph' ? 'MPH' : 'KM/H'; },
  offline: () => off.get(), offlineDel: () => off.del(), offlineText: () => off.text(), saveOut: () => saveOut(), saveIn: () => saveIn(), info: () => credits(INFO()), credits: () => credits(CREDITS), controls: () => credits(CONTROLS()),
  resetAll: () => ask('Reset everything?', 'Every setting goes back to its default. Your best times, ghosts and downloaded stages are kept.', 'Reset', 'Keep mine', () => { try { for (const k of Object.keys(localStorage)) if (k.startsWith('apexrallybeta.') && !/^apexrallybeta\.(best\.|ghostKeys|offline|season|moved)/.test(k)) localStorage.removeItem(k); } catch (e) { /* blocked */ } leaving = true; location.reload(); }) } });
const camAll = () => is2D() ? ALL2D : CAMS, camIdx = () => is2D() ? S.v2 : S.cam;
const rowsOf = tab => SETS.filter(x => x.tab === tab), itemOf = el => SETS.find(x => x.id === el.dataset.id && x.tab === el.dataset.tab);
function change(el, d) { const it = itemOf(el); if (!it) return; fresh(); if (it.act) { it.act(); return; } step(it, d); saveSettings(); drawSets(); const again = document.querySelector(`.set[data-id="${it.id}"][data-tab="${it.tab}"]`); if (again && padUI()?.contains(again)) padSetFocus(again, true); renderSelInfo(); }
function drawSets() {
  $('stageSet').innerHTML = rowsOf('stage').map(rowHTML).join(''); $('carSet').innerHTML = rowsOf('car').map(rowHTML).join(''); $('pSets').innerHTML = rowsOf('pause').map(rowHTML).join('');
  $('setTabs').innerHTML = TABS.map(([k, n]) => `<button data-s="${k}" class="${k === setTab ? 'on' : ''}">${n}</button>`).join(''); const top = $('setList').scrollTop; let g = null; $('setList').innerHTML = rowsOf(setTab).map(it => (it.group !== g ? `<h4 class="setg">${g = it.group}</h4>` : '') + rowHTML(it)).join(''); $('setList').scrollTop = top; if (!$('setNote').firstElementChild.textContent) note($('setList').querySelector('.set'));
}
function note(el) { const it = el && el.classList?.contains('set') && el.dataset.id && itemOf(el), b = $('setNote'); if (!it || !$('setList').contains(el)) return; b.firstElementChild.textContent = it.n; b.lastElementChild.textContent = typeof it.note === 'function' ? it.note() : it.note || ''; }
for (const id of ['stageSet', 'carSet', 'pSets', 'setList']) $(id).addEventListener('click', e => { const b = e.target.closest('.set'); if (!b) return; padSetFocus(b, true); const u = e.target.closest('u[data-k]'); if (u) { const it = itemOf(b), o = it.opts(), at = o.findIndex(x => x[0] === it.get()); if (+u.dataset.k !== at) change(b, 1); return; } if (e.target.closest('.g')) return; const A = [...b.querySelectorAll('.sv > i')]; change(b, e.target.closest('.sv > i') === A[0] ? -1 : 1); });
for (const id of ['stageSet', 'carSet', 'pSets', 'setList']) { let on = null; const put = e => { const r = on.box, it = on.it, [a, z, s] = it.range, v = Math.round((a + clamp((e.clientX - r.left) / r.width, 0, 1) * (z - a)) / s) * s; if (v === it.get()) return; it.set(v); fresh(); const row = document.querySelector(`.set[data-id="${it.id}"][data-tab="${it.tab}"]`); if (row) { row.querySelector('.g').style.setProperty('--v', (v - a) / (z - a) * 100 + '%'); row.querySelector('output').textContent = it.range[3](v); } }; $(id).addEventListener('pointerdown', e => { const g = e.target.closest('.g'); if (!g) return; on = { it: itemOf(g.closest('.set')), box: g.getBoundingClientRect() }; put(e); }); addEventListener('pointermove', e => { if (on) put(e); }); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { if (on) { on = null; saveSettings(); drawSets(); } }); }
$('setTabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; setTab = b.dataset.s; $('setNote').firstElementChild.textContent = ''; drawSets(); $('setList').scrollTop = 0; });
const renderTod = () => drawSets(), renderQ = () => drawSets(), renderCams = () => drawSets(), renderModes = () => drawSets(), renderLevel = () => drawSets(), syncChips = () => { drawSets(); $('hUnit').textContent = S.units === 'mph' ? 'MPH' : 'KM/H'; };
function refreshQ(build) {
  fresh();
  saveSettings(); qKey = S.quality === 'auto' ? autoQ() : QUALITY[S.quality] ? S.quality : 'low'; Q = makeQ(qKey); autoSteps = 0; prMax = prFor(Q); pr = S.autoRes !== false ? prMax * S.resK : prMax;
  makePipeline(); setupShadow(); clouds.build(Q.clouds || 1); if (world.T) { world.shrubD.value = Q.shrubD || 0.01; if (!isFlat()) world.lodD.value = Q.treeLod; applyAtmosphere(); } if (build) scheduleLoad();
}
const CVM = { off: null, protan: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998], deutan: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881], tritan: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039] };
function grade() {
  fresh();
  userU.value.set(Math.pow(100 / S.pic.b, 1.4), S.pic.c / 100, S.pic.s / 100); vigU.value = (S.pic.v ?? 1) ? 0.32 : 0; const m = CVM[S.acc.cv], I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  if (!m) for (let r = 0; r < 3; r++) cvU[r].value.set(I[r * 3], I[r * 3 + 1], I[r * 3 + 2]); else { const E = S.acc.cv === 'tritan' ? [1, 0, 0.7, 0, 1, 0.7, 0, 0, 0] : [0, 0, 0, 0.7, 1, 0, 0.7, 0, 1], D = I.map((v, k) => v - m[k]); for (let r = 0; r < 3; r++) cvU[r].value.set(...[0, 1, 2].map(c => I[r * 3 + c] + E[r * 3] * D[c] + E[r * 3 + 1] * D[3 + c] + E[r * 3 + 2] * D[6 + c])); }
}
function applyWeather() { const k = S.wxK ?? 1; snowfall.points.count = Math.round((isTouch ? 2000 : 4000) * k); rain.points.count = Math.round((isTouch ? 3000 : 6000) * k); }
function touchLook() { const r = document.documentElement.style; r.setProperty('--tb', S.tc.size / 100 * (innerWidth < 430 ? 0.8 : Math.min(innerWidth, innerHeight) > 700 ? 1.15 : 1)); r.setProperty('--to', S.tc.op / 100); $('touch').classList.toggle('stick', S.tc.mode === 'stick'); $('touch').classList.toggle('left', !!S.tc.left); }
function accLook() { const r = document.documentElement.style, b = document.body.classList; r.setProperty('--third', S.acc.menuW || 0.44); setTimeout(() => { if (world.T) drawSheet(); }, 0); r.setProperty('--txt', S.acc.txt); r.setProperty('--hud', S.acc.hud); b.toggle('hv', !!S.acc.hv); b.toggle('still', !!S.acc.still); window.RallyFlash = S.acc.flash; rimU.value = S.acc.hv ? 1.5 : 0.22; world.hvU && (world.hvU.value = S.acc.hv ? 1 : 0); }

function renderMenu() { renderChamp(); goLabel(); renderLocs(); renderStageList(); renderCls(); renderCars(); renderStats(); syncChips(); renderSelInfo(); }
const CODE = { wva: 'WV', oh: 'OH', ri: 'RI', vt: 'VT', sd: 'SD', wy: 'WY', hi: 'HI', de: 'DE', dc: 'DC', gl: 'GRL', aq: 'ATA', nh: 'NH', wvi: 'I-64', chs: 'CRW', cln: 'CLN', isl: 'ISL', swe: 'SWE', fin: 'FIN', mon: 'MCO', wal: 'WAL', ken: 'KEN', gre: 'GRC', jap: 'JPN', chl: 'CHL', sar: 'SAR' };
function renderLocs() {
  const L = $('locList'), x = L.scrollLeft; L.innerHTML = LOCATIONS.map((l, i) => (l.real === true && !REAL[l.dir || 'wv']) || (l.real === 'interstate' && !WVI) ? '' : `<button class="loc${i === S.loc ? ' on' : ''}" data-i="${i}"><i style="background-image:url(art/r/${l.id}.webp);background-color:${l.road.base}"></i><b>${l.name}</b><small>${l.title}</small></button>`).join(''); L.scrollLeft = x;
}
function renderCounties() {
  if (!WV) return; $('ctyName').textContent = WV[S.county].county;
  const q = $('countyFind').value.trim().toLowerCase();
  $('countyList').innerHTML = WV.map((c, i) => !q || c.county.toLowerCase().includes(q) ? `<button class="chip${i === S.county ? ' on' : ''}" data-c="${i}">${esc(c.county)}</button>` : '').join('') || `<p class="empty">Nothing here is called “${esc($('countyFind').value.trim())}”. Clear the box to see them all.</p>`;
}
function showLoc() { const L = $('locList'), on = L.querySelector('.on'); if (on && !L.classList.contains('all')) L.scrollLeft = on.offsetLeft - L.offsetLeft - (L.clientWidth - on.offsetWidth) / 2; }
$('allLocs').onclick = () => { const all = $('locList').classList.toggle('all'); $('allLocs').textContent = all ? 'Show fewer' : 'Show all'; showLoc(); };
$('locList').addEventListener('wheel', e => { const L = $('locList'); if (L.classList.contains('all') || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; const to = L.scrollLeft + e.deltaY; if ((e.deltaY > 0 && L.scrollLeft + L.clientWidth >= L.scrollWidth - 2) || (e.deltaY < 0 && L.scrollLeft <= 0)) return; L.scrollLeft = to; e.preventDefault(); }, { passive: false });
const setCounty = i => { S.county = (i + WV.length) % WV.length; S.stage = 0; saveSettings(); renderStageList(); renderSelInfo(); scheduleLoad(); };
function renderStageList() {
  const loc = LOCATIONS[S.loc], wv = isWV() && WV, wvi = isWVI() && WVI;
  $('stHead').innerHTML = `<span>Stage</span><span>${wv || wvi ? 'real roads' : 'laid out for this game'}</span>`;
  $('wvBox').hidden = !wv || WV.length < 2; if (wv) { const u = loc.unit || 'County'; $('countyFind').placeholder = 'Find a ' + u.toLowerCase(); } $('wvCredit').hidden = !(wv || wvi); $('seedRow').hidden = !!(wv || wvi);
  const row = (i, on, name, sub, b, m) => `<button class="stg${on ? ' on' : ''}" data-i="${i}"><span class="n">${i + 1}</span><span class="t">${esc(name)}${sub ? `<br><small>${sub}</small>` : ''}</span><span class="m">${b ? 'Best ' + fmt(b.t) : m}</span></button>`;
  if (wvi) $('stageList').innerHTML = WVI.map((st, i) => row(i, i === S.stage, st.name, `${esc(st.county)} County · oncoming traffic · no speed limit`, bestFor(`wvi-${i}`), st.km.toFixed(1) + ' km')).join('');
  else if (wv) { renderCounties(); $('stageList').innerHTML = WV[S.county].stages.map((st, i) => row(i, i === S.stage, st.name, `${st.near ? 'near ' + esc(st.near) + ' · ' : ''}${st.surface}`, bestFor(`${realKey()}-${S.county}-${i}`), st.km.toFixed(1) + ' km')).join(''); }
  else { $('stageList').innerHTML = loc.stages.map((n, i) => { const seed = (hashStr(loc.id + ':' + i) % 90000) + 10000; return row(i, S.seed == null && i === S.stage, n, '', bestFor(loc.id + '-' + seed), 'Code ' + seed); }).join(''); $('seed').value = S.seed != null ? S.seed : ''; }
  setStuds();
}
let clsSel = CARS[S.car].cls;
function renderCls() { $('clsRow').innerHTML = Object.entries(CLASSES).map(([k, c]) => { const car = CARS.find(x => x.cls === k); return `<button class="chip${clsSel === k ? ' on' : ''}" data-c="${k}">${car ? outline(car, 'k') : ''}${c.name}</button>`; }).join(''); }
// each car's own side view, from the same outline its body is built from, in its own paint
function outline(c, u = 'o') {
  const st = STYLES[c.style] || STYLES[{ ct: 'sedan', sp: 'coupe', ow: 'wedge', ka: 'buggy', mb: 'buggy', wk: 'van', st: 'trophy', fm: 'pickup', sf: 'super' }[c.cls]] || STYLES.sedan, k = 34, L = st.L * k, H = st.H * k, x = u => ((1 - u) * L).toFixed(1), y = v => (H - v * H).toFixed(1), P = a => a.map(p => x(p[0]) + ',' + y(p[1])).join(' '), r = st.r * k, w = u => `<circle cx="${x(u)}" cy="${(H - r * 0.94).toFixed(1)}" r="${r.toFixed(1)}" fill="#16242e"/><circle cx="${x(u)}" cy="${(H - r * 0.94).toFixed(1)}" r="${(r * 0.55).toFixed(1)}" fill="#c9d3d8"/>`, id = u + CARS.indexOf(c);
  return `<svg viewBox="-4 -4 ${L + 8} ${H + 8}" preserveAspectRatio="xMidYMax meet"><clipPath id="${id}"><polygon points="${P(st.body)}"/></clipPath><polygon points="${P(st.cabin)}" fill="#33444f"/><polygon points="${P(st.body)}" fill="${c.colors[0]}" stroke="#16242e" stroke-width="1.6"/><g clip-path="url(#${id})"><rect x="0" y="${y(0.34)}" width="${L}" height="${H * 0.13}" fill="${c.colors[1]}"/><rect x="0" y="${y(0.2)}" width="${L}" height="${H * 0.05}" fill="${c.colors[2] || c.colors[1]}"/></g>${w(st.fu)}${w(st.ru)}</svg>`;
}
function renderCars() {
  $('clsName').innerHTML = `<span>${CLASSES[clsSel].name}</span><span>${CLASSES[clsSel].era}</span>`;
  $('carList').innerHTML = CARS.map((c, i) => c.cls !== clsSel ? '' : `<button class="car${i === S.car ? ' on' : ''}" data-i="${i}">${outline(c)}<b>${c.name}</b><small>${Math.round(CLASSES[c.cls].kw * (c.kw || 1) * 1.341)} hp</small></button>`).join('');
}
function renderStats() {
  const c = CARS[S.car], k = CLASSES[c.cls], kw = k.kw * (c.kw || 1), mass = k.mass * (c.mass || 1), grip = k.grip * (c.grip || 1);
  const rows = [['Power', kw / 400, Math.round(kw * 1.341) + ' hp'], ['Weight', mass / 1300, Math.round(mass) + ' kg'], ['Power/weight', (kw / mass) / 0.36, (kw / mass * 1000 / 1000).toFixed(2)], ['Grip', (grip - 0.8) / 0.3, Math.round(grip * 100)], ['Top speed', estimateTop(c, k, c.cls) / 60, '≈' + Math.round(estimateTop(c, k, c.cls) * 3.6) + ' km/h']];
  $('carName').textContent = c.name; $('carSub').textContent = `${k.name} · ${c.drive || k.drive} · ${k.gears === 1 ? 'single-speed electric' : k.gears + '-speed sequential'} · ${Math.round(classModel(c.cls).fwdBias * 100)}% of the weight in front`;
  $('carStats').innerHTML = rows.map(([a, v, t]) => `<div class="stat"><span>${a}</span><i><s style="width:${clamp(v, 0.02, 1) * 100}%"></s></i><em>${t}</em></div>`).join('') + (S.liteCars && carMesh && carMesh.lite ? `<p class="ptxt">This car: ${carMesh.lite.before} parts drawn as ${carMesh.lite.after}.</p>` : '');
}
function renderSelInfo() {
  if (champTab()) { const sv = seasonNow(), r = sv && !sv.done && sv.rounds[sv.round]; $('selInfo').innerHTML = r ? `<b>${esc(LOCATIONS.find(l => l.id === r.loc).name)}</b><span>Round ${sv.round + 1} of ${sv.rounds.length} · stage ${sv.stage + 1} of ${r.n}</span><span>${esc(CARS[sv.car].name)}</span>` : `<b>${sv ? 'Season finished' : 'A new season'}</b><span>${esc((CUPS[S.season] || CUPS.sprint).note)}</span><span>${esc(CARS[S.car].name)}</span>`; return; }
  const loc = LOCATIONS[S.loc], here = world.T && world.loc.id === loc.id, best = bestFor(stageKey()), km = here ? ((world.finishS - world.startS) / 1000).toFixed(2) : null;
  $('selInfo').innerHTML = `<b>${esc(stageName())}</b><span>${esc(loc.name)}${km ? ' · ' + km + ' km' : ''} · ${esc(CARS[S.car].name)}</span><span>${best ? 'Your best ' + fmt(best.t) : 'Not driven yet'}</span>`;
}
let loadTimer = 0;
const scheduleLoad = () => { toLoad = true; wantStart = false; goLabel(); clearTimeout(loadTimer); loadTimer = setTimeout(loadStage, 220); };
let menuTab = 'stage';
$('tabs').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; menuTab = b.dataset.tab;
  for (const x of $('tabs').children) x.classList.toggle('on', x === b);
  for (const t of ['stage', 'champ', 'car', 'opts']) $('tab-' + t).hidden = t !== b.dataset.tab;
  if (b.dataset.tab === 'champ') renderChamp(); goLabel(); renderSelInfo(); promptKey = ''; sheet.reset(); if (menuTab === 'stage') { sheet.draw(); showLoc(); } rig.init = false;
});
const sameList = () => { const i = document.activeElement; return i; };
$('locList').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const prev = S.loc; S.loc = +b.dataset.i; useReal(prev); S.stage = 0; S.seed = null; saveSettings(); renderMenu(); scheduleLoad(); });
$('countyList').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setCounty(+b.dataset.c); });
$('ctyPrev').onclick = () => setCounty(S.county - 1); $('ctyNext').onclick = () => setCounty(S.county + 1);
$('countyFind').addEventListener('input', () => renderCounties());
$('stageList').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.stage = +b.dataset.i; S.seed = null; saveSettings(); renderStageList(); renderSelInfo(); scheduleLoad(); });
$('seed').addEventListener('change', () => { const v = parseInt($('seed').value, 10); if (isFinite(v) && v >= 0) { S.seed = v % 1e9; saveSettings(); renderStageList(); renderSelInfo(); scheduleLoad(); } });
$('randBtn').addEventListener('click', () => { if ($('seedRow').hidden) return; S.seed = 10000 + Math.floor(Math.random() * 89999); saveSettings(); renderStageList(); renderSelInfo(); scheduleLoad(); });
$('clsRow').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; clsSel = b.dataset.c; renderCls(); renderCars(); });
$('carList').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.car = +b.dataset.i; saveSettings(); renderCars(); renderStats(); renderSelInfo(); spawnCar(); });
S.snd = { ...SOUND_DEFAULTS, ...(S.snd || {}) }; audio.setMix(S.snd);
try { window.speechSynthesis?.addEventListener?.('voiceschanged', drawSets); } catch (e) { /* no speech */ }
const off = setupOffline(store, () => { if (setTab === 'gam') { note(padFocus); } });
$('goBtn').onclick = () => { if (champTab()) { if (!building) champGo(); } else if (building || toLoad) { wantStart = !wantStart; goLabel(); } else startRace(); };
$('champBody').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'chDrop') { const sv = store.get('season', null), drop = () => { store.set('season', null); renderChamp(); goLabel(); padSetFocus(padTop($('tab-champ'))); }; if (sv && !sv.done) ask('Abandon this season?', 'Its points are lost.', 'Abandon', 'Keep driving', drop); else drop(); return; }
  if (b.id === 'chCar') { $('tabs').querySelector('[data-tab="car"]').click(); return; }
  if (b.parentNode.id === 'chLen') { S.season = b.dataset.v; saveSettings(); } else if (b.parentNode.id === 'chLvl') { S.level = b.dataset.v; saveSettings(); renderLevel(); } renderChamp(); goLabel(); renderSelInfo(); });
$('pResume').onclick = () => setPaused(false);
$('pSettings').onclick = () => pauseSettings(true); $('pSetBack').onclick = () => pauseSettings(false);
$('pRestart').onclick = () => { if (building) return; ask('Start this stage again?', 'The clock goes back to zero.', 'Restart', 'Carry on', () => { setPaused(false); startRace(); }, { safe: false }); };
$('pMenu').onclick = () => { if (!building) ask('Leave the stage?', champ ? 'This run is lost. The season is kept, and you can drive this stage again.' : 'This run is lost. Best times are kept.', 'Leave', 'Carry on', () => toMenu()); };
$('pPhoto').onclick = () => { photo = true; $('pause').hidden = true; $('photoHint').hidden = false; $('hud').classList.add('off'); photoReset(); };
$('rRetry').onclick = () => startRace();
$('rNext').onclick = () => { if (champLast) { if (champ.done) { toMenu(); return; } champGo(); return; } if (isWVI()) S.stage = (S.stage + 1) % WVI.length; else if (isWV()) { if (++S.stage >= WV[S.county].stages.length) { S.stage = 0; S.county = (S.county + 1) % WV.length; } } else if (S.seed != null) S.seed = 10000 + Math.floor(Math.random() * 89999); else S.stage = (S.stage + 1) % LOCATIONS[S.loc].stages.length; saveSettings(); $('results').hidden = true; toMenu(); loadStage().then(() => startRace()); };
$('rReplay').onclick = () => startReplay();
$('rMenu').onclick = () => toMenu();
$('replayExit').onclick = () => endReplay();
$('hPause').onclick = () => setPaused(true);
{ let camHold = 0, camLong = false; const hc = $('hCam');
  hc.addEventListener('pointerdown', () => { camLong = false; clearTimeout(camHold); camHold = setTimeout(() => { camLong = true; firstView(); }, 650); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) hc.addEventListener(ev, () => clearTimeout(camHold));
  hc.onclick = () => { if (camLong) { camLong = false; return; } onKey('KeyC'); }; }

// ---------------- the save as a piece of text ----------------
async function squeeze(text, back) { const T = back ? 'DecompressionStream' : 'CompressionStream'; if (!window[T]) return text; const by = back ? Uint8Array.from(atob(text), c => c.charCodeAt(0)) : new TextEncoder().encode(text), r = new Response(new Blob([by]).stream().pipeThrough(new window[T]('deflate-raw'))); if (back) return r.text(); const b = new Uint8Array(await r.arrayBuffer()); let o = ''; for (let i = 0; i < b.length; i += 8192) o += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(o); }
async function saveOut() { saveSettings(); const o = {}; try { for (const k of Object.keys(localStorage)) if (k.startsWith('apexrallybeta.') && !/\.(starting|offline)$/.test(k)) o[k.slice(14)] = localStorage.getItem(k); } catch (e) { /* blocked */ } const code = (window.CompressionStream ? 'ARB1:' : 'ARB0:') + await squeeze(JSON.stringify(o)); const f = async () => { try { await navigator.clipboard.writeText(code); $('askP').textContent = 'Copied. Paste it somewhere safe.'; } catch (e) { $('askX').select(); try { document.execCommand('copy'); $('askP').textContent = 'Copied. Paste it somewhere safe.'; } catch (x) { $('askP').textContent = 'Select the text and copy it.'; } } }; f.keep = true; ask('Save code', 'Best times, ghosts, season and settings.', 'Copy', 'Done', f, { text: code, safe: false }); }
function saveIn() { const f = async v => { try { v = v.trim(); if (!/^ARB[01]:/.test(v)) throw 0; const o = JSON.parse(v[3] === '1' ? await squeeze(v.slice(5), true) : v.slice(5)); if (!o || typeof o !== 'object' || !o.settings) throw 0; for (const [k, t] of Object.entries(o)) if (typeof t === 'string' && /^(settings|season|ghostKeys|noask|asked|lastq|moved|best\.[\w.-]+)$/.test(k)) { JSON.parse(t); localStorage.setItem('apexrallybeta.' + k, t); } leaving = true; location.reload(); } catch (e) { $('askP').textContent = 'That is not a whole Apex Rally Beta code. Nothing was changed.'; } }; f.keep = true; ask('Restore from a code', 'Paste the code. It takes the place of what is saved here.', 'Restore', 'Cancel', f, { text: '', safe: false }); $('askX').focus(); }
const INFO = () => `<h2>What drives the car</h2><p>${countParameters(Object.keys(CLASSES), Object.keys(STYLES))} tuned values drive the physics: air density by altitude, quadratic and sideways aero drag, rolling resistance and loose-surface plowing, engine braking, turbo lag, active centre and limited-slip differentials, weight distribution, progressive springs, bump and rebound damping, anti-roll bars, Ackermann steering, toe and camber, tyre load sensitivity, relaxation, temperature and wear, loose road edges and ice or mud patches, brake bias, heat and fade, damage, and hill hold.</p><p>Every category has its own engine, built cylinder by cylinder in its real firing order (inline 3, 4, 5 and 6, flat-4, V6, cross-plane V8, V10, diesels and electric), ringing through its own exhaust.</p><h4>Drawing</h4><p>${renderer.backend.isWebGPUBackend ? 'Rendering with WebGPU.' : S.renderer === 'webgl' ? 'Rendering with WebGL 2, as chosen.' : 'Rendering with WebGL 2, because this browser doesn’t offer WebGPU.'} ${world.gpu && world.gpu.ok ? `WebGPU compute is on (${esc(world.gpu.name)}).` : 'Stages are built in JavaScript.'} Last terrain build: ${Math.round(world.terrainMs || 0)} ms. Picture: ${Math.round(innerWidth * pr)} × ${Math.round(innerHeight * pr)}.</p>`;
const CREDITS = `<h2>Credits</h2><h4>Produced by Jack Orville Rose Jr</h4><h4>Roads</h4><p>Real roads from OpenStreetMap. Map data © OpenStreetMap contributors, under the Open Database License: openstreetmap.org/copyright. Hills, scenery and traffic are generated.</p><h4>Photographed surfaces, leaves and bark</h4><p>Poly Haven and ambientCG, CC0. Some leaves and bark by Daniel Greenheck (EZ-Tree), MIT.</p><h4>Vehicles</h4><p>Street, Sports, Open-wheel, Kart, Motorbike, Service, Stadium Truck, Farm and Sci-fi cars are free 3D models: Kenney (kenney.nl, CC0 and MIT), Kay Lousberg (KayKit, CC0), Quaternius (CC0), Cesium Milk Truck by Cesium (CC BY 4.0), Car Concept by Eric Chadwick / Darmstadt Graphics Group (CC BY 4.0), Toy Car by Guido Odendahl and Eric Chadwick (CC0), Truck Town meshes by Godot Engine contributors (MIT). The full list is in models/CREDITS.txt.</p><h4>Film looks</h4><p>Lemo-Opuscar by Lemomo (LemoLab), adapted as a live filter: style documents CC BY-NC 4.0, code MIT.</p><h4>Engine and lettering</h4><p>three.js, MIT. Barlow, SIL Open Font License.</p><p>Everything else, and every licence, is in LICENSES.txt beside the game. Sponsors and drivers are invented.</p>`;
const CONTROLS = () => `<h2>Controls</h2><div class="keys">${[['KeyW', 'Throttle, also ↑'], ['KeyS', 'Brake, hold to reverse, also ↓'], ['KeyA', 'Steer left, also ←'], ['KeyD', 'Steer right, also →'], ['Space', 'Handbrake'], ['KeyV', 'Next camera, with Shift the previous one (325 views in 3D, including the TV drone; 2D has the same 325 plus 6 flat ones)'], ['Digit0', 'Back to the first view, also Home'], ['BracketLeft', 'Previous film look'], ['BracketRight', 'Next film look'], ['KeyT', 'Switch between 3D and 2D'], ['KeyR', 'Reset to road (+5 s)'], ['Escape', 'Pause, also P'], ['KeyH', 'Hide the readouts'], ['KeyF', 'Show the frame rate'], ['KeyE', 'Shift up (manual gears)'], ['KeyQ', 'Shift down'], ['KeyL', 'Headlights'], ['KeyI', 'Wipers'], ['KeyJ', 'Change a punctured tyre (stopped)'], ['KeyB', 'Look back (hold)'], ['KeyK', 'Cutaway: see the cockpit, boot and engine bay']].map(([k, t]) => `<kbd>${capOf(k)}</kbd><span>${t}</span>`).join('')}</div><h4>Controller</h4><div class="keys">${Object.entries(PADNAMES).map(([k, n]) => `<kbd>${NAMES[brand()][padMap()[k]] || { 12: 'D-pad up', 13: 'D-pad down', 14: 'D-pad left', 15: 'D-pad right' }[padMap()[k]] || ['Cross', 'Circle', 'Square', 'Triangle'][padMap()[k]] || padMap()[k]}</kbd><span>${n}</span>`).join('')}<kbd>Sticks</kbd><span>Steer with the left, look with the right</span></div><h4>Replays</h4><p>A pause · LT / RT rewind / forward · D-pad left / right slower / faster · B exit</p><h4>Photo mode</h4><p>Left stick move · right stick look · LT / RT down / up · LB / RB roll · X camera mode · Y reset camera · D-pad down cutaway · View show or hide help · B exit. With a mouse or a finger: drag to orbit, scroll or pinch to zoom.</p>`;
function titleGo() { if ($('title').hidden) return; $('title').hidden = true; $('menu').hidden = false; drawSheet(); showLoc(); audio.init(); audio.setMuted(!S.sound); padSetFocus(dev === 'mouse' || dev === 'touch' ? null : padStart($('menu'))); promptKey = ''; }
$('title').addEventListener('click', titleGo);

document.addEventListener('visibilitychange', () => { if (document.hidden) saveSettings(); if (document.hidden && (state === 'race' || state === 'countdown')) setPaused(true); });
let sizeT = 0; // a window being dragged asks for a new size many times a second: the drawing surfaces are made again once, when it settles
addEventListener('resize', () => { if (!innerWidth || !innerHeight) return; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); fresh(); clearTimeout(sizeT); sizeT = setTimeout(resized, 140); });
function resized() { if (!innerWidth || !innerHeight) return; drawSheet(); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); fresh(); const k = pr / prMax; prMax = prFor(Q); pr = prMax * k; renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight); touchLook(); texelU.value.set(1 / (innerWidth * pr), 1 / (innerHeight * pr)); }

// keep the player's choices across a republish
window.claude?.hot?.snapshot?.(() => ({ ...S }));

async function start(data) {
  if (data && typeof data === 'object') for (const k of Object.keys(S)) if (k in data) S[k] = data[k];
  if (!CARS[S.car]) S.car = 0; if (!LOCATIONS[S.loc]) S.loc = 0; if (!CAMS[S.cam]) S.cam = 0; if (!ALL2D[S.v2]) S.v2 = 0; delete S.cam2; if (S.mode !== '2d') S.mode = '3d';
  applyMode();
  if (0) `${countParameters(Object.keys(CLASSES), Object.keys(STYLES))} tuned values drive the physics: air density by altitude, quadratic and sideways aero drag, rolling resistance and loose-surface plowing, engine braking, turbo lag, active centre and limited-slip differentials, weight distribution, progressive springs, bump and rebound damping, anti-roll bars, Ackermann steering, toe and camber, tyre load sensitivity, relaxation, temperature and wear, loose road edges and ice or mud patches, brake bias, heat and fade, damage, and hill hold.`;
  bootProg(0.03, 'Loading real county roads');
  await loadWVIndex();
  if (isWV() && !WV) S.loc = 0;
  if (!Object.keys(REAL).length && LOCATIONS[S.loc].real) S.loc = 0;
  if (WV && !WV[S.county]) S.county = 0;
  if (isWV() && !WV[S.county].stages[S.stage]) S.stage = 0;
  if (!WVI && isWVI()) S.loc = 0;
  if (isWVI() && !WVI[S.stage]) S.stage = 0;
  clsSel = CARS[S.car].cls;
  bootProg(0.04, 'Starting the WebGPU renderer');
  await renderer.init();
  const webgpu = !!renderer.backend.isWebGPUBackend; touchLook(); grade(); accLook(); window.RallyGlare = S.glare ?? 1; $('hFps').hidden = !S.showFps;
  bootProg(0.06, 'Checking for WebGPU compute');
  world.gpu = S.renderer === 'webgl' ? null : await Promise.race([initGPU(), new Promise(r => setTimeout(() => r(null), 4000))]);
  bootProg(0.1, 'Building car'); await dressReady;
  await spawnCar();
  renderer.setAnimationLoop(frame);
  bootProg(0.2, 'Generating stage');
  try { await document.fonts?.load('800 italic 40px "Barlow Condensed"'); } catch (e) {}
  await loadStage();
  booted = true;
  bootProg(1, 'Ready');
  renderMenu();
  state = 'menu'; store.set('starting', 0);
  $('title').hidden = false; drawSheet(); padSetFocus(null);
  $('boot').style.opacity = 0; setTimeout(() => $('boot').remove(), 260);
  window.__apex = { THREE, world, get veh() { return veh; }, get lights() { return lightsSet; }, get tyreT() { return tyreT; }, input, startRace, get state() { return state; }, renderer, camera, scene, get pipeline() { return pipeline; }, webgpu, setQ: k => { S.quality = k; },
    advance(sec, draw = true, h = 1 / 60) { manual = true; const n = Math.round(sec / h); for (let i = 0; i < n; i++) tick(h, false); if (draw) tick(h, true); },
    resume() { manual = false; }, setCamForTest: i => setCam(i), goTo(i) { carIdx = i; resetCar(0); if (race) race.s = world.S[i]; rig.init = false; noteIdx = Math.max(0, world.notes.findIndex(n => n.s > world.S[i] - 5)); }, pickCar: i => { S.car = i; return spawnCar(); }, set interp(v) { ip.disabled = !v; }, look: v => { testLook = v; }, get carMesh() { return carMesh; }, S, SETS, step, lostGfx, get paused() { return paused; }, get race() { return race; }, get rig() { return rig; }, get Q() { return Q; },
    // what the settings really did, for tools/test.py
    probe: () => { let trees = 0, blades = 0; world.group && world.group.traverse(o => { if (o.isInstancedMesh || o.count > 1) blades += o.count || 0; if (o.isMesh) trees++; }); const st = document.documentElement.style; return JSON.stringify({ px: Math.round(pr * 1000), size: [renderer.domElement.width, renderer.domElement.height], shadow: sun.shadow.mapSize.x, R: sun.shadow.camera.right, trees, blades, q: [Q.tex, Q.aniso, Q.treeDetail, Q.particles, Q.treeShadow, Q.ao, Q.aoScale, Q.fxaa, Q.msaa, Q.bloom, Q.bloomK, Q.clouds, Q.grass, Q.backTrees], lod: [world.lodD?.value, world.shrubD?.value], env: scene.environmentIntensity, u: [userU.value.toArray(), cvU.map(u => u.value.toArray()), vigU.value, rimU.value], wx: [snowfall.points.count, rain.points.count], glare: window.RallyGlare, flash: window.RallyFlash, cap: S.fpsCap, auto: S.autoRes, blur: S.blur, fps: $('hFps').hidden, look: S.look, view: document.getElementById('view').style.cssText.length + (document.querySelector('canvas').style.filter || ''), cam: [S.cam, S.v2], cls: document.body.className, vars: st.cssText, touch: $('touch').className, unit: $('hUnit').textContent, hud: $('hud').className, mode: S.mode, time: S.time, level: S.level, lite: !!(carMesh && carMesh.lite), snd: JSON.stringify(audio.mix || S.snd), voice: audio.voice, mute: S.sound, pad: JSON.stringify(S.pad), noask: store.get('noask', false), shake: S.acc.shake, exp: expo.base }); }, get pr() { return pr; }, titleGo, ask, drawSets, change, padUI, get focus() { return padFocus; }, get __setF() { return padSetFocus; }, menuKey, LOCATIONS, CARS, useReal, loadStage, spawnCar, get building() { return building; }, toMenu, finishRace, audio, REAL, resetCar, refreshQ, camName: i => CAMS[i].name, setMode, flat, sun, get race() { return race; }, get field() { return field; }, get champ() { return champ; }, champGo, showResults, initGPU };
}
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
