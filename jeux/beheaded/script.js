'use strict';
/* ================================================================
   BEHEADED — La Crypte des Braises
   Platformer-action Dark Fantasy 2D (hommage à Dead Cells)
   ----------------------------------------------------------------
   100% Pixel Art PROCÉDURAL : aucun asset externe (png/jpg/json/...).
   Résolution interne 480x270 étirée en CSS (image-rendering: pixelated).

   ARCHITECTURE (le Sanctuaire) :
     1. Engine / GameLoop : delta-time, hitstop, slow-motion
     2. InputHandler      : clavier (e.code, AZERTY+QWERTY natif) + souris,
                            touches personnalisables via Bindings
     3. Bindings / Save   : réassignation des touches, volumes, progression
                            (banque de cellules, plans de sorts, sorts
                            achetés) + migrations v2/v3 + reset OPTIONS
     4. UI                : menus DOM (titre, BOUTIQUE de sorts, options,
                            aide, pause). Plus de Collecteur ni d'écran de
                            butin : la run est fluide, le build se choisit
                            au HUB et le butin s'équipe au contact.
     5. PixelArtFactory   : sprites générés par matrices de pixels
     6. AudioSys          : synthèse WebAudio + bus volumes (général/
                            musique/effets), 18+ SFX + nappe ambient
     7. ARSENAL 3 attaques de base (épée / arc / bouclier)
                            librement assignables au clic G ou D ;
                            bouclier = bash + garde frontale ; versions
                            améliorées trouvables en run ; sorts actifs
                            achetés à la boutique (plans en run) et
                            choisis au HUB — jamais de sort au sol
     8. ParticleSystem    : pool léger (sang, braises, fumée, gravats)
     9. Camera            : suivi lissé + look-ahead + screen shake (trauma)
    10. Level             : tilemaps 60x34 (3 cryptes + HUB « Le Sanctuaire
                            des Braises » : 3 salles, murs cassables 'W',
                            piédestaux 1/2/3/%, portail H), collisions AABB
    11. Player            : machine à états, coyote time, jump buffer,
                            double saut, gravité dynamique, combo mêlée,
                            arc chargé, bouclier (bash/garde), 2 sorts
    12. ZombieEnemy       : patrouille, détection, poursuite, attaque
        ArcherEnemy       : sauterelle néon, tir à distance télégraphié
    13. Compétences       : grenade, égide, piège à loups, onde de choc,
                            tourelle (achetables via plans)
    14. HUB               : HubStand (sélection d'armes/sorts), BreakWall
                            (murs brisés à la mêlée), HubPortal (départ)
    15. HUD               : overlay DOM synchronisé + barre d'équipement
   ================================================================*/

/* ================================================================
   1. CONSTANTES & CONFIG
   ================================================================*/
const GW = 480, GH = 270;
const T  = 16;
const EPS = 0.001;

const PHYS = {
  GRAVITY: 1850,
  GRAV_FALL_MULT: 1.30,
  MAX_FALL: 420,
  RUN_SPEED: 132,
  RUN_ACCEL: 2100,
  AIR_ACCEL: 1400,
  FRICTION: 2400,
  AIR_FRICTION: 280,
  JUMP_VEL: -505,
  DJUMP_MULT: 0.96,
  JUMP_CUT: 0.42,
  COYOTE: 0.11,
  JUMP_BUFFER: 0.15,
  DASH_SPEED: 350,
  DASH_TIME: 0.15,
  DASH_CD: 0.55,
  HURT_IFRAMES: 0.95,
  FLASK_TIME: 0.95,
  FLASK_HEAL: 45,
  MAX_FLASKS: 3,
};

const COL = {
  void0: '#06040d', night: '#0d0a1e', deep: '#151028',
  stone: '#2b2342', stoneD: '#1e1833', stoneL: '#4d4170',
  cyan: '#35e0ff', cyanHi: '#bdfaff', magenta: '#ff2e63',
  blood: '#ff2e63', bloodD: '#8e1436',
  fire1: '#fff7d6', fire2: '#ffd23d', fire3: '#ff9a2e', fire4: '#ff4d29', fire5: '#ff2e63',
  gold: '#d9a03d', heal: '#7dffa8',
};

const STAGE_NAMES = [
  'QUARTIER DES PRISONNIERS', 'LES REMPARTS', 'OSSUAIRE DES BRAISES',
  'PUITS DES NOYÉS', 'LA CHAPELLE ROUGE', 'LES CACHOTS OUBLIÉS',
];
const ROMAN = ['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'];

/* ================================================================
   2. UTILITAIRES
   ================================================================*/
const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
const lerp  = (a, b, t) => a + (b - a) * t;
const rand  = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const sign  = v => v < 0 ? -1 : (v > 0 ? 1 : 0);
const easeOutCubic = t => 1 - Math.pow(1 - t, 3);

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function hash2(x, y) {
  let h = (x * 73856093) ^ (y * 19349663);
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.floor(w));
  c.height = Math.max(1, Math.floor(h));
  return c;
}

/* ================================================================
   3. CANVAS PRINCIPAL & MISE À L'ÉCHELLE ENTIÈRE
   ================================================================*/
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

const wrapEl = document.getElementById('game-wrap');

function fitCanvas() {
  const vw = window.innerWidth, vh = window.innerHeight;
  const hintH = document.getElementById('under-canvas') || document.getElementById('controls-hint');
  const reserved = (hintH && hintH.offsetHeight > 0 && vh > 480) ? hintH.offsetHeight + 18 : 0;
  const availW = vw - 24, availH = vh - reserved - 24;
  const pref = Save.data ? Save.data.settings.displayScale : 'auto';
  const maxFit = Math.floor(Math.min(availW / GW, availH / GH));
  let s;
  if (pref !== 'auto' && maxFit >= 1) {
    s = Math.min(pref, maxFit);
  } else {
    s = Math.min(availW / GW, availH / GH);
    if (s >= 1) s = Math.max(1, Math.floor(s));
  }
  s = Math.max(0.5, s);
  canvas.style.width  = (GW * s) + 'px';
  canvas.style.height = (GH * s) + 'px';
  wrapEl.style.setProperty('--px', s);
}
window.addEventListener('resize', fitCanvas);

/* ================================================================
   4. ÉTAT GLOBAL DU JEU
   ================================================================*/
const G = {
  state: 'TITLE',
  time: 0,
  stage: 1,
  mapSeed: 1,
  boss: null,
  secretWalls: [],
  descendFx: null,
  cellFrac: 0,
  tut: null,
  cells: 0,
  totalCells: 0,
  inHub: false,
  hubEnts: [],
  hitstop: 0,
  slowmo: 0,
  redFlash: 0, whiteFlash: 0,
  fade: { a: 1, target: 0, speed: 2.4, cb: null },
  banner: null,
  toasts: [],
  hubRoom: -1,
  cheatPending: 0,
  hubSecretWeapon: null,
  player: null,
  enemies: [], arrows: [], pickups: [], torches: [], merchants: [],
  nextMerchant: 999,
  door: null,
  enemiesAlive: 0,
  camX: GW / 2, camY: GH / 2,
  titleCam: 0,
  ghosts: [],
  skillEnts: [],
  pedestals: [],
  deadT: 0,
  inputLock: 0,
  run: { kills: 0, cells: 0 },
  lastRun: null,
  muted: false,
  fadeTo(target, speed, cb) {
    this.fade.target = target;
    this.fade.speed = speed || 2.4;
    this.fade.cb = cb || null;
  },
};

let TITLE_TORCHES = [];

/* ================================================================
   5. POLICE PIXEL 3x5 (texte HUD/écrans, générée par le code)
   ================================================================*/
const FONT = {
  'A':'###/#.#/###/#.#/#.#', 'B':'##./#.#/##./#.#/##.', 'C':'###/#../#../#../###',
  'D':'##./#.#/#.#/#.#/##.', 'E':'###/#../##./#../###', 'F':'###/#../##./#../#..',
  'G':'###/#../#.#/#.#/###', 'H':'#.#/#.#/###/#.#/#.#', 'I':'###/.#./.#./.#./###',
  'J':'..#/..#/..#/#.#/###', 'K':'#.#/#.#/##./#.#/#.#', 'L':'#../#../#../#../###',
  'M':'#.#/###/###/#.#/#.#', 'N':'##./#.#/#.#/#.#/#.#', 'O':'###/#.#/#.#/#.#/###',
  'P':'###/#.#/###/#../#..', 'Q':'###/#.#/#.#/###/..#', 'R':'###/#.#/##./#.#/#.#',
  'S':'###/#../###/..#/###', 'T':'###/.#./.#./.#./.#.', 'U':'#.#/#.#/#.#/#.#/###',
  'V':'#.#/#.#/#.#/#.#/.#.', 'W':'#.#/#.#/#.#/###/#.#', 'X':'#.#/#.#/.#./#.#/#.#',
  'Y':'#.#/#.#/###/.#./.#.', 'Z':'###/..#/.#./#../###',

  'É':'..#/###/#../##./###', 'È':'#../###/#../##./###', 'Ê':'.#./###/#../##./###',
  'Ë':'#.#/###/#../##./###', 'À':'#../###/#.#/#.#/###', 'Â':'.#./###/#.#/#.#/###',
  'Ä':'#.#/###/#.#/#.#/###', 'Î':'.#./###/.#./.#./###', 'Ï':'#.#/###/.#./.#./###',
  'Ô':'.#./###/#.#/#.#/###', 'Ö':'#.#/###/#.#/#.#/###', 'Ù':'#../#.#/#.#/#.#/###',
  'Û':'.#./#.#/#.#/#.#/###', 'Ü':'#.#/#.#/#.#/#.#/###', 'Ç':'###/#../#../###/.#.',
  '0':'###/#.#/#.#/#.#/###', '1':'.#./##./.#./.#./###', '2':'###/..#/###/#../###',
  '3':'###/..#/.##/..#/###', '4':'#.#/#.#/###/..#/..#', '5':'###/#../###/..#/###',
  '6':'###/#../###/#.#/###', '7':'###/..#/..#/..#/..#', '8':'###/#.#/###/#.#/###',
  '9':'###/#.#/###/..#/###',
  ' ':'.../.../.../.../...', '.':'.../.../.../.../.#.', ':':'.../.#./.../.#./...',
  '!':'.#./.#./.#./.../.#.', '-':'.../.../###/.../...', '+':'.../.#./###/.#./...',
  '/':'..#/..#/.#./#../#..', '?':'###/..#/.##/.../.#.', "'":'.#./.#./.../.../...',
  ',':'.../.../.../.#./#..',  '%':'#../..#/.#./#../..#',
};

function normalizeText(str) {
  return String(str).toUpperCase()
    .replace(/Œ/g, 'OE').replace(/Æ/g, 'AE')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\u2026/g, '...')
    .replace(/[\u2013\u2014]/g, '-');
}

function textWidth(str, scale) {
  return normalizeText(str).length * 4 * scale - scale;
}

function drawText(g, str, x, y, scale, color, align) {
  str = normalizeText(str);
  const w = textWidth(str, scale);
  if (align === 'center') x -= Math.round(w / 2);
  else if (align === 'right') x -= w;
  g.fillStyle = color;
  let cx = Math.round(x);
  y = Math.round(y);
  for (const ch of str) {
    const glyph = FONT[ch];
    if (glyph) {
      const rows = glyph.split('/');
      for (let r = 0; r < rows.length; r++) {
        const line = rows[r];
        for (let c = 0; c < line.length; c++) {
          if (line[c] === '#') g.fillRect(cx + c * scale, y + r * scale, scale, scale);
        }
      }
    }
    cx += 4 * scale;
  }
}

function drawTitleText(g, str, x, y, scale, color, shadow) {
  drawText(g, str, x + scale, y + scale, scale, '#05030c', 'center');
  drawText(g, str, x + Math.round(scale / 2), y + Math.round(scale / 2), scale, shadow, 'center');
  drawText(g, str, x, y, scale, color, 'center');
}

function drawTextWrap(g, str, x, y, scale, color, maxW) {
  const words = normalizeText(str).split(' ').filter(w => w.length);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? cur + ' ' + w : w;
    if (!cur || textWidth(test, scale) <= maxW) cur = test;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  const lh = 6 * scale + scale;
  lines.forEach((ln, i) => drawText(g, ln, x, y + i * lh, scale, color, 'center'));
  return lines.length;
}

/* ================================================================
   6. ÉCLAIRAGE — CANVAS DE LUMIÈRE (obscurité percée)
   ================================================================*/
const lightC = makeCanvas(GW, GH);
const lightG = lightC.getContext('2d');

const vigC = makeCanvas(GW, GH);
{
  const vg = vigC.getContext('2d');
  const grd = vg.createRadialGradient(GW / 2, GH / 2, GH * 0.38, GW / 2, GH / 2, GH * 0.85);
  grd.addColorStop(0, 'rgba(4,2,12,0)');
  grd.addColorStop(1, 'rgba(4,2,12,0.55)');
  vg.fillStyle = grd;
  vg.fillRect(0, 0, GW, GH);
}

/* ================================================================
   7. PIXELARTFACTORY — génération des sprites par matrices
   ----------------------------------------------------------------
   Chaque sprite est une matrice de chaînes ; 1 caractère = 1 pixel.
   makeSprite() produit un canvas offscreen pré-rendu (rapide au draw).
   tint() produit des silhouettes teintées (rémanences, flashs blancs).
   Les lignes plus courtes sont complétées : aucun risque de débordement.
   ================================================================*/
const PAL = {
  o: '#14101f', d: '#2f2b44', a: '#453f63', l: '#5f5987',
  r: '#a12433', R: '#e8384f', g: '#d9a03d', b: '#6b4a2a',
  s: '#aeb6e8', S: '#eef2ff',
  z: '#5e6b4e', e: '#ff2e63', t: '#cfc9b8', w: '#b04a5a', c: '#33304a',
  h: '#2e2a4e', k: '#52448c', C: '#35e0ff', K: '#bdfaff',
  m: '#1899b8', p: '#9aa8ff',
};

const PixelArtFactory = {
  sprites: {},
  tints:   {},

  makeSprite(rows, pal = PAL) {
    const h = rows.length;
    const w = Math.max(...rows.map(r => r.length));
    const c = makeCanvas(w, h);
    const g = c.getContext('2d');
    for (let y = 0; y < h; y++) {
      const row = rows[y];
      for (let x = 0; x < row.length; x++) {
        const col = pal[row[x]];
        if (col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); }
      }
    }
    return c;
  },

  tint(src, color) {
    const c = makeCanvas(src.width, src.height);
    const g = c.getContext('2d');
    g.drawImage(src, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color;
    g.fillRect(0, 0, c.width, c.height);
    return c;
  },

  tinted(name, color) {
    const key = name + '|' + color;
    if (!this.tints[key]) this.tints[key] = this.tint(this.sprites[name], color);
    return this.tints[key];
  },

  buildAll() {
    const S = this.sprites;

    S.hero_idle = this.makeSprite([
      "....ooo.....",
      "...oRRRo....",
      "..oddddddo..",
      "..odlldddoao",
      "..oddddddoao",
      "..oddddddoao",
      "..oddddddo..",
      "..odggggdo..",
      "...oddddo...",
      "...od..do...",
      "...od..do...",
      "...ob..bo...",
      "..oob..boo..",
    ]);
    S.hero_runA = this.makeSprite([
      "....ooo.....",
      "...oRRRo....",
      "..oddddddo..",
      "..odlldddoao",
      "..oddddddoao",
      "..oddddddoao",
      "..oddddddo..",
      "..odggggdo..",
      "...oddddo...",
      "..odd..ddo..",
      "..od....do..",
      ".ob......bo.",
      ".obb....bbo.",
    ]);
    S.hero_runB = this.makeSprite([
      "....ooo.....",
      "...oRRRo....",
      "..oddddddo..",
      "..odlldddoao",
      "..oddddddoao",
      "..oddddddoao",
      "..oddddddo..",
      "..odggggdo..",
      "...oddddo...",
      "....oddo....",
      "....oddo....",
      "....obbo....",
      "...oobboo...",
    ]);
    S.hero_jump = this.makeSprite([
      "....ooo.....",
      "...oRRRo....",
      "..oddddddo..",
      "..odlldddo.o",
      "..oddddddo.o",
      "..oddddddo..",
      "..oddddddo..",
      "..odggggdo..",
      "...oddddo...",
      "...od..do...",
      "...ob..bo...",
      "..oob..boo..",
      "............",
    ]);
    S.hero_fall = this.makeSprite([
      "....ooo.....",
      "...oRRRo....",
      "..oddddddo.o",
      "..odlldddo.o",
      "..oddddddo..",
      "..oddddddo..",
      "..oddddddo..",
      "..odggggdo..",
      "...oddddo...",
      "..od....do..",
      "..od....do..",
      ".ob......bo.",
      ".obb....bbo.",
    ]);
    S.hero_drink = this.makeSprite([
      "....ooo.....",
      "...oRRRoao..",
      "..oddddddo..",
      "..odlldddo..",
      "..oddddddo..",
      "..oddddddo..",
      "..oddddddo..",
      "..odggggdo..",
      "...oddddo...",
      "...od..do...",
      "...od..do...",
      "...ob..bo...",
      "..oob..boo..",
    ]);

    S.hero_hang = this.makeSprite([
      "....ooo.....",
      "...oRRRo.ao.",
      "..oddddddoao",
      "..odlldddo.o",
      "..oddddddo.o",
      "..oddddddo..",
      "..oddddddo..",
      "..odggggdo..",
      "...oddddo...",
      "...od..do...",
      "...od..do...",
      "...ob..bo...",
      "..oob..boo..",
    ]);
    S.hero_climbA = this.makeSprite([
      ".a..ooo...a.",
      ".ao.oRRRoao.",
      "..oddddddo..",
      "..odlldddo..",
      "..oddddddo..",
      "..oddddddo..",
      "..oddddddo..",
      "..odggggdo..",
      "...oddddo...",
      "..odd..ddo..",
      "..ob....bo..",
      "..ob....bo..",
      "............",
    ]);
    S.hero_climbB = this.makeSprite([
      "....ooo.....",
      "...oRRRo....",
      "..oddddddo..",
      "..odlldddoao",
      "..oddddddoao",
      "..oddddddo.o",
      "..oddddddo..",
      "..odggggdo..",
      "...oddddo...",
      "..odd..ddo..",
      "..od....do..",
      ".ob......bo.",
      ".obb....bbo.",
    ]);

    S.relic_boots = this.makeSprite([
      ".bb..bb...",
      ".bb..bb...",
      ".bb..bb...",
      ".bb..bb...",
      ".bbb.bbb..",
      ".bbbbbbbb.",
      ".b.b..b.b.",
      "..........",
    ]);
    S.relic_amulet = this.makeSprite([
      "...ggg...",
      "..g...g..",
      ".g.....g.",
      ".g.....g.",
      "..g...g..",
      "...ggg...",
      "...CCC...",
      "...CCC...",
    ]);
    S.relic_flask2 = this.makeSprite([
      "..bbb..",
      "..b.b..",
      "..b.b..",
      ".b...b.",
      ".bdddb.",
      ".bdddb.",
      ".bedeb.",
      ".bbbbb.",
    ]);

    S.sword = this.makeSprite([
      ".sS.",
      ".sS.",
      ".sS.",
      ".sS.",
      ".sS.",
      ".sS.",
      ".sS.",
      ".sS.",
      ".sS.",
      ".sS.",
      "ggggg",
      ".bb.",
      ".bb.",
    ]);

    S.z_walkA = this.makeSprite([
      "..............",
      ".........ooo..",
      "........ozzeo.",
      "........oztzo.",
      "........ozzzo.",
      "...oooo.ozzzo.",
      "..ozzzzzozzo..",
      "..ozzzzzoo...",
      ".ozzzzzzzzzo..",
      ".ozzwzzzzzdo..",
      ".ozzzzzzzzdo..",
      "..ozzzzzzdo...",
      "..ozzcczzdo...",
      "...od..do.....",
      "...od..do.....",
      "..ob....bo....",
    ]);
    S.z_walkB = this.makeSprite([
      "..............",
      ".........ooo..",
      "........ozzeo.",
      "........oztzo.",
      "........ozzzo.",
      "...oooo.ozzzo.",
      "..ozzzzzozzo..",
      "..ozzzzzoo...",
      ".ozzzzzzzzzo..",
      ".ozzwzzzzzdo..",
      ".ozzzzzzzzdo..",
      "..ozzzzzzdo...",
      "..ozzcczzdo...",
      "....oddo......",
      "....oddo......",
      "...ob.bo......",
    ]);

    S.z_windup = this.makeSprite([
      "...........oo.",
      "..........ozzo",
      ".........ozzeo",
      ".........oztzo",
      "........ ozzeo".replace(' ', ''),
      "...oooo.ozzzo.",
      "..ozzzzzozzoo.",
      "..ozzzzzoo...",
      ".ozzzzzzzzzo..",
      ".ozzwzzzzzdo..",
      ".ozzzzzzzzdo..",
      "..ozzzzzzdo...",
      "..ozzcczzdo...",
      "...oddddo.....",
      "...od..do.....",
      "..ob....bo....",
    ]);

    S.z_lunge = this.makeSprite([
      "..............",
      "..........ooo.",
      ".........ozzeo",
      ".........oztzo",
      ".........ozzzo",
      "....oooo.ozzzo",
      "..ozzzzzozzzo.",
      ".ozzzzzzzoo...",
      "ozzzzzzzzzzo..",
      "ozzwzzzzzzdo..",
      "ozzzzzzzzzdo..",
      ".ozzzzzzzdo...",
      "..ozzcczdo....",
      "...od..do.....",
      "..od.....do...",
      ".ob.......bo..",
    ]);

    S.a_idleA = this.makeSprite([
      "....oooo....",
      "...ohhhho...",
      "...ohhhho...",
      "...ohccho...",
      "...ohhhho...",
      "..orrrrrro..",
      "..orrkkrro..",
      "..orrrrrro..",
      "..orrkkkko..",
      "..orrrrrro..",
      "...orrrro...",
      "...or..ro...",
      "...ob..bo...",
      "..obb..bbo..",
      "............",
    ]);
    S.a_idleB = this.makeSprite([
      "...oooo.....",
      "..ohhhho....",
      "..ohhhho....",
      "..ohccho....",
      "..ohhhho....",
      "..orrrrrro..",
      "..orrkkrro..",
      "..orrrrrro..",
      "..orrkkkko..",
      "..orrrrrro..",
      "...orrrro...",
      "...or..ro...",
      "...ob..bo...",
      "..obb..bbo..",
      "............",
    ]);

    S.a_charge = this.makeSprite([
      "............",
      "....oooo....",
      "...ohhhho...",
      "...ohccho...",
      "...ohhhho...",
      "..orrrrrro..",
      "..orrkkrro..",
      "..orrkkkko..",
      "..orrrrrro..",
      "...orrrro...",
      "...or..ro...",
      "...ob..bo...",
      "..obb..bbo..",
      "............",
      "............",
    ]);

    S.a_hop = this.makeSprite([
      "....oooo....",
      "...ohhhho...",
      "...ohhhho...",
      "...ohccho...",
      "...ohhhho...",
      "..orrrrrro..",
      "..orrkkrro..",
      "..orrrrrro..",
      "..orrkkkko..",
      "..orrrrrro..",
      "...orrrro...",
      "...orrro....",
      "...obbo.....",
      "............",
      "............",
    ]);

    S.flask = this.makeSprite([
      "..ooo..",
      "..obo..",
      "..ooo..",
      ".oRRRo.",
      "oRRRRRo",
      "oRwRRRo",
      "oRRRRRo",
      "oRRRRRo",
      ".ooooo.",
    ], { ...PAL, w: '#ffd1d9' });

    S.cell = this.makeSprite([
      "..ccc..",
      ".cCCCc.",
      "cCCwCCc",
      "cCCwCCc",
      "cCCCCCc",
      ".cCCCc.",
      "..ccc..",
    ], { ...PAL, c: '#1899b8', C: '#35e0ff', w: '#eaffff' });

    S.arrow = this.makeSprite([
      ".......WW",
      "kkkkkkCWW",
      ".......WW",
    ], { ...PAL, k: '#9aa8ff', C: '#35e0ff', W: '#eaffff' });

    S.arrowP = this.makeSprite([
      ".......WW",
      "ggggggGWW",
      ".......WW",
    ], { ...PAL, g: '#d9a03d', G: '#ffe9a8', W: '#fffbe8' });

    S.swordBig = this.makeSprite([
      "..sSs..",
      "..sSs..",
      ".sSSSs.",
      ".sSSSs.",
      ".sSSSs.",
      ".sSSSs.",
      "sSSSSSs",
      "sSSSSSs",
      "sSSSSSs",
      ".sSSSs.",
      ".ggggg.",
      ".gGgGg.",
      "..bbb..",
      "..bbb..",
      "..bbb..",
    ]);

    S.swordFast = this.makeSprite([
      ".R.",
      "RRR",
      "RRR",
      "RRR",
      "RRR",
      "RRR",
      "RRR",
      "RRR",
      "RRR",
      "rRr",
      "ggg",
      ".b.",
      ".b.",
    ]);

    S.bow = this.makeSprite([
      "..ss.",
      ".s..k",
      ".s..k",
      "s...k",
      "s...k",
      "s...k",
      "s...k",
      "s...k",
      ".s..k",
      ".s..k",
      "..ss.",
    ]);

    S.bowWar = this.makeSprite([
      "..ggg.",
      ".g..gk",
      ".g..gk",
      "g...gk",
      "g...gk",
      "g...gk",
      "g...gk",
      "g...gk",
      ".g..gk",
      ".g..gk",
      "..ggg.",
    ]);

    S.spear = this.makeSprite([
      "..s..",
      ".sSs.",
      ".sSs.",
      ".sSs.",
      "..S..",
      "..b..",
      "..b..",
      "..b..",
      "..b..",
      "..b..",
      "..b..",
      "..b..",
      "..b..",
      "..b..",
      "..b..",
      "ggggg",
      "..b..",
    ]);

    S.bowTriple = this.makeSprite([
      "..kk.",
      ".k..C",
      ".k..C",
      "k...C",
      "k.C.C",
      "k.C.C",
      "k...C",
      "k...C",
      ".k..C",
      ".k..C",
      "..kk.",
    ]);

    S.shield = this.makeSprite([
      "..bbbbb..",
      ".bwbbbbb.",
      "bbbbgbbbb",
      "bbbgggbbb",
      "bbbbgbbbb",
      "bbbbbbbbb",
      "bbbbbbbbb",
      ".bbbbbbb.",
      "..bbbbb..",
      "...bbb...",
    ]);

    S.crossbow = this.makeSprite([
      "...s.....s..",
      "...s.....s..",
      "bbbbbbbbbbbb",
      "bbbbbbbbbbbb",
      "...k.....k..",
      ".....gg.....",
    ]);

    S.grenade = this.makeSprite([
      "..g..",
      ".cc..",
      ".ccc.",
      "ccacc",
      "ccccc",
      "ccccc",
      ".ccc.",
    ]);

    S.turret = this.makeSprite([
      "...cccc...",
      "..cccccc..",
      ".ccCCCCcc.",
      ".cccccccc.",
      "oobbbbbboo",
      "oo......oo",
    ]);

    S.trap = this.makeSprite([
      ".s........s.",
      "s.s......s.s",
      "s..s....s..s",
      "ssssssssssss",
      ".rrrrrrrrrr.",
    ]);

    S.onde = this.makeSprite([
      "..ccc..",
      ".cCCCc.",
      ".cCwCc.",
      "cCCwCCc",
      "cCCwCCc",
      ".cCCCc.",
      ".cCCCc.",
      "..ccc..",
      "...c...",
    ]);

    S.shieldBig = this.makeSprite([
      "..gggggg..",
      ".gssssssg.",
      "gssCggCssg",
      "gssCggCssg",
      "gssssssssg",
      "gssgCCgssg",
      ".gsgCCgsg.",
      ".gssssssg.",
      "..gssssg..",
      "...gssg...",
    ], { ...PAL, g: '#d9a03d', C: '#35e0ff' });

    S.plan = this.makeSprite([
      ".tttttt.",
      "tttttttt",
      "t.rrrr.t",
      "t.rcr..t",
      "t.rrrr.t",
      "t..r...t",
      "tttttttt",
      ".tttttt.",
    ], { ...PAL, t: '#cfc9b8', r: '#35e0ff', c: '#bdfaff' });

    /* ============ BESTIAIRE ÉTENDU ============*/

    S.g_walkA = this.makeSprite([
      "..a......a..",
      "..aa....aa..",
      "..aaaaaaad..",
      ".aaseaaaadd.",
      ".aaaaaaaaaad",
      "..caaaacaa..",
      "..aa.aa.aa..",
      ".aa..aa..aa.",
      ".S...S...S..",
    ]);
    S.g_walkB = this.makeSprite([
      "..a......a..",
      "..aa....aa..",
      "..aaaaaaad..",
      ".aaseaaaadd.",
      ".aaaaaaaaaad",
      "..caaaacaa..",
      "...aa.aa....",
      "..aa...aa...",
      "..S.....S...",
    ]);
    S.g_windup = this.makeSprite([
      "..a......a..",
      "..aa....aa..",
      ".aaaaaaaadd.",
      "aaseaaaaddd.",
      "aaaaaaaaaaaa",
      "S..S...S...S",
    ]);
    S.g_lunge = this.makeSprite([
      "..............",
      "..a........a..",
      ".aaaaaaaaaaaaa",
      "aaseaaaddddddd",
      ".caaaaaaaaaaa.",
      "S..S....S...S.",
    ]);

    S.k_walkA = this.makeSprite([
      "....ssss....s...",
      "...sSss.....s...",
      "...se.......s...",
      "....ss......s...",
      "..aassssa...g...",
      ".aasssssssa.g...",
      ".asakkkksa..g...",
      ".asakCkksa..s...",
      ".aasssssssa.s...",
      ".aasssssssa.s...",
      "..aasssssa..s...",
      "...ss..ss...s...",
      "...ss..ss...s...",
      "..sss..sss..s...",
    ]);
    S.k_walkB = this.makeSprite([
      "....ssss....s...",
      "...sSss.....s...",
      "...se.......s...",
      "....ss......s...",
      "..aassssa...g...",
      ".aasssssssa.g...",
      ".asakkkksa..g...",
      ".asakCkksa..s...",
      ".aasssssssa.s...",
      ".aasssssssa.s...",
      "..aasssssa..s...",
      "....ss.ss...s...",
      "...ss...ss..s...",
      "..ss.....ss.s...",
    ]);
    S.k_windup = this.makeSprite([
      "....ssss....s...",
      "...sSss.....s...",
      "...se.......s...",
      "....ss......g...",
      "..aassssa..ggg..",
      ".aasssssssa.g...",
      ".asakkkksa..s...",
      ".asakCkksa..s...",
      ".aasssssssa.s...",
      ".aasssssssa.s...",
      "..aasssssa..s...",
      "...ss..ss.......",
      "...ss..ss.......",
      "..sss..sss......",
    ]);
    S.k_thrust = this.makeSprite([
      "....ssss.........",
      "...sSss..........",
      "...se............",
      "....ss...........",
      "..aassssa........",
      ".aasssssssa......",
      ".asakkkksasssssss",
      ".asakCkksaggssss.",
      ".aasssssssa......",
      ".aasssssssa......",
      "..aasssssa.......",
      "...ss..ss........",
      "...ss..ss........",
      "..sss..sss.......",
    ]);

    S.v_orb = this.makeSprite([
      "..CCC...",
      ".CKKKC..",
      "CKKeKKC.",
      "CKKSKKC.",
      "CKKKKKC.",
      ".CKKKC..",
      "..CCC...",
    ]);
    S.v_charge = this.makeSprite([
      ".CCCCCC.",
      "CKKKKKKC",
      "CKeSSeKC",
      "CKSSSSKC",
      "CKSSSSKC",
      "CKKKKKKC",
      ".CCCCCC.",
    ]);

    S.e_walkA = this.makeSprite([
      "..o.....o...",
      "..oo...oo...",
      "..oddwddo...",
      "..odwkdoo..o",
      "..oddddddo.o",
      "..odddeddo.o",
      "...oddddo.oo",
      "...odggdo.o.",
      "...od..do.o.",
      "...od..doo..",
      "...od..do...",
      "...oo..oo...",
      "..ob..bbo...",
    ]);
    S.e_walkB = this.makeSprite([
      "............",
      "..o.....o...",
      "..ood..doo..",
      "..odwkdoo..o",
      "..oddddddo.o",
      "..odddeddo.o",
      "...oddddo.oo",
      "...odggdo.o.",
      "...od..do...",
      "..od....do..",
      "..od....do..",
      ".oob....bbo.",
      ".obb....bbo.",
    ]);
    S.e_windup = this.makeSprite([
      "............",
      "..o.....o...",
      "..oo...oo...",
      "..oddwddo...",
      ".oodwkwddo.o",
      ".oddddddoddo",
      "..oddddo.od.",
      "..odggdo....",
      "..od..do....",
      "..od..do....",
      "..oo..oo....",
      ".ob....bo...",
      ".obb..bbo...",
    ]);
    S.u_idle = this.makeSprite([
      "...otos.....",
      "..otdtso....",
      "..oddddo.c..",
      "..odkddo.cc.",
      "..oddddo.c..",
      "..oddddo....",
      "...oddo.....",
      "...oddo.....",
      "...od.do....",
      "...od.do....",
      "...oo.oo....",
      "...ob.bo....",
      "..obb.bbo...",
    ]);
    S.u_aim = this.makeSprite([
      "...otos.....",
      "..otdtso....",
      "..oddddoocc.",
      "..odkddo.cc.",
      "..oddddo.c..",
      "..oddddo....",
      "...oddo.....",
      "...oddo.....",
      "...od.do....",
      "...od.do....",
      "...oo.oo....",
      "...ob.bo....",
      "..obb.bbo...",
    ]);
    S.l_flyA = this.makeSprite([
      "o........o",
      "oo..oo..oo",
      ".oooppoo..",
      "..opkkpo..",
      "..oppppo..",
      "...oppo...",
      "....oo....",
    ]);
    S.l_flyB = this.makeSprite([
      "..........",
      "o..oooo..o",
      ".oooppoo..",
      "..opkkpo..",
      "..oppppo..",
      "...oppo...",
      "....oo....",
    ]);
    S.l_dive = this.makeSprite([
      "....oo....",
      "...oppo...",
      "..opkkpo..",
      ".oooppooo.",
      "o..o..o..o",
    ]);

    S.b_walkA = this.makeSprite([
      ".......dd...........",
      "......dRRd..........",
      "......deed..........",
      "......dddd..........",
      "...dddddddd.........",
      "..ddaaaaaadd........",
      ".ddaaaaaaaadd.......",
      ".daaaaaaaaaadd......",
      "daakCCkaaCCkaadd....",
      "daaaaaaaaaaaaadd....",
      "daaawwwwaaaaaadd....",
      "daaawwwwaaaaaadd....",
      ".daaawwaaaaaadd.....",
      ".daaaaaaaaaddd......",
      "..daaaaaaadd........",
      "..daa..daadd........",
      "..daa..daad.........",
      "..dd....ddd.........",
      ".ddd....ddd.........",
      ".dd......dd.........",
    ]);
    S.b_walkB = this.makeSprite([
      ".......dd...........",
      "......dRRd..........",
      "......deed..........",
      "......dddd..........",
      "...dddddddd.........",
      "..ddaaaaaadd........",
      ".ddaaaaaaaadd.......",
      ".daaaaaaaaaadd......",
      "daakCCkaaCCkaadd....",
      "daaaaaaaaaaaaadd....",
      "daaawwwwaaaaaadd....",
      "daaawwwwaaaaaadd....",
      ".daaawwaaaaaadd.....",
      ".daaaaaaaaaddd......",
      "..daaaaaaadd........",
      "...daa..daad........",
      "...da...daad........",
      "...dd....dd.........",
      "..ddd....ddd........",
      "..dd......dd........",
    ]);

    S.b_windup = this.makeSprite([
      ".......dd.......bb.",
      "......dRRd.....bbbb",
      "......deed.....bbwb",
      "......dddd......bb.",
      "...dddddddd..CCbb..",
      "..ddaaaaaadd.CC....",
      ".ddaaaaaaaaddC.....",
      ".daaaaaaaaaadd.....",
      "daakCCkaaCCkaad....",
      "daaaaaaaaaaaad.....",
      "daaawwwwaaaaad.....",
      "daaawwwwaaaaad.....",
      ".daaawwaaaaaad.....",
      ".daaaaaaaaadd......",
      "..daaaaaaad........",
      "..daa..daad........",
      "..daa..daad........",
      "..dd....ddd........",
      ".ddd....ddd........",
      ".dd......dd........",
    ]);

    S.b_leap = this.makeSprite([
      "....................",
      ".......dd...........",
      "......dRRd..........",
      "......deed..........",
      "...dddddddd.........",
      "..ddaaaaaadd........",
      ".ddaaaaaaaadd.......",
      "ddaakCCkaaCCadd.....",
      "daaawwwwaaaaaad.....",
      "daaawwwwaaaaaad.....",
      ".daaaaaaaaaadd......",
      "..daaaaaaaddd.......",
      "..ddaa..daad........",
      "..ddaa..daad........",
      ".ddda....ddd........",
      ".dddd....dd.........",
    ]);

    S.b_slam = this.makeSprite([
      "....................",
      ".......dd...........",
      "......dRRd..........",
      "......deed..........",
      "......dddd..........",
      "..CCddddddddCC......",
      ".CCddaaaaaaddCC.....",
      "CddaaaaaaaaaaddC....",
      "daakCCkaaCCkaadd....",
      "daaawwwwaaaaaadd....",
      "daaawwwwaaaaaadd....",
      "daaaaaaaaaaaaadd....",
      ".daaaaaaaaaaadd.....",
      "..ddddddddddd.......",
      "..ddaa..ddaa........",
      "..ddaa..ddaa........",
      ".ddda....ddda.......",
      ".dddd....dddd.......",
    ]);
  },
};

const SPR = PixelArtFactory.sprites;

function drawFlame(g, x, y, s, t, seed = 0) {
  x = Math.round(x); y = Math.round(y);
  const layers = [
    { col: COL.fire5, w: 6.5, h: 11 },
    { col: COL.fire4, w: 5.0, h: 8.5 },
    { col: COL.fire3, w: 3.4, h: 6.0 },
    { col: COL.fire2, w: 2.0, h: 3.8 },
    { col: COL.fire1, w: 1.0, h: 1.8 },
  ];
  for (let i = 0; i < layers.length; i++) {
    const L = layers[i];
    const fl = Math.sin(t * 13 + seed + i * 2.1) * 1.4 + Math.sin(t * 29 + seed * 3 + i) * 0.8;
    const ww = Math.max(1, (L.w + fl * 0.4) * s);
    const hh = Math.max(2, (L.h + fl) * s);
    const steps = Math.max(2, Math.round(hh / 2));
    g.fillStyle = L.col;
    for (let r = 0; r < steps; r++) {
      const p = r / steps;
      const wRow = Math.max(1, Math.round(ww * (1 - p * 0.85)));
      const wob = Math.round(Math.sin(t * 11 + seed + r * 1.7 + i) * (1.2 + p * 1.5) * s);
      g.fillRect(x - (wRow >> 1) + wob, y - Math.round(hh * (1 - p)) - 2, wRow, 2);
    }
  }
}

function drawFlameGlow(g, x, y, r, a = 0.22) {
  const grd = g.createRadialGradient(x, y, 1, x, y, r);
  grd.addColorStop(0, `rgba(255,170,80,${a})`);
  grd.addColorStop(0.5, `rgba(255,90,40,${a * 0.45})`);
  grd.addColorStop(1, 'rgba(255,60,30,0)');
  g.fillStyle = grd;
  g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
}

function drawGlow(g, x, y, r, rgb, a) {
  const grd = g.createRadialGradient(x, y, 1, x, y, r);
  grd.addColorStop(0, `rgba(${rgb},${a})`);
  grd.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grd;
  g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
}

/* ================================================================
   8. AUDIO — synthèse procédurale (WebAudio, aucun fichier son)
   ================================================================*/
const AudioSys = {
  ctx: null, master: null, noiseBuf: null, started: false,

  init() {
    if (this.started) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.sfx = this.ctx.createGain();
      this.sfx.connect(this.master);
      this.music = this.ctx.createGain();
      this.music.connect(this.master);

      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.started = true;
      this.applyVolumes();
      this.startAmbient();
    } catch (e) {  }
  },

  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); },

  tone(f0, f1, dur, type = 'square', vol = 0.4, delay = 0) {
    if (!this.started || G.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, f0), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g); g.connect(this.sfx);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  },

  noise(dur, freq = 1000, vol = 0.3, type = 'highpass', delay = 0, q = 1) {
    if (!this.started || G.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(this.sfx);
    src.start(t0, Math.random()); src.stop(t0 + dur + 0.02);
  },

  play(name) {
    if (!this.started || G.muted) return;
    switch (name) {
      case 'jump':    this.tone(230, 540, 0.11, 'square', 0.22); break;
      case 'djump':   this.tone(300, 660, 0.12, 'square', 0.2);
                      this.tone(150, 330, 0.1, 'sine', 0.15); break;
      case 'land':    this.noise(0.07, 300, 0.22, 'lowpass'); break;
      case 'dash':    this.noise(0.16, 1400, 0.22, 'bandpass', 0, 2);
                      this.tone(190, 55, 0.16, 'sawtooth', 0.16); break;
      case 'slash1':  this.noise(0.06, 2400, 0.3); this.tone(720, 160, 0.07, 'square', 0.14); break;
      case 'slash2':  this.noise(0.06, 2000, 0.3); this.tone(560, 120, 0.08, 'square', 0.14); break;
      case 'slash3':  this.noise(0.1, 1700, 0.36);
                      this.tone(520, 90, 0.13, 'square', 0.2);
                      this.tone(260, 60, 0.13, 'sawtooth', 0.14, 0.02); break;
      case 'hit':     this.tone(210, 40, 0.08, 'square', 0.4); this.noise(0.05, 900, 0.28, 'lowpass'); break;
      case 'hitHeavy':this.tone(160, 28, 0.14, 'square', 0.5); this.noise(0.09, 700, 0.4, 'lowpass'); break;
      case 'hurt':    this.tone(330, 60, 0.24, 'sawtooth', 0.34); this.noise(0.12, 500, 0.3, 'lowpass'); break;
      case 'die':     this.tone(420, 35, 0.75, 'sawtooth', 0.4);
                      this.noise(0.5, 350, 0.3, 'lowpass', 0.05); break;
      case 'pickup':  { const r = rand(-90, 120); this.tone(860 + r, 1350 + r, 0.07, 'sine', 0.16); } break;
      case 'flask':   this.tone(500, 640, 0.05, 'sine', 0.2);
                      this.tone(640, 820, 0.05, 'sine', 0.2, 0.07);
                      this.tone(820, 1080, 0.07, 'sine', 0.2, 0.14); break;
      case 'heal':    this.tone(520, 900, 0.25, 'sine', 0.2); break;
      case 'door':    this.tone(196, 196, 0.4, 'square', 0.14);
                      this.tone(294, 294, 0.4, 'square', 0.12, 0.05);
                      this.tone(392, 392, 0.5, 'sine', 0.12, 0.1); break;
      case 'stage':   [262, 330, 392, 523].forEach((f, i) => this.tone(f, f, 0.12, 'square', 0.14, i * 0.09)); break;
      case 'powerup': this.tone(520, 1040, 0.3, 'sine', 0.22); this.tone(660, 1320, 0.3, 'sine', 0.16, 0.08); break;
      case 'groan':   this.tone(95, 55, 0.35, 'sawtooth', 0.14); break;
      case 'charge':  this.tone(180, 640, 0.55, 'sine', 0.1); break;
      case 'arrow':   this.noise(0.05, 3200, 0.14); this.tone(1500, 700, 0.08, 'sine', 0.1); break;
      case 'spark':   this.noise(0.04, 4000, 0.18); break;
      case 'bolt':    this.noise(0.05, 3000, 0.2); this.tone(1300, 500, 0.09, 'sine', 0.14); break;
      case 'block':   this.tone(920, 690, 0.08, 'square', 0.22); this.noise(0.06, 1900, 0.28); break;
      case 'boom':    this.noise(0.55, 260, 0.6, 'lowpass'); this.tone(150, 26, 0.5, 'sawtooth', 0.4);
                      this.tone(85, 22, 0.65, 'sine', 0.5, 0.04); break;
      case 'throw':   this.tone(330, 620, 0.13, 'sine', 0.15); break;
      case 'deploy':  this.tone(190, 90, 0.22, 'square', 0.2); this.noise(0.16, 700, 0.2, 'lowpass', 0.05); break;
      case 'trapSnap':this.noise(0.08, 2600, 0.4); this.tone(720, 120, 0.11, 'square', 0.28); break;
      case 'wave':    this.tone(90, 380, 0.32, 'sawtooth', 0.24); this.noise(0.3, 800, 0.2, 'bandpass', 0, 1); break;
      case 'buy':     [523, 659, 784].forEach((f, i) => this.tone(f, f, 0.1, 'square', 0.16, i * 0.08)); break;
      case 'deny':    this.tone(170, 110, 0.16, 'square', 0.24); break;
      case 'crumble': this.noise(0.4, 420, 0.5, 'lowpass');
                      this.tone(120, 40, 0.3, 'sawtooth', 0.3);
                      this.tone(70, 30, 0.4, 'sine', 0.35, 0.03); break;
      case 'roar':    this.tone(70, 42, 0.55, 'sawtooth', 0.34); this.noise(0.3, 220, 0.25, 'lowpass'); break;
      case 'screech': this.tone(920, 1350, 0.11, 'square', 0.2); this.tone(1350, 900, 0.1, 'square', 0.12, 0.09); break;
      case 'whoosh':  this.noise(0.18, 900, 0.2, 'bandpass', 0, 2); break;
      case 'select':  this.tone(620, 860, 0.05, 'square', 0.1); break;
      case 'uiConfirm': this.tone(520, 1040, 0.12, 'square', 0.14); break;
      case 'grab':    this.noise(0.06, 500, 0.25, 'lowpass');
                      this.tone(150, 90, 0.06, 'triangle', 0.18); break;
      case 'climb':   this.noise(0.12, 800, 0.16, 'bandpass', 0, 2);
                      this.tone(200, 320, 0.1, 'triangle', 0.12); break;
      case 'kill':    this.noise(0.14, 700, 0.28, 'lowpass');
                      this.tone(200, 55, 0.16, 'sawtooth', 0.2); break;
      case 'clank':   this.tone(1350, 900, 0.07, 'square', 0.16);
                      this.tone(2400, 1700, 0.05, 'square', 0.1, 0.025);
                      this.noise(0.05, 2600, 0.14, 'bandpass', 0, 1); break;
      case 'guardBreak': this.noise(0.2, 1900, 0.24, 'bandpass', 0, 2);
                      this.tone(880, 240, 0.2, 'sawtooth', 0.16); break;
      case 'secret':  this.tone(523, 523, 0.09, 'triangle', 0.15);
                      this.tone(784, 784, 0.09, 'triangle', 0.15, 0.09);
                      this.tone(1046, 1046, 0.14, 'triangle', 0.16, 0.18); break;
    }
  },

  startAmbient() {
    const c = this.ctx;
    const amb = c.createGain(); amb.gain.value = 0.0; amb.connect(this.music);
    amb.gain.linearRampToValueAtTime(0.12, c.currentTime + 3);

    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 210; lp.Q.value = 0.6;
    lp.connect(amb);
    [52, 52.6].forEach(f => {
      const o = c.createOscillator();
      o.type = 'sawtooth'; o.frequency.value = f;
      o.connect(lp); o.start();
    });

    const lfo = c.createOscillator(); lfo.frequency.value = 0.06;
    const lfoG = c.createGain(); lfoG.gain.value = 90;
    lfo.connect(lfoG); lfoG.connect(lp.frequency); lfo.start();

    const wind = c.createBufferSource(); wind.buffer = this.noiseBuf; wind.loop = true;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.4;
    const wg = c.createGain(); wg.gain.value = 0.05;
    wind.connect(bp); bp.connect(wg); wg.connect(this.music); wind.start();
    const wlfo = c.createOscillator(); wlfo.frequency.value = 0.11;
    const wlfoG = c.createGain(); wlfoG.gain.value = 0.03;
    wlfo.connect(wlfoG); wlfoG.connect(wg.gain); wlfo.start();
  },

  applyVolumes() {
    const s = Save.data.settings;
    G.muted = !!s.muted;
    const vol = x => Math.pow(clamp(x, 0, 100) / 100, 1.35);
    if (this.started) {
      const t = this.ctx.currentTime;
      this.master.gain.setTargetAtTime(G.muted ? 0 : vol(s.master) * 0.9, t, 0.04);
      this.sfx.gain.setTargetAtTime(vol(s.sfx), t, 0.04);
      this.music.gain.setTargetAtTime(vol(s.music) * 1.6, t, 0.08);
    }
  },

  toggleMute() {
    Save.data.settings.muted = !Save.data.settings.muted;
    Save.save();
    this.applyVolumes();
  },
};

/* ================================================================
   9. INPUTHANDLER — clavier AZERTY + QWERTY + souris
   ----------------------------------------------------------------
   Astuce : e.code désigne la TOUCHE PHYSIQUE (indépendante de la
   disposition). KeyA/KeyD/KeyW/KeyS = A/D/W/S en QWERTY et
   Q/D/Z/S en AZERTY → double mapping transparent et automatique.
   La MAP est reconstruite depuis Bindings (touches personnalisables
   dans les OPTIONS, persistées en localStorage).
   ================================================================*/
const InputHandler = {
  keys: new Set(),
  mouseBtns: new Set(),
  actions: {},
  prev: {},
  pressQueue: new Set(),
  clickEdge: false,
  confirmed: false,

  mouseX: -999, mouseY: -999,
  hasMouse: false,

  MAP: {},

  isMouseCode(c) { return typeof c === 'string' && c.startsWith('Mouse'); },

  rebuildMap() {
    const M = {
      confirm: ['Enter', 'Space'],
      mute:    ['KeyM'],
    };
    for (const a of Bindings.ACTIONS) M[a] = Bindings.codes(a);
    this.MAP = M;
  },

  init() {
    this.rebuildMap();

    window.addEventListener('keydown', e => {
      for (const name in this.MAP) {
        if (this.MAP[name].includes(e.code)) { e.preventDefault(); break; }
      }
      if (!e.repeat) {
        this.keys.add(e.code);

        for (const name in this.MAP) {
          if (this.MAP[name].includes(e.code)) this.pressQueue.add(name);
        }
        if (G.state === 'TITLE') {
          const cm = /^(?:Numpad|Digit)([1-9])$/.exec(e.code);
          if (cm) {
            G.cheatPending = +cm[1];
            const cid = CHEAT_WEAPONS[G.cheatPending - 1];
            G.toasts.push({ text: cid ? 'MODE TEST : ' + ARSENAL[cid].name : 'MODE TEST : ARME ALÉATOIRE (9)', t0: G.time, dur: 2.8 });
          }
        }
        if (this.MAP.confirm.includes(e.code)) this.confirmed = true;
      }
      AudioSys.init(); AudioSys.resume();
    });
    window.addEventListener('keyup', e => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.mouseBtns.clear(); });

    window.addEventListener('mousedown', e => {
      if (Bindings.capturing) return;
      if (e.button >= 3 || e.target === canvas) e.preventDefault();
      const code = 'Mouse' + e.button;
      this.mouseBtns.add(code);
      if (e.button === 0) { this.confirmed = true; this.clickEdge = true; }
      for (const name in this.MAP) {
        if (this.MAP[name].includes(code)) this.pressQueue.add(name);
      }
      AudioSys.init(); AudioSys.resume();
    });
    window.addEventListener('mouseup', e => this.mouseBtns.delete('Mouse' + e.button));
    window.addEventListener('contextmenu', e => e.preventDefault());

    window.addEventListener('mousemove', e => {
      const r = canvas.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        this.mouseX = (e.clientX - r.left) * (GW / r.width);
        this.mouseY = (e.clientY - r.top) * (GH / r.height);
        this.hasMouse = true;
      }
    });
  },

  poll() {
    for (const name in this.MAP) {
      this.actions[name] = this.MAP[name].some(c =>
        this.isMouseCode(c) ? this.mouseBtns.has(c) : this.keys.has(c));
    }
  },

  mouseWX() { return this.mouseX + Camera.left(); },
  mouseWY() { return this.mouseY + Camera.top(); },

  down(name)  { return !!this.actions[name]; },
  just(name)  { return (!!this.actions[name] && !this.prev[name]) || this.pressQueue.has(name); },
  justClick() { return this.clickEdge; },

  consumeConfirm() {
    const c = this.confirmed; this.confirmed = false; return c;
  },
  consumeMouseConfirm() {
    const c = this.justClick(); return c;
  },

  clearQueues() {
    this.pressQueue.clear();
    this.confirmed = false;
    this.clickEdge = false;
    for (const k in this.actions) this.prev[k] = this.actions[k];
  },

  postUpdate() {
    for (const name in this.actions) this.prev[name] = this.actions[name];
    this.confirmed = false;
    this.clickEdge = false;
    this.pressQueue.clear();
  },
};

/* ================================================================
   9bis. BINDINGS — touches personnalisables (persistées)
   ----------------------------------------------------------------
   Chaque action possède un ou plusieurs codes physiques (e.code) et
   un libellé lisible. Réassignables depuis les OPTIONS.
   ================================================================*/
const Bindings = {
  ACTIONS: ['left', 'right', 'up', 'down', 'jump', 'dash', 'attack',
            'secondary', 'skill1', 'skill2', 'heal', 'interact', 'pause'],

  ACTION_NAMES: {
    left: 'ALLER À GAUCHE', right: 'ALLER À DROITE', down: 'DESCENDRE',
    up: 'DIRECTION HAUTE (ATTAQUES)', jump: 'SAUT', dash: 'DASH',
    attack: 'ATTAQUE MÊLÉE',
    secondary: 'ARME À DISTANCE', skill1: 'SORT ACTIF 1',
    skill2: 'SORT ACTIF 2', heal: 'GOURDE', interact: 'INTERAGIR (PIÉDESTAUX, STATUES)',
    pause: 'PAUSE',
  },

  DEFAULT_BINDS: {
    left:     { codes: ['KeyA', 'ArrowLeft'],  label: 'Q / ←' },
    right:    { codes: ['KeyD', 'ArrowRight'], label: 'D / →' },
    up:       { codes: ['KeyW', 'ArrowUp'],    label: 'Z / ↑' },
    down:     { codes: ['KeyS', 'ArrowDown'],  label: 'S / ↓' },
    jump:     { codes: ['Space'],              label: 'ESPACE' },
    dash:     { codes: ['ShiftLeft', 'ShiftRight'], label: 'MAJ' },
    attack:   { codes: ['Mouse0'],             label: 'CLIC G' },
    secondary:{ codes: ['Mouse2'],             label: 'CLIC D' },
    skill1:   { codes: ['KeyQ'],               label: 'A' },
    skill2:   { codes: ['KeyE'],               label: 'E' },
    heal:     { codes: ['KeyR'],               label: 'R' },
    interact: { codes: ['KeyF'],               label: 'F' },
    pause:    { codes: ['KeyP', 'Escape'],     label: 'P' },
  },

  capturing: null,

  get binds() { return Save.data.settings.binds; },

  codes(action) { return (this.binds[action] || this.DEFAULT_BINDS[action]).codes.slice(); },
  label(action) { return (this.binds[action] || this.DEFAULT_BINDS[action]).label; },

  keyLabel(code, key) {
    const M = { ' ': 'ESPACE', Shift: 'MAJ', Control: 'CTRL', Alt: 'ALT', Enter: 'ENTRÉE',
                Escape: 'ÉCHAP', Tab: 'TAB', Backspace: 'RET.ARR', ArrowUp: '↑',
                ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
    const MOUSE = { Mouse0: 'CLIC G', Mouse1: 'CLIC M', Mouse2: 'CLIC D',
                    Mouse3: 'SOURIS 4', Mouse4: 'SOURIS 5', Mouse5: 'SOURIS 6' };
    if (code.startsWith('Mouse')) return MOUSE[code] || 'SOURIS';
    if (key && key.length === 1) return key === ' ' ? 'ESPACE' : key.toUpperCase();
    if (key && M[key]) return M[key];
    if (code === 'Space') return 'ESPACE';
    if (code === 'Enter') return 'ENTRÉE';
    if (code === 'Escape') return 'ÉCHAP';
    if (code === 'Tab') return 'TAB';
    if (code.startsWith('Key')) return code.slice(3);
    if (code.startsWith('Digit')) return code.slice(5);
    if (code.startsWith('Numpad')) return 'NUM ' + code.slice(6);
    if (code.startsWith('Arrow')) return M[code] || code;
    if (code.startsWith('Shift')) return 'MAJ';
    if (code.startsWith('Control')) return 'CTRL';
    if (code.startsWith('Alt')) return 'ALT';
    return code.toUpperCase();
  },

  install() {
    window.addEventListener('keydown', e => {
      if (!this.capturing) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.code === 'Escape') { this.cancelCapture(); return; }
      this.assign(e.code, e.key);
    }, true);
    window.addEventListener('mousedown', e => {
      if (!this.capturing) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      this.assign('Mouse' + e.button);
    }, true);
  },

  startCapture(action, chip) {
    this.cancelCapture();
    this.capturing = { action, chip };
    chip.classList.add('listening');
    chip.textContent = '· · ·';
  },

  cancelCapture() {
    if (!this.capturing) return;
    const { action, chip } = this.capturing;
    this.capturing = null;
    chip.classList.remove('listening');
    chip.textContent = this.label(action);
  },

  assign(code, key) {
    const action = this.capturing.action;
    const chip = this.capturing.chip;

    for (const a of this.ACTIONS) {
      if (a !== action && this.codes(a).includes(code)) {
        this.capturing = null;
        chip.classList.remove('listening');
        chip.classList.add('deny');
        chip.textContent = 'OCCUPÉE';
        AudioSys.play('deny');
        setTimeout(() => {
          chip.classList.remove('deny');
          chip.textContent = this.label(action);
        }, 900);
        return;
      }
    }
    this.binds[action] = { codes: [code], label: this.keyLabel(code, key) };
    this.capturing = null;
    Save.save();
    InputHandler.rebuildMap();
    chip.classList.remove('listening');
    chip.textContent = this.label(action);
    this.refreshHint();
    HUD.refreshEquip();
    AudioSys.play('uiConfirm');
  },

  refreshHint() {
    const host = document.getElementById('controls-hint');
    if (!host) return;
    const kb = t => { const k = document.createElement('kbd'); k.textContent = t; return k; };
    const parts = a => this.label(a).split(' / ');
    const add = (keys, txt) => {
      const s = document.createElement('span');
      keys.forEach(k => s.appendChild(kb(k)));
      s.appendChild(document.createTextNode(' ' + txt));
      host.appendChild(s);
    };
    host.innerHTML = '';
    add([...parts('left'), ...parts('right')], 'BOUGER');
    add([...parts('up'), ...parts('down')], 'ATTAQUE ↑/↓');
    add(parts('jump'), 'SAUT ×2');
    add([...parts('down'), ...parts('jump')], 'DESCENDRE');
    add(parts('dash'), 'DASH');
    add(parts('attack'), 'ATTAQUE');
    add(parts('secondary'), 'ATTAQUE D');
    add([...parts('skill1'), ...parts('skill2')], 'SORTS');
    add(parts('heal'), 'GOURDE');
    add(parts('pause'), 'PAUSE');
    add(['M'], 'SON');
  },
};

/* ================================================================
   9ter. SAVE — réglages & progression persistés (localStorage)
   ----------------------------------------------------------------
   settings  : volumes, muet, touches
   progress  : banque de cellules, sorts découverts (plans)
               et sorts achetés, statistiques. Les sorts actifs ne
               sont JAMAIS débloqués au départ : les plans se
               trouvent en run, l'achat se fait à la boutique de
               l'écran titre, la sélection se fait dans le HUB.
   ================================================================*/
const Save = {
  KEY: 'beheaded_save_v2',
  data: null,

  defaults() {
    return {
      settings: {
        master: 80, music: 65, sfx: 85, muted: false,
        displayScale: 'auto',
        binds: JSON.parse(JSON.stringify(Bindings.DEFAULT_BINDS)),
      },
      progress: {
        v4: true,
        cells: 0,
        skillsFound: [],
        skillsOwned: [],
        skillLv: {},
        relics: [],
        ach: [],
        oaths: [],
        tut: 0,
        stats: { runs: 0, bestStage: 0, kills: 0, cells: 0, fissures: 0, secrets: 0, bestScore: 0 },
      },
    };
  },

  load() {
    let d = null;
    try {
      const raw = localStorage.getItem(this.KEY);
      if (raw) d = JSON.parse(raw);
    } catch (e) { d = null; }
    const def = this.defaults();
    if (!d || typeof d !== 'object') { this.data = def; return; }

    const wasV3 = !!(d.settings && d.settings.bindsV3);
    d.settings = Object.assign({}, def.settings, d.settings || {});
    d.settings.binds = Object.assign(JSON.parse(JSON.stringify(Bindings.DEFAULT_BINDS)), d.settings.binds || {});

    if (!wasV3) {
      d.settings.binds = JSON.parse(JSON.stringify(Bindings.DEFAULT_BINDS));
      d.settings.bindsV3 = true;
    }

    const old = d.progress && typeof d.progress === 'object' ? d.progress : {};
    if (!old.v4) {
      const SKILLS = ['grenade', 'egide', 'tourelle', 'piege', 'onde'];
      const owned = (Array.isArray(old.unlocked) ? old.unlocked : []).filter(id => SKILLS.includes(id));
      d.progress = {
        v4: true,
        cells: 0,
        skillsFound: owned.slice(),
        skillsOwned: owned.slice(),
        stats: old.stats || { runs: 0, bestStage: 0, kills: 0, cells: 0 },
      };
    }
    d.progress = Object.assign({}, def.progress, d.progress || {});
    d.progress.stats = Object.assign({}, def.progress.stats, d.progress.stats || {});
    if (!Array.isArray(d.progress.skillsFound)) d.progress.skillsFound = [];
    if (!Array.isArray(d.progress.skillsOwned)) d.progress.skillsOwned = [];
    if (!Array.isArray(d.progress.relics)) d.progress.relics = [];
    if (typeof d.progress.tut !== 'number') d.progress.tut = 0;

    if (!d.progress.tut && (d.progress.stats.runs > 0 || d.progress.cells > 0)) d.progress.tut = 1;
    if (typeof d.progress.cells !== 'number') d.progress.cells = 0;

    for (const id of d.progress.skillsOwned) {
      if (!d.progress.skillsFound.includes(id)) d.progress.skillsFound.push(id);
    }
    if (!d.progress.skillLv || typeof d.progress.skillLv !== 'object') d.progress.skillLv = {};
    for (const id of SKILL_IDS) {
      const lv = d.progress.skillLv[id];
      if (typeof lv !== 'number' || lv < 1 || lv > 3) d.progress.skillLv[id] = 1;
    }
    if (!Array.isArray(d.progress.ach)) d.progress.ach = [];
    d.progress.oaths = [];
    if (typeof d.progress.stats.fissures !== 'number') d.progress.stats.fissures = 0;
    if (typeof d.progress.stats.secrets !== 'number') d.progress.stats.secrets = 0;
    this.data = d;
  },

  save() {
    try { localStorage.setItem(this.KEY, JSON.stringify(this.data)); } catch (e) {}
  },

  resetProgress() {
    this.data.progress = this.defaults().progress;
    this.save();
  },
};

/* ================================================================
   9quat. ARSENAL attaques librement assignables + sorts achetés
   ----------------------------------------------------------------
   IDENTITÉ PROPRE (rupture assumée avec Dead Cells) :
   - 3 ATTAQUES DE BASE choisies au HUB avant chaque run :
     MÊLÉE (épées), ARC, BOUCLIER. Chaque attaque se lie au clic
     GAUCHE ou au clic DROIT, à convenance du joueur.
   - Le BOUCLIER est une attaque à part entière : coup de bouclier
     (bash) au clic, garde frontale au maintien.
   - En run : piédestaux rares de versions AMÉLIORÉES de l'arme du
     rôle équipé (jamais de sort au sol).
   - Les SORTS ACTIFS (A/E) se sélectionnent au HUB parmi ceux
     ACHETÉS à la boutique (plans trouvés en run → achat → choix).
   - Le dash n'est PAS un sort : pur gameplay de base (MAJ).
   ================================================================*/
/* ================================================================
   RELIQUES — objets permanents vendus directement à la boutique
   (pas de plan à trouver). Effets appliqués pendant les runs.
   ================================================================*/
const RELICS = [
  { id: 'boots',  name: 'BOTTES DE PLOMB',     cost: 45, sprite: 'relic_boots',
    desc: 'Les piques ne font plus que la moitié des dégâts.' },
  { id: 'amulet', name: 'AMULETTE À CELLULES', cost: 60, sprite: 'relic_amulet',
    desc: '+20 % de cellules ramassées pendant les runs.' },
  { id: 'flask3', name: 'FIOLE RENFORCÉE',     cost: 80, sprite: 'relic_flask2',
    desc: 'Chaque run commence avec une troisième gourde.' },
];

function hasRelic(id) {
  return !!(Save.data && Save.data.progress.relics && Save.data.progress.relics.includes(id));
}

/* ================================================================
   EXTENSIONS LOT 4 — niveaux de sorts, serments, biomes, succès
   ================================================================*/
function skillLv(id) {
  const p = Save.data.progress;
  return (p.skillLv && p.skillLv[id]) || 1;
}

const SKILL_UP_DESC = {
  grenade: ['NIV. II : RECHARGE 5 S \u00b7 RAYON +20 %', 'NIV. III : FLAQUE DE FEU (2 S)'],
  egide:   ['NIV. II : DURÉE 1,9 S', 'NIV. III : RENVOIE LES FLÈCHES'],
  piege:   ['NIV. II : 40 DGTS \u00b7 ATTACHE 2,4 S', 'NIV. III : RECHARGE 4,5 S'],
  onde:    ['NIV. II : 34 DGTS \u00b7 REPOUSSE', 'NIV. III : RECHARGE 6,5 S \u00b7 DOUBLE ONDE'],
  tourelle:['NIV. II : CADENCE +35 % \u00b7 VIE 11 S', 'NIV. III : RAFALES DE 2 \u00b7 VIE 13 S'],
};

const OATHS = [
  { id: 'fer',   short: 'FER',   name: 'SERMENT DE FER',   bonus: 0.4,
    desc: 'ENNEMIS +30 % DE VIE' },
  { id: 'faim',  short: 'FAIM',  name: 'SERMENT DE FAIM',  bonus: 0.5,
    desc: 'UNE GOURDE DE MOINS' },
  { id: 'abime', short: 'ABÎME', name: 'SERMENT DE L\u2019ABÎME', bonus: 0.6,
    desc: 'DEGÂTS DES PIQUES DOUBLÉS' },
];

function oathOn(id) { return Save.data.progress.oaths.includes(id); }

function oathMult() {
  let m = 1;
  for (const o of OATHS) if (oathOn(o.id)) m += o.bonus;
  return m;
}

const BIOMES = [
  { tint: null,
    s0: '#2b2342', s1: '#2e2648', s2: '#27203e', sD: '#1e1833', sL: '#4d4170',
    hi: '#5f5488', lft: '#3f3562', rt: '#201a35', bt: '#191430', moss: '#3f5468',
    d1: '#241d3a', d2: '#382f58' },
  { tint: 'rgba(96,44,20,0.14)',
    s0: '#382a28', s1: '#40302b', s2: '#312424', sD: '#241714', sL: '#6b4a3a',
    hi: '#8a5f42', lft: '#5c3a2c', rt: '#2a1a14', bt: '#1f130f', moss: '#6b5f3f',
    d1: '#2e1f18', d2: '#463227' },
  { tint: 'rgba(24,84,58,0.13)',
    s0: '#22302e', s1: '#283934', s2: '#1e2b29', sD: '#141f1d', sL: '#3f6252',
    hi: '#5f8a6a', lft: '#2f5044', rt: '#152420', bt: '#0f1a17', moss: '#4f7050',
    d1: '#1a2925', d2: '#31463c' },
  { tint: 'rgba(110,20,50,0.13)',
    s0: '#332230', s1: '#3a2737', s2: '#2b1d2b', sD: '#1f121c', sL: '#7a3f5c',
    hi: '#a04f6e', lft: '#5c2c44', rt: '#2a1420', bt: '#1e0e18', moss: '#6b3f54',
    d1: '#271823', d2: '#3f2a38' },
];

/* ---- Palettes des ACTES II et III (univers visuels dédiés) ---- */
const BIOMES_2 = [
  { tint: 'rgba(70,130,190,0.14)',
    s0: '#22304a', s1: '#283a56', s2: '#1c2a42', sD: '#121c30', sL: '#3f5c8a',
    hi: '#5f8ac0', lft: '#2f4468', rt: '#141f38', bt: '#0e1626', moss: '#3f688f',
    d1: '#1a2942', d2: '#31466b' },
  { tint: 'rgba(120,170,220,0.12)',
    s0: '#1f3244', s1: '#263c50', s2: '#1a2838', sD: '#101c28', sL: '#406080',
    hi: '#6090b8', lft: '#2e4860', rt: '#121e2c', bt: '#0c141e', moss: '#4f7890',
    d1: '#182634', d2: '#2c4058' },
  { tint: 'rgba(90,150,210,0.15)',
    s0: '#242c4e', s1: '#2b355c', s2: '#1d2442', sD: '#131830', sL: '#4a5890',
    hi: '#6a7ec8', lft: '#36406e', rt: '#161c36', bt: '#0e1226', moss: '#4f6098',
    d1: '#1c2440', d2: '#343e66' },
  { tint: 'rgba(150,190,230,0.13)',
    s0: '#2a3548', s1: '#313f56', s2: '#222c3e', sD: '#161e2c', sL: '#4e6890',
    hi: '#7898c8', lft: '#3a5070', rt: '#182230', bt: '#101824', moss: '#5878a0',
    d1: '#202c40', d2: '#384a66' },
];
const BIOMES_3 = [
  { tint: 'rgba(180,170,140,0.10)',
    s0: '#2e2c26', s1: '#36332b', s2: '#262420', sD: '#1a1814', sL: '#5c5648',
    hi: '#8a8270', lft: '#463f34', rt: '#1e1c16', bt: '#141210', moss: '#5f6b50',
    d1: '#26241e', d2: '#403c30' },
  { tint: 'rgba(140,150,120,0.12)',
    s0: '#262c24', s1: '#2d352b', s2: '#20261e', sD: '#151a13', sL: '#4c5844',
    hi: '#6e8260', lft: '#38442e', rt: '#181e14', bt: '#101408', moss: '#5f7050',
    d1: '#20261a', d2: '#38422c' },
  { tint: 'rgba(200,180,150,0.12)',
    s0: '#332e2a', s1: '#3c3630', s2: '#292522', sD: '#1c1916', sL: '#6b6055',
    hi: '#a08e78', lft: '#50453a', rt: '#221e18', bt: '#161310', moss: '#6b6b50',
    d1: '#2a251f', d2: '#463e32' },
  { tint: 'rgba(120,120,140,0.14)',
    s0: '#2c2a34', s1: '#343140', s2: '#24222c', sD: '#18161e', sL: '#544e66',
    hi: '#7e7494', lft: '#403a50', rt: '#1c1a24', bt: '#121016', moss: '#5c5c70',
    d1: '#262330', d2: '#3e384c' },
];

/* ---- Les 3 ACTES : 20 étages + un Gardien à chaque fin d'acte.
       Chaque acte = son jeu de palettes + UN gimmick signature :
       I  braises ambiantes · II ténèbres épaisses · III vents d'os. */
const ACTS = [
  { id: 1, name: 'ACTE I', title: 'LA CRYPTE DES BRAISES', from: 1,
    biomes: BIOMES, gimmick: { embers: true } },
  { id: 2, name: 'ACTE II', title: 'LES CATACOMBES GELÉES', from: 21,
    biomes: BIOMES_2, gimmick: { dark: true, snow: true } },
  { id: 3, name: 'ACTE III', title: 'L’OSSUAIRE D’ÉBÈNE', from: 41,
    biomes: BIOMES_3, gimmick: { wind: true, ash: true } },
];

function actOfStage(st) {
  const s = Math.max(1, st);
  let act = ACTS[0];
  for (const a of ACTS) if (s >= a.from) act = a;
  return act;
}

function biomeForStage(st) {
  const act = actOfStage(st);
  return act.biomes[Math.floor(((Math.max(1, st) - act.from) % 20) / 2) % act.biomes.length];
}

function actGimmick() {
  if (G.inHub || G.state === 'TITLE') return {};
  return actOfStage(G.stage).gimmick || {};
}

function windForce() {
  return (Math.sin(G.time * 0.42) + 0.6 * Math.sin(G.time * 0.11 + 2)) * 24;
}

const ACHIEVEMENTS = [
  { id: 'blood',     name: 'PREMIER SANG',          desc: 'Abattre un premier ennemi.' },
  { id: 'kills100',  name: 'CENTURION',             desc: 'Abattre 100 ennemis en tout.' },
  { id: 'kills500',  name: 'FAUCHEUR D\u2019OS',    desc: 'Abattre 500 ennemis en tout.' },
  { id: 'stage5',    name: 'PROFONDEUR V',          desc: 'Atteindre l\u2019étage V.' },
  { id: 'stage10',   name: 'FONDS DE LA CRYPTE',    desc: 'Atteindre l\u2019étage X.' },
  { id: 'boss',      name: 'RÉGICIDE',              desc: 'Abattre un Géolier.' },
  { id: 'bossHoly',  name: 'SANS UNE ÉGRATIGNURE',  desc: 'Abattre un Géolier sans subir aucun dégât de toute la run.' },
  { id: 'colossus',  name: 'BRISE-COLOSSE',         desc: 'Abattre le Colosse d\u2019os.' },
  { id: 'fissure',   name: 'ARCHÉOLOGUE',           desc: 'Briser une fissure murale.' },
  { id: 'fissure10', name: 'DÉMOLISSEUR',           desc: 'Briser 10 fissures murales.' },
  { id: 'plans',     name: 'INGÉNIEUR',             desc: 'Trouver tous les plans de sorts.' },
  { id: 'maxspell',  name: 'ARCANE SUPRÊME',        desc: 'Porter un sort au niveau III.' },
  { id: 'relics',    name: 'COLLECTEUR',            desc: 'Acheter les 3 reliques.' },
  { id: 'oaths2',    name: 'SERMENT DOUBLE',        desc: 'Finir un étage avec 2 serments actifs.' },
  { id: 'oaths3',    name: 'PARIA DE LA CRYPTE',    desc: 'Finir un étage avec les 3 serments actifs.' },
  { id: 'gardien',   name: 'PORTE-GARDIEN',         desc: 'Abattre un Gardien d’acte.' },
  { id: 'act2',      name: 'UN NOUVEAU MONDE',      desc: 'Atteindre l’Acte II.' },
  { id: 'act3',      name: 'AU BOUT DE L’ABÎME', desc: 'Atteindre l’Acte III.' },
];

function unlockAch(id) {
  const pr = Save.data.progress;
  if (pr.ach.includes(id)) return;
  const a = ACHIEVEMENTS.find(x => x.id === id);
  if (!a) return;
  pr.ach.push(id);
  Save.save();
  G.toasts.push({ text: 'SUCCÈS : ' + a.name, t0: G.time, dur: 3.4 });
  AudioSys.play('secret');
}
const ARSENAL = {

  sword: {
    type: 'attack', name: 'ÉPÉE ROUILLÉE', sprite: 'sword',
    comboN: 3, dur: [0.22, 0.22, 0.30], dmg: [12, 12, 22],
    range: 26, arcR: 23, lunge: 36, neon: '255,46,99', heavyKb: 260,
    ghostTint: '#ff2e63',
    desc: 'La confiance du prisonnier. Combo rapide et fiable.',
    base: true,
  },
  spasm: {
    type: 'attack', name: 'LAME SPASME', sprite: 'swordFast',
    comboN: 3, dur: [0.15, 0.15, 0.22], dmg: [9, 9, 19],
    range: 24, arcR: 21, lunge: 44, neon: '53,224,255', heavyKb: 230,
    ghostTint: '#35e0ff',
    desc: 'Frappes frénétiques. Cadence extrême, dégâts moyens.',
  },
  colosse: {
    type: 'attack', name: 'ÉPÉE DU COLOSSE', sprite: 'swordBig',
    comboN: 2, dur: [0.34, 0.46], dmg: [28, 42],
    range: 36, arcR: 30, lunge: 18, neon: '217,160,61', heavyKb: 430,
    ghostTint: '#d9a03d',
    desc: 'Lente et dévastatrice. Chaque coup sonne comme un beffroi.',
  },
  lance: {
    type: 'attack', name: 'LANCE DE CHASSE', sprite: 'spear',
    comboN: 2, dur: [0.26, 0.38], dmg: [13, 27],
    range: 40, arcR: 40, lunge: 22, heavyKb: 320,
    neon: '164,140,255', ghostTint: '#a48cff',
    thrust: true,
    desc: 'Estoc longue portée : frappe au-delà de l\u2019épée, en ligne étroite.',
  },

  bow: {
    type: 'attack', off: 'bow', name: 'ARC DU DÉBUTANT', sprite: 'bow',
    cd: 0.45, charge: 0.85, dmgMin: 9, dmgMax: 28, speedMin: 260, speedMax: 430,
    desc: 'Maintenez puis relâchez : flèche plus ou moins puissante.',
    base: true,
  },
  arcguerre: {
    type: 'attack', off: 'bow', name: 'ARC DE GUERRE', sprite: 'bowWar',
    cd: 0.38, charge: 0.6, dmgMin: 14, dmgMax: 40, speedMin: 300, speedMax: 480,
    desc: 'Récurve runique : charge éclair, flèches lourdes.',
  },
  arbalete: {
    type: 'attack', off: 'crossbow', name: 'ARBALEÇTE PESANTE', sprite: 'crossbow',
    cd: 1.0, dmg: 24,
    desc: 'Carreau instantané qui transperce un ennemi.',
  },
  arctriple: {
    type: 'attack', off: 'bow', name: 'ARC TRIPLE ENTRELACÉ', sprite: 'bowTriple',
    cd: 0.62, charge: 0.7, dmgMin: 7, dmgMax: 19, speedMin: 250, speedMax: 410,
    triple: [-10, 0, 10],
    desc: 'Relâchez : trois flèches jumelles volent côte à côte.',
  },

  shield: {
    type: 'attack', off: 'shield', name: 'BOUCLIER DU REMPART', sprite: 'shield',
    bash: { dur: 0.26, dmg: 16, range: 24, kb: 430, cd: 0.35 },
    neon: '217,160,61',
    desc: 'Clic : coup de bouclier. Maintenez : garde frontale.',
    base: true,
  },
  pavois: {
    type: 'attack', off: 'shield', name: 'PAVOIS RUNIQUE', sprite: 'shieldBig',
    bash: { dur: 0.30, dmg: 26, range: 28, kb: 540, cd: 0.32 },
    neon: '53,224,255',
    desc: 'Plaques runiques : bash lourd qui repousse tout.',
  },

  grenade: {
    type: 'skill', name: 'GRENADE INCENDIAIRE', sprite: 'grenade',
    cd: 6, dmg: 46, cost: 35,
    up: [{ cost: 70 }, { cost: 125 }],
    desc: 'Lancée en cloche vers le curseur puis explosion.',
  },
  egide: {
    type: 'skill', name: 'ÉGIDE RUNIQUE', sprite: 'shield',
    cd: 7, dur: 1.4, cost: 40,
    up: [{ cost: 80 }, { cost: 140 }],
    desc: 'Bulle runique : aucun dégât ne passe pendant 1,4 s.',
  },
  piege: {
    type: 'skill', name: 'PIÈGE À LOUPS', sprite: 'trap',
    cd: 7, dmg: 30, root: 1.6, cost: 45,
    up: [{ cost: 90 }, { cost: 160 }],
    desc: 'Mâchoires d\u2019acier : gros dégâts + immobilisation.',
  },
  onde: {
    type: 'skill', name: 'ONDE DE CHOC', sprite: 'onde',
    cd: 8, dmg: 24, cost: 50,
    up: [{ cost: 100 }, { cost: 175 }],
    desc: 'Rasante vers le curseur. Frappe tout sur sa ligne.',
  },
  tourelle: {
    type: 'skill', name: 'TOURELLE DU GARDIEN', sprite: 'turret',
    cd: 11, dmg: 11, life: 9, cost: 60,
    up: [{ cost: 120 }, { cost: 210 }],
    desc: 'Posée au sol, elle surveille et tire pour vous.',
  },
};

const HUB_ATTACKS = ['sword', 'bow', 'shield'];
const SKILL_IDS = ['grenade', 'egide', 'piege', 'onde', 'tourelle'];

function roleOf(id) {
  const d = ARSENAL[id];
  if (!d) return null;
  if (d.off === 'shield') return 'shield';
  if (d.off === 'bow' || d.off === 'crossbow') return 'range';
  return 'melee';
}

function runUpgradePool() {
  const p = G.player;
  if (!p) return [];
  const ids = [p.equip.main, p.equip.off].filter(Boolean);
  const out = [];
  if (ids.some(id => roleOf(id) === 'melee')) out.push('spasm', 'colosse', 'lance');
  if (ids.some(id => roleOf(id) === 'range')) out.push('arcguerre', 'arbalete', 'arctriple');
  if (ids.some(id => roleOf(id) === 'shield')) out.push('pavois');
  return out.filter(id => !ids.includes(id));
}

/* ================================================================
   9quin. UI — menus DOM (titre, options, aide, pause, boutique)
   ----------------------------------------------------------------
   Superposition HTML/CSS sur le canvas. Navigation souris + clavier
   (flèches / Entrée / Échap). Le jeu est gelé quand un écran actif.
   ================================================================*/
const UI = {
  root: null, screens: {}, current: null,
  returnTo: 'title',
  resetArmed: false,

  init() {
    this.root = document.getElementById('menu-root');
    for (const el of this.root.querySelectorAll('.mscreen')) {
      this.screens[el.dataset.screen] = el;
    }
    this.root.addEventListener('contextmenu', e => e.preventDefault());

    this.root.addEventListener('click', e => {
      const b = e.target.closest('[data-action]');
      if (!b) return;
      AudioSys.init(); AudioSys.resume();
      this.action(b.dataset.action, b);
    });
    const qa = document.getElementById('quick-actions');
    if (qa) qa.addEventListener('click', e => {
      const b = e.target.closest('[data-action]');
      if (!b) return;
      AudioSys.init(); AudioSys.resume();
      this.action(b.dataset.action, b);
    });

    for (const v of ['master', 'music', 'sfx']) {
      const sl = document.getElementById('vol-' + v);
      const out = document.getElementById('volval-' + v);
      sl.value = Save.data.settings[v];
      out.textContent = sl.value + '%';
      sl.addEventListener('input', () => {
        Save.data.settings[v] = +sl.value;
        out.textContent = sl.value + '%';
        AudioSys.applyVolumes();
        Save.save();
        AudioSys.play('select');
      });
    }

    window.addEventListener('keydown', e => {
      if (Bindings.capturing) return;
      if (!this.current) return;

      if (this.current === 'pause' && Bindings.codes('pause').includes(e.code)) {
        e.preventDefault(); e.stopImmediatePropagation();
        this.action('resume');
        return;
      }
      const nav = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', ' ', 'Escape'];
      if (nav.includes(e.key)) {
        e.preventDefault(); e.stopImmediatePropagation();
        this.handleKey(e.key);
      }
    }, true);

    this.buildDisplayOptions();
    window.addEventListener('fullscreenchange', () => {
      fitCanvas();
      this.refreshDisplayLabels();
    });
  },

  show(id) {
    this.hideAll();
    const el = this.screens[id];
    if (!el) return;
    el.classList.add('active');
    this.current = id;
    if (id === 'title') this.refreshTitle();
    if (id === 'options') this.refreshOptions();
    if (id === 'help') this.buildHelp();
    if (id === 'shop') this.buildShop();
    if (id === 'merchant') this.buildMerchant();
    if (id === 'ach') this.buildAch();
    this.focusDefault();
  },

  hideAll() {
    for (const k in this.screens) this.screens[k].classList.remove('active');
    this.current = null;
    if (document.activeElement && this.root.contains(document.activeElement)) document.activeElement.blur();
  },

  focusDefault() {
    const el = this.screens[this.current];
    if (!el) return;
    const f = el.querySelector('[data-focus]:not([disabled])');
    if (f) f.focus();
  },

  focusables() {
    const el = this.screens[this.current];
    if (!el) return [];
    return [...el.querySelectorAll('[data-focus]:not([disabled])')];
  },

  focusMove(dir) {
    const list = this.focusables();
    if (!list.length) return;
    const cur = list.indexOf(document.activeElement);
    const next = cur < 0 ? 0 : (cur + dir + list.length) % list.length;
    list[next].focus();
    AudioSys.play('select');
  },

  focusClick() {
    const el = document.activeElement;
    if (el && this.root.contains(el) && el.hasAttribute && el.hasAttribute('data-focus')) el.click();
  },

  handleKey(k) {
    const scr = this.current;
    if (k === 'Escape') {
      if (scr === 'options' || scr === 'help' || scr === 'shop' || scr === 'ach') this.action('back');
      else if (scr === 'merchant') this.action('merchant-close');
      else if (scr === 'pause') this.action('resume');
      return;
    }
    const left = k === 'ArrowUp' || k === 'ArrowLeft';
    const right = k === 'ArrowDown' || k === 'ArrowRight';
    if (left) this.focusMove(-1);
    else if (right) this.focusMove(1);
    else if (k === 'Enter' || k === ' ') this.focusClick();
  },

  action(name, btn) {
    switch (name) {
      case 'play':         if (G.state === 'TITLE') { AudioSys.play('uiConfirm'); this.hideAll(); startGame(); } break;
      case 'shop':         this.returnTo = this.current || 'title'; this.show('shop'); AudioSys.play('select'); break;
      case 'ach':          this.returnTo = this.current || 'title'; this.show('ach'); AudioSys.play('select'); break;
      case 'options':      this.returnTo = this.current || 'title'; this.show('options'); AudioSys.play('select'); break;
      case 'help':         this.returnTo = this.current || 'title'; this.show('help'); AudioSys.play('select'); break;
      case 'back':         this.show(this.returnTo || 'title'); AudioSys.play('select'); break;
      case 'resume':       this.resumeGame(); break;
      case 'quick-menu':   if (G.state === 'PLAY' && G.inputLock <= 0) {
                             G.state = 'PAUSE'; this.show('pause'); AudioSys.play('select');
                           } else if (G.state === 'PAUSE' && this.current === 'pause') { this.resumeGame(); } break;
      case 'quit':         this.toTitle(); break;
      case 'mute-toggle':  AudioSys.toggleMute(); this.refreshMuteBtn(); break;
      case 'binds-reset':  this.resetBinds(); break;
      case 'reset-ask':    this.resetAsk(); break;
      case 'buy':          this.buySkill(btn); break;
      case 'merchant-close': this.closeMerchant(); break;
      case 'merchant-buy':   this.buyMerchant(btn); break;
      case 'buyRelic':     this.buyRelic(btn); break;
      case 'fullscreen':   this.toggleFullscreen(); break;
      case 'size-cycle':   this.cycleDisplaySize(); break;
    }
  },

  resumeGame() {
    this.hideAll();
    G.state = 'PLAY';
    InputHandler.clearQueues();
    G.inputLock = 0.2;
    AudioSys.play('select');
  },

  toTitle() {

    if (G.run) {
      Save.data.progress.stats.kills += G.run.kills;
      Save.data.progress.stats.cells += G.totalCells;
      Save.data.progress.cells += G.cells;
      G.run = null;
      Save.save();
    }
    Save.data.progress.oaths.length = 0;
    G.inHub = false;
    G.boss = null;
    this.hideAll();
    G.state = 'TITLE';
    G.banner = null;
    G.player = new Player(65, 195);
    G.enemies = []; G.arrows = []; G.pickups = []; G.ghosts = [];
    G.skillEnts = []; G.pedestals = []; G.hubEnts = []; G.door = null;
    G.merchants = [];
    G.torches = TITLE_TORCHES;
    for (const p of ParticleSystem.pool) p.on = false;
    G.fade.a = 1;
    G.fadeTo(0, 1.4);
    this.show('title');
  },

  refreshTitle() {
    const st = Save.data.progress.stats;
    const bank = Save.data.progress.cells;
    const parts = [];
    if (st.bestStage > 0) parts.push('MEILLEUR ÉTAGE : ' + roman(st.bestStage));
    if (st.runs > 0) parts.push(st.runs + (st.runs > 1 ? ' PARTIES' : ' PARTIE'));
    if (st.kills > 0) parts.push(st.kills + ' ENNEMIS ABATTUS');
    if (bank > 0) parts.push('BANQUE : ' + bank + ' CELLULES');
    document.getElementById('title-stats').textContent = parts.join('  ·  ') || 'PREMIÈRE DESCENTE';
  },

  refreshOptions() {
    this.buildBindTable();
    this.refreshProgStats();
    const rb = document.getElementById('reset-btn');
    rb.textContent = 'RÉINITIALISER LA PROGRESSION';
    rb.classList.remove('armed');
    this.resetArmed = false;
    this.refreshMuteBtn();
  },

  buildBindTable() {
    const host = document.getElementById('bind-rows');
    host.innerHTML = '';
    for (const a of Bindings.ACTIONS) {
      const row = document.createElement('div');
      row.className = 'bind-row';
      const name = document.createElement('span');
      name.className = 'bind-name';
      name.textContent = Bindings.ACTION_NAMES[a];
      const chip = document.createElement('button');
      chip.className = 'key-chip';
      chip.textContent = Bindings.label(a);
      chip.addEventListener('click', () => Bindings.startCapture(a, chip));
      row.appendChild(name); row.appendChild(chip);
      host.appendChild(row);
    }
  },

  refreshProgStats() {
    const st = Save.data.progress.stats;
    const host = document.getElementById('prog-stats');
    host.innerHTML = '';
    const items = [
      ['PARTIES JOUÉES', st.runs],
      ['MEILLEUR ÉTAGE', st.bestStage > 0 ? roman(st.bestStage) : '—'],
      ['ENNEMIS ABATTUS', st.kills],
      ['CELLULES RÉCOLTÉES', st.cells],
    ];
    for (const [k, v] of items) {
      const row = document.createElement('div');
      row.className = 'prog-row';
      const ke = document.createElement('span'); ke.className = 'k'; ke.textContent = k;
      const ve = document.createElement('span'); ve.className = 'v'; ve.textContent = v;
      row.appendChild(ke); row.appendChild(ve);
      host.appendChild(row);
    }
  },

  resetAsk() {
    const rb = document.getElementById('reset-btn');
    if (this.resetArmed) {
      Save.resetProgress();
      this.refreshProgStats();
      this.refreshTitle();
      rb.textContent = 'PROGRESSION EFFACÉE';
      rb.classList.remove('armed');
      this.resetArmed = false;
      AudioSys.play('powerup');
    } else {
      this.resetArmed = true;
      rb.textContent = 'CONFIRMER L\u2019EFFACEMENT ?';
      rb.classList.add('armed');
      AudioSys.play('deny');
      setTimeout(() => {
        if (this.resetArmed) {
          this.resetArmed = false;
          rb.textContent = 'RÉINITIALISER LA PROGRESSION';
          rb.classList.remove('armed');
        }
      }, 3500);
    }
  },

  resetBinds() {
    Save.data.settings.binds = JSON.parse(JSON.stringify(Bindings.DEFAULT_BINDS));
    Save.data.settings.bindsV3 = true;
    Save.save();
    InputHandler.rebuildMap();
    this.buildBindTable();
    Bindings.refreshHint();
    HUD.refreshEquip();
    AudioSys.play('powerup');
  },

  refreshMuteBtn() {
    const b = document.getElementById('mute-btn');
    if (b) b.textContent = 'SON : ' + (Save.data.settings.muted ? 'MUET' : 'ACTIVÉ');
    const qm = document.getElementById('qa-mute');
    if (qm) qm.classList.toggle('muted', !!Save.data.settings.muted);
  },

  buildHelp() {
    const host = document.getElementById('help-rows');
    host.innerHTML = '';
    for (const a of Bindings.ACTIONS) this.helpRow(host, Bindings.label(a), Bindings.ACTION_NAMES[a]);
    this.helpRow(host, 'CLIC GAUCHE', 'ATTAQUE (ARME PRINCIPALE)');
    this.helpRow(host, 'CLIC DROIT', 'ARME SECONDAIRE');
    this.helpRow(host, 'M', 'COUPER / ACTIVER LE SON');
    this.helpRow(host, 'ENTRÉE / ÉCHAP', 'VALIDER / ANNULER DANS LES MENUS');
  },

  helpRow(host, key, label) {
    const row = document.createElement('div');
    row.className = 'bind-row';
    const nm = document.createElement('span'); nm.className = 'bind-name'; nm.textContent = label;
    const kc = document.createElement('span'); kc.className = 'key-chip static'; kc.textContent = key;
    row.appendChild(nm); row.appendChild(kc);
    host.appendChild(row);
  },

  itemIcon(def) {
    const cv = makeCanvas(16, 16);
    const g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    if (def && def.sprite && SPR[def.sprite]) {
      const spr = SPR[def.sprite];
      g.drawImage(spr, Math.floor((16 - spr.width) / 2), Math.floor((16 - spr.height) / 2));
    }
    cv.className = 'lcard-icon';
    return cv;
  },

  buildDisplayOptions() {
    const scroll = document.querySelector('#screen-options .opt-scroll');
    if (scroll && !document.getElementById('display-group')) {
      const group = document.createElement('div');
      group.className = 'opt-group';
      group.id = 'display-group';
      const h3 = document.createElement('h3');
      h3.textContent = 'AFFICHAGE';
      group.appendChild(h3);
      const mkRow = (action, id) => {
        const row = document.createElement('div');
        row.className = 'opt-row';
        const b = document.createElement('button');
        b.className = 'sbtn';
        b.dataset.action = action;
        b.dataset.focus = '';
        b.id = id;
        row.appendChild(b);
        group.appendChild(row);
      };
      mkRow('fullscreen', 'fs-btn');
      mkRow('size-cycle', 'size-btn');
      scroll.insertBefore(group, scroll.firstChild);
    }

    const tips = document.querySelector('#screen-help .tips');
    if (tips && !document.getElementById('tip-relics')) {
      const li = document.createElement('li');
      li.id = 'tip-relics';
      li.textContent = 'La boutique vend aussi des RELIQUES permanentes (bottes, amulette, fiole) : achetées une fois, elles servent pour toutes les runs.';
      tips.appendChild(li);
    }
    this.refreshDisplayLabels();
  },

  refreshDisplayLabels() {
    const fs = document.getElementById('fs-btn');
    if (fs) fs.textContent = document.fullscreenElement ? 'QUITTER LE PLEIN ECRAN' : 'PLEIN ECRAN';
    const sz = document.getElementById('size-btn');
    if (sz) {
      const v = Save.data.settings.displayScale;
      sz.textContent = 'TAILLE : ' + (v === 'auto' ? 'AUTO' : v + 'X');
    }
  },

  toggleFullscreen() {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
    AudioSys.play('select');
    setTimeout(() => this.refreshDisplayLabels(), 150);
  },

  cycleDisplaySize() {
    const seq = ['auto', 1, 2, 3];
    const cur = Save.data.settings.displayScale;
    const next = seq[(seq.indexOf(cur) + 1) % seq.length];
    Save.data.settings.displayScale = next;
    Save.save();
    fitCanvas();
    this.refreshDisplayLabels();
    AudioSys.play('select');
  },

  buildAch() {
    const host = document.getElementById('ach-list');
    if (!host) return;
    host.innerHTML = '';
    const pr = Save.data.progress.ach;
    const cnt = document.getElementById('ach-count');
    if (cnt) cnt.textContent = pr.length + '/' + ACHIEVEMENTS.length;
    for (const a of ACHIEVEMENTS) {
      const done = pr.includes(a.id);
      const row = document.createElement('div');
      row.className = 'ach-row' + (done ? '' : ' todo');
      const l = document.createElement('div');
      const n = document.createElement('div'); n.className = 'an'; n.textContent = a.name;
      const de = document.createElement('div'); de.className = 'ad'; de.textContent = a.desc;
      l.appendChild(n); l.appendChild(de);
      const stt = document.createElement('span'); stt.className = 'st';
      stt.textContent = done ? 'DÉBLOQUÉ' : 'À DÉCOUVRIR';
      row.appendChild(l); row.appendChild(stt);
      host.appendChild(row);
    }
  },

  buildMerchant() {
    const cc = document.getElementById('merchant-cells');
    cc.innerHTML = '';
    const icon = makeCanvas(7, 7);
    icon.getContext('2d').drawImage(SPR.cell, 0, 0);
    icon.className = 'cell-ico';
    cc.appendChild(icon);
    const sp = document.createElement('span');
    sp.textContent = '  VOS CELLULES (RUN) : ' + G.cells;
    cc.appendChild(sp);

    const grid = document.getElementById('merchant-grid');
    grid.innerHTML = '';
    const m = G.merchants.find(mm => !mm.dead);
    if (!m) return;
    m.offers.forEach((o, i) => {
      const bought = !!o.bought;
      const card = document.createElement('button');
      card.className = 'ccard' + (bought ? ' owned' : (G.cells < o.cost ? ' poor' : ''));
      card.dataset.action = 'merchant-buy';
      card.dataset.idx = String(i);
      if (!bought) card.dataset.focus = '';
      const def = o.wid ? ARSENAL[o.wid] : { sprite: o.sprite };
      card.appendChild(this.itemIcon(def));
      const nm = document.createElement('span'); nm.className = 'lcard-name';
      nm.textContent = o.wid ? ARSENAL[o.wid].name : o.name;
      card.appendChild(nm);
      const de = document.createElement('span'); de.className = 'lcard-desc';
      de.textContent = bought ? 'ACHETÉ — BONNE ROUTE'
        : (o.wid ? ARSENAL[o.wid].desc + ' — ÉQUIPÉE IMMÉDIATEMENT' : o.desc);
      card.appendChild(de);
      const cost = document.createElement('span');
      if (bought) {
        cost.className = 'cost owned';
        cost.textContent = 'VENDU';
      } else {
        cost.className = 'cost';
        const ci = makeCanvas(7, 7);
        ci.getContext('2d').drawImage(SPR.cell, 0, 0);
        ci.className = 'cell-ico';
        cost.appendChild(ci);
        const cn = document.createElement('span'); cn.textContent = o.cost;
        cost.appendChild(cn);
      }
      card.appendChild(cost);
      grid.appendChild(card);
    });
  },

  buyMerchant(btn) {
    if (!btn || G.state !== 'PAUSE') return;
    const m = G.merchants.find(mm => !mm.dead);
    const o = m && m.offers[+btn.dataset.idx];
    if (!o || o.bought) return;
    if (G.cells < o.cost) {
      AudioSys.play('deny');
      btn.classList.remove('shake'); void btn.offsetWidth;
      btn.classList.add('shake');
      return;
    }
    const p = G.player;
    G.cells -= o.cost;
    o.bought = true;
    if (o.id === 'flask') {
      if (p.flasks < PHYS.MAX_FLASKS) p.flasks++;
      else p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.5));
    } else if (o.id === 'melee') {
      p.equip.main = o.wid;
    } else if (o.id === 'range') {
      p.equip.off = o.wid;
    }
    HUD.refreshEquip();
    AudioSys.play('buy');
    ParticleSystem.cellBurst(p.cx, p.cy, 10);
    G.toasts.push({
      text: o.wid ? ARSENAL[o.wid].name + ' ÉQUIPÉE' : 'GOURDE RANGÉE DANS LE SAC',
      t0: G.time, dur: 2.6,
    });
    this.buildMerchant();
  },

  closeMerchant() {
    this.hideAll();
    if (G.state === 'PAUSE') {
      G.state = 'PLAY';
      G.inputLock = 0.2;
      InputHandler.clearQueues();
    }
    AudioSys.play('select');
  },

  buildShop() {
    const cc = document.getElementById('shop-cells');
    cc.innerHTML = '';
    const icon = makeCanvas(7, 7);
    icon.getContext('2d').drawImage(SPR.cell, 0, 0);
    icon.className = 'cell-ico';
    cc.appendChild(icon);
    const sp = document.createElement('span');
    sp.textContent = '  BANQUE : ' + Save.data.progress.cells + ' CELLULES';
    cc.appendChild(sp);

    const grid = document.getElementById('shop-grid');
    grid.innerHTML = '';
    for (const id of SKILL_IDS) this.shopCard(grid, id);

    let gridR = document.getElementById('shop-grid-relics');
    if (!gridR) {
      gridR = document.createElement('div');
      gridR.className = 'collector-grid';
      gridR.id = 'shop-grid-relics';
      const back = document.querySelector('#screen-shop .mbtn.back');
      back.parentNode.insertBefore(gridR, back);
    }
    gridR.innerHTML = '';
    for (const r of RELICS) this.shopRelicCard(gridR, r);
  },

  shopRelicCard(grid, r) {
    const pr = Save.data.progress;
    const owned = pr.relics.includes(r.id);
    const card = document.createElement('button');
    card.className = 'ccard' + (owned ? ' owned' : (pr.cells < r.cost ? ' poor' : ''));
    card.dataset.action = 'buyRelic';
    card.dataset.id = r.id;
    if (!owned) card.dataset.focus = '';
    card.appendChild(this.itemIcon({ sprite: r.sprite }));
    const nm = document.createElement('span'); nm.className = 'lcard-name';
    nm.textContent = r.name;
    card.appendChild(nm);
    const de = document.createElement('span'); de.className = 'lcard-desc';
    de.textContent = r.desc;
    card.appendChild(de);
    const cost = document.createElement('span');
    if (owned) {
      cost.className = 'cost owned';
      cost.textContent = 'ACQUIS';
    } else {
      cost.className = 'cost';
      const ci = makeCanvas(7, 7);
      ci.getContext('2d').drawImage(SPR.cell, 0, 0);
      ci.className = 'cell-ico';
      cost.appendChild(ci);
      const cn = document.createElement('span'); cn.textContent = r.cost;
      cost.appendChild(cn);
    }
    card.appendChild(cost);
    grid.appendChild(card);
  },

  shopCard(grid, id) {
    const d = ARSENAL[id];
    const pr = Save.data.progress;
    const found = pr.skillsFound.includes(id);
    const owned = pr.skillsOwned.includes(id);
    const lv = skillLv(id);
    const maxed = owned && lv >= 3;
    const need = owned ? (maxed ? 0 : d.up[lv - 1].cost) : d.cost;
    const card = document.createElement('button');
    card.className = 'ccard' + (!found ? ' locked' : '')
      + (maxed ? ' owned' : (found && pr.cells < need ? ' poor' : ''));
    card.dataset.action = 'buy';
    card.dataset.id = id;
    if (found && !maxed) card.dataset.focus = '';
    card.appendChild(this.itemIcon(found ? d : null));
    const nm = document.createElement('span'); nm.className = 'lcard-name';
    nm.textContent = found ? d.name : '???';
    card.appendChild(nm);
    if (found) {
      const st = document.createElement('span'); st.className = 'lcard-tag';
      st.textContent = '\u2605'.repeat(lv) + '\u2606'.repeat(3 - lv);
      card.appendChild(st);
    }
    const de = document.createElement('span'); de.className = 'lcard-desc';
    de.textContent = found
      ? (maxed ? d.desc + ' \u2014 NIVEAU MAX' : d.desc + ' \u00b7 ' + SKILL_UP_DESC[id][lv - 1])
      : 'PLAN À TROUVER DANS LA CRYPTE';
    card.appendChild(de);
    const cost = document.createElement('span');
    if (maxed) {
      cost.className = 'cost owned';
      cost.textContent = 'NIV. MAX';
    } else if (found) {
      cost.className = 'cost';
      const ci = makeCanvas(7, 7);
      ci.getContext('2d').drawImage(SPR.cell, 0, 0);
      ci.className = 'cell-ico';
      cost.appendChild(ci);
      const cn = document.createElement('span'); cn.textContent = need;
      cost.appendChild(cn);
      if (owned) {
        const cl = document.createElement('span');
        cl.className = 'lvtag';
        cl.textContent = 'NIV. ' + roman(lv + 1);
        cost.appendChild(cl);
      }
    } else {
      cost.className = 'cost locked';
      cost.textContent = 'VERROUILLÉ';
    }
    card.appendChild(cost);
    grid.appendChild(card);
  },

  buyRelic(btn) {
    if (!btn) return;
    const r = RELICS.find(x => x.id === btn.dataset.id);
    const pr = Save.data.progress;
    if (!r || pr.relics.includes(r.id)) return;
    if (pr.cells < r.cost) {
      AudioSys.play('deny');
      btn.classList.remove('shake'); void btn.offsetWidth;
      btn.classList.add('shake');
      return;
    }
    pr.cells -= r.cost;
    pr.relics.push(r.id);
    if (pr.relics.length >= RELICS.length) unlockAch('relics');
    Save.save();
    AudioSys.play('buy');
    this.buildShop();
    this.refreshTitle();
  },

  buySkill(btn) {
    if (!btn) return;
    const id = btn.dataset.id;
    const d = ARSENAL[id];
    const pr = Save.data.progress;
    if (!d || !pr.skillsFound.includes(id)) return;
    const owned = pr.skillsOwned.includes(id);
    const lv = skillLv(id);
    const need = owned ? (lv >= 3 ? 0 : d.up[lv - 1].cost) : d.cost;
    if (!need) return;
    if (pr.cells < need) {
      AudioSys.play('deny');
      btn.classList.remove('shake'); void btn.offsetWidth;
      btn.classList.add('shake');
      return;
    }
    pr.cells -= need;
    if (owned) {
      pr.skillLv[id] = lv + 1;
      if (pr.skillLv[id] >= 3) unlockAch('maxspell');
    } else {
      pr.skillsOwned.push(id);
      pr.skillLv[id] = 1;
    }
    Save.save();
    AudioSys.play('buy');
    this.buildShop();
    this.refreshTitle();
  },
};

/* ================================================================
   10. PARTICLESYSTEM — pool léger (420 particules max)
   ----------------------------------------------------------------
   Types : sang (rebonds + decals persistants), braises, fumée,
   étincelles, gouttes de gourde, miettes de cellules.
   Rendu en 2 passes : normale puis additive ('lighter').
   ================================================================*/
const MAX_PARTICLES = 420;

const ParticleSystem = {
  pool: [],
  decalC: null, decalG: null,

  init() {
    this.pool = [];
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.pool.push({
        on: false, x: 0, y: 0, vx: 0, vy: 0, t: 0, ttl: 1,
        size: 1, color: '#fff', grav: 0, drag: 0, add: false,
        shrink: false, splat: false, bounce: 0, flicker: false,
      });
    }
  },

  allocDecals(w, h) {
    this.decalC = makeCanvas(w, h);
    this.decalG = this.decalC.getContext('2d');
  },

  spawn(o) {
    let p = null;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (!this.pool[i].on) { p = this.pool[i]; break; }
    }
    if (!p) return null;
    p.on = true;
    p.x = o.x; p.y = o.y;
    p.vx = o.vx || 0; p.vy = o.vy || 0;
    p.t = 0; p.ttl = o.ttl || 0.5;
    p.size = o.size || 1;
    p.color = o.color || '#fff';
    p.grav = o.grav || 0;
    p.drag = o.drag || 0;
    p.add = !!o.add;
    p.shrink = !!o.shrink;
    p.splat = !!o.splat;
    p.bounce = o.bounce || 0;
    p.flicker = !!o.flicker;
    return p;
  },

  blood(x, y, dir, n = 8) {
    for (let i = 0; i < n; i++) {
      this.spawn({
        x, y,
        vx: dir * rand(40, 190) + rand(-30, 30),
        vy: rand(-190, 30),
        ttl: rand(0.35, 0.8), size: rand(1, 2.6),
        color: Math.random() < 0.7 ? COL.blood : COL.bloodD,
        grav: 900, splat: true, bounce: 0.3,
      });
    }
  },

  sparks(x, y, dir, n = 6) {
    for (let i = 0; i < n; i++) {
      this.spawn({
        x, y,
        vx: dir * rand(30, 240) + rand(-60, 60),
        vy: rand(-160, 60),
        ttl: rand(0.1, 0.3), size: rand(1, 2),
        color: Math.random() < 0.5 ? '#eaffff' : COL.cyan,
        add: true, drag: 6, flicker: true,
      });
    }
  },

  embers(x, y, n = 1) {
    for (let i = 0; i < n; i++) {
      this.spawn({
        x: x + rand(-3, 3), y: y + rand(-2, 2),
        vx: rand(-12, 12), vy: rand(-46, -18),
        ttl: rand(0.4, 0.9), size: rand(1, 2),
        color: [COL.fire2, COL.fire3, COL.fire5][randi(0, 2)],
        add: true, flicker: true, drag: 1,
      });
    }
  },

  smoke(x, y, n = 5, spread = 26) {
    for (let i = 0; i < n; i++) {
      this.spawn({
        x: x + rand(-spread, spread) * 0.5, y,
        vx: rand(-spread, spread), vy: rand(-34, -8),
        ttl: rand(0.3, 0.65), size: rand(2, 3.5),
        color: 'rgba(120,105,160,0.5)',
        shrink: true, drag: 3,
      });
    }
  },

  healFx(x, y) {
    for (let i = 0; i < 12; i++) {
      this.spawn({
        x: x + rand(-6, 6), y: y + rand(-4, 4),
        vx: rand(-16, 16), vy: rand(-60, -26),
        ttl: rand(0.4, 0.8), size: rand(1, 2),
        color: Math.random() < 0.6 ? COL.heal : '#ff9ab0',
        add: true, flicker: true,
      });
    }
  },

  cellBurst(x, y, n) {
    for (let i = 0; i < n; i++) {
      this.spawn({
        x, y, vx: rand(-130, 130), vy: rand(-220, -60),
        ttl: rand(0.25, 0.5), size: rand(1, 2),
        color: COL.cyan, add: true, grav: 500,
      });
    }
  },

  update(dt) {
    for (const p of this.pool) {
      if (!p.on) continue;
      p.t += dt;
      if (p.t >= p.ttl) { p.on = false; continue; }
      p.vy += p.grav * dt;
      if (p.drag) { const f = Math.max(0, 1 - p.drag * dt); p.vx *= f; p.vy *= f; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.bounce || p.splat) {
        const tx = Math.floor(p.x / T), ty = Math.floor((p.y + 1) / T);
        if (Level.isSolid(tx, ty) || Level.isOneWay(tx, ty)) {
          if (p.splat && this.decalG) {
            this.decalG.fillStyle = Math.random() < 0.5 ? 'rgba(94,16,44,0.55)' : 'rgba(142,20,54,0.5)';
            this.decalG.fillRect(Math.round(p.x) - 1, ty * T - 1, randi(1, 3), 1);
          }
          if (p.bounce) { p.y = ty * T - 1; p.vy *= -p.bounce; p.vx *= 0.5; p.bounce *= 0.5; }
          else { p.on = false; }
        }
      }
    }
  },

  draw(g) {

    for (const p of this.pool) {
      if (!p.on || p.add) continue;
      let a = 1 - p.t / p.ttl;
      g.globalAlpha = Math.max(0, a);
      g.fillStyle = p.color;
      const s = p.shrink ? Math.max(1, p.size * (1 - p.t / p.ttl)) : p.size;
      g.fillRect(Math.round(p.x), Math.round(p.y), Math.round(s), Math.round(s));
    }
    g.globalAlpha = 1;

    g.globalCompositeOperation = 'lighter';
    for (const p of this.pool) {
      if (!p.on || !p.add) continue;
      let a = 1 - p.t / p.ttl;
      if (p.flicker) a *= 0.6 + 0.4 * Math.sin(p.t * 60);
      g.globalAlpha = Math.max(0, a * 0.9);
      g.fillStyle = p.color;
      const s = p.shrink ? Math.max(1, p.size * (1 - p.t / p.ttl)) : p.size;
      g.fillRect(Math.round(p.x), Math.round(p.y), Math.round(s), Math.round(s));
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  },
};

/* ================================================================
   11. CAMERA — suivi lissé, look-ahead, screen shake (trauma)
   ================================================================*/
const Camera = {
  x: GW / 2, y: GH / 2,
  trauma: 0, sx: 0, sy: 0, rot: 0,

  snap(x, y) { this.x = x; this.y = y; },

  addShake(a) { this.trauma = Math.min(1, this.trauma + a); },

  update(dt, targetX, targetY, lookX) {
    const k = 1 - Math.exp(-7 * dt);
    this.x = lerp(this.x, targetX + lookX * 22, k);
    this.y = lerp(this.y, targetY - 12, k * 0.8);
    if (Level.W) {
      this.x = clamp(this.x, GW / 2, Level.W * T - GW / 2);
      this.y = clamp(this.y, GH / 2, Level.H * T - GH / 2);
    }
    this.trauma = Math.max(0, this.trauma - 1.9 * dt);
    const m = this.trauma * this.trauma;
    this.sx = (Math.random() - 0.5) * 2 * 9 * m;
    this.sy = (Math.random() - 0.5) * 2 * 9 * m;
    this.rot = (Math.random() - 0.5) * 0.05 * m;
  },

  apply(g) {
    g.translate(Math.round(GW / 2 - this.x + this.sx), Math.round(GH / 2 - this.y + this.sy));
    g.rotate(this.rot);
  },

  left()   { return this.x - GW / 2 - this.sx; },
  top()    { return this.y - GH / 2 - this.sy; },
};

/* ================================================================
   12. DÉCORS — PARALLAX 3 PLANS (pré-rendus au démarrage)
   ----------------------------------------------------------------
   Plan lointain : ciel + lune + ruines/château silhouettés.
   Plan moyen    : piliers, arches, chaînes, fenêtres magenta.
   Plan proche   : la tilemap du niveau (dessinée par Level).
   ================================================================*/
const Background = {
  sky: null, far: null, mid: null,

  build() {
    this.skies = [this.buildSky(), this.buildSky({
      g0: '#060a18', g1: '#0e1a34', g2: '#16264a', g3: '#1e3260',
      moon: '#dfe9f2', moonHi: '170,200,255', fog: '40,60,100',
    }), this.buildSky({
      g0: '#0a0806', g1: '#1a1410', g2: '#241c14', g3: '#2e2418',
      moon: '#e8dcc0', moonHi: '220,190,140', fog: '70,55,35',
    })];
    this.sky = this.skies[0];
    this.buildFar();
    this.buildMid();
  },

  setAct(id) {
    this.sky = this.skies[(clamp(id, 1, 3) || 1) - 1] || this.skies[0];
  },

  buildSky() {
    const c = makeCanvas(GW, GH), g = c.getContext('2d');
    const pal = arguments[0] || {
      g0: '#0a0618', g1: '#1c1236', g2: '#2a1a4e', g3: '#342059',
      moon: '#ded8f2', moonHi: '190,180,255', fog: '58,32,92',
    };
    const grd = g.createLinearGradient(0, 0, 0, GH);
    grd.addColorStop(0, pal.g0);
    grd.addColorStop(0.45, pal.g1);
    grd.addColorStop(0.8, pal.g2);
    grd.addColorStop(1, pal.g3);
    g.fillStyle = grd; g.fillRect(0, 0, GW, GH);

    for (let i = 0; i < 110; i++) {
      const x = randi(0, GW - 1), y = randi(0, Math.floor(GH * 0.7));
      g.fillStyle = Math.random() < 0.2 ? '#cfd6ff' : (Math.random() < 0.5 ? '#8890c8' : '#5a5f96');
      g.fillRect(x, y, 1, 1);
    }

    const mx = 386, my = 54;
    drawGlow(g, mx, my, 34, pal.moonHi, 0.16);
    g.fillStyle = pal.moon;
    g.beginPath(); g.arc(mx, my, 11, 0, 7); g.fill();
    g.fillStyle = '#b9b2d8';
    g.beginPath(); g.arc(mx - 3, my + 2, 3, 0, 7); g.fill();
    g.beginPath(); g.arc(mx + 4, my - 4, 2, 0, 7); g.fill();

    const fog = g.createLinearGradient(0, GH - 60, 0, GH);
    fog.addColorStop(0, 'rgba(' + pal.fog + ',0)');
    fog.addColorStop(1, 'rgba(' + pal.fog + ',0.45)');
    g.fillStyle = fog; g.fillRect(0, GH - 60, GW, 60);
    return c;
  },

  buildFar() {
    const W = 640, c = makeCanvas(W, GH), g = c.getContext('2d');

    const sil = '#181030', lit = '#c98a3d';
    const tower = (x, w, h) => {
      g.fillStyle = sil;
      g.fillRect(x, GH - h, w, h);

      for (let i = 0; i < w; i += 6) g.fillRect(x + i, GH - h - 4, 3, 4);

      if (h > 90) {
        g.beginPath();
        g.moveTo(x - 3, GH - h);
        g.lineTo(x + w / 2, GH - h - 18);
        g.lineTo(x + w + 3, GH - h);
        g.fill();
      }

      for (let i = 0; i < Math.floor(h / 26); i++) {
        if (hash2(x, i) < 0.5) {
          g.fillStyle = hash2(x + 1, i) < 0.3 ? lit : '#5a4020';
          g.fillRect(x + 2 + Math.floor(hash2(x + 2, i) * (w - 5)), GH - h + 10 + i * 24, 2, 3);
          g.fillStyle = sil;
        }
      }
    };
    tower(30, 26, 120); tower(95, 14, 70); tower(150, 40, 95);
    tower(230, 18, 140); tower(285, 12, 60); tower(330, 34, 110);
    tower(410, 16, 75); tower(460, 30, 130); tower(530, 14, 60); tower(580, 24, 100);

    g.fillStyle = sil;
    g.fillRect(160, GH - 78, 70, 5);
    g.fillRect(250, GH - 78, 46, 5);
    g.fillRect(330, GH - 70, 60, 5);
    for (let x = 0; x < W; x += 8) g.fillRect(x, GH - 14, 5, 14);
    g.fillRect(0, GH - 16, W, 16);
    this.far = c;
  },

  buildMid() {
    const W = 640, c = makeCanvas(W, GH), g = c.getContext('2d');
    const col = '#241b3e', colD = '#1c1533';
    const pillar = (x, h, broken) => {
      g.fillStyle = col;
      g.fillRect(x, GH - h, 10, h);
      g.fillStyle = colD;
      g.fillRect(x + 7, GH - h, 3, h);
      g.fillStyle = col;
      g.fillRect(x - 2, GH - h, 14, 4);
      if (!broken) g.fillRect(x - 1, GH - h - 3, 12, 3);

      for (let i = 0; i < h / 30; i++) {
        if (hash2(x, i * 7) < 0.4) {
          g.fillStyle = colD;
          g.fillRect(x + 2 + Math.floor(hash2(x, i) * 6), GH - h + 8 + i * 26, 1, 6);
        }
      }
    };
    pillar(20, 150, true); pillar(70, 90, false); pillar(150, 170, false);
    pillar(215, 60, true); pillar(300, 155, true); pillar(370, 100, false);
    pillar(450, 175, false); pillar(520, 70, true); pillar(590, 130, false);

    g.strokeStyle = col; g.lineWidth = 5;
    g.beginPath(); g.arc(155 + 5, GH - 150, 70, Math.PI, 0); g.stroke();
    g.beginPath(); g.arc(448 + 5, GH - 160, 62, Math.PI, 0); g.stroke();

    const win = (x, y) => {
      drawGlow(g, x, y + 18, 26, '255,46,99', 0.2);
      g.fillStyle = '#3a1030';
      g.beginPath();
      g.moveTo(x - 6, y + 30); g.lineTo(x - 6, y + 8);
      g.quadraticCurveTo(x, y - 8, x + 6, y + 8);
      g.lineTo(x + 6, y + 30); g.closePath(); g.fill();
      g.fillStyle = '#ff2e63';
      g.fillRect(x - 4, y + 12, 8, 16);
      g.fillStyle = '#7a1038';
      g.fillRect(x - 1, y + 6, 2, 22);
    };
    win(110, GH - 120); win(340, GH - 118); win(560, GH - 128);

    const chain = (x, y0, len) => {
      for (let i = 0; i < len; i += 5) {
        g.fillStyle = '#171227';
        g.fillRect(x - 1 + Math.round(Math.sin(i * 0.4) * 1.5), y0 + i, 2, 3);
      }
    };
    chain(180, 0, 55); chain(255, 0, 35); chain(415, 0, 70); chain(500, 0, 40);
    this.mid = c;
  },

  drawLayer(g, img, factor, camLeft, camTop, yFactor) {
    const w = img.width;
    let ox = -((camLeft * factor) % w);
    if (ox > 0) ox -= w;
    const oy = -camTop * (yFactor || 0);
    for (let x = ox; x < GW; x += w) {
      g.drawImage(img, Math.round(x), Math.round(oy));
    }
  },
};

/* ================================================================
   13. LEVEL — tilemaps, parsing, rendu des tuiles, collisions
   ----------------------------------------------------------------
   Légende : '#' solide  '=' plateforme traversable (one-way)
             '^' piques  P joueur  Z zombie  A archer
             T torche   C cache de cellules  F gourde  D porte
             '$' piédestal d'arme   '&' piédestal de compétence
   ================================================================*/
/* ================================================================
   13. GÉNÉRATEUR DE CRYPTES — fini les 3 cartes fixes qui se
   répètent. Chaque étage est ASSEMBLÉ à la volée (60x34) à partir
   de 4 ARCHÉTYPES structurels inspirés du level design de Dead
   Cells (couloirs qui montent/descendent, deux niveaux reliés par
   des trappes, puits central à fosse, grande salle à galeries),
   chacun décliné par des paramètres aléatoires : côté de la porte,
   hauteur des parcours, largeur des fosses, jitter des plateformes,
   garnison d'ennemis. L'ATTEIGNABILITÉ est garantie PAR
   CONSTRUCTION : la route principale est une chaîne de nodes dont
   chaque pas respecte les limites physiques du saut (montée <= 3
   tuiles, écart latéral <= 6) — et vérifiée en plus par un audit
   BFS automatique (scripts/audit_gen.mjs).
   ----------------------------------------------------------------
   Légende : '#' solide  '=' plateforme traversable  '^' piques
             P joueur  D porte  T torche  C cellules  F gourde
             Z zombie  A archer  G goule  K chevalier  V feu follet
             E égorgeur  U balistier  L vespère
             B geôlier (mini-boss)  R colosse d'os (gros boss)
             '$' piédestal d'arme
             '&' piédestal de plan de sort
   ================================================================*/

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let LAST_SECRET_PLANS = {};
let LAST_MAP_WAS_TOWER = false;
let RECENT_SECRET_SHAPES = [];
let LAST_DECOYS = [];

/* Vivier commun des ennemis de crypte (utilisé par la carte normale
   ET par les niveaux-tours) : ch = caractère de la carte, min = étage
   d'apparition, wgt = poids, wide = largeur de plateforme requise. */
const STAGE_ENEMY_POOL = [
  { ch: 'Z', min: 1, wgt: 3, wide: 2, high: false },
  { ch: 'A', min: 1, wgt: 2, wide: 4, high: true },
  { ch: 'G', min: 2, wgt: 2, wide: 2, high: false },
  { ch: 'L', min: 2, wgt: 2, wide: 2, high: false },
  { ch: 'E', min: 3, wgt: 2, wide: 3, high: false },
  { ch: 'V', min: 4, wgt: 2, wide: 2, high: false },
  { ch: 'U', min: 5, wgt: 2, wide: 4, high: true },
  { ch: 'K', min: 5, wgt: 2, wide: 4, high: false },
];

/* ----------------------------------------------------------------
   Voute latérale : construit un massif plein collé à un bord de la
   carte (comme la salle secrète du Sanctuaire), y creuse une salle
   masquée et pose une fissure 'M' sur la face intérieure. Ne touche
   que des cases vides/roche ; renonce si un passage serait condamné
   ou si un marqueur (loot, ennemi, porte) serait enfoui.
   Retourne le plan de creusage créé, sinon null. */
function buildSideVault(g, rng, opts) {
  const xMin = opts.xMin, xMax = opts.xMax, yMin = opts.yMin, yMax = opts.yMax;
  const side = opts.side;
  const fis = opts.fis || [];
  const ri = (a, b) => a + Math.floor(rng() * (b - a + 1));
  const OPENC = c => c === '.' || c === '=';
  const reach = (gg, sx, sy) => {
    const seen = new Set();
    if (!gg[sy] || !OPENC(gg[sy][sx])) return seen;
    seen.add(sx + ',' + sy);
    const q = [[sx, sy]];
    while (q.length) {
      const cur = q.pop();
      for (const d2 of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cur[0] + d2[0], ny = cur[1] + d2[1];
        if (nx < xMin || nx > xMax || ny < yMin - 1 || ny > yMax + 2) continue;
        if (seen.has(nx + ',' + ny)) continue;
        if (!OPENC(gg[ny][nx])) continue;
        seen.add(nx + ',' + ny);
        q.push([nx, ny]);
      }
    }
    return seen;
  };
  let seedX = -1, seedY = -1;
  for (let y = 0; y < g.length && seedX < 0; y++) {
    for (let x = xMin; x <= xMax && seedX < 0; x++) {
      if (!g[y] || g[y][x] !== 'P') continue;
      for (let dy = -1; dy <= 1 && seedX < 0; dy++)
        for (let dx = -2; dx <= 2 && seedX < 0; dx++) {
          const yy = y + dy, xx = x + dx;
          if (g[yy] && OPENC(g[yy][xx])) { seedX = xx; seedY = yy; }
        }
    }
  }
  if (seedX < 0) return null;
  const baseReach = reach(g, seedX, seedY);
  const bw = ri(opts.bwMin || 9, opts.bwMax || 11);
  const bh = ri(opts.bhMin || 7, opts.bhMax || 9);
  const tries = [];
  for (let i = 0; i < (opts.triesN || 9); i++) {
    const b0 = ri(yMin + 3, Math.max(yMin + 3, yMax - bh - 1));
    let sc = 0;
    for (let y = b0; y <= b0 + bh - 1; y++)
      for (let x = xMin; x <= xMax; x++) if (g[y] && g[y][x] === '#') sc++;
    tries.push({ b0, sc });
  }
  tries.sort((a, b) => b.sc - a.sc);
  for (const tw of tries) {
    const by0 = tw.b0;
    const by1 = by0 + bh - 1;
    const bx0 = side < 0 ? xMin : xMax - bw + 1;
    const bx1 = side < 0 ? xMin + bw - 1 : xMax;
    const fxc = side < 0 ? bx1 : bx0;
    let ok = true;
    for (let y = Math.max(0, by0 - 1); y <= by1 + 1 && ok; y++)
      for (let x = Math.max(0, bx0 - 1); x <= bx1 + 1 && ok; x++)
        if (g[y] && g[y][x] !== undefined && g[y][x] !== '.' && g[y][x] !== '#') ok = false;
    if (!ok) continue;
    const rows = [];
    for (let fy = by0 + 2; fy <= by1 - 1; fy++) rows.push(fy);
    for (let i = rows.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = rows[i]; rows[i] = rows[j]; rows[j] = tmp;
    }
    for (const fy of rows) {
      const ax = fxc - side;
      if (!g[fy] || !OPENC(g[fy][ax]) || !OPENC(g[fy - 1][ax]) || g[fy][ax] !== '.') continue;
      let near = false;
      for (const f of fis) if (Math.abs(f[0] - fxc) <= 4 && Math.abs(f[1] - fy) <= 9) { near = true; break; }
      if (near) continue;
      const after = g.map(r => r.slice());
      for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) after[y][x] = '#';
      after[fy][fxc] = 'M';
      const seen = reach(after, seedX, seedY);
      let sealed = 0, sealedOk = true;
      for (const k2 of baseReach) {
        if (seen.has(k2)) continue;
        const pk = k2.split(',');
        const px3 = +pk[0], py3 = +pk[1];
        if (px3 >= bx0 && px3 <= bx1 && py3 >= by0 && py3 <= by1) continue;
        sealed++;
        const ch2 = g[py3][px3];
        if (ch2 !== '.' && ch2 !== '=') { sealedOk = false; break; }
      }
      if (!sealedOk || sealed > 20) continue;
      if (!seen.has(ax + ',' + fy)) continue;
      for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) g[y][x] = '#';
      g[fy][fxc] = 'M';
      const tiles = [];
      const rx0 = bx0 + 1, rx1 = bx1 - 1, ry0 = by0 + 1, ry1 = by1 - 1;
      /* Lot 8 : 3 aménagements intérieurs (plat, galerie à planche,
         piliers) pour ne pas toujours montrer la même pièce. */
      const layout = ri(0, 2);
      const planks2 = [];
      for (let y = ry0; y <= ry1; y++) for (let x = rx0; x <= rx1; x++) {
        if (layout === 2 && y >= ry0 + 1 && y <= ry1 - 1
            && (x === rx0 + 2 || x === rx1 - 2)) continue;
        tiles.push([x, y]);
      }
      if (layout === 1 && ry1 - 2 > ry0)
        for (let x = rx0 + 1; x <= rx1 - 1; x++) planks2.push([x, ry1 - 2]);
      const unfoundNow = SKILL_IDS.filter(id => !Save.data.progress.skillsFound.includes(id));
      let prize = null;
      if (unfoundNow.length && rng() < 0.5) prize = '&';
      else if (rng() < 0.55) prize = '$';
      else if (rng() < 0.5) prize = 'F';
      const loot = [];
      const lx2 = side < 0 ? rx0 + 1 : rx1 - 1;
      if (prize) loot.push({ ch: prize, x: lx2, y: ry1 });
      loot.push({ ch: 'C', x: lx2, y: ry1 - 1 });
      loot.push({ ch: 'C', x: side < 0 ? rx0 : rx1, y: ry1 - 1 });
      const plan = { tiles, planks: planks2, loot, side: true, shape: 'voute' };
      (opts.plans)[fxc + ',' + fy] = plan;
      if (opts.used) for (const t of tiles) opts.used.add(t[0] + ',' + t[1]);
      if (opts.used) opts.used.add(ax + ',' + fy);
      fis.push([fxc, fy]);
      return plan;
    }
  }
  return null;
}

/* ----------------------------------------------------------------
   Niveaux-tours : puits étroit (largeur ~ un écran) qui monte sur
   ~4 écrans de hauteur. Paliers alternés reliés par des marches
   respectant les limites de saut, couronnement avec la porte.
   Retourne null en cas d'échec (la crypte normale prend le relais). */

/* ================================================================
   LOT 8 — LEURRES : petites poches OUVERTES creusées dans le décor
   normal, dessinées comme des entrées de salles secrètes... mais
   SANS fissure et SANS butin. Le joueur ne peut plus apprendre
   "silhouette = trésor garanti".
   ================================================================ */
function carveDecoyPatterns(g, rng, annexUsed, start) {
  LAST_DECOYS = [];
  if (rng() > 0.7) return;
  const want = rng() < 0.35 ? 2 : 1;
  let made = 0;
  /* candidats : cases ouvertes bordées de roche d'un côté (comme les annexes) */
  const cands = [];
  for (let y = 6; y <= 29 && cands.length < 60; y++) {
    for (let x = 4; x <= 55 && cands.length < 60; x++) {
      if (g[y][x] !== '.' && g[y][x] !== '=') continue;
      if (Math.abs(x - (start.x + 2)) < 7) continue;
      if (g[y][x + 1] === '#') cands.push({ x, y, d: 1 });
      else if (g[y][x - 1] === '#') cands.push({ x, y, d: -1 });
    }
  }
  for (let t = 0; t < 140 && made < want; t++) {
    const cd = cands[Math.floor(rng() * cands.length)];
    if (!cd) break;
    const x = cd.x, y = cd.y;
    const dirs = [cd.d];
    for (const d of dirs) {
      const kind = Math.floor(rng() * 3);
      const w = kind === 0 ? 2 + Math.floor(rng() * 2) : 3;
      const hh = kind === 2 ? 3 : 2;
      const cells = [];
      let ok = true;
      for (let i = 1; i <= w && ok; i++) {
        const bx = x + d * i;
        for (let ry = y - hh + 1; ry <= y && ok; ry++) {
          if (bx < 3 || bx > 56 || ry < 4 || ry > 30 || g[ry][bx] !== '#') { ok = false; break; }
          for (const pk of [[bx + 1, ry], [bx - 1, ry], [bx, ry - 1], [bx, ry + 1]]) {
            const ch = g[pk[1]] ? g[pk[1]][pk[0]] : '#';
            const seedOpen = (pk[0] === x && pk[1] === y && (ch === '.' || ch === '='));
            if (ch !== '#' && !seedOpen) { ok = false; break; }
          }
          if (ok) cells.push([bx, ry]);
        }
      }
      if (!ok || cells.length < Math.max(3, w)) continue;
      let clash = false;
      for (const c of cells) if (annexUsed.has(c[0] + ',' + c[1])) clash = true;
      if (clash) continue;
      for (const c of cells) g[c[1]][c[0]] = '.';
      if (kind === 1) g[y - 1][x + d * w] = '=';
      for (const c of cells) annexUsed.add(c[0] + ',' + c[1]);
      LAST_DECOYS.push({ x, y, d, kind, n: cells.length });
      made++;
      break;
    }
  }
}

function generateTowerMap(stage, rng) {
  const W = 34, H = 64;
  const g = [];
  for (let y = 0; y < H; y++) g.push(new Array(W).fill('.'));
  const cl = (v, a, b) => v < a ? a : (v > b ? b : v);
  const ri = (a, b) => a + Math.floor(rng() * (b - a + 1));
  const plat = (x, y, w) => {
    for (let i = 0; i < w; i++) {
      const px = x + i;
      if (px >= 2 && px <= W - 3 && y >= 2 && y <= H - 3 && g[y][px] === '.') g[y][px] = '=';
    }
  };
  const fill = (x0, y0, x1, y1, ch) => {
    for (let y = Math.max(2, y0); y <= Math.min(H - 3, y1); y++)
      for (let x = Math.max(2, x0); x <= Math.min(W - 3, x1); x++) g[y][x] = ch;
  };
  const nodes = [];
  const addN = (x, y, w) => {
    const nd = { x: cl(x, 2, W - 3 - w), y: cl(y, 3, H - 4), w };
    plat(nd.x, nd.y, nd.w);
    nodes.push(nd);
    return nd;
  };

  for (let x = 2; x <= W - 3; x++) { g[H - 2][x] = '#'; g[H - 1][x] = '#'; }
  nodes.push({ x: 4, y: H - 2, w: 8 });

  if (rng() < 0.55) {
    const a = ri(13, 19);
    if (g[H - 2][a] === '#' && g[H - 2][a + 1] === '#') { g[H - 2][a] = '^'; g[H - 2][a + 1] = '^'; }
  }
  if (rng() < 0.5) fill(ri(22, 26), H - 4, ri(27, 29), H - 3, '#');

  let side = rng() < 0.5 ? 0 : 1;
  let y = H - 8;
  let prev = { x0: 4, x1: 11, y: H - 2 };
  const landings = [];
  let guard = 0;
  while (y > 12 && guard++ < 40) {
    const lw = ri(5, 7);
    const lx = side === 0 ? ri(3, 6) : W - 3 - lw - ri(0, 3);
    const rise = prev.y - y;
    if (rise < 4 || rise > 9) { y -= 1; side ^= 1; continue; }
    let lastX = prev.x0, lastY = prev.y;
    let bad = false;
    for (let s = 1; s <= 3; s++) {
      const sy2 = Math.round(prev.y - rise * s / 4);
      const sx2 = cl(Math.round(prev.x0 + (lx - prev.x0) * s / 4) - 1, 3, W - 5);
      if (lastY - sy2 > 3 || Math.abs(sx2 - lastX) > 7) { bad = true; break; }
      addN(sx2, sy2, 4);
      lastX = sx2; lastY = sy2;
    }
    if (bad || lastY - y > 3 || Math.abs(lx - lastX) > 7) { y -= 1; side ^= 1; continue; }
    addN(lx, y, lw);
    landings.push(nodes[nodes.length - 1]);
    prev = { x0: lx, x1: lx + lw - 1, y };
    side ^= 1;
    y -= ri(5, 7);
  }

  const lastLeft = prev.x0 <= W / 2;
  let fy2 = prev.y, fx2 = prev.x0, guard2 = 0;
  while (fy2 > 10 && guard2++ < 14) {
    fx2 = cl(fx2 + ri(2, 4) * (lastLeft ? 1 : -1), 3, W - 6);
    fy2 -= 2;
    if (fy2 <= 10) break;
    addN(fx2, fy2, 4);
  }
  const bW = 8;
  const bx = lastLeft ? ri(W - 11, W - 3 - bW) : ri(2, 9);
  fill(bx, 4, bx + bW - 1, 7, '#');
  addN(cl(fx2 + (bx > fx2 ? 2 : -2), 2, W - 6), 8, 4);
  addN(cl(bx + 1, 2, W - 3 - 4), 6, 4);
  const doorNode = { x: bx, y: 4, w: bW };
  nodes.push(doorNode);

  const dRow = doorNode.y - 1;
  const dx = cl(doorNode.x + Math.floor(doorNode.w / 2), 3, W - 4);
  if (g[dRow][dx] !== '.' || g[dRow + 1][dx] !== '#') return null;
  g[dRow][dx] = 'D';
  const pStart = cl(nodes[0].x + 2, 3, W - 4);
  if (g[H - 3][pStart] !== '.') return null;
  g[H - 3][pStart] = 'P';

  const pool = STAGE_ENEMY_POOL.filter(e => stage >= e.min);
  const wsum = pool.reduce((s, e) => s + e.wgt, 0);
  let n = cl(4 + Math.floor(stage * 0.7), 5, 11);
  const big2 = (stage >= 10 && stage % 5 === 0);
  const boss2 = big2 || (stage < 10 ? (stage % 3 === 0) : true);
  if (boss2) n = Math.max(3, n - 3);
  const spots = nodes.filter(nd => nd !== doorNode);
  const nearM = (x, y) => (g[y][x - 1] === 'M' || g[y][x + 1] === 'M');
  const placed = [];
  for (let i = 0; i < n && spots.length; i++) {
    for (let tries2 = 0; tries2 < 14; tries2++) {
      const nd = spots[ri(0, spots.length - 1)];
      let roll = rng() * wsum, type = pool[0];
      for (const e of pool) { roll -= e.wgt; if (roll <= 0) { type = e; break; } }
      if (nd.w < type.wide) continue;
      if (type.high && nd.y > 28) continue;
      if (type.ch === 'V' && nd.y > 27) continue;
      const tx = cl(nd.x + ri(1, Math.max(1, nd.w - 2)), 3, W - 4);
      const sup = g[nd.y][tx];
      if (sup !== '=' && sup !== '#') continue;
      if (g[nd.y - 1][tx] !== '.') continue;
      if (nearM(tx, nd.y - 1)) continue;
      if (Math.abs(tx - pStart) < 6) continue;
      let close = false;
      for (const p2 of placed) if (Math.abs(p2 - tx) < 4) { close = true; break; }
      if (close) continue;
      g[nd.y - 1][tx] = type.ch;
      placed.push(tx);
      break;
    }
  }

  /* arène de sommet : geôlier ou colosse garde l'ascension */
  let arena = null;
  if (boss2) {
    const cands = nodes.filter(nd => nd !== doorNode && nd.w >= 4 && nd.y > 7)
      .sort((a, b) => a.y - b.y);
    const free3 = cands.find(nd => {
      const bx2 = cl(nd.x + Math.floor(nd.w / 2), 3, W - 4);
      return g[nd.y - 1][bx2] === '.' && g[nd.y - 2][bx2] === '.' && g[nd.y - 3][bx2] === '.';
    });
    const free2 = cands.find(nd => {
      const bx2 = cl(nd.x + Math.floor(nd.w / 2), 3, W - 4);
      return g[nd.y - 1][bx2] === '.' && g[nd.y - 2][bx2] === '.';
    });
    arena = (big2 ? (free3 || free2) : (free3 || free2 || cands[0])) || null;
    if (arena) {
      const bx2 = cl(arena.x + Math.floor(arena.w / 2), 3, W - 4);
      if (g[arena.y - 1][bx2] !== '.') arena = null;
      else g[arena.y - 1][bx2] = big2 ? 'R' : 'B';
    }
  }

  for (let i = 0; i < ri(3, 5); i++) {
    const nd = spots[ri(0, spots.length - 1)];
    const tx = cl(nd.x + ri(0, nd.w - 1), 3, W - 4);
    if (g[nd.y - 1][tx] === '.' && !nearM(tx, nd.y - 1)) g[nd.y - 1][tx] = 'C';
  }
  for (let i = 0; i < ri(1, 2); i++) {
    const nd = spots[ri(0, spots.length - 1)];
    const tx = cl(nd.x + ri(0, nd.w - 1), 3, W - 4);
    if (g[nd.y - 1][tx] === '.' && !nearM(tx, nd.y - 1)) g[nd.y - 1][tx] = 'F';
  }
  let hi = null;
  for (const nd of spots) if (nd !== arena && (!hi || nd.y < hi.y)) hi = nd;
  if (hi) {
    const tx = cl(hi.x + 1, 3, W - 4);
    if (g[hi.y - 1][tx] === '.' && !nearM(tx, hi.y - 1)) g[hi.y - 1][tx] = '$';
  }
  const unfoundNow = SKILL_IDS.filter(id => !Save.data.progress.skillsFound.includes(id));
  if (unfoundNow.length && rng() < 0.55) {
    const nd = spots[ri(0, spots.length - 1)];
    const tx = cl(nd.x + 2, 3, W - 4);
    if (g[nd.y - 1][tx] === '.' && !nearM(tx, nd.y - 1)) g[nd.y - 1][tx] = '&';
  }
  for (let i = 0, done = 0; i < 24 && done < 10; i++) {
    const nd = spots[ri(0, spots.length - 1)];
    const tx = cl(nd.x + ri(0, nd.w - 1), 3, W - 4);
    if ((g[nd.y][tx] === '=' || g[nd.y][tx] === '#') && g[nd.y - 1][tx] === '.'
        && tx % 2 === 0 && !nearM(tx, nd.y - 1)) {
      g[nd.y - 1][tx] = 'T';
      done++;
    }
  }

  const tvSide = rng() < 0.5 ? -1 : 1;
  const tvOpt = { xMin: 2, xMax: W - 3, yMin: 8, yMax: H - 5, fis: [],
                  plans: LAST_SECRET_PLANS, used: null,
                  bwMin: 7, bwMax: 8, bhMin: 6, bhMax: 7, triesN: 22 };
  if (!buildSideVault(g, rng, Object.assign({ side: tvSide }, tvOpt))) {
    buildSideVault(g, rng, Object.assign({ side: -tvSide }, tvOpt));
  }

  return g.map(r => r.join(''));
}


/* ================================================================
   LOT 8 — BIBLIOTHÈQUE DES SALLES SECRÈTES (12 motifs)
   ----------------------------------------------------------------
   Chaque motif construit ses cellules à partir de la fissure :
   fx/fy = tuile 'M', X(i) = colonne à la profondeur i derrière le
   mur, dir = côté. Les planches doivent être un sous-ensemble des
   cellules. La boucle de placement validerai roche/périmètre/étanchéité
   comme avant ; les 3 derniers motifs utilisés sont mis de côté
   (RECENT_SECRET_SHAPES) pour ne plus jamais voir 3 fois le même.
   ================================================================*/
function _shRect(cells, X, i0, i1, y0, y1) {
  for (let i = i0; i <= i1; i++) for (let y = y0; y <= y1; y++) cells.push([X(i), y]);
}
function _shDrop(cells, X, i, y) {
  const idx = cells.findIndex(c => c[0] === X(i) && c[1] === y);
  if (idx >= 0) cells.splice(idx, 1);
}

const SECRET_SHAPES = [
  { id: 'siphon', build(a) {
      const X = a.X, ri = a.ri, fy = a.fy;
      const L = ri(2, 3), RW = ri(5, 7);
      const cells = [], planks = [];
      for (let i = 1; i <= L; i++) cells.push([X(i), fy]);
      _shRect(cells, X, L + 1, L + RW, fy - 2, fy);
      return { cells, planks,
        spots: { prize: [X(L + 3), fy - 1], c1: [X(L + 2), fy - 1], c2: [X(L + RW - 1), fy - 1] } };
    } },
  { id: 'galerie', build(a) {
      const X = a.X, ri = a.ri, fy = a.fy;
      const L = ri(2, 3);
      const cells = [], planks = [];
      for (let i = 1; i <= L; i++) { cells.push([X(i), fy]); if (i >= 2) cells.push([X(i), fy - 1]); }
      _shRect(cells, X, L + 1, L + 7, fy - 3, fy);
      for (let i = L + 3; i <= L + 5; i++) planks.push([X(i), fy - 2]);
      return { cells, planks,
        spots: { prize: [X(L + 4), fy - 3], c1: [X(L + 2), fy - 1], c2: [X(L + 6), fy - 1] } };
    } },
  { id: 'compacte', build(a) {
      const X = a.X, fy = a.fy;
      const cells = [];
      for (let i = 1; i <= 2; i++) cells.push([X(i), fy]);
      _shRect(cells, X, 3, 6, fy - 2, fy);
      return { cells, planks: [],
        spots: { prize: [X(5), fy - 1], c1: [X(4), fy - 2], c2: [X(6), fy - 1] } };
    } },
  { id: 'estrade', build(a) {
      const X = a.X, fy = a.fy;
      const cells = [];
      for (let i = 1; i <= 2; i++) cells.push([X(i), fy]);
      _shRect(cells, X, 3, 6, fy - 1, fy);
      return { cells, planks: [],
        spots: { prize: [X(5), fy - 1], c1: [X(4), fy - 1], c2: [X(6), fy - 1] } };
    } },
  { id: 'cathedrale', build(a) {
      const X = a.X, ri = a.ri, fy = a.fy;
      const RW = ri(6, 7);
      const cells = [], planks = [];
      for (let i = 1; i <= 2; i++) cells.push([X(i), fy]);
      _shRect(cells, X, 3, 2 + RW, fy - 5, fy);
      for (let i = 3; i <= 5; i++) planks.push([X(i), fy - 3]);
      for (let i = 4; i <= 6; i++) planks.push([X(i), fy - 5]);
      return { cells, planks,
        spots: { prize: [X(5), fy - 6], c1: [X(3), fy - 1], c2: [X(2 + RW), fy - 1] } };
    } },
  { id: 'doublepoche', build(a) {
      const X = a.X, fy = a.fy;
      const cells = [];
      for (let i = 1; i <= 2; i++) cells.push([X(i), fy]);
      _shRect(cells, X, 3, 6, fy - 3, fy);
      _shRect(cells, X, 8, 11, fy - 3, fy);
      cells.push([X(7), fy - 3]);
      return { cells, planks: [],
        spots: { prize: [X(10), fy - 1], c1: [X(4), fy - 1], c2: [X(9), fy - 2] } };
    } },
  { id: 'citerne', build(a) {
      const X = a.X, fy = a.fy;
      const cells = [];
      for (let i = 1; i <= 2; i++) cells.push([X(i), fy]);
      _shRect(cells, X, 3, 7, fy - 2, fy);
      _shRect(cells, X, 4, 7, fy + 1, fy + 2);
      _shDrop(cells, X, 5, fy);
      return { cells, planks: [[X(7), fy]],
        spots: { prize: [X(6), fy + 2], c1: [X(5), fy + 2], c2: [X(3), fy - 1] } };
    } },
  { id: 'alveoles', build(a) {
      const X = a.X, fy = a.fy;
      const cells = [];
      for (let i = 1; i <= 2; i++) cells.push([X(i), fy]);
      _shRect(cells, X, 3, 5, fy - 1, fy);
      _shRect(cells, X, 4, 6, fy - 3, fy - 2);
      _shRect(cells, X, 5, 7, fy - 5, fy - 4);
      return { cells, planks: [],
        spots: { prize: [X(6), fy - 5], c1: [X(5), fy - 3], c2: [X(4), fy - 1] } };
    } },
  { id: 'scouloir', build(a) {
      const X = a.X, fy = a.fy;
      const cells = [];
      for (let i = 1; i <= 2; i++) cells.push([X(i), fy]);
      cells.push([X(3), fy], [X(3), fy - 1], [X(3), fy - 2]);
      _shRect(cells, X, 4, 9, fy - 2, fy - 2);
      cells.push([X(9), fy - 1]);
      _shRect(cells, X, 10, 12, fy - 1, fy);
      return { cells, planks: [],
        spots: { prize: [X(11), fy - 1], c1: [X(5), fy - 2], c2: [X(12), fy - 1] } };
    } },
  { id: 'piliers', build(a) {
      const X = a.X, ri = a.ri, fy = a.fy;
      const RW = ri(7, 8);
      const cells = [];
      for (let i = 1; i <= 2; i++) cells.push([X(i), fy]);
      _shRect(cells, X, 3, 2 + RW, fy - 3, fy);
      const p2 = Math.min(2 + RW - 1, 8);
      for (const py2 of [fy - 2, fy - 1]) { _shDrop(cells, X, 4, py2); _shDrop(cells, X, p2, py2); }
      return { cells, planks: [],
        spots: { prize: [X(3), fy - 1], c1: [X(5), fy - 1], c2: [X(2 + RW), fy - 1] } };
    } },
  { id: 'vestibule', build(a) {
      const X = a.X, fy = a.fy;
      const cells = [];
      cells.push([X(1), fy]);
      _shRect(cells, X, 2, 4, fy - 6, fy);
      return { cells, planks: [[X(3), fy - 2], [X(2), fy - 4]],
        spots: { prize: [X(3), fy - 6], c1: [X(2), fy - 3], c2: [X(4), fy - 1] } };
    } },
  { id: 'ampoule', build(a) {
      const X = a.X, fy = a.fy;
      const cells = [];
      for (let i = 1; i <= 2; i++) cells.push([X(i), fy]);
      _shRect(cells, X, 3, 7, fy - 3, fy);
      /* arrondi : on ne retire que les épaules (le sol reste plat) */
      for (const [ix, iy] of [[3, fy - 3], [7, fy - 3]]) _shDrop(cells, X, ix, iy);
      return { cells, planks: [],
        spots: { prize: [X(5), fy - 2], c1: [X(4), fy - 1], c2: [X(6), fy - 1] } };
    } },
];

function generateStageMap(stage, seed) {
  LAST_SECRET_PLANS = {};
  const rng = mulberry32((((seed >>> 0) * 2654435761) ^ (stage * 40503)) >>> 0);
  const bigBossStage = (stage >= 10 && stage % 5 === 0);
  const bossStage = bigBossStage || (stage < 10 ? (stage % 3 === 0) : true);
  if (stage >= 3 && rng() < 0.22 && !LAST_MAP_WAS_TOWER) {
    const tw = generateTowerMap(stage, rng);
    if (tw) { LAST_MAP_WAS_TOWER = true; return tw; }
  }
  LAST_MAP_WAS_TOWER = false;
  const W = 60, H = 34;
  const g = [];
  for (let y = 0; y < H; y++) g.push(new Array(W).fill('.'));
  const cl = (v, a, b) => v < a ? a : (v > b ? b : v);
  const rint = (a, b) => a + Math.floor(rng() * (b - a + 1));
  const pick = arr => arr[Math.floor(rng() * arr.length)];
  const fill = (x0, y0, x1, y1, ch) => {
    for (let y = Math.max(2, y0); y <= Math.min(31, y1); y++)
      for (let x = Math.max(2, x0); x <= Math.min(57, x1); x++) g[y][x] = ch;
  };
  const put = (x, y, ch) => { if (x >= 2 && x <= 57 && y >= 2 && y <= 31) g[y][x] = ch; };

  const plat = (x, y, w) => {
    for (let i = 0; i < w; i++) {
      const px = x + i;
      if (px >= 2 && px <= 57 && y >= 2 && y <= 31 && g[y][px] === '.') g[y][px] = '=';
    }
  };

  const free = (x, y, w) => {
    if (y < 4 || y > 30 || x < 2 || x + w - 1 > 57) return false;
    for (let i = 0; i < w; i++) {
      if (g[y][x + i] !== '.') return false;
      if (g[y - 1][x + i] === '#') return false;
    }
    return true;
  };
  const pit = (x0, x1) => {
    const a = Math.max(2, Math.min(x0, x1)), b = Math.min(57, Math.max(x0, x1));
    for (let x = a; x <= b; x++) if (g[31][x] === '#') g[31][x] = '^';
  };
  const addNode = (x, y, w, extra) => {
    const nd = Object.assign({ x: cl(x, 2, 57 - w), y: cl(y, 4, 30), w }, extra || {});
    plat(nd.x, nd.y, nd.w);
    nodes.push(nd);
    return nd;
  };

  fill(2, 31, 57, 31, '#');
  for (let x = 2; x <= 57; x++) g[32][x] = '#';

  const nodes = [];
  const branches = [];
  const arch = pick(['zigzag', 'etages', 'puits', 'salle', 'falaise', 'crypte']);
  let doorNode = null;

  /* ============ ARCHÉTYPE 1 : ZIGZAG — couloir bas, mur percé
     d'un passage, montée, traversée, redescente puis escalade
     finale vers la porte haute (les REMPARTS) ============*/
  if (arch === 'zigzag') {
    const wallX = rint(27, 33);
    const gapY = rint(23, 26);
    fill(wallX, 12, wallX + 1, 30, '#');
    fill(wallX, gapY - 2, wallX + 1, gapY, '.');
    nodes.push({ x: 4, y: 31, w: 10 });
    pit(rint(10, 12), rint(13, 15));

    let sy = 29, sx = wallX - 8;
    while (sy > gapY + 1) {
      addNode(Math.min(sx, wallX - 5), sy, 4);
      sx += rint(2, 3); sy -= 2;
    }
    addNode(wallX - 4, gapY + 1, 4);
    addNode(wallX + 2, gapY + 1, 4);
    nodes.push({ x: wallX + 3, y: 31, w: 10 });
    pit(rint(38, 42), rint(41, 44));

    const doorY = rint(13, 18);
    let cx2 = wallX + 4, cy2 = 28, guard = 0;
    while (cy2 > doorY && guard++ < 8) {
      addNode(cx2, cy2, rint(3, 5));
      cx2 = Math.min(cx2 + rint(3, 5), 46);
      cy2 -= rint(2, 3);
    }
    doorNode = { x: 46, y: cl(cy2, 12, 20), w: 11 };
    plat(doorNode.x, doorNode.y, doorNode.w);
    nodes.push(doorNode);
  }

  /* ============ ARCHÉTYPE 2 : ÉTAGES — plancher intermédiaire
     percé de deux trappes aux extrémités opposées : montée par la
     gauche, traversée du niveau supérieur, descente à droite (les
     CACHOTS) ============*/
  if (arch === 'etages') {
    const midY = rint(20, 21);
    const openL = rint(5, 9), openR = rint(44, 47);
    fill(2, midY, 57, midY + 1, '#');
    fill(openL, midY, openL + 6, midY + 1, '.');
    fill(openR, midY, openR + 6, midY + 1, '.');
    nodes.push({ x: 4, y: 31, w: 9 });

    addNode(openL + 1, 29, 3);
    addNode(openL + 3, 27, 3);
    addNode(openL + 1, 25, 3);
    addNode(openL + 3, 23, 3);

    nodes.push({ x: cl(openL + 8, 14, 20), y: midY, w: 8 });
    nodes.push({ x: 24, y: midY, w: 8 });
    nodes.push({ x: 34, y: midY, w: 8 });

    {
      const s0 = rint(27, 31);
      for (let x = s0; x < s0 + 3; x++) if (g[midY][x] === '#') g[midY][x] = '^';
    }
    pit(rint(21, 24), rint(24, 26));
    nodes.push({ x: 50, y: 31, w: 7 });

    const variant = pick(['plancher', 'sol', 'haute']);
    if (variant === 'plancher') {

      doorNode = { x: cl(openR - 8, 34, 38), y: midY, w: 6 };
    } else if (variant === 'sol') {
      doorNode = { x: 49, y: 31, w: 8 };
    } else {

      addNode(22, midY - 3, 4);
      addNode(28, midY - 5, 4);
      addNode(34, midY - 7, 4);
      addNode(40, midY - 8, 4);
      doorNode = { x: 46, y: midY - 8, w: 10 };
      plat(doorNode.x, doorNode.y, doorNode.w);
    }
    nodes.push(doorNode);
  }

  /* ============ ARCHÉTYPE 3 : PUITS — fosse centrale de piques,
     pont haut en plateformes, passerelle basse risquée, porte sur
     une estrade (le PUITS DES NOYÉS) ============*/
  if (arch === 'puits') {
    const shaftL = rint(16, 19);
    const shaftR = shaftL + rint(17, 21);
    pit(shaftL, shaftR);
    nodes.push({ x: 4, y: 31, w: 9 });

    const topY = rint(17, 20);
    let ux = 4, uy = 28;
    while (uy > topY) {
      addNode(ux, uy, 4);
      ux = ux === 4 ? 8 : 4;
      uy -= 2;
    }

    let bx = shaftL - 5, by = cl(topY + rint(0, 3), 18, 23);
    while (bx < shaftR - 3) {
      addNode(bx, by, 5);
      bx += rint(4, 6);
      by = cl(by + rint(-2, 2), 15, 25);
    }
    addNode(Math.min(shaftR + 1, 46), by, 5);

    const dY = cl(by + rint(-2, 2), 17, 25);
    doorNode = { x: cl(shaftR + 5, 45, 47), y: dY, w: 10 };
    plat(doorNode.x, doorNode.y, doorNode.w);
    nodes.push(doorNode);
    nodes.push({ x: 50, y: 31, w: 7 });

    let lx = shaftL + 2, ly = 29;
    while (lx < shaftR - 4) {
      addNode(lx, ly, 4);
      lx += rint(4, 6);
      ly = ly === 29 ? 28 : 29;
    }
  }

  /* ============ ARCHÉTYPE 4 : SALLE — cathédrale : chœur massif
     central, galeries latérales, ponts, rosace au-dessus (la
     CHAPELLE ROUGE) ============*/
  if (arch === 'salle') {
    const chL = rint(21, 25), chW = rint(10, 13), chR = chL + chW;
    const chY = rint(24, 27);
    const brY = chY - 2;
    const galY = brY - 3;
    fill(chL, chY, chR, 30, '#');
    nodes.push({ x: 4, y: 31, w: 9 });
    pit(rint(12, 15), rint(15, 17));

    addNode(5, 27, 4);
    addNode(10, 25, 4);
    addNode(5, 23, 4);
    addNode(10, 21, 4);
    if (free(3, galY, 7)) { plat(3, galY, 7); nodes.push({ x: 3, y: galY, w: 7 }); }

    addNode(12, brY, 4);
    addNode(17, brY, 4);
    nodes.push({ x: chL + 2, y: chY, w: Math.max(4, chW - 4) });
    addNode(cl(chR + 2, 34, 40), brY, 4);
    addNode(cl(chR + 6, 39, 45), galY, 4);
    if (free(50, galY, 7)) { plat(50, galY, 7); nodes.push({ x: 50, y: galY, w: 7 }); }
    pit(rint(44, 46), rint(47, 48));
    nodes.push({ x: 50, y: 31, w: 7 });
    const variant = pick(['galerie', 'sol', 'sommet']);
    if (variant === 'galerie' && g[galY][50] === '=' && g[galY][54] === '=') {
      doorNode = { x: 50, y: galY, w: 7 };
    } else if (variant === 'sol' || variant === 'galerie') {
      doorNode = { x: 50, y: 31, w: 7 };
    } else {

      addNode(chL + 2, chY - 3, 4);
      addNode(chL + 6, chY - 6, 4);
      doorNode = { x: cl(chL + 2, 26, 30), y: chY - 6, w: 8 };
      plat(doorNode.x, doorNode.y, doorNode.w);
    }
    nodes.push(doorNode);
  }

  /* ============ ARCHÉTYPE 5 : FALAISE — grand mur gauche gravi
     en escalier serré, îlots traversants au-dessus d'une fosse,
     contre-bas risqué, porte sur un bastion à droite (la POTERNE
     EFFONDRIÉE) ============*/
  if (arch === 'falaise') {
    fill(2, 8, 5, 30, '#');
    nodes.push({ x: 6, y: 31, w: 9 });
    pit(rint(16, 18), rint(20, 23));
    let sy2 = 28, sx2 = 7;
    while (sy2 > 10) {
      addNode(sx2, sy2, 4);
      sx2 = sx2 === 7 ? 11 : 7;
      sy2 -= 3;
    }
    addNode(16, 12, 4);
    addNode(22, 14, 4);
    addNode(28, 12, 4);
    addNode(34, 14, 4);
    addNode(40, 12, 4);
    addNode(20, 24, 4);
    addNode(26, 22, 4);
    addNode(32, 24, 4);
    addNode(37, 21, 4);
    addNode(41, 18, 4);
    addNode(45, 15, 3);
    addNode(45, 12, 3);
    fill(48, 10, 52, 24, '#');
    doorNode = { x: 49, y: 10, w: 8 };
    nodes.push(doorNode);
    nodes.push({ x: 50, y: 31, w: 7 });
  }

  /* ============ ARCHÉTYPE 6 : CRYPTE — galerie haute posée sur une
     dalle percée d'une trappe, crypte basse à piliers et piques,
     remontée par plateformes sous la trappe, porte au fond de la
     galerie (LE CLOÎTRE NOYÉ) ============*/
  if (arch === 'crypte') {
    fill(8, 20, 57, 21, '#');
    fill(25, 20, 30, 21, '.');
    nodes.push({ x: 4, y: 31, w: 8 });
    pit(14, 19);
    for (let x = 10; x <= 20; x += 5) fill(x, 28, x + 1, 30, '#');
    for (let x = 34; x <= 48; x += 5) fill(x, 29, x + 1, 30, '#');
    addNode(12, 27, 4);
    addNode(19, 27, 4);
    addNode(27, 27, 4);
    addNode(38, 27, 4);
    addNode(46, 27, 4);
    nodes.push({ x: 50, y: 31, w: 7 });
    addNode(4, 28, 4);
    addNode(4, 25, 4);
    addNode(4, 22, 4);
    nodes.push({ x: 8, y: 19, w: 8 });
    addNode(25, 24, 3);
    addNode(25, 22, 3);
    addNode(20, 17, 4);
    addNode(26, 15, 4);
    addNode(32, 16, 4);
    addNode(38, 17, 4);
    addNode(44, 16, 4);
    doorNode = { x: 50, y: 17, w: 8 };
    plat(doorNode.x, doorNode.y, doorNode.w);
    nodes.push(doorNode);
  }

  /* ============ HABILLAGE COMMUN (tous archétypes) ============*/

  for (let b = 0; b < rint(3, 5); b++) {
    const m = nodes[rint(1, nodes.length - 1)];
    const bw = rint(3, 4);
    const bx = cl(m.x + rint(-6, 5), 3, 57 - bw);
    const by = cl(m.y - rint(2, 3), 5, 29);
    if (free(bx, by, bw)) {
      plat(bx, by, bw);
      branches.push({ x: bx, y: by, w: bw });
    }
  }

  const start = nodes[0];
  put(cl(start.x + 2, 3, 55), start.y - 1, 'P');

  {
    const dRow = doorNode.y - 1;
    let dx = cl(doorNode.x + Math.floor(doorNode.w / 2), 6, 55);
    for (const cand of [dx, dx - 1, dx + 1, dx - 2, dx + 2]) {
      const c = cl(cand, 3, 56);
      const sup = g[dRow + 1][c];
      if ((sup === '=' || sup === '#') && g[dRow][c] === '.' && g[dRow - 1][c] === '.') {
        dx = c; break;
      }
    }
    if (g[dRow + 1][dx] !== '#' && g[dRow + 1][dx] !== '=') g[dRow + 1][dx] = '=';
    put(dx, dRow, 'D');
  }

  let bossPlaced = false;
  if (bigBossStage) {
    for (const cand of [doorNode.x + 1, doorNode.x + 2, doorNode.x + 3, doorNode.x, doorNode.x - 1]) {
      const bx = cl(cand, 3, 54);
      if (g[doorNode.y - 1][bx] === '.' && g[doorNode.y][bx] !== '.'
          && g[doorNode.y - 2][bx] === '.' && g[doorNode.y - 3][bx] === '.') {
        put(bx, doorNode.y - 1, 'R');
        bossPlaced = true;
        break;
      }
    }
  }
  if (!bossPlaced && bossStage) {
    for (const cand of [doorNode.x + 1, doorNode.x + 2, doorNode.x + 3, doorNode.x]) {
      const bx = cl(cand, 3, 54);
      if (g[doorNode.y - 1][bx] === '.' && g[doorNode.y][bx] !== '.') {
        put(bx, doorNode.y - 1, 'B');
        break;
      }
    }
  }

  const pool = STAGE_ENEMY_POOL.filter(e => stage >= e.min);
  const wsum = pool.reduce((s, e) => s + e.wgt, 0);
  let n = cl(5 + Math.floor(stage * 0.8), 6, 13);
  if (bigBossStage) n = Math.max(3, n - 5);
  else if (bossStage) n = Math.max(4, n - 3);
  const spots = nodes.filter((nd, i) => i > 0 && nd !== doorNode);
  const placed = [];
  for (let i = 0; i < n && spots.length; i++) {
    for (let tries = 0; tries < 14; tries++) {
      const nd = spots[rint(0, spots.length - 1)];
      let roll = rng() * wsum, type = pool[0];
      for (const e of pool) { roll -= e.wgt; if (roll <= 0) { type = e; break; } }
      if (nd.w < type.wide) continue;
      if (type.high && nd.y > 28) continue;
      if (type.ch === 'V' && nd.y > 27) continue;
      const tx = cl(nd.x + rint(1, Math.max(1, nd.w - 2)), 3, 55);
      const sup = g[nd.y][tx];
      if (sup !== '=' && sup !== '#') continue;
      if (g[nd.y - 1][tx] !== '.') continue;
      if (Math.abs(tx - (start.x + 2)) < 8) continue;
      let close = false;
      for (const p of placed) if (Math.abs(p - tx) < 4) { close = true; break; }
      if (close) continue;
      put(tx, nd.y - 1, type.ch);
      placed.push(tx);
      break;
    }
  }

  const bCopy = branches.slice();
  for (let i = 0; i < Math.min(rint(1, 2), bCopy.length); i++) {
    const br = bCopy.splice(rint(0, bCopy.length - 1), 1)[0];
    const tx = cl(br.x + Math.floor(br.w / 2), 3, 55);
    if (g[br.y - 1][tx] === '.') put(tx, br.y - 1, 'C');
  }
  for (let i = 0; i < rint(1, 2); i++) {
    const nd = nodes[rint(2, nodes.length - 1)];
    const tx = cl(nd.x + rint(0, Math.max(0, nd.w - 1)), 3, 55);
    if (g[nd.y - 1][tx] === '.') put(tx, nd.y - 1, 'F');
  }


  let secretTookPlan = false;
  const annexUsed = new Set();
  const placedFis = [];
  {
    const roll = rng();
    const want = roll < 0.2 ? 2 : (roll < 0.75 ? 1 : (stage % 2 === 0 ? 1 : 0));
    const unfoundNow = SKILL_IDS.filter(id => !Save.data.progress.skillsFound.includes(id));
    let made = 0;
    const OPENC = c => c === '.' || c === '=';
    const reach = (gg, sx, sy) => {
      const seen = new Set();
      if (!gg[sy] || !OPENC(gg[sy][sx])) return seen;
      seen.add(sx + ',' + sy);
      const q2 = [[sx, sy]];
      while (q2.length) {
        const cur = q2.pop();
        for (const d2 of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cur[0] + d2[0], ny = cur[1] + d2[1];
          if (nx < 2 || nx > 57 || ny < 2 || ny > 32 || seen.has(nx + ',' + ny)) continue;
          if (!OPENC(gg[ny][nx])) continue;
          seen.add(nx + ',' + ny);
          q2.push([nx, ny]);
        }
      }
      return seen;
    };
    let seedX = -1, seedY = -1;
    for (let x = start.x; x <= start.x + start.w && seedX < 0; x++) {
      if (g[start.y - 1] && OPENC(g[start.y - 1][x])) { seedX = x; seedY = start.y - 1; }
    }
    const baseReach = seedX >= 0 ? reach(g, seedX, seedY) : new Set();
    const cands = [];
    for (let sy = 5; sy <= 30; sy++) {
      for (let sx = 4; sx <= 55; sx++) {
        if (g[sy][sx] !== '#') continue;
        if (OPENC(g[sy][sx - 1])) cands.push({ fx: sx, fy: sy, dir: 1 });
        else if (OPENC(g[sy][sx + 1])) cands.push({ fx: sx, fy: sy, dir: -1 });
      }
    }
    for (const cd of cands) {
      let sc = 0;
      for (let yy = Math.max(2, cd.fy - 4); yy <= Math.min(32, cd.fy + 4); yy++)
        for (let xx = Math.max(2, cd.fx - 8); xx <= Math.min(57, cd.fx + 8); xx++)
          if (g[yy][xx] === '#') sc++;
      cd.score = sc;
    }
    cands.sort((a, b) => b.score - a.score);
    for (const cd of cands) {
      if (made >= want) break;
      let fisClose = false;
      for (const pf of placedFis) {
        if (Math.abs(pf.x - cd.fx) <= 3 && Math.abs(pf.y - cd.fy) <= 9) { fisClose = true; break; }
      }
      if (fisClose) continue;
      if (rng() < 0.3 && (made > 0 || stage % 2 === 1)) continue;
      const dir = cd.dir, fxc = cd.fx, fyc = cd.fy;
      if (Math.abs(fxc - start.x) < 6) continue;
      const fy = fyc, fx = fxc;
      const X = i => fx + dir * i;
      /* Lot 8 : pioche dans la bibliothèque de motifs en évitant les
         3 derniers utilisés (plus jamais 3 fois la même salle). */
      let bag = SECRET_SHAPES.filter(sh => !RECENT_SECRET_SHAPES.includes(sh.id));
      if (!bag.length) bag = SECRET_SHAPES;
      bag = bag.slice();
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = bag[i]; bag[i] = bag[j]; bag[j] = tmp;
      }
      for (const shape of bag) {
        const built = shape.build({ fx, fy, dir, X, ri: rint, cl, rng });
        if (!built) continue;
        const cells = built.cells, planks = built.planks;
        let ok = true;
        for (const c of cells) {
          if (c[0] < 3 || c[0] > 56 || c[1] < 4 || c[1] > 30) { ok = false; break; }
          const ch = g[c[1]][c[0]];
          if (ch !== '#' && ch !== '.') { ok = false; break; }
        }
        if (!ok) continue;
        for (const c of planks) {
          if (!cells.some(q => q[0] === c[0] && q[1] === c[1])) { ok = false; break; }
        }
        if (!ok) continue;
        const inSet = new Set(cells.map(c => c[0] + ',' + c[1]));
        inSet.add(fx + ',' + fy);
        const perim = [];
        for (const c of cells) {
          for (const d2 of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
            const nx = c[0] + d2[0], ny = c[1] + d2[1];
            const k2 = nx + ',' + ny;
            if (inSet.has(k2)) continue;
            inSet.add(k2);
            const ch = g[ny] ? g[ny][nx] : '#';
            if (ch === '#') continue;
            if (ch !== '.' && ch !== '=') { ok = false; break; }
            perim.push([nx, ny]);
          }
          if (!ok) break;
        }
        if (!ok) continue;
        let clash = false;
        for (const c of cells) if (annexUsed.has(c[0] + ',' + c[1])) { clash = true; break; }
        if (!clash) for (const c of perim) if (annexUsed.has(c[0] + ',' + c[1])) { clash = true; break; }
        if (clash) continue;
        if (perim.some(c => c[0] === fx - dir && Math.abs(c[1] - fy) <= 1)) continue;
        if (!OPENC(g[fy][fx - dir])) continue;
        if (seedX < 0) break;
        const after = g.map(r => r.slice());
        for (const c of cells) after[c[1]][c[0]] = '.';
        for (const c of planks) after[c[1]][c[0]] = '=';
        after[fy][fx] = 'M';
        for (const c of perim) after[c[1]][c[0]] = '#';
        const seenA = reach(after, seedX, seedY);
        let sealed = 0, sealedOk = true;
        for (const k2 of baseReach) {
          if (seenA.has(k2)) continue;
          sealed++;
          const pk = k2.split(',');
          const ch2 = g[+pk[1]][+pk[0]];
          if (ch2 !== '.' && ch2 !== '=') { sealedOk = false; break; }
        }
        if (!sealedOk || sealed > 20) continue;
        if (!seenA.has((fx - dir) + ',' + fy)) continue;
        for (const c of perim) g[c[1]][c[0]] = '#';
        g[fy][fx] = 'M';
        for (const c of cells) annexUsed.add(c[0] + ',' + c[1]);
        for (const c of perim) annexUsed.add(c[0] + ',' + c[1]);
        annexUsed.add(fx + ',' + fy);
        annexUsed.add((fx - dir) + ',' + fy);
        for (const c of cells) g[c[1]][c[0]] = '#';
        const carve = cells.map(c => [c[0], c[1]]);
        const loot = [];
        let prize = null;
        if (unfoundNow.length && rng() < 0.55) prize = '&';
        else if (rng() < 0.5) prize = '$';
        else if (rng() < 0.55) prize = 'F';
        if (prize && built.spots.prize) loot.push({ ch: prize, x: built.spots.prize[0], y: built.spots.prize[1] });
        if (built.spots.c1) loot.push({ ch: 'C', x: built.spots.c1[0], y: built.spots.c1[1] });
        if (built.spots.c2) loot.push({ ch: 'C', x: built.spots.c2[0], y: built.spots.c2[1] });
        if (prize === '&') secretTookPlan = true;
        LAST_SECRET_PLANS[fx + ',' + fy] = { tiles: carve, planks, loot, shape: shape.id };
        RECENT_SECRET_SHAPES.push(shape.id);
        if (RECENT_SECRET_SHAPES.length > 3) RECENT_SECRET_SHAPES.shift();
        placedFis.push({ x: fx, y: fy, dir });
        made++;
        break;
      }
    }
  }

  /* Voute latérale garantie : massif plein collé à un bord (comme la
     salle secrète du hub), percé d'une fissure 'M'. Étages impairs =
     tentative systématique, pairs = 35% de chance. */
  {
    const fis = [];
    for (let y = 2; y <= 31; y++) for (let x = 2; x <= 57; x++) if (g[y][x] === 'M') fis.push([x, y]);
    if (stage % 2 === 1 || rng() < 0.35) {
      const order = rng() < 0.5 ? [-1, 1] : [1, -1];
      for (const sdir of order) {
        const vp = buildSideVault(g, rng, { xMin: 2, xMax: 57, yMin: 5, yMax: 30, side: sdir,
                                            fis, plans: LAST_SECRET_PLANS, used: annexUsed });
        if (vp) {
          if (vp.loot.some(l => l.ch === '&')) secretTookPlan = true;
          break;
        }
      }
    }
  }

  /* Leurres : silhouettes de salles secrètes sans fissure. */
  carveDecoyPatterns(g, rng, annexUsed, start);

  {
    let wn = null;
    for (const nd of nodes) {
      if (nd === doorNode || nd.y < 6) continue;
      if (Math.abs(nd.x - start.x) < 6) continue;
      if (g[nd.y - 1][cl(nd.x + 1, 3, 55)] !== '.') continue;
      if (annexUsed.has(cl(nd.x + 1, 3, 55) + ',' + (nd.y - 1))) continue;
      if (!wn || nd.y < wn.y) wn = nd;
    }
    if (wn) put(cl(wn.x + 1, 3, 55), wn.y - 1, '$');
    if (!secretTookPlan) {
      const br = branches.find(b => g[b.y - 1][cl(b.x + 1, 3, 55)] === '.'
        && !annexUsed.has(cl(b.x + 1, 3, 55) + ',' + (b.y - 1)));
      if (br) put(cl(br.x + 1, 3, 55), br.y - 1, '&');
    }
  }

  if (rng() < 0.75 || (stage % 2 === 0 && Object.keys(LAST_SECRET_PLANS).length === 0)) {
    for (let tries = 0; tries < 80; tries++) {
      const px = rint(8, 50);
      if (Math.abs(px - (start.x + 2)) < 10) continue;
      let ok = true;
      for (let x = px - 1; x <= px + 1; x++) {
        if (g[31][x] !== '#' || g[32][x] !== '#') ok = false;
        if (g[29][x] !== '.' || g[30][x] !== '.') ok = false;
      }

      for (let x = px - 2; x <= px + 2; x++) {
        const above = g[30][x];
        if ('DBTCF$&PM'.includes(above)) ok = false;
      }
      if (!ok) continue;
      for (let x = px - 1; x <= px + 1; x++) { g[31][x] = 'W'; g[32][x] = '.'; }
      g[32][px] = 'C';
      if (rng() < 0.5) g[32][px - 1 >= 3 ? px - 1 : px + 1] = 'F';
      break;
    }
  }


  /* Dressage : piliers bas sur le sol (couloirs brisés, couvertures) */
  {
    const doorCx = cl(doorNode.x + Math.floor(doorNode.w / 2), 3, 55);
    for (let i = 0, done = 0; i < 8 && done < rint(1, 3); i++) {
      const px2 = rint(9, 51);
      if (Math.abs(px2 - (start.x + 2)) < 8 || Math.abs(px2 - doorCx) < 5) continue;
      if (g[31][px2] !== '#') continue;
      let usedHit = false;
      for (let y = 26; y <= 30; y++) if (annexUsed.has(px2 + ',' + y)) usedHit = true;
      if (usedHit) continue;
      let ok = true;
      for (let y = 26; y <= 30; y++) {
        if (g[y][px2] !== '.') ok = false;
        if ('DBTCF$&PZAGVKMEULR'.includes(g[y][px2])) ok = false;
      }
      if (!ok) continue;
      fill(px2, 29, px2, 30, '#');
      done++;
    }
  }

  {
    const cand = [];
    for (let y = 6; y <= 29; y++) {
      for (let x = 3; x <= 56; x++) {
        if (g[y][x] === '.' && (g[y + 1][x] === '#' || g[y + 1][x] === '=')
            && g[y - 1][x] !== '#' && x % 2 === 0 && !annexUsed.has(x + ',' + y)) cand.push([x, y]);
      }
    }
    for (let i = 0; i < Math.min(rint(5, 7), cand.length); i++) {
      const [tx, ty] = cand.splice(rint(0, cand.length - 1), 1)[0];
      put(tx, ty, 'T');
    }
  }

  return g.map(r => r.join(''));
}

/* ================================================================
   13bis. HUB — LE SANCTUAIRE DES BRAISES (généré par gen_hub.py)
   ----------------------------------------------------------------
   Quatre zones + salle secrète : (1) sanctuaire — choix des 2
   attaques parmi épée / arc / bouclier, (2) salle des sorts actifs
   parmi les sorts achetés, (3) portail de départ de run, (4) serments.
   Les murs séparateurs se BRISENT à la mêlée ('W'). Légende :
   '1/2/3' piédestaux d'attaque, '%' piédestal de sort, 'H' portail,
   'M' fissure de la salle secrète du mur gauche (arme aléatoire).
   ================================================================*/
const HUB_MAP = [
"########################################################################################",
"########################################################################################",
"##############...................##..............##..................##...............##",
"##############...................##..............##..................##...............##",
"##############...................##..............##..................##...............##",
"##############...................##..............##..................##...............##",
"##############...................##..............##..................##...............##",
"##############...................##..............##..................##...............##",
"##############...................##..............##..................##...............##",
"##############...................##..............##..................##...............##",
"##############...................##..............##..................##...............##",
"##############...................##..............##..................##...............##",
"##############...................##..............##..................##...............##",
"##############...................##..............##..................##...............##",
"##############...................##..............##..................##...............##",
"##############...................##..............##..................##...............##",
"##############...................##..............##..................##...............##",
"##############...................##..............##..................##...............##",
"##############...................##..............##..................##...............##",
"##############...................##..............##..................##...............##",
"##############...................##..............##..................##...............##",
"#############M...................##..............##..................##...............##",
"##############...................WW..............WW..................##.....X.........##",
"##############...........======..WW..............WW..................##....===........##",
"##############...................WW..............WW..................##..J.......Y....##",
"##############...................WW.....====.....WW.....=========....##.===.....===...##",
"##############.======............WW..............WW..................##...............##",
"##############...................WW..............WW...................................##",
"##############.TP.1....2....3..T.WWT.%.%..%..%.%TWW...T.....H.....T.....T.....T......T##",
"########################################################################################",
"########################################################################################",
"########################################################################################",
"########################################################################################",
"########################################################################################",
];

/* Salle secrète du Sanctuaire : creusée dans le mur GAUCHE, entrée par
   fissure 'M' à hauteur de double saut de la première plateforme. Le
   contenu reste masqué (tuiles '#' identiques au décor) et n'est creusé
   qu'à la casse de la fissure ; l'arme offerte est re-tirée au hasard à
   CHAQUE arrivée au hub. */
const HUB_SECRET = {
  fx: 13, fy: 21,
  px: 5 * T + 8, py: 21 * T,
  torchX: 3 * T + 8, torchY: 21 * T + 14,
  tiles: [],
};
for (let y = 18; y <= 21; y++) for (let x = 2; x <= 9; x++) HUB_SECRET.tiles.push([x, y]);
for (let y = 20; y <= 21; y++) for (let x = 10; x <= 13; x++) {
  if (!(x === 13 && y === 21)) HUB_SECRET.tiles.push([x, y]);
}
const HUB_SECRET_POOL = ['spasm', 'colosse', 'lance', 'arcguerre', 'arbalete', 'arctriple'];

/* Titres de salles du hub : bannière ré-affichée À CHAQUE entrée dans
   une zone (index 0 = salle secrète, puis seuils cx en pixels). */
const HUB_ROOMS = [
  { x: 14 * T, name: 'LE SANCTUAIRE DES BRAISES', sub: 'CHOISISSEZ VOS ARMES, PUIS DESCENDEZ' },
  { x: 34 * T, name: 'LA SALLE DES SORTS', sub: 'LIEZ DEUX SORTS AUX TOUCHES A ET E' },
  { x: 50 * T, name: 'LE PORTAIL DES BRAISES', sub: 'APPUYEZ SUR F POUR DESCENDRE' },
  { x: 71 * T, name: 'LES SERMENTS', sub: 'DIFFICULTÉ ACCRUE = CELLULES ACCRUES' },
];

/* Cheat interne (écran titre) : touche 1-9 du pavé numérique puis JOUER
   → arme de test équipée dès l'arrivée au hub. Touche 9 = aléatoire. */
const CHEAT_WEAPONS = ['sword', 'spasm', 'colosse', 'lance', 'bow', 'arcguerre', 'arbalete', 'arctriple'];

const Level = {
  W: 0, H: 0,
  grid: [],
  tilesC: null,
  spawns: { player: null, zombies: [], archers: [], goules: [], knights: [], wisps: [],
            egorgeurs: [], balistiers: [], vesperes: [],
            boss: [], bigboss: [], torches: [], cells: [], flasks: [], weapons: [], skills: [],
            door: null, hubAttacks: [], hubSkills: [], hubOaths: [], hubPortal: null },

  load(idx, seed) {

    const rows = (idx === 'HUB')
      ? HUB_MAP
      : generateStageMap(typeof idx === 'number' ? Math.max(1, idx) : 1,
                         (seed === undefined ? G.mapSeed : seed) || 1);
    this.H = rows.length;
    this.W = Math.max(...rows.map(r => r.length));
    this.grid = rows.map(r => r.padEnd(this.W, '.'));
    this.act = (idx === 'HUB') ? ACTS[0] : actOfStage(idx);
    this.biome = (idx === 'HUB') ? BIOMES[0] : biomeForStage(idx);
    this.secretPlans = (idx === 'HUB') ? {} : LAST_SECRET_PLANS;
    this.hubSecret = null;
    if (idx === 'HUB') {
      this.secretPlans[HUB_SECRET.fx + ',' + HUB_SECRET.fy] = { tiles: HUB_SECRET.tiles, planks: [], loot: [] };
      this.hubSecret = { key: HUB_SECRET.fx + ',' + HUB_SECRET.fy };
    }
    this.fissures = {};
    for (let y = 0; y < this.H; y++) {
      for (let x = 0; x < this.W; x++) if (this.grid[y][x] === 'M') this.fissures[x + ',' + y] = 3;
    }

    for (let y = 0; y < this.H; y++) {
      const row = this.grid[y].split('');
      row[0] = row[1] = '#';
      row[this.W - 2] = row[this.W - 1] = '#';
      if (y === 0 || y === 1 || y === this.H - 1) row.fill('#');
      this.grid[y] = row.join('');
    }
    this.spawns = { player: null, zombies: [], archers: [], goules: [], knights: [], wisps: [],
                    egorgeurs: [], balistiers: [], vesperes: [],
                    boss: [], bigboss: [], torches: [], cells: [], flasks: [], weapons: [], skills: [],
                    door: null, hubAttacks: [], hubSkills: [], hubOaths: [], hubPortal: null };

    for (let y = 0; y < this.H; y++) {
      for (let x = 0; x < this.W; x++) {
        const ch = this.grid[y][x];
        const px = x * T, py = y * T;
        switch (ch) {
          case 'P': this.spawns.player = { x: px + 3, y: py + 3 }; break;
          case 'Z': this.spawns.zombies.push({ x: px + 1, y: py + 1 }); break;
          case 'A': this.spawns.archers.push({ x: px + 2, y: py + 2 }); break;

          case 'G': this.spawns.goules.push({ x: px + 2, y: py + 2 }); break;
          case 'K': this.spawns.knights.push({ x: px + 2, y: py + 2 }); break;
          case 'V': this.spawns.wisps.push({ x: px + 4, y: py + 4 }); break;
          case 'E': this.spawns.egorgeurs.push({ x: px + 1, y: py + 1 }); break;
          case 'U': this.spawns.balistiers.push({ x: px + 2, y: py + 2 }); break;
          case 'L': this.spawns.vesperes.push({ x: px + 3, y: py + 4 }); break;
          case 'B': this.spawns.boss.push({ x: px + 2, y: py + 2 }); break;
          case 'R': this.spawns.bigboss.push({ x: px + 2, y: py + 2 }); break;
          case 'T': this.spawns.torches.push({ x: px + 8, y: py + 14, seed: rand(0, 10) }); break;
          case 'C': this.spawns.cells.push({ x: px + 8, y: py + 8 }); break;
          case 'F': this.spawns.flasks.push({ x: px + 5, y: py + 7 }); break;
          case '$': this.spawns.weapons.push({ x: px + 8, y: py + 8 }); break;
          case '&': this.spawns.skills.push({ x: px + 8, y: py + 8 }); break;
          case 'D': this.spawns.door = { x: px + 8, y: (y + 1) * T }; break;

          case '1': case '2': case '3':
            this.spawns.hubAttacks.push({ x: px + 8, y: py + 8, idx: +ch - 1 }); break;
          case '%': this.spawns.hubSkills.push({ x: px + 8, y: py + 8 }); break;
          case 'J': this.spawns.hubOaths.push({ x: px + 8, y: py + 8, oath: 'fer' }); break;
          case 'Y': this.spawns.hubOaths.push({ x: px + 8, y: py + 8, oath: 'faim' }); break;
          case 'X': this.spawns.hubOaths.push({ x: px + 8, y: py + 8, oath: 'abime' }); break;
          case 'H': this.spawns.hubPortal = { x: px + 8, y: (y + 1) * T }; break;

        }
      }
    }
    this.renderTiles();
    ParticleSystem.allocDecals(this.W * T, this.H * T);
  },

  at(x, y) {
    if (x < 0 || x >= this.W) return '#';
    if (y < 0) return '#';
    if (y >= this.H) return '#';
    return this.grid[y][x];
  },
  isSolid(tx, ty) { const c = this.at(tx, ty); return c === '#' || c === 'W' || c === 'M'; },
  isOneWay(tx, ty) { return this.at(tx, ty) === '='; },
  isSpike(tx, ty) { return this.at(tx, ty) === '^'; },

  renderTiles() {
    const c = makeCanvas(this.W * T, this.H * T);
    const g = c.getContext('2d');
    this.tilesC = c;

    for (let y = 0; y < this.H; y++) {
      for (let x = 0; x < this.W; x++) {
        const ch = this.grid[y][x];
        const px = x * T, py = y * T;
        if (ch === '#') this.drawStone(g, x, y, px, py);
        else if (ch === 'M') { this.drawStone(g, x, y, px, py); this.drawFissure(g, x, y, px, py); }
        else if (ch === 'W') this.drawWallTile(g, x, y, px, py);
        else if (ch === '=') this.drawPlank(g, x, y, px, py);
        else if (ch === '^') this.drawSpikes(g, px, py);
      }
    }
    this.renderDecor(g);
    for (const key in this.fissures) {
      const pr = key.split(',');
      this.drawFissureDecor(g, +pr[0] * T, +pr[1] * T, +pr[0], +pr[1]);
    }
    /* Lot 8 : les craques sont redessinées PAR-DESSUS le camouflage.
       Les os et toiles se fondent toujours dans le mur, mais la
       fissure reste lisible en toutes circonstances. */
    for (const key in this.fissures) {
      const pr = key.split(',');
      this.drawFissure(g, +pr[0], +pr[1], +pr[0] * T, +pr[1] * T);
    }
  },

  renderDecor(g) {
    for (let y = 2; y < this.H - 2; y++) {
      for (let x = 3; x < this.W - 3; x++) {
        if (this.grid[y][x] !== '.') continue;
        const h = hash2(x * 7 + 1, y * 13 + 5);
        const px = x * T, py = y * T;
        const ceil = this.at(x, y - 1) === '#';
        const floor = this.at(x, y + 1) === '#' || this.at(x, y + 1) === '=';
        if (ceil && h < 0.05) this.drawChain(g, px, py, h);
        else if (ceil && h > 0.955) this.drawWeb(g, px, py);
        else if (floor && h > 0.94 && h <= 0.955) this.drawSkulls(g, px, py, h);
        else if (floor && h > 0.925 && h <= 0.94) this.drawBones(g, px, py, h);
        else if (h > 0.965 && h <= 0.973
                 && this.at(x + 1, y) === '#' && this.at(x - 1, y) === '.'
                 && this.at(x, y - 1) !== '#') {
          this.drawBanner(g, px + T - 1, py, hash2(x, y * 3));
        } else if (h > 0.973 && h <= 0.981
                 && this.at(x - 1, y) === '#' && this.at(x + 1, y) === '.'
                 && this.at(x, y - 1) !== '#') {
          this.drawBanner(g, px - 4, py, hash2(x * 3, y));
        }
      }
    }
  },

  drawChain(g, px, py, h) {
    const len = 5 + Math.floor(h * 220) % 9;
    g.fillStyle = '#3f3562';
    g.fillRect(px + 7, py, 2, len);
    g.fillStyle = '#5f5488';
    for (let i = 1; i < len; i += 3) g.fillRect(px + 7, py + i, 2, 1);
    g.fillRect(px + 6, py + len, 4, 2);
  },

  drawWeb(g, px, py) {
    g.globalAlpha = 0.55;
    g.strokeStyle = '#6b6480';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(px + 1, py + 1); g.lineTo(px + 13, py + 1);
    g.moveTo(px + 1, py + 1); g.lineTo(px + 1, py + 13);
    g.moveTo(px + 1, py + 1); g.lineTo(px + 10, py + 10);
    g.moveTo(px + 1, py + 1); g.lineTo(px + 12, py + 6);
    g.moveTo(px + 1, py + 1); g.lineTo(px + 6, py + 12);
    g.stroke();
    g.strokeRect(px + 4, py + 4, 6, 6);
    g.globalAlpha = 1;
  },

  drawSkulls(g, px, py, h) {
    const n = 2 + Math.floor(h * 100) % 2;
    for (let i = 0; i < n; i++) {
      const ox = px + 2 + i * 5 + Math.floor(h * 40 + i * 7) % 3;
      g.fillStyle = '#a8a190';
      g.fillRect(ox, py + 11, 4, 3);
      g.fillStyle = '#14101f';
      g.fillRect(ox + 1, py + 12, 1, 1);
      g.fillRect(ox + 3, py + 12, 1, 1);
    }
  },

  drawBones(g, px, py, h) {
    g.fillStyle = '#8f86b8';
    g.fillRect(px + 3, py + 13, 8, 1);
    g.fillRect(px + 2, py + 12, 1, 2);
    g.fillRect(px + 11, py + 12, 1, 2);
    g.fillRect(px + 5 + Math.floor(h * 30) % 4, py + 11, 1, 4);
  },

  drawBanner(g, px, py, h) {
    const len = 8 + Math.floor(h * 90) % 8;
    g.fillStyle = '#6b4a2a';
    g.fillRect(px - 1, py, 7, 1);
    g.fillStyle = '#6e1030';
    g.fillRect(px, py + 1, 5, len);
    g.fillStyle = '#8e1436';
    g.fillRect(px + 1, py + 2, 3, len - 2);
    g.fillStyle = '#14101f';
    g.fillRect(px + 1 + Math.floor(h * 50) % 3, py + len - 1, 2, 2);
  },

  drawStone(g, x, y, px, py) {
    const B = this.biome || BIOMES[0];
    const r = hash2(x, y);
    g.fillStyle = r < 0.5 ? B.s0 : (r < 0.8 ? B.s1 : B.s2);
    g.fillRect(px, py, T, T);

    g.fillStyle = B.sD;
    g.fillRect(px, py + 7, T, 1);
    const off = (y % 2) ? 8 : 0;
    g.fillRect(px + ((off + 4) % T), py, 1, 7);
    g.fillRect(px + ((off + 12) % T), py + 8, 1, 8);

    if (this.at(x, y - 1) !== '#' && this.at(x, y - 1) !== 'M') {
      g.fillStyle = B.sL;
      g.fillRect(px, py, T, 2);
      g.fillStyle = B.hi;
      g.fillRect(px, py + 2, T, 1);
    }
    if (this.at(x - 1, y) !== '#') { g.fillStyle = B.lft; g.fillRect(px, py, 1, T); }
    if (this.at(x + 1, y) !== '#') { g.fillStyle = B.rt; g.fillRect(px + T - 1, py, 1, T); }
    if (this.at(x, y + 1) !== '#') { g.fillStyle = B.bt; g.fillRect(px, py + T - 1, T, 1); }

    if (r > 0.72 && this.at(x, y - 1) !== '#') {
      g.fillStyle = B.moss;
      g.fillRect(px + Math.floor(r * 8), py, 2, 2);
      g.fillRect(px + Math.floor(r * 12) % 12, py + 1, 1, 1);
    }
    for (let i = 0; i < 3; i++) {
      const h = hash2(x * 3 + i, y * 5);
      if (h < 0.35) {
        g.fillStyle = h < 0.18 ? B.d1 : B.d2;
        g.fillRect(px + Math.floor(h * 40) % T, py + Math.floor(h * 90) % T, 2, 1);
      }
    }
  },

  drawFissure(g, x, y, px, py) {
    const hp = this.fissures ? this.fissures[x + ',' + y] : undefined;
    const jT = (y % 2) ? 8 : 4, jB = (y % 2) ? 4 : 12;
    g.fillStyle = '#0d0a1e';
    if (hp === undefined || hp >= 3) {
      g.fillRect(px + jT, py + 1, 1, 6);
      g.fillRect(px + Math.min(jT, jB) - 1, py + 7, 3, 1);
      g.fillRect(px + jB, py + 8, 1, 6);
    }
    if (hp === undefined || hp >= 2) {
      g.fillRect(px + Math.max(1, jT - 4), py + 3, 1, 4);
      g.fillRect(px + Math.min(14, jB + 2), py + 9, 1, 5);
    }
    if (hp !== undefined && hp <= 1) {
      g.fillRect(px + 2, py + 7, 12, 1);
      g.fillRect(px + Math.max(2, jT - 6), py + 2, 1, 5);
      g.fillRect(px + Math.min(13, jB + 4), py + 9, 1, 6);
    }
    g.fillStyle = '#6f6591';
    g.fillRect(px + jT, py + 4, 1, 1);
    g.fillRect(px + jB, py + 10, 1, 1);
  },

  /* Camouflage : la fissure porte le même décor que les tuiles de
     mur voisines (os, toile, crânes) pour se fondre dans le mur. */
  drawFissureDecor(g, px, py, x, y) {
    const h = hash2(x * 11 + 3, y * 7 + 2);
    this.drawBones(g, px, py, h);
    if (h > 0.45) this.drawWeb(g, px, py, h);
    if (h < 0.18) this.drawSkulls(g, px, py, h);
  },

  paintTile(tx, ty) {
    if (!this.tilesC) return;
    const g = this.tilesC.getContext('2d');
    g.clearRect(tx * T, ty * T, T, T);
    const ch = this.grid[ty][tx];
    const px = tx * T, py = ty * T;
    if (ch === '#') this.drawStone(g, tx, ty, px, py);
    else if (ch === 'W') this.drawWallTile(g, tx, ty, px, py);
    else if (ch === '=') this.drawPlank(g, tx, ty, px, py);
    else if (ch === '^') this.drawSpikes(g, px, py);
    else if (ch === 'M') { this.drawStone(g, tx, ty, px, py); this.drawFissureDecor(g, px, py, tx, ty); this.drawFissure(g, tx, ty, px, py); }
  },

  drawWallTile(g, x, y, px, py) {
    this.drawStone(g, x, y, px, py);

    g.fillStyle = 'rgba(142,20,54,0.35)';
    g.fillRect(px + 2, py + 2, 12, 5);
    g.fillRect(px + 2, py + 9, 12, 5);
    g.fillStyle = '#8e1436';
    g.fillRect(px, py, T, 1);
    g.fillRect(px, py + T - 1, T, 1);
    g.fillRect(px, py, 1, T);
    g.fillRect(px + T - 1, py, 1, T);

    g.fillStyle = '#5f5488';
    g.fillRect(px + 4, py + 3, 1, 4);
    g.fillRect(px + 5, py + 7, 1, 3);
    g.fillRect(px + 10, py + 8, 1, 4);
    g.fillRect(px + 9, py + 5, 1, 3);

    g.fillStyle = '#ff2e63';
    g.fillRect(px + 1, py + 1, 1, 1);
    g.fillRect(px + T - 2, py + T - 2, 1, 1);
  },

  drawPlank(g, x, y, px, py) {

    g.fillStyle = '#3a3157';
    g.fillRect(px, py, T, 6);
    g.fillStyle = '#5a4f85';
    g.fillRect(px, py, T, 1);
    g.fillStyle = '#241d3e';
    g.fillRect(px, py + 5, T, 1);
    if (hash2(x, y) > 0.6) { g.fillStyle = '#4a3f70'; g.fillRect(px + 3, py + 2, 4, 1); }

    g.fillStyle = '#2a2440';
    g.fillRect(px + 1, py + 6, 2, 3);
    g.fillRect(px + T - 3, py + 6, 2, 3);
  },

  drawSpikes(g, px, py) {
    g.fillStyle = '#191430';
    g.fillRect(px, py + T - 3, T, 3);
    for (let i = 0; i < 4; i++) {
      const bx = px + i * 4;
      g.fillStyle = '#9aa3bd';
      g.beginPath();
      g.moveTo(bx, py + T);
      g.lineTo(bx + 2, py + 3);
      g.lineTo(bx + 4, py + T);
      g.closePath(); g.fill();
      g.fillStyle = '#e8ecff';
      g.fillRect(bx + 2, py + 3, 1, 2);
    }
  },

  draw(g) { g.drawImage(this.tilesC, 0, 0); },
};

/* ================================================================
   14. COLLISIONS AABB vs TILEMAP (résolution axe par axe)
   ================================================================*/
function rectHitsSolid(x, y, w, h) {
  const x0 = Math.floor(x / T), x1 = Math.floor((x + w - EPS) / T);
  const y0 = Math.floor(y / T), y1 = Math.floor((y + h - EPS) / T);
  for (let ty = y0; ty <= y1; ty++)
    for (let tx = x0; tx <= x1; tx++)
      if (Level.isSolid(tx, ty)) return { tx, ty };
  return null;
}

function moveEntity(e, dt) {
  e.hitWall = false;
  const maxV = Math.max(Math.abs(e.vx), Math.abs(e.vy));
  const steps = Math.max(1, Math.ceil(maxV * dt / 12));
  const sdt = dt / steps;

  for (let s = 0; s < steps; s++) {

    let nx = e.x + e.vx * sdt;
    if (e.vx !== 0) {
      const hit = rectHitsSolid(nx, e.y, e.w, e.h);
      if (hit) {
        if (e.vx > 0) nx = hit.tx * T - e.w - EPS;
        else nx = (hit.tx + 1) * T + EPS;
        e.vx = 0; e.hitWall = true;
      }
    }
    e.x = nx;

    const prevBottom = e.y + e.h;
    let ny = e.y + e.vy * sdt;
    if (s === 0) { e.onGround = false; e.onOneWay = false; }

    if (e.vy > 0) {
      const hit = rectHitsSolid(e.x, ny, e.w, e.h);
      if (hit) {
        ny = hit.ty * T - e.h - EPS;
        e.vy = 0; e.onGround = true;
      } else if (!(e.dropTimer > 0)) {

        const ty = Math.floor((ny + e.h - EPS) / T);
        const x0 = Math.floor(e.x / T), x1 = Math.floor((e.x + e.w - EPS) / T);
        for (let tx = x0; tx <= x1; tx++) {
          if (Level.isOneWay(tx, ty)) {
            const top = ty * T;
            if (prevBottom <= top + EPS + 0.5) {
              ny = top - e.h - EPS;
              e.vy = 0; e.onGround = true; e.onOneWay = true;
              break;
            }
          }
        }
      }
    } else if (e.vy < 0) {
      const hit = rectHitsSolid(e.x, ny, e.w, e.h);
      if (hit) { ny = (hit.ty + 1) * T + EPS; e.vy = 0; }
    }
    e.y = ny;
  }
}

function spikeCheck(e, isPlayer) {
  const x0 = Math.floor(e.x / T), x1 = Math.floor((e.x + e.w - EPS) / T);
  const ty = Math.floor((e.y + e.h - 2) / T);
  for (let tx = x0; tx <= x1; tx++) {
    if (Level.isSpike(tx, ty) && (e.y + e.h) > ty * T + 6) {
      if (isPlayer) {
        if (e.iframes <= 0 && e.dashT <= 0) {
          e.hurt((hasRelic('boots') ? 8 : 16) * (oathOn('abime') ? 2 : 1), -e.facing || 1);
          e.vy = -330;
        }
      } else {
        if ((e.spikeCd || 0) <= 0) {
          e.spikeCd = 0.8;
          e.hp -= 25;
          e.vy = -280;
          e.vx = -(e.dir || 1) * 60;
          ParticleSystem.blood(e.x + e.w / 2, e.y + e.h, 0, 6);
          if (e.hp <= 0) killEnemy(e);
        }
      }
      return true;
    }
  }
  return false;
}

function lineOfSight(x0, y0, x1, y1) {
  const d = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(d / 6));
  for (let i = 1; i < steps; i++) {
    const x = x0 + (x1 - x0) * i / steps;
    const y = y0 + (y1 - y0) * i / steps;
    if (Level.isSolid(Math.floor(x / T), Math.floor(y / T))) return false;
  }
  return true;
}

/* ================================================================
   15. PLAYER — "The Beheaded" (machine à états + game feel)
   ----------------------------------------------------------------
   IDLE / RUN / JUMP / FALL / DASH / ATTACK / HURT / DRINK / DEAD
   Coyote time, jump buffer, double saut, gravité dynamique,
   drop-through, dash avec i-frames + rémanences, combo 3 coups.
   ================================================================*/
class Player {
  constructor(x, y) {
    this.x = x; this.y = y;
    this.w = 10; this.h = 13;
    this.vx = 0; this.vy = 0;
    this.facing = 1;
    this.state = 'IDLE';
    this.anim = 'hero_idle';
    this.maxHp = 100; this.hp = this.maxHp;
    this.flasks = 2;

    this.equip = { main: 'sword', off: 'bow', skill1: null, skill2: null };
    this.skillCd = { 1: 0, 2: 0 };
    this.offCd = 0; this.bowCharge = -1;
    this.egideT = 0; this.xbowFlash = 0;
    this.dashCdMult = 1; this.cellsBonus = 0;

    this.onGround = false; this.onOneWay = false; this.hitWall = false;
    this.dropTimer = 0;
    this.coyote = 0; this.jumpBuf = 0; this.airJumps = 1;
    this.jumpHeld = false; this.jumpCutDone = false;

    this.dashT = 0; this.dashCd = 0; this.dashDir = 1;
    this.airDash = false; this.ghostT = 0;

    this.ledge = null;
    this.ledgeCd = 0;

    this.swingT = -1; this.swingDur = 0.22; this.combo = 0;
    this.comboTimer = 0; this.attackBuf = 0;
    this.swingId = 0; this.swingHits = new Set();
    this.swingDir = 'side';

    this.bashT = -1; this.bashDur = 0.26; this.bashCd = 0;
    this.bashHits = new Set();
    this.bashDir = 'side';
    this.guarding = false;

    this.drinkT = 0; this.drinkHealed = false;
    this.hurtT = 0; this.iframes = 0;
    this.deadT = 0; this.runT = 0; this.landSquash = 0;

    this.scarf = [];
    for (let i = 0; i < 9; i++) this.scarf.push({ x: x - i * 2, y: y + 3 });
  }

  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }

  get meleeDef() {
    const a = ARSENAL[this.equip.main], b = ARSENAL[this.equip.off];
    if (a && !a.off) return a;
    if (b && !b.off) return b;
    return null;
  }
  get bowDef() {
    const a = ARSENAL[this.equip.main], b = ARSENAL[this.equip.off];
    if (a && a.off === 'bow') return a;
    if (b && b.off === 'bow') return b;
    return null;
  }
  get xbowDef() {
    const a = ARSENAL[this.equip.main], b = ARSENAL[this.equip.off];
    if (a && a.off === 'crossbow') return a;
    if (b && b.off === 'crossbow') return b;
    return null;
  }
  get shieldDef() {
    const a = ARSENAL[this.equip.main], b = ARSENAL[this.equip.off];
    if (a && a.off === 'shield') return a;
    if (b && b.off === 'shield') return b;
    return null;
  }

  actFor(def) {
    return ARSENAL[this.equip.main] === def ? 'attack' : 'secondary';
  }
  get meleeAct() { return this.actFor(this.meleeDef); }
  get bowAct() { return this.actFor(this.bowDef); }
  get xbowAct() { return this.actFor(this.xbowDef); }
  get shieldAct() { return this.actFor(this.shieldDef); }

  headX() { return this.cx + this.facing * 1.5; }
  headY() { return this.y + (this.state === 'IDLE' ? Math.round(Math.sin(G.time * 2.2)) : 0); }

  aim() {
    if (InputHandler.hasMouse) {
      const dx = InputHandler.mouseWX() - this.cx;
      const dy = InputHandler.mouseWY() - this.cy;
      const d = Math.hypot(dx, dy);
      if (d > 4) return { dx: dx / d, dy: dy / d };
    }
    return { dx: this.facing, dy: 0 };
  }

  aimHold() {
    if (InputHandler.down('up')) return 'up';
    if (InputHandler.down('down')) return 'down';
    return 'side';
  }

  guardAngle() {
    if (InputHandler.hasMouse) {
      const dx = InputHandler.mouseWX() - this.cx;
      const dy = InputHandler.mouseWY() - this.cy;
      if (dx * dx + dy * dy > 36) return Math.atan2(dy, dx);
    }
    return this.facing > 0 ? 0 : Math.PI;
  }

  /* ================= UPDATE =================*/
  update(dt) {
    this.iframes    = Math.max(0, this.iframes - dt);
    this.hurtT      = Math.max(0, this.hurtT - dt);
    this.dashCd     = Math.max(0, this.dashCd - dt);
    this.comboTimer = Math.max(0, this.comboTimer - dt);
    this.attackBuf  = Math.max(0, this.attackBuf - dt);
    this.dropTimer  = Math.max(0, this.dropTimer - dt);
    this.landSquash = Math.max(0, this.landSquash - dt);
    this.offCd      = Math.max(0, this.offCd - dt);
    this.bashCd     = Math.max(0, this.bashCd - dt);
    this.egideT     = Math.max(0, this.egideT - dt);
    this.xbowFlash  = Math.max(0, this.xbowFlash - dt);
    this.skillCd[1] = Math.max(0, this.skillCd[1] - dt);
    this.skillCd[2] = Math.max(0, this.skillCd[2] - dt);

    if (G.state === 'DEAD') {
      this.deadT += dt;
      this.vx *= Math.max(0, 1 - 5 * dt);
      this.vy = Math.min(PHYS.MAX_FALL, this.vy + PHYS.GRAVITY * dt);
      moveEntity(this, dt);
      this.updateCosmetics(dt, true);
      this.state = 'DEAD';
      return;
    }

    this.ledgeCd = Math.max(0, this.ledgeCd - dt);
    if (this.egideT > 0) {
      smashWalls({ x: this.x - 8, y: this.y - 8, w: this.w + 16, h: this.h + 16 }, false);
    }
    if (this.ledge) {
      this.updateLedge(dt);
      if (this.ledge) {
        this.updateCosmetics(dt);
        this.pickAnim(dt);
        return;
      }
    }

    const inControl = this.hurtT <= 0 && this.drinkT <= 0;

    const nearStand = G.inHub && G.hubEnts.some(he => he.isNear && he.isNear(this));

    if (inControl && InputHandler.just('dash')
        && this.dashT <= 0 && this.dashCd <= 0 && !this.airDash) {
      let dir = (InputHandler.down('right') ? 1 : 0) - (InputHandler.down('left') ? 1 : 0);
      if (dir === 0) dir = this.facing;
      this.dashDir = dir;
      this.dashT = PHYS.DASH_TIME;
      this.dashCd = PHYS.DASH_CD * this.dashCdMult;
      if (!this.onGround) this.airDash = true;
      this.facing = dir;
      this.ghostT = 0;
      AudioSys.play('dash');
      ParticleSystem.smoke(this.cx - dir * 6, this.y + this.h, 4, 12);
    }

    if (this.dashT > 0) {
      this.dashT -= dt;
      this.vx = this.dashDir * PHYS.DASH_SPEED;
      this.vy = 0;
      this.ghostT -= dt;
      if (this.ghostT <= 0) {
        this.ghostT = 0.028;
        G.ghosts.push({ img: this.anim, x: this.x, y: this.y, flip: this.facing < 0, t: 0.24, ttl: 0.24, tint: '#35e0ff' });
      }
      if (this.dashT <= 0) this.vx = this.dashDir * PHYS.RUN_SPEED * 0.85;
    } else {

      let ax = 0;
      if (inControl) {
        if (InputHandler.down('left')) ax -= 1;
        if (InputHandler.down('right')) ax += 1;
      }
      const anchored = this.swingT >= 0 && this.onGround && this.meleeDef
        && this.combo < this.meleeDef.comboN - 1;
      if (anchored) ax = 0;

      const offSlow = this.egideT > 0 ? 0.62 : (this.bowCharge >= 0 ? 0.62 : (this.guarding ? 0.55 : 1));
      const target = ax * PHYS.RUN_SPEED * offSlow;
      const accel = this.onGround
        ? (ax !== 0 ? PHYS.RUN_ACCEL : PHYS.FRICTION)
        : (ax !== 0 ? PHYS.AIR_ACCEL : PHYS.AIR_FRICTION);
      if (this.vx < target) this.vx = Math.min(target, this.vx + accel * dt);
      else if (this.vx > target) this.vx = Math.max(target, this.vx - accel * dt);
      if (G.state === 'PLAY' && !G.inHub && actGimmick().wind) {
        this.vx = clamp(this.vx + windForce() * dt, -PHYS.RUN_SPEED * 1.4, PHYS.RUN_SPEED * 1.4);
      }
      if (ax !== 0 && this.swingT < 0 && this.dashT <= 0) this.facing = ax;

      if (InputHandler.just('jump')) this.jumpBuf = PHYS.JUMP_BUFFER;
      this.jumpHeld = InputHandler.down('jump');

      if (this.jumpBuf > 0 && this.dashT <= 0) {
        if (this.onOneWay && InputHandler.down('down') && this.vy >= 0) {
          this.dropTimer = 0.22;
          this.jumpBuf = 0;
          this.y += 2;
          this.onOneWay = false;
          ParticleSystem.smoke(this.cx, this.y + this.h, 3, 8);
        } else if (this.onGround || this.coyote > 0) {
          this.vy = PHYS.JUMP_VEL;
          this.jumpBuf = 0; this.coyote = 0; this.jumpCutDone = false;
          this.onGround = false;
          AudioSys.play('jump');
          ParticleSystem.smoke(this.cx, this.y + this.h, 4, 10);
        } else if (this.airJumps > 0) {
          this.airJumps--;
          this.vy = PHYS.JUMP_VEL * PHYS.DJUMP_MULT;
          this.jumpBuf = 0; this.jumpCutDone = false;
          AudioSys.play('djump');
          for (let i = 0; i < 8; i++) {
            ParticleSystem.spawn({
              x: this.cx + rand(-8, 8), y: this.y + this.h,
              vx: rand(-45, 45), vy: rand(15, 70),
              ttl: 0.35, size: 2, color: 'rgba(150,130,210,0.55)', shrink: true,
            });
          }
        }
      }

      if (!this.jumpHeld && this.vy < 0 && !this.jumpCutDone) {
        this.vy *= PHYS.JUMP_CUT;
        this.jumpCutDone = true;
      }
    }

    if (this.meleeDef && !nearStand && InputHandler.just(this.meleeAct)) this.attackBuf = 0.2;
    if (this.attackBuf > 0 && this.meleeDef && this.drinkT <= 0 && this.hurtT <= 0 && this.swingT < 0) {
      if (this.dashT > 0) { this.dashT = 0; this.vy = 0; }
      this.startSwing();
    }
    if (this.swingT >= 0) {
      this.swingT += dt;
      if (this.swingActive()) this.doSwingHits();
      if (this.swingT >= this.swingDur) {
        this.swingT = -1;
        this.comboTimer = 0.6;
        if (this.attackBuf > 0) this.startSwing();
      }
    }

    if (this.shieldDef) {
      if (inControl && this.hurtT <= 0 && this.bashCd <= 0 && this.bashT < 0
          && this.swingT < 0 && this.drinkT <= 0 && this.dashT <= 0
          && !nearStand && InputHandler.just(this.shieldAct)) {
        this.startBash();
      }
      this.guarding = inControl && this.bashT < 0 && this.swingT < 0
        && this.drinkT <= 0 && this.dashT <= 0 && this.hurtT <= 0
        && InputHandler.down(this.shieldAct);
    } else {
      this.guarding = false;
    }
    if (this.bashT >= 0) {
      this.bashT += dt;
      if (this.bashActive()) this.doBashHits();
      if (this.bashT >= this.bashDur) this.bashT = -1;
    }

    if (inControl && InputHandler.just('heal') && this.flasks > 0
        && this.hp < this.maxHp && this.onGround
        && this.swingT < 0 && this.dashT <= 0) {
      this.drinkT = PHYS.FLASK_TIME;
      this.drinkHealed = false;
      AudioSys.play('flask');
    }
    if (this.drinkT > 0) {
      this.drinkT -= dt;
      if (this.drinkT < PHYS.FLASK_TIME * 0.5 && !this.drinkHealed) {
        this.drinkHealed = true;
        this.flasks--;
        this.hp = Math.min(this.maxHp, this.hp + PHYS.FLASK_HEAL);
        ParticleSystem.healFx(this.cx, this.cy);
        AudioSys.play('heal');
      }
      if (Math.random() < 0.3) {
        ParticleSystem.spawn({
          x: this.cx + this.facing * 3, y: this.y - 2,
          vx: rand(-14, 14), vy: rand(-55, -20),
          ttl: 0.4, size: 1, color: '#ff8090', add: true,
        });
      }
    }

    const bowDef = this.bowDef, xbowDef = this.xbowDef;
    const chargeMax = (bowDef && bowDef.charge) || 0.85;
    if (inControl && this.hurtT <= 0 && (bowDef || xbowDef)) {
      if (bowDef) {
        const canCharge = this.offCd <= 0 && this.swingT < 0 && this.drinkT <= 0 && this.dashT <= 0;
        if (canCharge && !nearStand && InputHandler.down(this.bowAct)) {
          if (this.bowCharge < 0) { this.bowCharge = 0; AudioSys.play('charge'); }
          this.bowCharge = Math.min(chargeMax, this.bowCharge + dt);
          this.facing = this.aim().dx >= 0 ? 1 : -1;
        } else if (this.bowCharge >= 0) {

          const chg = clamp(this.bowCharge / chargeMax, 0, 1);
          this.bowCharge = -1;
          this.offCd = bowDef.cd;
          this.fireBowRelease(bowDef, chg);
        }
      } else if (xbowDef) {
        if (!nearStand && InputHandler.just(this.xbowAct) && this.offCd <= 0 && this.swingT < 0 && this.drinkT <= 0) {
          this.offCd = xbowDef.cd;
          this.xbowFlash = 0.45;
          const a = this.aim();
          this.facing = a.dx >= 0 ? 1 : -1;
          this.fireProjectile(xbowDef.dmg, 470, 1);
          this.vx -= this.facing * 46;
        }
      }
    } else if (this.bowCharge >= 0) {

      this.bowCharge = -1;
      if (bowDef) this.fireBowRelease(bowDef, 0);
    }

    if (inControl && this.dashT <= 0 && this.drinkT <= 0 && this.hurtT <= 0) {
      if (!nearStand && InputHandler.just('skill1')) this.useSkill(1);
      if (!nearStand && InputHandler.just('skill2')) this.useSkill(2);
    }

    if (this.dashT <= 0) {
      const mult = this.vy > 0 ? PHYS.GRAV_FALL_MULT : (this.jumpHeld ? 1 : 1.35);
      this.vy = Math.min(PHYS.MAX_FALL, this.vy + PHYS.GRAVITY * mult * dt);
    }

    const wasAir = !this.onGround;
    const prevVy = this.vy;
    moveEntity(this, dt);

    if (this.onGround) {
      if (wasAir && prevVy > 300) {
        ParticleSystem.smoke(this.cx, this.y + this.h, 6, 18);
        this.landSquash = 0.12;
        AudioSys.play('land');
        if (prevVy > 560) Camera.addShake(0.18);
      }
      this.airJumps = 1;
      this.airDash = false;
      this.coyote = PHYS.COYOTE;
    } else {
      this.coyote = Math.max(0, this.coyote - dt);
    }

    if (!this.onGround && this.vy > 0 && this.dashT <= 0 && this.hurtT <= 0
        && this.drinkT <= 0 && this.swingT < 0 && this.bashT < 0
        && !this.guarding && this.dropTimer <= 0 && this.ledgeCd <= 0) {
      this.tryLedgeGrab();
    }

    spikeCheck(this, true);
    this.updateCosmetics(dt);
    this.pickAnim(dt);
    this.jumpBuf = Math.max(0, this.jumpBuf - dt);
  }

  tryLedgeGrab() {

    let dir = 0;
    if (InputHandler.down('right')) dir = 1;
    else if (InputHandler.down('left')) dir = -1;
    if (dir === 0) return;

    const handY = this.y + 3;
    const ty = Math.floor(handY / T);
    const probeX = dir > 0 ? this.x + this.w + 2 : this.x - 3;
    const tx = Math.floor(probeX / T);

    const edgeOk = Level.isSolid(tx, ty) || Level.isOneWay(tx, ty);
    if (!edgeOk || Level.isSolid(tx, ty - 1)) return;
    if (Level.isSpike(tx, ty)) return;

    if (handY - ty * T > 8) return;

    const bx0 = Math.floor(this.x / T), bx1 = Math.floor((this.x + this.w - EPS) / T);
    for (let bx = bx0; bx <= bx1; bx++) {
      if (Level.isSolid(bx, ty - 1) || Level.isSolid(bx, ty - 2)) return;
    }

    if (rectHitsSolid(this.x, ty * T - 3, this.w, this.h)) return;
    const ex = this.x + dir * (this.w + 2);
    const ey = ty * T - this.h - EPS;
    if (rectHitsSolid(ex, ey, this.w, this.h)) return;

    this.ledge = {
      dir, tx, ty,
      phase: 'hang', t: 0,
      hx: dir > 0 ? tx * T : (tx + 1) * T,
      hy: ty * T,
      sx: this.x, sy: this.y,
      ex, ey,
    };
    this.vx = 0; this.vy = 0;
    this.x = dir > 0 ? tx * T - this.w - EPS : (tx + 1) * T + EPS;
    this.y = ty * T - 3;
    this.facing = dir;
    this.airJumps = 1; this.airDash = false;
    AudioSys.play('grab');
    ParticleSystem.smoke(this.ledge.hx, this.ledge.hy, 3, 8);
  }

  updateLedge(dt) {
    const L = this.ledge;
    this.vx = 0; this.vy = 0;

    if (!(Level.isSolid(L.tx, L.ty) || Level.isOneWay(L.tx, L.ty))) {
      this.ledge = null; this.ledgeCd = 0.1;
      return;
    }

    if (L.phase === 'hang') {
      L.t += dt;

      const away = (L.dir > 0 && InputHandler.down('left'))
        || (L.dir < 0 && InputHandler.down('right'));
      if (InputHandler.down('down') || away) {
        this.ledge = null;
        this.ledgeCd = 0.4;
        this.vx = away ? -L.dir * 60 : 0;
        this.vy = 30;
        return;
      }

      const toward = (L.dir > 0 && InputHandler.down('right'))
        || (L.dir < 0 && InputHandler.down('left'));
      if (InputHandler.just('jump') || InputHandler.down('up') || (toward && L.t > 0.14)) {
        L.phase = 'climb';
        L.t = 0;
        L.sx = this.x; L.sy = this.y;
        AudioSys.play('climb');
      }
      return;
    }

    const DUR = 0.34;
    L.t += dt;
    const p = Math.min(1, L.t / DUR);
    const upP = Math.min(1, p * 2);
    const fwdP = Math.max(0, p * 2 - 1);
    const easeOut = 1 - (1 - upP) * (1 - upP);
    this.y = L.sy + (L.ey - L.sy) * easeOut;
    this.x = L.sx + (L.ex - L.sx) * fwdP * fwdP;

    if (p >= 1) {
      this.x = L.ex; this.y = L.ey;
      this.ledge = null;
      this.ledgeCd = 0.25;
      this.onGround = true;
      this.coyote = PHYS.COYOTE;
      this.airJumps = 1; this.airDash = false;
      ParticleSystem.smoke(this.cx, this.y + this.h, 3, 8);
    }
  }

  updateCosmetics(dt, dead = false) {
    const s = this.scarf;
    s[0].x = this.cx - this.facing * 3;
    s[0].y = this.y + 3;
    const SEG = 2.4;
    for (let i = 1; i < s.length; i++) {
      const p = s[i];
      p.x += (-this.vx * 0.55 - this.facing * 15) * dt + Math.sin(G.time * 6 + i * 1.3) * 7 * dt;
      p.y += (34 - this.vy * 0.45) * dt + (dead ? 46 * dt : 0);
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 1; i < s.length; i++) {
        const p = s[i], q = s[i - 1];
        let dx = p.x - q.x, dy = p.y - q.y;
        const d = Math.hypot(dx, dy) || 1;
        const diff = d - SEG;
        p.x -= (dx / d) * diff;
        p.y -= (dy / d) * diff;
      }
    }
    if (!dead && Math.random() < dt * 9) {
      ParticleSystem.embers(this.headX(), this.y + 2, 1);
    }
  }

  pickAnim(dt) {
    if (this.ledge) {
      if (this.ledge.phase === 'climb') {
        this.anim = this.ledge.t < 0.17 ? 'hero_climbA' : 'hero_climbB';
        this.state = 'CLIMB';
      } else {
        this.anim = 'hero_hang';
        this.state = 'HANG';
      }
      return;
    }
    if (this.hurtT > 0) { this.anim = 'hero_jump'; this.state = 'HURT'; return; }
    if (this.drinkT > 0) { this.anim = 'hero_drink'; this.state = 'DRINK'; return; }
    if (this.swingT >= 0) { this.anim = 'hero_idle'; this.state = 'ATTACK'; return; }
    if (this.dashT > 0) { this.anim = 'hero_runB'; this.state = 'DASH'; return; }
    if (!this.onGround) {
      this.anim = this.vy < 0 ? 'hero_jump' : 'hero_fall';
      this.state = this.vy < 0 ? 'JUMP' : 'FALL';
      return;
    }
    if (Math.abs(this.vx) > 14) {
      this.state = 'RUN';
      this.runT += dt * clamp(Math.abs(this.vx) / PHYS.RUN_SPEED, 0.3, 1.4);
      this.anim = (Math.floor(this.runT / 0.09) % 2 === 0) ? 'hero_runA' : 'hero_runB';
      return;
    }
    this.anim = 'hero_idle'; this.state = 'IDLE';
  }

  startSwing() {
    const D = this.meleeDef;
    if (!D) return;
    const heavy = this.combo === D.comboN - 1;

    this.swingDir = this.aimHold();
    if (this.swingDir === 'side') this.facing = this.aim().dx >= 0 ? 1 : -1;
    this.combo = this.comboTimer > 0 ? (this.combo + 1) % D.comboN : 0;
    this.comboTimer = 0;
    this.swingDur = D.dur[this.combo];
    this.swingT = 0;
    this.swingId++;
    this.swingHits.clear();
    this.attackBuf = 0;
    const lunge = this.swingDir === 'side' ? D.lunge : (this.swingDir === 'up' && this.onGround ? -D.lunge * 0.4 : 0);
    if (this.onGround && lunge) this.vx += this.facing * lunge * (heavy ? 1.8 : 1);
    AudioSys.play('slash' + Math.min(3, this.combo + 1));
    if (this.combo === D.comboN - 1) {
      G.ghosts.push({ img: 'hero_idle', x: this.x, y: this.y, flip: this.facing < 0, t: 0.2, ttl: 0.2, tint: D.ghostTint || '#ff2e63' });
      Camera.addShake(0.22);
    }
  }

  swingActive() {
    const D = this.meleeDef;
    if (!D) return false;
    const t = this.swingT;
    const heavy = this.combo === D.comboN - 1;
    return heavy ? (t >= 0.05 && t <= this.swingDur * 0.68)
                 : (t >= 0.03 && t <= this.swingDur * 0.62);
  }

  swingRect() {
    const D = this.meleeDef;
    if (!D) return { x: 0, y: 0, w: 0, h: 0 };
    const c = this.cx, cy = this.cy;
    const heavy = this.combo === D.comboN - 1;

    if (D.thrust) {
      if (this.swingDir === 'up') {
        return { x: c - 13, y: cy - D.range - 24, w: 26, h: D.range + 24 };
      }
      if (this.swingDir === 'down') {
        if (this.onGround) {
          const w = (D.range + 8) * 2;
          return { x: c - w / 2, y: this.y + this.h - 12, w, h: 18 };
        }
        return { x: c - 13, y: this.y + this.h - 2, w: 26, h: D.range + 14 };
      }
      return this.facing > 0
        ? { x: c + 2, y: cy - 7, w: D.range, h: 14 }
        : { x: c - 2 - D.range, y: cy - 7, w: D.range, h: 14 };
    }

    if (this.swingDir === 'up') {
      const w = heavy ? 36 : 28;
      return { x: c - w / 2, y: cy - D.range - 10, w, h: D.range + 10 };
    }
    if (this.swingDir === 'down') {
      if (this.onGround) {

        const w = (D.range + 8) * 2;
        return { x: c - w / 2, y: this.y + this.h - 12, w, h: 18 };
      }
      const w = heavy ? 36 : 28;
      return { x: c - w / 2, y: this.y + this.h - 2, w, h: D.range + 4 };
    }
    if (!heavy) {
      const h = D.range > 30 ? 30 : 24;
      return this.facing > 0
        ? { x: c + 2, y: cy - h / 2, w: D.range, h }
        : { x: c - 2 - D.range, y: cy - h / 2, w: D.range, h };
    }
    return { x: c - D.range - 4, y: cy - 16, w: (D.range + 4) * 2, h: 32 };
  }

  doSwingHits() {
    const D = this.meleeDef;
    if (!D) return;
    const r = this.swingRect();
    const heavy = this.combo === D.comboN - 1;
    for (const e of G.enemies) {
      if (e.dead || this.swingHits.has(e)) continue;
      if (rectsOverlap(r, e)) {
        this.swingHits.add(e);
        const kdir = e.cx >= this.cx ? 1 : -1;
        if (this.swingDir === 'up') {

          hitEnemy(e, D.dmg[this.combo], kdir * 70, -(heavy ? 330 : 250), heavy);
        } else if (this.swingDir === 'down' && !this.onGround) {

          hitEnemy(e, D.dmg[this.combo], kdir * 120, 200, heavy);
          this.vy = -340;
          this.airJumps = 1;
          AudioSys.play('djump');
          ParticleSystem.sparks(this.cx, this.y + this.h, 0, 10);
        } else if (this.swingDir === 'down') {
          hitEnemy(e, D.dmg[this.combo], kdir * (heavy ? (D.heavyKb || 260) : 170), -60, heavy);
        } else {
          hitEnemy(e, D.dmg[this.combo], kdir * (heavy ? (D.heavyKb || 260) : 170),
                   heavy ? -235 : -135, heavy);
        }
      }
    }

    for (const a of G.arrows) {
      if (!a.dead && rectsOverlap(r, a)) {
        a.dead = true;
        ParticleSystem.sparks(a.x, a.y, sign(a.vx) || 1, 8);
        AudioSys.play('spark');
      }
    }

    smashWalls(r);
  }

  startBash() {
    const D = this.shieldDef;
    if (!D) return;
    this.bashDir = this.aimHold();
    this.bashDur = D.bash.dur;
    this.bashT = 0;
    this.bashCd = D.bash.cd;
    this.bashHits.clear();
    this.guarding = false;
    if (this.bashDir === 'side') this.facing = this.aim().dx >= 0 ? 1 : -1;
    if (this.onGround && this.bashDir === 'side') this.vx += this.facing * 95;
    if (this.onGround && this.bashDir === 'up') this.vy = Math.min(this.vy, -160);
    AudioSys.play('slash3');
    Camera.addShake(0.18);
    ParticleSystem.smoke(this.cx - this.facing * 4, this.y + this.h, 3, 10);
  }

  bashActive() {
    return this.bashT >= 0.04 && this.bashT <= this.bashDur * 0.7;
  }

  bashRect() {
    const D = this.shieldDef;
    const h = 30;

    if (this.bashDir === 'up') {
      return { x: this.cx - 16, y: this.cy - D.bash.range - 8, w: 32, h: D.bash.range + 8 };
    }
    if (this.bashDir === 'down') {
      if (this.onGround) {
        return { x: this.cx - D.bash.range - 2, y: this.y + this.h - 16, w: (D.bash.range + 2) * 2, h: 16 };
      }
      return { x: this.cx - 16, y: this.y + this.h - 2, w: 32, h: D.bash.range + 4 };
    }
    return this.facing > 0
      ? { x: this.cx + 2, y: this.cy - h / 2, w: D.bash.range, h }
      : { x: this.cx - 2 - D.bash.range, y: this.cy - h / 2, w: D.bash.range, h };
  }

  doBashHits() {
    const D = this.shieldDef;
    if (!D) return;
    const r = this.bashRect();
    for (const e of G.enemies) {
      if (e.dead || this.bashHits.has(e)) continue;
      if (rectsOverlap(r, e)) {
        this.bashHits.add(e);
        const kdir = e.cx >= this.cx ? 1 : -1;
        if (this.bashDir === 'up') {
          hitEnemy(e, D.bash.dmg, kdir * 90, -360, true, 'bash');
        } else if (this.bashDir === 'down' && !this.onGround) {
          hitEnemy(e, D.bash.dmg, kdir * 140, 220, true, 'bash');
          this.vy = -360;
          this.airJumps = 1;
          AudioSys.play('djump');
        } else if (this.bashDir === 'down') {
          hitEnemy(e, D.bash.dmg, kdir * D.bash.kb, -80, true, 'bash');
        } else {
          hitEnemy(e, D.bash.dmg, kdir * D.bash.kb, -230, true, 'bash');
        }
      }
    }

    for (const a of G.arrows) {
      if (!a.dead && rectsOverlap(r, a)) {
        a.dead = true;
        ParticleSystem.sparks(a.x, a.y, sign(a.vx) || 1, 8);
        AudioSys.play('spark');
      }
    }

    smashWalls(r);
  }

  fireBowRelease(bowDef, chg) {
    const dmg = lerp(bowDef.dmgMin, bowDef.dmgMax, chg);
    const spd = lerp(bowDef.speedMin, bowDef.speedMax, chg);
    if (bowDef.triple) {
      const a = this.aim();
      this.facing = a.dx >= 0 ? 1 : -1;
      for (const lat of bowDef.triple) {
        this.fireProjectile(dmg, spd, 0, lat, a, lat !== 0);
      }
    } else {
      this.fireProjectile(dmg, spd, 0);
    }
  }

  fireProjectile(dmg, speed, pierce, lateral = 0, dirOverride = null, quiet = false) {
    const a = dirOverride || this.aim();
    const ox = this.cx + a.dx * 8 - a.dy * lateral;
    const oy = this.cy - 2 + a.dy * 6 + a.dx * lateral;
    let dx = a.dx, dy = a.dy;

    if (!dirOverride) {
      let best = null, bestD = 190;
      for (const e of G.enemies) {
        if (e.dead) continue;
        const ex = e.cx - ox, ey = e.cy - oy;
        const d = Math.hypot(ex, ey);
        const along = ex * dx + ey * dy;
        if (d < bestD && along > 24) {
          const perp = Math.abs(ex * dy - ey * dx);
          if (perp < 30) { best = e; bestD = d; }
        }
      }
      if (best) {
        const d = Math.hypot(best.cx - ox, best.cy - oy) || 1;
        dx = (best.cx - ox) / d; dy = (best.cy - oy) / d;
      }
    }
    G.arrows.push(new Arrow(ox, oy, dx, dy, dmg, { friendly: true, speed, sprite: 'arrowP', pierce }));
    ParticleSystem.sparks(ox, oy, this.facing, 4);
    if (!quiet) {
      AudioSys.play('bolt');
      Camera.addShake(0.08);
    }
  }

  useSkill(s) {
    const id = this.equip['skill' + s];
    if (!id) return;
    const def = ARSENAL[id];
    if (this.skillCd[s] > 0) { AudioSys.play('deny'); return; }
    const lv = skillLv(id);
    this.skillCd[s] = def.cd;
    if (id === 'grenade' && lv >= 2) this.skillCd[s] = 5;
    if (id === 'onde' && lv >= 3) this.skillCd[s] = 6.5;
    if (id === 'piege' && lv >= 3) this.skillCd[s] = 4.5;
    const a = this.aim();
    if (id === 'grenade') {

      const dist = InputHandler.hasMouse
        ? clamp(Math.hypot(InputHandler.mouseWX() - this.cx,
                           InputHandler.mouseWY() - this.cy), 24, 150)
        : 110;
      const speed = 90 + dist * 0.85;
      G.skillEnts.push(new Grenade(this.cx, this.cy - 4, a.dx * speed + this.vx * 0.3,
                                   a.dy * speed * 0.55 - 235));
      AudioSys.play('throw');
    } else if (id === 'egide') {

      this.egideT = lv >= 2 ? def.dur + 0.5 : def.dur;
      AudioSys.play('block');
      ParticleSystem.sparks(this.cx, this.cy, 0, 14);
      Camera.addShake(0.12);
    } else if (id === 'tourelle') {
      G.skillEnts.push(new Turret(this.cx - this.facing * 6, this.y + this.h - 6));
      AudioSys.play('deploy');
    } else if (id === 'piege') {
      G.skillEnts.push(new Trap(this.cx + this.facing * 4, this.cy - 6,
                                this.facing * 95 + this.vx * 0.35, -165));
      AudioSys.play('throw');
    } else if (id === 'onde') {

      const hold = this.aimHold();
      if (hold === 'up') {
        G.skillEnts.push(new ShockWave(this.cx, this.cy - 8, -1, 'y'));
        if (lv >= 3) G.skillEnts.push(new ShockWave(this.cx, this.cy + 8, 1, 'y'));
      } else if (hold === 'down') {
        G.skillEnts.push(new ShockWave(this.cx, this.cy + 8, 1, 'y'));
        if (lv >= 3) G.skillEnts.push(new ShockWave(this.cx, this.cy - 8, -1, 'y'));
      } else {
        this.facing = a.dx >= 0 ? 1 : -1;
        G.skillEnts.push(new ShockWave(this.cx, this.cy, this.facing));
        if (lv >= 3) G.skillEnts.push(new ShockWave(this.cx, this.cy, -this.facing));
      }
      AudioSys.play('wave');
    }
  }

  hurt(dmg, kdir) {
    if (this.iframes > 0 || this.dashT > 0 || G.state !== 'PLAY') return false;

    if (this.egideT > 0) {
      ParticleSystem.sparks(this.cx, this.cy, kdir, 10);
      ParticleSystem.smoke(this.cx, this.cy, 2, 6);
      AudioSys.play('block');
      Camera.addShake(0.2);
      G.whiteFlash = Math.min(0.2, G.whiteFlash + 0.12);
      return false;
    }

    if (this.guarding && Math.cos(this.guardAngle()) * -kdir > 0.25) {
      this.vx = kdir * 90;
      this.vy = Math.min(this.vy, -50);
      G.hitstop = Math.max(G.hitstop, 0.05);
      Camera.addShake(0.3);
      G.whiteFlash = Math.min(0.18, G.whiteFlash + 0.1);
      ParticleSystem.sparks(this.cx + this.facing * 9, this.cy, this.facing, 12);
      ParticleSystem.smoke(this.cx + this.facing * 9, this.cy, 2, 6);
      AudioSys.play('block');
      return false;
    }
    this.hp = Math.max(0, this.hp - dmg);
    if (G.run) G.run.hurts = (G.run.hurts || 0) + 1;
    this.vx = kdir * 175;
    this.vy = -165;
    this.hurtT = 0.22;
    this.iframes = PHYS.HURT_IFRAMES;
    this.swingT = -1;
    this.drinkT = 0;
    this.dashT = 0;
    this.ledge = null; this.ledgeCd = 0.3;
    G.redFlash = Math.min(0.55, G.redFlash + 0.4);
    G.hitstop = Math.max(G.hitstop, 0.06);
    Camera.addShake(0.55);
    ParticleSystem.blood(this.cx, this.cy, kdir, 14);
    AudioSys.play('hurt');
    if (this.hp <= 0) this.die();
    return true;
  }

  die() {
    G.state = 'DEAD';
    G.deadT = 0;
    this.state = 'DEAD';
    this.deadT = 0;
    this.vx = -this.facing * 40;
    this.vy = -230;
    G.slowmo = 0.9;
    G.hitstop = 0.14;
    Camera.addShake(0.9);
    AudioSys.play('die');

    const st = Save.data.progress.stats;
    st.bestStage = Math.max(st.bestStage, G.stage);
    st.kills += G.run ? G.run.kills : 0;
    st.cells += G.totalCells;
    Save.data.progress.cells += G.cells;
    if (G.run) {
      G.run.score = G.run.score || 0;
      const prevBest = st.bestScore || 0;
      G.run.newRecord = G.run.score > prevBest && G.run.score > 0;
      st.bestScore = Math.max(prevBest, G.run.score);
    }
    G.lastRun = G.run || { kills: 0, score: 0 };
    G.run = null;
    Save.save();
    for (let i = 0; i < 38; i++) {
      ParticleSystem.spawn({
        x: this.cx, y: this.y,
        vx: rand(-150, 150), vy: rand(-270, -30),
        ttl: rand(0.5, 1.5), size: rand(1, 2.5),
        color: [COL.fire1, COL.fire2, COL.fire3, COL.fire5][randi(0, 3)],
        add: true, grav: 110, flicker: true,
      });
    }
    ParticleSystem.blood(this.cx, this.cy, this.facing, 10);
  }

  /* ================= DRAW =================*/
  draw(g) {

    if (this.iframes > 0 && G.state === 'PLAY' && this.hurtT <= 0
        && Math.floor(G.time * 18) % 2 === 0) {
      drawFlame(g, this.headX(), this.headY(), 0.85, G.time);
      return;
    }

    this.drawScarf(g);

    if (G.state === 'DEAD') {
      const a = clamp(1.15 - this.deadT * 0.7, 0.12, 1);
      const rot = -this.facing * (Math.PI / 2) * clamp(this.deadT * 3, 0, 1);
      g.save();
      g.globalAlpha = a;
      g.translate(Math.round(this.cx), Math.round(this.y + this.h));
      g.rotate(rot);
      g.drawImage(SPR.hero_idle, -6, -13);
      g.restore();
      g.globalAlpha = 1;
      return;
    }

    const sq = this.landSquash / 0.12;
    const sx = 1 + sq * 0.22, sy = 1 - sq * 0.2;
    const stretch = this.dashT > 0 ? 0.18 : 0;
    const img = SPR[this.anim] || SPR.hero_idle;

    g.save();
    g.translate(Math.round(this.cx), Math.round(this.y + this.h));
    g.scale(this.facing * (sx + stretch), Math.max(0.5, sy - stretch));
    g.drawImage(img, -Math.floor(img.width / 2) + (this.state === 'RUN' ? 1 : 0), -img.height);

    if (this.swingT < 0 && this.meleeDef && !this.ledge) {
      g.save();
      g.translate(3, -7);
      g.rotate(2.35);
      g.drawImage(SPR[this.meleeDef.sprite] || SPR.sword, -1, -11);
      g.restore();
    }
    g.restore();

    const offDef = this.bowDef || this.xbowDef;
    if (this.bowDef && this.bowCharge >= 0) {
      const pull = clamp(this.bowCharge / (offDef.charge || 0.85), 0, 1);

      const a = this.aim();
      const ang = Math.atan2(a.dy, a.dx);
      const bx = this.cx + a.dx * 7, by = this.cy - 2 + a.dy * 5;
      g.save();
      g.translate(Math.round(bx), Math.round(by));
      g.rotate(ang);
      if (a.dx < 0) g.scale(1, -1);
      g.drawImage(SPR[offDef.sprite] || SPR.bow, -3, -6);
      if (offDef.triple) {
        g.globalAlpha = 0.55;
        g.drawImage(SPR.arrowP, -6 - pull * 4, -4);
        g.drawImage(SPR.arrowP, -6 - pull * 4, 2);
        g.globalAlpha = 1;
      }

      g.strokeStyle = '#9aa8ff';
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(4, -5); g.lineTo(4 - pull * 4, 0); g.lineTo(4, 5); g.stroke();
      g.drawImage(SPR.arrowP, -6 - pull * 4, -1);
      g.restore();
      g.globalCompositeOperation = 'lighter';
      drawGlow(g, bx, by, 6 + pull * 12, '255,220,120', 0.16 + pull * 0.3);
      g.globalCompositeOperation = 'source-over';
      if (Math.random() < 0.35) ParticleSystem.embers(this.cx + a.dx * 10, this.cy - 2 + a.dy * 8, 1);
    } else if (this.xbowDef && this.xbowFlash > 0) {
      const fa = clamp(this.xbowFlash / 0.45, 0, 1);

      const a = this.aim();
      const ang = Math.atan2(a.dy, a.dx);
      const bx = this.cx + a.dx * 7, by = this.cy - 2 + a.dy * 5;
      g.save();
      g.translate(Math.round(bx), Math.round(by));
      g.rotate(ang);
      if (a.dx < 0) g.scale(1, -1);
      g.drawImage(SPR.crossbow, -6, -3);
      g.restore();
      g.globalCompositeOperation = 'lighter';
      drawGlow(g, bx + a.dx * 3, by, 8 * fa, '255,220,120', 0.35 * fa);
      g.globalCompositeOperation = 'source-over';
    }

    if (this.shieldDef && this.swingT < 0 && !this.ledge) {
      const spr = SPR[this.shieldDef.sprite] || SPR.shield;
      if (this.bashT >= 0) {
        const p = clamp(this.bashT / this.bashDur, 0, 1);
        const push = Math.sin(Math.min(p * 1.6, 1) * Math.PI) * 10;

        const ox = this.bashDir === 'side' ? this.facing * (6 + push) : 0;
        const oy = this.bashDir === 'up' ? -(10 + push)
          : this.bashDir === 'down' ? (12 + push) : -2;
        g.save();
        g.translate(Math.round(this.cx + ox), Math.round(this.cy + oy));
        if (this.bashDir === 'side') {
          g.scale(this.facing, 1);
          g.rotate(0.1);
        } else if (this.bashDir === 'up') {
          g.rotate(this.facing * -0.12);
        } else {
          g.rotate(Math.PI + this.facing * 0.12);
        }
        g.drawImage(spr, -Math.floor(spr.width / 2), -Math.floor(spr.height / 2));
        g.restore();

        g.globalCompositeOperation = 'lighter';
        g.strokeStyle = `rgba(${this.shieldDef.neon || '217,160,61'},${(0.75 * (1 - p)).toFixed(2)})`;
        g.lineWidth = 2;
        g.beginPath();
        let a0;
        if (this.bashDir === 'up') a0 = -Math.PI / 2 - 0.85;
        else if (this.bashDir === 'down') a0 = Math.PI / 2 - 0.85;
        else a0 = this.facing > 0 ? -0.85 : Math.PI - 0.85;
        g.arc(this.cx, this.cy - 2, 13 + push, a0, a0 + 1.7);
        g.stroke();
        g.globalCompositeOperation = 'source-over';
      } else if (this.guarding) {
        const ga = this.guardAngle();
        const gx = this.cx + Math.cos(ga) * 7, gy = this.cy - 3 + Math.sin(ga) * 7;
        g.save();
        g.translate(Math.round(gx), Math.round(gy));
        g.rotate(ga);
        if (Math.cos(ga) < 0) g.scale(1, -1);
        g.drawImage(spr, -Math.floor(spr.width / 2), -Math.floor(spr.height / 2));
        g.restore();
        g.globalCompositeOperation = 'lighter';
        drawGlow(g, gx, gy - 1, 13,
                 this.shieldDef.neon || '217,160,61', 0.22 + 0.08 * Math.sin(G.time * 12));
        g.globalCompositeOperation = 'source-over';
      }
    }

    if (this.egideT > 0) {
      const k = clamp(this.egideT / (ARSENAL.egide.dur || 1.4), 0, 1);
      const fade = this.egideT < 0.25 ? Math.sin(G.time * 28) * 0.5 + 0.5 : 1;
      const r = 15 - (1 - k) * 3;
      g.globalCompositeOperation = 'lighter';
      drawGlow(g, this.cx, this.cy, r + 6, '53,224,255', 0.2 * k * fade);
      g.globalCompositeOperation = 'source-over';
      g.strokeStyle = `rgba(189,250,255,${0.75 * k * fade})`;
      g.lineWidth = 1;
      g.beginPath();
      g.arc(Math.round(this.cx), Math.round(this.cy), r, 0, 7);
      g.stroke();

      for (let i = 0; i < 3; i++) {
        const ang = G.time * 3.2 + i * (Math.PI * 2 / 3);
        g.fillStyle = `rgba(53,224,255,${0.8 * k * fade})`;
        g.fillRect(Math.round(this.cx + Math.cos(ang) * (r - 2)) - 1,
                   Math.round(this.cy + Math.sin(ang) * (r - 2)) - 1, 2, 2);
      }
    }

    if (this.drinkT > 0) {
      g.save();
      g.translate(Math.round(this.cx + this.facing * 4), Math.round(this.y - 1 + Math.sin(G.time * 16) * 1.5));
      g.drawImage(SPR.flask, -3, -5);
      g.restore();
    }

    if (this.swingT >= 0) this.drawSwing(g);

    const fs = this.hurtT > 0 ? 1.25 : 1;
    drawFlame(g, this.headX(), this.headY(), fs, G.time);
    g.globalCompositeOperation = 'lighter';
    drawFlameGlow(g, this.headX(), this.headY() - 4, 13, 0.3);
    g.globalCompositeOperation = 'source-over';
  }

  drawScarf(g) {
    const s = this.scarf;
    for (let i = 0; i < s.length - 1; i++) {
      const p = s[i], q = s[i + 1];
      const dist = Math.hypot(q.x - p.x, q.y - p.y);
      const steps = Math.max(1, Math.ceil(dist / 1.4));
      const wpx = i < 3 ? 2 : 1;
      g.fillStyle = (i % 2 === 0) ? '#e8384f' : '#a12433';
      for (let st = 0; st < steps; st++) {
        const t = st / steps;
        g.fillRect(Math.round(lerp(p.x, q.x, t)), Math.round(lerp(p.y, q.y, t)), wpx, wpx);
      }
    }
  }

  drawSwing(g) {
    const D = this.meleeDef;
    if (!D) return;
    if (D.thrust) { this.drawThrust(g, D); return; }
    const p = clamp(this.swingT / this.swingDur, 0, 1);
    const eased = easeOutCubic(p);
    let a0, a1;

    if (this.swingDir === 'up') {
      a0 = -0.25; a1 = -(Math.PI - 0.25);
    } else if (this.swingDir === 'down') {
      a0 = 0.25;  a1 = Math.PI - 0.25;
    } else if (this.combo === 0)      { a0 = -2.15; a1 = 1.2; }
    else if (this.combo === 1) { a0 = 1.4;   a1 = -2.25; }
    else                       { a0 = -Math.PI; a1 = Math.PI; }
    const ang = lerp(a0, a1, eased);
    const cx = this.cx, cy = this.cy - 2;
    const wa = this.facing > 0 ? ang : Math.PI - ang;
    const sA = this.facing > 0 ? a0 : Math.PI - a0;
    const cA = wa;

    const fade = p < 0.65 ? 1 : clamp(1 - (p - 0.65) / 0.35, 0, 1);
    const r = lerp(12, D.arcR, eased);
    const hot = this.combo === D.comboN - 1;
    const neonA = D.neon;

    g.save();
    const holdY = this.swingDir === 'up' ? -8 : this.swingDir === 'down' ? 6 : -4;
    g.translate(Math.round(cx + this.facing * 2), Math.round(cy + holdY));
    g.rotate(wa + Math.PI / 2);
    g.drawImage(SPR[D.sprite] || SPR.sword, -2, -10);
    g.restore();

    g.save();
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'butt';
    const anticw = cA < sA;
    const back = lerp(a0, a1, clamp(p - 0.22, 0, 1));
    const backA = this.facing > 0 ? back : Math.PI - back;

    g.fillStyle = `rgba(${neonA},${0.10 * fade})`;
    g.beginPath();
    g.moveTo(cx, cy);
    g.arc(cx, cy, r, sA, cA, anticw);
    g.closePath();
    g.fill();

    g.strokeStyle = `rgba(${neonA},${0.4 * fade})`;
    g.lineWidth = 4;
    g.beginPath(); g.arc(cx, cy, r - 1, backA, cA, anticw); g.stroke();

    g.strokeStyle = `rgba(${neonA},${0.9 * fade})`;
    g.lineWidth = 2.5;
    const lead0 = lerp(a0, a1, clamp(p - 0.07, 0, 1));
    const leadA = this.facing > 0 ? lead0 : Math.PI - lead0;
    g.beginPath(); g.arc(cx, cy, r, leadA, cA, anticw); g.stroke();

    g.strokeStyle = `rgba(255,255,255,${0.9 * fade})`;
    g.lineWidth = 1.2;
    g.beginPath(); g.arc(cx, cy, r + 1, leadA, cA, anticw); g.stroke();

    g.globalCompositeOperation = 'source-over';
    g.restore();
  }

  drawThrust(g, D) {
    const p = clamp(this.swingT / this.swingDur, 0, 1);
    const ext = easeOutCubic(Math.min(1, p * 1.5)) * D.range;
    const fade = p < 0.72 ? 1 : clamp(1 - (p - 0.72) / 0.28, 0, 1);
    let wa;
    if (this.swingDir === 'up') wa = -Math.PI / 2;
    else if (this.swingDir === 'down') wa = Math.PI / 2;
    else wa = this.facing > 0 ? 0 : Math.PI;
    const bx = this.cx + (this.swingDir === 'side' ? this.facing * 2 : 0);
    const by = this.cy - 2 + (this.swingDir === 'up' ? -8 : this.swingDir === 'down' ? 6 : -4);
    const s = SPR[D.sprite] || SPR.sword;
    g.save();
    g.translate(Math.round(bx), Math.round(by));
    g.rotate(wa + Math.PI / 2);
    g.drawImage(s, -Math.floor(s.width / 2), -s.height + 4 - ext);
    g.restore();

    g.globalCompositeOperation = 'lighter';
    const tipX = bx + Math.cos(wa) * (ext + s.height - 4);
    const tipY = by + Math.sin(wa) * (ext + s.height - 4);
    g.strokeStyle = `rgba(${D.neon || '164,140,255'},${(0.4 * fade).toFixed(2)})`;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(bx + Math.cos(wa) * 5, by + Math.sin(wa) * 5);
    g.lineTo(tipX, tipY);
    g.stroke();
    g.strokeStyle = `rgba(255,255,255,${(0.6 * fade).toFixed(2)})`;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(bx + Math.cos(wa) * 8, by + Math.sin(wa) * 8);
    g.lineTo(tipX, tipY);
    g.stroke();
    g.globalCompositeOperation = 'source-over';
  }
}

function platformBounds(e) {
  if (!e.onGround) return null;
  const ty = Math.floor((e.y + e.h + 4) / T);
  if (ty < 0 || ty >= Level.H) return null;
  const x0 = Math.floor((e.x + 1) / T), x1 = Math.floor((e.x + e.w - 1) / T);
  const ground = tx => (tx >= 0 && tx < Level.W)
    && (Level.isSolid(tx, ty) || Level.isOneWay(tx, ty));
  let base = -1;
  for (let tx = x0; tx <= x1; tx++) if (ground(tx)) { base = tx; break; }
  if (base < 0) return null;
  let lo = base, hi = base;
  while (lo > 1 && ground(lo - 1)) lo--;
  while (hi < Level.W - 2 && ground(hi + 1)) hi++;
  return { lo: lo * T, hi: (hi + 1) * T };
}

function clampToPlatform(e) {
  const pb = platformBounds(e);
  if (!pb) return false;
  let clamped = false;
  if (e.x < pb.lo) { e.x = pb.lo; if (e.vx < 0) e.vx = 0; clamped = true; }
  if (e.x + e.w > pb.hi) { e.x = pb.hi - e.w; if (e.vx > 0) e.vx = 0; clamped = true; }
  return clamped;
}

/* ================================================================
   16. ENNEMIS — IA patrouille / détection / poursuite
   ================================================================*/

class ZombieEnemy {
  constructor(x, y, stage = 1) {
    this.kind = 'zombie';
    this.x = x; this.y = y;
    this.w = 12; this.h = 15;
    this.vx = 0; this.vy = 0;
    this.dir = Math.random() < 0.5 ? -1 : 1;
    this.state = 'PATROL';
    this.hp = 34 * (1 + 0.3 * (stage - 1));
    this.maxHp = this.hp;
    this.dmg = Math.min(14 + 3 * (stage - 1), 26);
    this.t = 0; this.pauseT = 0; this.walkT = 0;
    this.flash = 0; this.hpShow = 0; this.stunT = 0;
    this.hitDone = false; this.dead = false; this.spikeCd = 0;
    this.onGround = false; this.hitWall = false; this.dropTimer = 0;
  }
  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }

  update(dt) {
    this.flash = Math.max(0, this.flash - dt);
    this.hpShow = Math.max(0, this.hpShow - dt);
    this.spikeCd = Math.max(0, this.spikeCd - dt);
    this.walkT += dt;

    const p = G.player;
    const playing = p && G.state === 'PLAY';

    if (this.stunT > 0) {
      this.stunT -= dt;
      this.vx *= Math.max(0, 1 - 8 * dt);
    } else {
      switch (this.state) {
        case 'PATROL': {
          if (this.pauseT > 0) {
            this.pauseT -= dt;
            this.vx = 0;
          } else {
            this.vx = this.dir * 16;

            if (this.hitWall) { this.dir *= -1; this.pauseT = 0.6; }
            else if (this.onGround) {
              const ahead = this.cx + this.dir * (this.w / 2 + 3);
              const belowTx = Math.floor(ahead / T), belowTy = Math.floor((this.y + this.h + 3) / T);
              const ground = Level.isSolid(belowTx, belowTy) || Level.isOneWay(belowTx, belowTy);
              const spike = Level.isSpike(belowTx, belowTy);
              if (!ground || spike) { this.dir *= -1; this.pauseT = 0.5; }
            }
          }
          if (playing && Math.abs(p.cx - this.cx) < 110 && Math.abs(p.cy - this.cy) < 46) {
            this.state = 'CHASE';
            AudioSys.play('groan');
          }
          break;
        }
        case 'CHASE': {
          if (!playing) { this.state = 'PATROL'; break; }
          this.dir = sign(p.cx - this.cx) || this.dir;
          this.vx = this.dir * 56;

          const pb = platformBounds(this);
          if (pb) {
            const edge = this.dir > 0 ? this.x + this.w + 5 : this.x - 5;
            if (edge <= pb.lo || edge >= pb.hi) this.vx = 0;
          }

          const near = Math.abs(p.cx - this.cx) < 26 && Math.abs(p.cy - this.cy) < 26;
          const reachable = !pb || (p.cx > pb.lo - 14 && p.cx < pb.hi + 14)
            || Math.abs(p.cx - this.cx) < 30;
          if (near && reachable) {
            this.state = 'WINDUP';
            this.t = 0.38;
            this.vx = 0;
          }
          break;
        }
        case 'WINDUP': {
          this.t -= dt;
          this.vx = 0;
          if (playing) this.dir = sign(p.cx - this.cx) || this.dir;
          if (this.t <= 0) {

            const pb = platformBounds(this);
            const landX = this.cx + this.dir * 46;
            if (pb && (landX < pb.lo || landX > pb.hi)) {
              this.state = 'CHASE';
              AudioSys.play('groan');
              break;
            }
            this.state = 'LUNGE';
            this.t = 0.22;
            this.vx = this.dir * 190;
            this.vy = -70;
            this.hitDone = false;
          }
          break;
        }
        case 'LUNGE': {
          this.t -= dt;
          if (playing && !this.hitDone) {
            const hit = { x: this.x - 4, y: this.y, w: this.w + 8, h: this.h };
            if (rectsOverlap(hit, p)) {
              p.hurt(this.dmg, this.dir);
              this.hitDone = true;
            }
          }
          if (this.t <= 0) { this.state = 'RECOVER'; this.t = 0.55; this.vx = 0; }
          break;
        }
        case 'RECOVER': {
          this.t -= dt;
          this.vx *= Math.max(0, 1 - 6 * dt);
          if (this.t <= 0) this.state = 'CHASE';
          break;
        }
      }
    }

    this.vy = Math.min(PHYS.MAX_FALL, this.vy + PHYS.GRAVITY * dt);
    moveEntity(this, dt);
    if (this.stunT <= 0) clampToPlatform(this);
    spikeCheck(this, false);
  }

  draw(g) {

    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.beginPath();
    g.ellipse(Math.round(this.cx), Math.round(this.y + this.h) - 1, this.w * 0.55, 2, 0, 0, 7);
    g.fill();

    const frame = this.state === 'WINDUP' ? SPR.z_windup
      : this.state === 'LUNGE' ? SPR.z_lunge
      : (Math.floor(this.walkT / 0.16) % 2 === 0 ? SPR.z_walkA : SPR.z_walkB);

    g.save();
    g.translate(Math.round(this.cx), Math.round(this.y + this.h));
    g.scale(this.dir, 1);
    g.drawImage(frame, -Math.floor(frame.width / 2), -frame.height);

    g.globalCompositeOperation = 'lighter';
    g.fillStyle = 'rgba(255,46,99,0.5)';
    g.fillRect(9, 3, 4, 3);
    g.globalCompositeOperation = 'source-over';
    g.restore();

    if (this.state === 'WINDUP') {
      const a = 0.35 + 0.3 * Math.sin(G.time * 24);
      g.globalAlpha = a;
      g.drawImage(PixelArtFactory.tinted(this.state === 'WINDUP' ? 'z_windup' : 'z_walkA', '#ff2e63'),
        Math.round(this.cx) - 7, Math.round(this.y + this.h) - frame.height);
      g.globalAlpha = 1;
    }

    if (this.flash > 0) {
      g.globalAlpha = clamp(this.flash / 0.12, 0, 1) * 0.85;
      g.drawImage(PixelArtFactory.tinted(
        this.state === 'WINDUP' ? 'z_windup' : this.state === 'LUNGE' ? 'z_lunge' : 'z_walkA', '#ffffff'),
        Math.round(this.cx) - 7, Math.round(this.y + this.h) - frame.height);
      g.globalAlpha = 1;
    }

    if (this.hpShow > 0 && !this.dead) {
      const bw = 14, bx = Math.round(this.cx - bw / 2), by = Math.round(this.y) - 4;
      g.fillStyle = '#14101f';
      g.fillRect(bx - 1, by - 1, bw + 2, 4);
      g.fillStyle = COL.magenta;
      g.fillRect(bx, by, Math.round(bw * clamp(this.hp / this.maxHp, 0, 1)), 2);
    }
  }
}

class ArcherEnemy {
  constructor(x, y, stage = 1) {
    this.kind = 'archer';
    this.x = x; this.y = y;
    this.w = 10; this.h = 14;
    this.vx = 0; this.vy = 0;
    this.dir = -1;
    this.state = 'IDLE';
    this.hp = 22 * (1 + 0.3 * (stage - 1));
    this.maxHp = this.hp;
    this.dmg = Math.min(10 + 2 * (stage - 1), 18);
    this.t = rand(0.4, 1); this.cd = 0; this.stunT = 0;
    this.flash = 0; this.hpShow = 0;
    this.seed = rand(0, 10);
    this.dead = false; this.spikeCd = 0;
    this.onGround = false; this.hitWall = false; this.dropTimer = 0;
    this.hopBounds = null;
  }
  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }

  startHop(p) {
    const dx = p.cx - this.cx;
    let dir;
    if (Math.abs(dx) > 150) dir = sign(dx);
    else if (Math.abs(dx) < 70) dir = -sign(dx) || 1;
    else dir = Math.random() < 0.5 ? -1 : 1;

    const pb = platformBounds(this);
    if (pb) {
      const reach = 36;
      const fits = d => this.cx + d * reach > pb.lo + 6 && this.cx + d * reach < pb.hi - 6;
      if (!fits(dir)) {
        if (fits(-dir)) dir = -dir;
        else dir = 0;
      }
    }
    this.dir = dir || this.dir;
    this.vx = dir * 95;
    this.vy = (p.cy < this.cy - 44) ? -280 : -235;
    this.state = 'HOP';
    this.hopBounds = pb;
  }

  update(dt) {
    this.flash = Math.max(0, this.flash - dt);
    this.hpShow = Math.max(0, this.hpShow - dt);
    this.spikeCd = Math.max(0, this.spikeCd - dt);
    this.cd = Math.max(0, this.cd - dt);

    const p = G.player;
    const playing = p && G.state === 'PLAY';

    if (this.stunT > 0) {
      this.stunT -= dt;
      this.vx *= Math.max(0, 1 - 8 * dt);
      if (this.state === 'CHARGE') { this.state = 'IDLE'; this.t = 0.5; this.cd = 0.6; }
    } else {
      switch (this.state) {
        case 'IDLE': {
          this.t -= dt;
          this.vx *= Math.max(0, 1 - 10 * dt);
          if (playing) {
            const dist = Math.hypot(p.cx - this.cx, p.cy - this.cy);
            if (this.onGround) {
              if (dist < 60) { this.startHop(p); break; }
              if (this.t <= 0) {
                if (dist < 190 && this.cd <= 0 && Math.abs(p.cy - this.cy) < 100) {
                  this.state = 'CHARGE';
                  this.t = 0.65;
                  this.cd = 0;
                  AudioSys.play('charge');
                } else { this.startHop(p); }
              }
            }
          }
          break;
        }
        case 'HOP': {
          if (this.onGround && this.vy >= 0) { this.state = 'IDLE'; this.t = rand(0.5, 1.1); this.vx *= 0.4; this.hopBounds = null; }
          if (playing) this.dir = sign(p.cx - this.cx) || this.dir;

          if (this.hopBounds) {
            if (this.x < this.hopBounds.lo + 2) { this.x = this.hopBounds.lo + 2; if (this.vx < 0) this.vx = 0; }
            if (this.x + this.w > this.hopBounds.hi - 2) { this.x = this.hopBounds.hi - 2 - this.w; if (this.vx > 0) this.vx = 0; }
          }
          break;
        }
        case 'CHARGE': {
          this.t -= dt;
          this.vx = 0;
          if (playing) this.dir = sign(p.cx - this.cx) || this.dir;
          if (this.t <= 0) {

            if (playing) {
              const ox = this.cx + this.dir * 9, oy = this.cy - 4;
              let dx = p.cx - ox, dy = (p.cy - 6) - oy;
              const d = Math.hypot(dx, dy) || 1;
              dx /= d; dy /= d;
              const wob = rand(-0.05, 0.05);
              const ca = Math.cos(wob), sa = Math.sin(wob);
              const rx = dx * ca - dy * sa, ry = dx * sa + dy * ca;
              G.arrows.push(new Arrow(ox, oy, rx, ry, this.dmg));
              AudioSys.play('arrow');
            }
            this.cd = 1.7 + rand(0, 0.8);
            this.state = 'RECOVER';
            this.t = 0.4;
            this.vx = -this.dir * 50;
          }
          break;
        }
        case 'RECOVER': {
          this.t -= dt;
          this.vx *= Math.max(0, 1 - 6 * dt);

          const pbR = platformBounds(this);
          if (pbR) {
            if (this.x + this.w > pbR.hi - 2 && this.vx > 0) this.vx = 0;
            if (this.x < pbR.lo + 2 && this.vx < 0) this.vx = 0;
          }
          if (this.t <= 0) { this.state = 'IDLE'; this.t = rand(0.6, 1.2); }
          break;
        }
      }
    }

    this.vy = Math.min(PHYS.MAX_FALL, this.vy + PHYS.GRAVITY * dt);
    moveEntity(this, dt);
    if (this.stunT <= 0) clampToPlatform(this);
    spikeCheck(this, false);
  }

  draw(g) {
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.beginPath();
    g.ellipse(Math.round(this.cx), Math.round(this.y + this.h) - 1, this.w * 0.5, 2, 0, 0, 7);
    g.fill();

    let frame;
    if (this.state === 'CHARGE') frame = SPR.a_charge;
    else if (this.state === 'HOP' && !this.onGround) frame = SPR.a_hop;
    else frame = Math.sin(G.time * 2 + this.seed) > 0 ? SPR.a_idleA : SPR.a_idleB;

    g.save();
    g.translate(Math.round(this.cx), Math.round(this.y + this.h));
    g.scale(this.dir, 1);
    g.drawImage(frame, -Math.floor(frame.width / 2), -frame.height);

    g.globalCompositeOperation = 'lighter';
    g.fillStyle = 'rgba(53,224,255,0.55)';
    g.fillRect(5, 3, 4, 2);
    g.globalCompositeOperation = 'source-over';
    g.restore();

    const chargeP = this.state === 'CHARGE' ? clamp(1 - this.t / 0.65, 0, 1) : 0;
    const bx = this.cx + this.dir * 8, by = this.cy - 3;
    g.save();
    g.translate(Math.round(bx), Math.round(by));
    g.scale(this.dir, 1);
    g.strokeStyle = COL.cyan;
    g.lineWidth = 1.5;
    g.beginPath(); g.arc(0, 0, 6, -1.15, 1.15); g.stroke();
    const pull = chargeP > 0 ? -3 - chargeP * 3 : -1;
    g.strokeStyle = '#9aa8ff';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(6 * Math.cos(-1.15), 6 * Math.sin(-1.15));
    g.lineTo(pull, 0);
    g.lineTo(6 * Math.cos(1.15), 6 * Math.sin(1.15));
    g.stroke();
    if (chargeP > 0) {
      g.globalCompositeOperation = 'lighter';
      drawGlow(g, pull, 0, 4 + chargeP * 8, '53,224,255', 0.25 + chargeP * 0.3);
      g.fillStyle = '#eaffff';
      g.fillRect(pull - 1, -1, 2, 2);
      g.globalCompositeOperation = 'source-over';
    }
    g.restore();

    if (this.state === 'CHARGE' && G.player && G.state === 'PLAY') {
      const p = G.player;
      g.save();
      g.globalAlpha = 0.13 + chargeP * 0.1;
      g.strokeStyle = COL.cyan;
      g.setLineDash([2, 4]);
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(this.cx, this.cy - 4);
      g.lineTo(p.cx, p.cy - 6);
      g.stroke();
      g.setLineDash([]);
      g.globalAlpha = 1;
      g.restore();
    }

    if (this.flash > 0) {
      g.globalAlpha = clamp(this.flash / 0.12, 0, 1) * 0.85;
      g.drawImage(PixelArtFactory.tinted(this.state === 'CHARGE' ? 'a_charge' : 'a_idleA', '#ffffff'),
        Math.round(this.cx) - 6, Math.round(this.y + this.h) - frame.height);
      g.globalAlpha = 1;
    }

    if (this.hpShow > 0 && !this.dead) {
      const bw = 12, bx = Math.round(this.cx - bw / 2), by = Math.round(this.y) - 4;
      g.fillStyle = '#14101f';
      g.fillRect(bx - 1, by - 1, bw + 2, 4);
      g.fillStyle = COL.cyan;
      g.fillRect(bx, by, Math.round(bw * clamp(this.hp / this.maxHp, 0, 1)), 2);
    }
  }
}

/* ================================================================
   16bis. BESTIAIRE ÉTENDU : goule, chevalier, feu follet,
   geôlier (mini-boss). Tous bornés à leur plateforme (aucun ne
   se jette dans le vide ni dans les piques), découvertes
   progressives au fil des étages.
   ================================================================*/

class GouleEnemy {
  constructor(x, y, stage = 1) {
    this.kind = 'goule';
    this.x = x; this.y = y;
    this.w = 11; this.h = 8;
    this.vx = 0; this.vy = 0;
    this.dir = Math.random() < 0.5 ? -1 : 1;
    this.state = 'PATROL';
    this.hp = 20 * (1 + 0.28 * (stage - 1));
    this.maxHp = this.hp;
    this.dmg = Math.min(8 + 2 * (stage - 1), 16);
    this.t = 0; this.pauseT = 0; this.walkT = 0;
    this.flash = 0; this.hpShow = 0; this.stunT = 0;
    this.hitDone = false; this.dead = false; this.spikeCd = 0;
    this.onGround = false; this.hitWall = false; this.dropTimer = 0;
    this.stunMult = 1.15;
  }
  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }

  update(dt) {
    this.flash = Math.max(0, this.flash - dt);
    this.hpShow = Math.max(0, this.hpShow - dt);
    this.spikeCd = Math.max(0, this.spikeCd - dt);
    this.walkT += dt;

    const p = G.player;
    const playing = p && G.state === 'PLAY';

    if (this.stunT > 0) {
      this.stunT -= dt;
      this.vx *= Math.max(0, 1 - 8 * dt);
    } else {
      switch (this.state) {
        case 'PATROL': {
          if (this.pauseT > 0) { this.pauseT -= dt; this.vx = 0; }
          else {
            this.vx = this.dir * 42;
            if (this.hitWall) { this.dir *= -1; this.pauseT = 0.4; }
            else if (this.onGround) {
              const ahead = this.cx + this.dir * (this.w / 2 + 3);
              const belowTx = Math.floor(ahead / T), belowTy = Math.floor((this.y + this.h + 3) / T);
              const ground = Level.isSolid(belowTx, belowTy) || Level.isOneWay(belowTx, belowTy);
              if (!ground || Level.isSpike(belowTx, belowTy)) { this.dir *= -1; this.pauseT = 0.35; }
            }
          }
          if (playing && Math.abs(p.cx - this.cx) < 130 && Math.abs(p.cy - this.cy) < 60) {
            this.state = 'CHASE';
            AudioSys.play('screech');
          }
          break;
        }
        case 'CHASE': {
          if (!playing) { this.state = 'PATROL'; break; }
          this.dir = sign(p.cx - this.cx) || this.dir;
          this.vx = this.dir * 108;

          const pb = platformBounds(this);
          if (pb) {
            const edge = this.dir > 0 ? this.x + this.w + 4 : this.x - 4;
            if (edge <= pb.lo || edge >= pb.hi) this.vx = 0;
          }
          if (Math.abs(p.cx - this.cx) < 24 && Math.abs(p.cy - this.cy) < 22) {
            this.state = 'WINDUP';
            this.t = 0.22;
            this.vx = 0;
            AudioSys.play('screech');
          }
          break;
        }
        case 'WINDUP': {
          this.t -= dt;
          this.vx = 0;
          if (playing) this.dir = sign(p.cx - this.cx) || this.dir;
          if (this.t <= 0) {
            const pb = platformBounds(this);
            const landX = this.cx + this.dir * 34;
            if (pb && (landX < pb.lo || landX > pb.hi)) { this.state = 'CHASE'; break; }
            this.state = 'BITE';
            this.t = 0.16;
            this.vx = this.dir * 185;
            this.hitDone = false;
          }
          break;
        }
        case 'BITE': {
          this.t -= dt;
          if (playing && !this.hitDone) {
            const hit = { x: this.x - 3, y: this.y - 2, w: this.w + 6, h: this.h + 2 };
            if (rectsOverlap(hit, p)) { p.hurt(this.dmg, this.dir); this.hitDone = true; }
          }
          if (this.t <= 0) { this.state = 'RECOVER'; this.t = 0.35; this.vx = 0; }
          break;
        }
        case 'RECOVER': {
          this.t -= dt;
          this.vx *= Math.max(0, 1 - 6 * dt);
          if (this.t <= 0) this.state = 'CHASE';
          break;
        }
      }
    }

    this.vy = Math.min(PHYS.MAX_FALL, this.vy + PHYS.GRAVITY * dt);
    moveEntity(this, dt);
    if (this.stunT <= 0) clampToPlatform(this);
    spikeCheck(this, false);
  }

  draw(g) {
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.beginPath();
    g.ellipse(Math.round(this.cx), Math.round(this.y + this.h) - 1, this.w * 0.6, 2, 0, 0, 7);
    g.fill();

    const frame = this.state === 'WINDUP' ? SPR.g_windup
      : this.state === 'BITE' ? SPR.g_lunge
      : (Math.floor(this.walkT / 0.1) % 2 === 0 ? SPR.g_walkA : SPR.g_walkB);

    g.save();
    g.translate(Math.round(this.cx), Math.round(this.y + this.h));
    g.scale(this.dir, 1);
    g.drawImage(frame, -Math.floor(frame.width / 2), -frame.height);

    g.globalCompositeOperation = 'lighter';
    g.fillStyle = 'rgba(255,46,99,0.75)';
    g.fillRect(3, 3, 2, 2);
    g.globalCompositeOperation = 'source-over';
    g.restore();

    if (this.state === 'WINDUP') {
      const a = 0.4 + 0.3 * Math.sin(G.time * 26);
      g.globalAlpha = a;
      g.drawImage(PixelArtFactory.tinted('g_windup', '#ff2e63'),
        Math.round(this.cx) - 7, Math.round(this.y + this.h) - frame.height);
      g.globalAlpha = 1;
    }
    if (this.flash > 0) {
      g.globalAlpha = clamp(this.flash / 0.12, 0, 1) * 0.85;
      g.drawImage(PixelArtFactory.tinted(
        this.state === 'WINDUP' ? 'g_windup' : this.state === 'BITE' ? 'g_lunge' : 'g_walkA', '#ffffff'),
        Math.round(this.cx) - 7, Math.round(this.y + this.h) - frame.height);
      g.globalAlpha = 1;
    }
    if (this.hpShow > 0 && !this.dead) {
      const bw = 12, bx = Math.round(this.cx - bw / 2), by = Math.round(this.y) - 4;
      g.fillStyle = '#14101f';
      g.fillRect(bx - 1, by - 1, bw + 2, 4);
      g.fillStyle = '#d9a03d';
      g.fillRect(bx, by, Math.round(bw * clamp(this.hp / this.maxHp, 0, 1)), 2);
    }
  }
}

class KnightEnemy {
  constructor(x, y, stage = 1) {
    this.kind = 'knight';
    this.x = x; this.y = y;
    this.w = 13; this.h = 15;
    this.vx = 0; this.vy = 0;
    this.dir = -1;
    this.state = 'PATROL';
    this.hp = 55 * (1 + 0.3 * (stage - 1));
    this.maxHp = this.hp;
    this.dmg = Math.min(19 + 2 * (stage - 1), 30);
    this.t = 0; this.pauseT = 0; this.walkT = 0;
    this.flash = 0; this.hpShow = 0; this.stunT = 0;
    this.hitDone = false; this.dead = false; this.spikeCd = 0;
    this.onGround = false; this.hitWall = false; this.dropTimer = 0;
    this.kbMult = 0.35;
    this.stunMult = 1.7;
    this.guardCd = 1.2;
  }
  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }

  update(dt) {
    this.flash = Math.max(0, this.flash - dt);
    this.hpShow = Math.max(0, this.hpShow - dt);
    this.spikeCd = Math.max(0, this.spikeCd - dt);
    this.walkT += dt;

    const p = G.player;
    const playing = p && G.state === 'PLAY';

    if (this.stunT > 0) {
      this.stunT -= dt;
      this.vx *= Math.max(0, 1 - 8 * dt);
    } else {
      switch (this.state) {
        case 'PATROL': {
          if (this.pauseT > 0) { this.pauseT -= dt; this.vx = 0; }
          else {
            this.vx = this.dir * 20;
            if (this.hitWall) { this.dir *= -1; this.pauseT = 0.9; }
            else if (this.onGround) {
              const ahead = this.cx + this.dir * (this.w / 2 + 3);
              const belowTx = Math.floor(ahead / T), belowTy = Math.floor((this.y + this.h + 3) / T);
              const ground = Level.isSolid(belowTx, belowTy) || Level.isOneWay(belowTx, belowTy);
              if (!ground || Level.isSpike(belowTx, belowTy)) { this.dir *= -1; this.pauseT = 0.7; }
            }
          }
          if (playing && Math.abs(p.cx - this.cx) < 125 && Math.abs(p.cy - this.cy) < 55) {
            this.state = 'CHASE';
            AudioSys.play('roar');
          }
          break;
        }
        case 'CHASE': {
          if (!playing) { this.state = 'PATROL'; break; }
          this.guardCd = Math.max(0, this.guardCd - dt);
          this.dir = sign(p.cx - this.cx) || this.dir;
          this.vx = this.dir * 34;
          const pb = platformBounds(this);
          if (pb) {
            const edge = this.dir > 0 ? this.x + this.w + 4 : this.x - 4;
            if (edge <= pb.lo || edge >= pb.hi) this.vx = 0;
          }

          if (this.guardCd <= 0 && Math.abs(p.cx - this.cx) < 92 && Math.abs(p.cy - this.cy) < 40) {
            this.state = 'GUARD_WIND';
            this.t = 0.3; this.vx = 0;
            AudioSys.play('charge');
            break;
          }

          if (Math.abs(p.cx - this.cx) < 46 && Math.abs(p.cy - this.cy) < 26) {
            this.state = 'WINDUP';
            this.t = 0.55;
            this.vx = 0;
            AudioSys.play('charge');
          }
          break;
        }
        case 'WINDUP': {
          this.t -= dt;
          this.vx = 0;
          if (this.t <= 0) {
            const pb = platformBounds(this);
            const landX = this.cx + this.dir * 52;
            if (pb && (landX < pb.lo || landX > pb.hi)) { this.state = 'CHASE'; break; }
            this.state = 'THRUST';
            this.t = 0.3;
            this.vx = this.dir * 150;
            this.hitDone = false;
            AudioSys.play('whoosh');
          }
          break;
        }
        case 'THRUST': {
          this.t -= dt;
          if (playing && !this.hitDone) {
            const hit = this.dir > 0
              ? { x: this.cx + 4, y: this.y + 1, w: 42, h: 13 }
              : { x: this.cx - 46, y: this.y + 1, w: 42, h: 13 };
            if (rectsOverlap(hit, p)) { p.hurt(this.dmg, this.dir); this.hitDone = true; }
          }
          if (this.t <= 0) { this.state = 'RECOVER'; this.t = 0.8; this.vx = 0; }
          break;
        }
        case 'RECOVER': {
          this.t -= dt;
          this.vx *= Math.max(0, 1 - 6 * dt);
          if (this.t <= 0) this.state = 'CHASE';
          break;
        }
        case 'GUARD_WIND': {
          this.t -= dt;
          this.vx = 0;
          this.dir = sign(p.cx - this.cx) || this.dir;
          if (this.t <= 0) { this.state = 'GUARD'; this.t = 1.4; AudioSys.play('clank'); }
          break;
        }
        case 'GUARD': {
          this.t -= dt;
          this.dir = sign(p.cx - this.cx) || this.dir;
          this.vx = this.dir * 11;
          if (this.t <= 0) {
            this.state = 'CHASE';
            this.guardCd = 3.6 + Math.random() * 1.6;
          }
          break;
        }
      }
    }

    this.vy = Math.min(PHYS.MAX_FALL, this.vy + PHYS.GRAVITY * dt);
    moveEntity(this, dt);
    if (this.stunT <= 0) clampToPlatform(this);
    spikeCheck(this, false);
  }

  draw(g) {
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.beginPath();
    g.ellipse(Math.round(this.cx), Math.round(this.y + this.h) - 1, this.w * 0.6, 2, 0, 0, 7);
    g.fill();

    const frame = this.state === 'WINDUP' ? SPR.k_windup
      : this.state === 'THRUST' ? SPR.k_thrust
      : (Math.floor(this.walkT / 0.22) % 2 === 0 ? SPR.k_walkA : SPR.k_walkB);

    g.save();
    g.translate(Math.round(this.cx), Math.round(this.y + this.h));
    g.scale(this.dir, 1);
    g.drawImage(frame, -Math.floor(frame.width / 2), -frame.height);

    g.globalCompositeOperation = 'lighter';
    g.fillStyle = 'rgba(255,46,99,0.6)';
    g.fillRect(4, 2, 2, 2);
    g.globalCompositeOperation = 'source-over';
    g.restore();

    if (this.state === 'WINDUP') {
      const k = 1 - this.t / 0.55;
      g.globalCompositeOperation = 'lighter';
      drawGlow(g, this.cx + this.dir * 12, this.cy - 4, 6 + k * 12, '217,160,61', 0.2 + k * 0.3);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 0.35 + 0.3 * Math.sin(G.time * 22);
      g.drawImage(PixelArtFactory.tinted('k_windup', '#d9a03d'),
        Math.round(this.cx) - 8, Math.round(this.y + this.h) - frame.height);
      g.globalAlpha = 1;
    }

    if (this.state === 'GUARD_WIND' || this.state === 'GUARD') {
      const wind = this.state === 'GUARD_WIND';
      g.save();
      g.translate(Math.round(this.cx + this.dir * 8), Math.round(this.cy - 1));
      g.scale(this.dir, 1);
      g.fillStyle = wind ? 'rgba(217,160,61,0.55)' : '#8f86b8';
      g.fillRect(-3, -7, 5, 14);
      g.fillStyle = wind ? 'rgba(255,220,120,0.75)' : '#cfc9b8';
      g.fillRect(-3, -7, 2, 14);
      if (!wind) { g.fillStyle = '#ff2e63'; g.fillRect(-1, -1, 2, 2); }
      g.restore();
      if (!wind) {
        g.globalCompositeOperation = 'lighter';
        drawGlow(g, this.cx + this.dir * 9, this.cy - 1, 12, '159,168,255',
                 0.2 + 0.1 * Math.sin(G.time * 8));
        g.globalCompositeOperation = 'source-over';
      }
    }
    if (this.flash > 0) {
      g.globalAlpha = clamp(this.flash / 0.12, 0, 1) * 0.85;
      g.drawImage(PixelArtFactory.tinted(
        this.state === 'WINDUP' ? 'k_windup' : this.state === 'THRUST' ? 'k_thrust' : 'k_walkA', '#ffffff'),
        Math.round(this.cx) - 8, Math.round(this.y + this.h) - frame.height);
      g.globalAlpha = 1;
    }
    if (this.hpShow > 0 && !this.dead) {
      const bw = 16, bx = Math.round(this.cx - bw / 2), by = Math.round(this.y) - 5;
      g.fillStyle = '#14101f';
      g.fillRect(bx - 1, by - 1, bw + 2, 4);
      g.fillStyle = '#aeb6e8';
      g.fillRect(bx, by, Math.round(bw * clamp(this.hp / this.maxHp, 0, 1)), 2);
    }
  }
}

class WispEnemy {
  constructor(x, y, stage = 1) {
    this.kind = 'wisp';
    this.x = x; this.y = y;
    this.w = 8; this.h = 8;
    this.vx = 0; this.vy = 0;
    this.state = 'DRIFT';
    this.hp = 14 * (1 + 0.28 * (stage - 1));
    this.maxHp = this.hp;
    this.dmg = Math.min(9 + 2 * (stage - 1), 17);
    this.t = rand(0.5, 1.5); this.cd = rand(0.4, 1.2);
    this.diveDx = 0; this.diveDy = 0;
    this.seed = rand(0, 10);
    this.flash = 0; this.hpShow = 0; this.stunT = 0;
    this.dead = false;
    this.onGround = false; this.spikeCd = 0;
    this.stunMult = 0.8;
  }
  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }

  moveFree(dt) {

    let nx = this.x + this.vx * dt;
    if (rectHitsSolid(nx, this.y, this.w, this.h)) { this.vx *= -0.55; }
    else this.x = nx;
    let ny = this.y + this.vy * dt;
    if (rectHitsSolid(this.x, ny, this.w, this.h)) { this.vy *= -0.55; }
    else this.y = ny;
  }

  update(dt) {
    this.flash = Math.max(0, this.flash - dt);
    this.hpShow = Math.max(0, this.hpShow - dt);
    this.cd = Math.max(0, this.cd - dt);

    const p = G.player;
    const playing = p && G.state === 'PLAY';
    const dist = playing ? Math.hypot(p.cx - this.cx, p.cy - this.cy) : 999;

    if (this.stunT > 0) {
      this.stunT -= dt;
      this.vx *= Math.max(0, 1 - 4 * dt);
      this.vy *= Math.max(0, 1 - 4 * dt);
    } else {
      switch (this.state) {
        case 'DRIFT': {

          const bob = Math.sin(G.time * 3 + this.seed) * 26;
          this.vy = lerp(this.vy, bob, 3 * dt);
          if (playing && dist < 300) {
            const d = dist || 1;
            this.vx = lerp(this.vx, (p.cx - this.cx) / d * 55, 2.2 * dt);
          } else {
            this.vx = lerp(this.vx, Math.sin(G.time * 0.8 + this.seed * 2) * 18, 1.5 * dt);
          }
          if (playing && dist < 64 && this.cd <= 0) {
            this.state = 'TELEGRAPH';
            this.t = 0.42;
            AudioSys.play('whoosh');
          }
          break;
        }
        case 'TELEGRAPH': {
          this.t -= dt;
          this.vx *= Math.max(0, 1 - 5 * dt);
          this.vy *= Math.max(0, 1 - 5 * dt);
          if (this.t <= 0 && playing) {

            let dx = p.cx - this.cx, dy = (p.cy - 4) - this.cy;
            const d = Math.hypot(dx, dy) || 1;
            this.diveDx = dx / d; this.diveDy = dy / d;
            this.state = 'DIVE';
            this.t = 0.55;
          }
          break;
        }
        case 'DIVE': {
          this.t -= dt;
          this.vx = this.diveDx * 235;
          this.vy = this.diveDy * 235;
          if (playing && rectsOverlap(this, p)) {
            p.hurt(this.dmg, sign(this.diveDx) || 1);
            this.state = 'RECOVER';
            this.t = 1;
          }
          if (this.t <= 0) { this.state = 'RECOVER'; this.t = 0.9; }
          break;
        }
        case 'RECOVER': {
          this.t -= dt;
          if (playing) {
            this.vx = lerp(this.vx, clamp(-(p.cx - this.cx) * 0.5, -70, 70), 2 * dt);
            this.vy = lerp(this.vy, -46 + Math.sin(G.time * 4 + this.seed) * 20, 2 * dt);
          }
          if (this.t <= 0) { this.state = 'DRIFT'; this.cd = 0.9; }
          break;
        }
      }
    }

    this.moveFree(dt);

    if (playing && p) {
      const minY = Math.max(T * 2 + 4, p.cy - 120);
      if (this.cy < minY) { this.y = minY - this.h / 2; if (this.vy < 0) this.vy = 60; }
      if (this.cy < p.cy - 110 && this.state === 'DRIFT') this.vy = lerp(this.vy, 70, 3 * dt);
    }

    if (Math.random() < dt * 30) {
      ParticleSystem.spawn({
        x: this.cx + rand(-3, 3), y: this.cy + rand(-3, 3),
        vx: rand(-12, 12), vy: rand(-18, 4),
        ttl: rand(0.25, 0.5), size: rand(1, 2),
        color: Math.random() < 0.6 ? COL.cyan : '#9aa8ff',
        add: true, flicker: true,
      });
    }
  }

  draw(g) {
    const frame = this.state === 'TELEGRAPH' ? SPR.v_charge : SPR.v_orb;
    const pulse = this.state === 'TELEGRAPH' ? 1 + 0.15 * Math.sin(G.time * 30) : 1;
    g.save();
    g.translate(Math.round(this.cx), Math.round(this.cy));
    g.scale(pulse, pulse);
    g.drawImage(frame, -Math.floor(frame.width / 2), -Math.floor(frame.height / 2));
    g.restore();

    g.globalCompositeOperation = 'lighter';
    const r = this.state === 'TELEGRAPH' ? 14 + Math.sin(G.time * 26) * 3 : 10;
    drawGlow(g, this.cx, this.cy, r, this.state === 'TELEGRAPH' ? '255,46,99' : '53,224,255',
             this.state === 'TELEGRAPH' ? 0.4 : 0.22);
    g.globalCompositeOperation = 'source-over';

    if (this.flash > 0) {
      g.globalAlpha = clamp(this.flash / 0.12, 0, 1) * 0.85;
      g.drawImage(PixelArtFactory.tinted('v_orb', '#ffffff'),
        Math.round(this.cx) - 4, Math.round(this.cy) - 4);
      g.globalAlpha = 1;
    }
    if (this.hpShow > 0 && !this.dead) {
      const bw = 10, bx = Math.round(this.cx - bw / 2), by = Math.round(this.y) - 6;
      g.fillStyle = '#14101f';
      g.fillRect(bx - 1, by - 1, bw + 2, 4);
      g.fillStyle = COL.cyan;
      g.fillRect(bx, by, Math.round(bw * clamp(this.hp / this.maxHp, 0, 1)), 2);
    }
  }
}

/* ================================================================
   16bis. BESTIAIRE ÉTENDU — égorgeur (mêlée rapide), balistier
   (lanceur de bombes d'os en cloche), vespère (volatile en piqué),
   bombe d'os (projectile balistique commun).
   ================================================================*/
class BoneBomb {
  constructor(x, y, vx, vy, dmg, opts = {}) {
    this.x = x; this.y = y;
    this.w = 6; this.h = 6;
    this.vx = vx; this.vy = vy;
    this.dmg = dmg;
    this.radius = opts.radius || 18;
    this.grav = opts.grav || 860;
    this.life = 2.6;
    this.spin = rand(0, 6);
    this.dead = false;
    this.friendly = false;
  }
  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }

  update(dt) {
    this.life -= dt;
    if (this.life <= 0) { this.explode(); return; }
    this.spin += dt * 9;
    const steps = Math.max(1, Math.ceil(Math.hypot(this.vx, this.vy) * dt / 6));
    const sdt = dt / steps;
    for (let s = 0; s < steps && !this.dead; s++) {
      this.vy += this.grav * sdt;
      this.x += this.vx * sdt;
      this.y += this.vy * sdt;
      if (rectHitsSolid(this.x, this.y, this.w, this.h)) { this.explode(); break; }
    }
    const p = G.player;
    if (!this.dead && p && G.state === 'PLAY' && p.iframes <= 0 && p.dashT <= 0
        && rectsOverlap(this, p)) this.explode();
  }
  explode() {
    if (this.dead) return;
    this.dead = true;
    const r = this.radius;
    ParticleSystem.smoke(this.cx, this.cy, 5, r / 2);
    for (let i = 0; i < 10; i++) {
      ParticleSystem.spawn({
        x: this.cx + rand(-4, 4), y: this.cy + rand(-4, 4),
        vx: rand(-130, 130), vy: rand(-170, -30),
        ttl: rand(0.3, 0.6), size: rand(1, 2.5),
        color: ['#e8dcc0', '#a89a7c', '#5f5488'][randi(0, 2)], grav: 900, bounce: 0.3,
      });
    }
    Camera.addShake(0.22);
    AudioSys.play('boom');
    const p = G.player;
    if (p && G.state === 'PLAY' && p.iframes <= 0 && p.dashT <= 0) {
      const pr = { x: this.cx - r, y: this.cy - r, w: r * 2, h: r * 2 };
      if (rectsOverlap(pr, p)) p.hurt(this.dmg, sign(p.cx - this.cx) || 1);
    }
  }
  draw(g) {
    g.save();
    g.translate(Math.round(this.cx), Math.round(this.cy));
    g.rotate(this.spin);
    g.fillStyle = '#e8dcc0';
    g.fillRect(-3, -1, 6, 2);
    g.fillRect(-1, -3, 2, 6);
    g.fillStyle = '#a89a7c';
    g.fillRect(-3, 0, 6, 1);
    g.restore();
    g.globalCompositeOperation = 'lighter';
    drawGlow(g, this.cx, this.cy, 6, '232,220,192', 0.16);
    g.globalCompositeOperation = 'source-over';
  }
}

class EgorgeurEnemy {
  constructor(x, y, stage = 1) {
    this.kind = 'egorgeur';
    this.x = x; this.y = y;
    this.w = 11; this.h = 14;
    this.vx = 0; this.vy = 0;
    this.dir = Math.random() < 0.5 ? -1 : 1;
    this.state = 'PATROL';
    this.hp = 26 * (1 + 0.3 * (stage - 1));
    this.maxHp = this.hp;
    this.dmg = Math.min(12 + 2 * (stage - 1), 22);
    this.t = 0; this.walkT = 0; this.dashN = 0;
    this.flash = 0; this.hpShow = 0; this.stunT = 0;
    this.hitDone = false; this.dead = false; this.spikeCd = 0;
    this.onGround = false; this.hitWall = false; this.dropTimer = 0;
    this.stunMult = 0.9;
  }
  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }

  update(dt) {
    this.flash = Math.max(0, this.flash - dt);
    this.hpShow = Math.max(0, this.hpShow - dt);
    this.spikeCd = Math.max(0, this.spikeCd - dt);
    this.walkT += dt;
    const p = G.player;
    const playing = p && G.state === 'PLAY';

    if (this.stunT > 0) {
      this.stunT -= dt;
      this.vx *= Math.max(0, 1 - 8 * dt);
    } else {
      switch (this.state) {
        case 'PATROL': {
          if (this.hitWall) this.dir *= -1;
          this.vx = this.dir * 18;
          if (playing && Math.abs(p.cx - this.cx) < 130 && Math.abs(p.cy - this.cy) < 50) {
            this.state = 'STALK';
            AudioSys.play('groan');
          }
          break;
        }
        case 'STALK': {
          if (!playing) { this.state = 'PATROL'; break; }
          this.dir = sign(p.cx - this.cx) || this.dir;
          this.vx = this.dir * 84;
          const pb = platformBounds(this);
          if (pb) {
            const edge = this.dir > 0 ? this.x + this.w + 5 : this.x - 5;
            if (edge <= pb.lo || edge >= pb.hi) this.vx = 0;
          }
          if (Math.abs(p.cx - this.cx) < 34 && Math.abs(p.cy - this.cy) < 26) {
            this.state = 'WINDUP';
            this.t = 0.26;
            this.vx = 0;
            AudioSys.play('whoosh');
          }
          if (Math.abs(p.cx - this.cx) > 190) this.state = 'PATROL';
          break;
        }
        case 'WINDUP': {
          this.t -= dt;
          this.vx = 0;
          if (playing) this.dir = sign(p.cx - this.cx) || this.dir;
          if (this.t <= 0) {
            this.state = 'DASH';
            this.t = 0.26;
            this.vx = this.dir * 250;
            this.vy = -30;
            this.hitDone = false;
          }
          break;
        }
        case 'DASH': {
          this.t -= dt;
          if (playing && !this.hitDone && rectsOverlap(this, p)) {
            p.hurt(this.dmg, this.dir);
            this.hitDone = true;
          }
          if (this.hitWall) this.t = Math.min(this.t, 0.04);
          if (this.t <= 0) {
            this.vx = 0;
            const d2 = playing ? Math.abs(p.cx - this.cx) : 999;
            if (this.dashN < 1 && d2 < 80 && Math.random() < 0.6) {
              this.dashN++;
              this.state = 'WINDUP';
              this.t = 0.16;
            } else {
              this.dashN = 0;
              this.state = 'TIRED';
              this.t = 0.7;
            }
          }
          break;
        }
        case 'TIRED': {
          this.t -= dt;
          this.vx *= Math.max(0, 1 - 8 * dt);
          if (this.t <= 0) this.state = 'STALK';
          break;
        }
      }
    }

    this.vy = Math.min(PHYS.MAX_FALL, this.vy + PHYS.GRAVITY * dt);
    moveEntity(this, dt);
    if (this.stunT <= 0) clampToPlatform(this);
    spikeCheck(this, false);
  }

  draw(g) {
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.beginPath();
    g.ellipse(Math.round(this.cx), Math.round(this.y + this.h) - 1, this.w * 0.55, 2, 0, 0, 7);
    g.fill();

    const frame = this.state === 'WINDUP' ? SPR.e_windup
      : (Math.floor(this.walkT / 0.14) % 2 === 0 ? SPR.e_walkA : SPR.e_walkB);

    g.save();
    g.translate(Math.round(this.cx), Math.round(this.y + this.h));
    g.scale(this.dir, 1);
    g.drawImage(frame, -Math.floor(frame.width / 2), -frame.height);

    g.globalCompositeOperation = 'lighter';
    g.fillStyle = 'rgba(255,46,99,0.5)';
    g.fillRect(8, 4, 3, 2);
    g.globalCompositeOperation = 'source-over';
    g.restore();

    if (this.state === 'WINDUP' || this.state === 'DASH') {
      const a = 0.3 + 0.25 * Math.sin(G.time * 26);
      g.globalAlpha = a;
      g.drawImage(PixelArtFactory.tinted('e_windup', '#ff2e63'),
        Math.round(this.cx) - 6, Math.round(this.y + this.h) - frame.height);
      g.globalAlpha = 1;
    }

    if (this.flash > 0) {
      g.globalAlpha = clamp(this.flash / 0.12, 0, 1) * 0.85;
      g.drawImage(PixelArtFactory.tinted(this.state === 'WINDUP' ? 'e_windup' : 'e_walkA', '#ffffff'),
        Math.round(this.cx) - 6, Math.round(this.y + this.h) - frame.height);
      g.globalAlpha = 1;
    }

    if (this.hpShow > 0 && !this.dead) {
      const bw = 12, bx = Math.round(this.cx - bw / 2), by = Math.round(this.y) - 4;
      g.fillStyle = '#14101f';
      g.fillRect(bx - 1, by - 1, bw + 2, 4);
      g.fillStyle = '#e85d75';
      g.fillRect(bx, by, Math.round(bw * clamp(this.hp / this.maxHp, 0, 1)), 2);
    }
  }
}

class BalistierEnemy {
  constructor(x, y, stage = 1) {
    this.kind = 'balistier';
    this.x = x; this.y = y;
    this.w = 12; this.h = 15;
    this.vx = 0; this.vy = 0;
    this.dir = Math.random() < 0.5 ? -1 : 1;
    this.state = 'PATROL';
    this.hp = 30 * (1 + 0.3 * (stage - 1));
    this.maxHp = this.hp;
    this.dmg = Math.min(12 + 2 * (stage - 1), 20);
    this.t = 0; this.walkT = 0; this.cd = rand(0.6, 1.4);
    this.flash = 0; this.hpShow = 0; this.stunT = 0;
    this.hitDone = false; this.dead = false; this.spikeCd = 0;
    this.onGround = false; this.hitWall = false; this.dropTimer = 0;
    this.stunMult = 0.9;
  }
  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }

  update(dt) {
    this.flash = Math.max(0, this.flash - dt);
    this.hpShow = Math.max(0, this.hpShow - dt);
    this.spikeCd = Math.max(0, this.spikeCd - dt);
    this.cd = Math.max(0, this.cd - dt);
    this.walkT += dt;
    const p = G.player;
    const playing = p && G.state === 'PLAY';

    if (this.stunT > 0) {
      this.stunT -= dt;
      this.vx *= Math.max(0, 1 - 8 * dt);
    } else {
      switch (this.state) {
        case 'PATROL': {
          this.vx = 0;
          if (!playing) break;
          const dx = Math.abs(p.cx - this.cx), dy = Math.abs(p.cy - this.cy);
          if (dx < 52 && dy < 60 && this.onGround && this.cd <= 0) {
            this.dir = sign(p.cx - this.cx) || this.dir;
            this.vx = -this.dir * 130;
            this.vy = -190;
            this.state = 'HOP';
            this.cd = 1.2;
          } else if (dx > 66 && dx < 290 && dy < 100 && this.cd <= 0
                     && lineOfSight(this.cx, this.cy, p.cx, p.cy)) {
            this.dir = sign(p.cx - this.cx) || this.dir;
            this.state = 'AIM';
            this.t = 0.55;
            this.vx = 0;
          }
          break;
        }
        case 'AIM': {
          this.t -= dt;
          this.vx = 0;
          if (playing) this.dir = sign(p.cx - this.cx) || this.dir;
          if (this.t <= 0) {
            if (playing) {
              const dx2 = p.cx - this.cx, dy2 = (p.cy - 6) - this.cy;
              const tf = 0.85;
              const bvx = clamp(dx2 / tf, -250, 250);
              const bvy = (dy2 - 0.5 * 860 * tf * tf) / tf;
              G.arrows.push(new BoneBomb(this.cx + this.dir * 6, this.y - 2, bvx, bvy,
                this.dmg, { radius: 20 }));
              AudioSys.play('throw');
            }
            this.state = 'RECOVER';
            this.t = rand(1.5, 2.3);
          }
          break;
        }
        case 'HOP': {
          if (this.onGround && this.vy >= 0) { this.state = 'PATROL'; this.cd = 1; }
          break;
        }
        case 'RECOVER': {
          this.t -= dt;
          this.vx = 0;
          if (this.t <= 0) { this.state = 'PATROL'; this.cd = 0.4; }
          break;
        }
      }
    }

    this.vy = Math.min(PHYS.MAX_FALL, this.vy + PHYS.GRAVITY * dt);
    moveEntity(this, dt);
    if (this.stunT <= 0) clampToPlatform(this);
    spikeCheck(this, false);
  }

  draw(g) {
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.beginPath();
    g.ellipse(Math.round(this.cx), Math.round(this.y + this.h) - 1, this.w * 0.55, 2, 0, 0, 7);
    g.fill();

    const frame = this.state === 'AIM' ? SPR.u_aim : SPR.u_idle;
    g.save();
    g.translate(Math.round(this.cx), Math.round(this.y + this.h));
    g.scale(this.dir, 1);
    g.drawImage(frame, -Math.floor(frame.width / 2), -frame.height);

    g.globalCompositeOperation = 'lighter';
    g.fillStyle = 'rgba(255,46,99,0.5)';
    g.fillRect(9, 3, 3, 2);
    g.globalCompositeOperation = 'source-over';
    g.restore();

    if (this.state === 'AIM') {
      const a = 0.3 + 0.25 * Math.sin(G.time * 22);
      g.globalAlpha = a;
      g.drawImage(PixelArtFactory.tinted('u_aim', '#ff2e63'),
        Math.round(this.cx) - 6, Math.round(this.y + this.h) - frame.height);
      g.globalAlpha = 1;
    }

    if (this.flash > 0) {
      g.globalAlpha = clamp(this.flash / 0.12, 0, 1) * 0.85;
      g.drawImage(PixelArtFactory.tinted('u_idle', '#ffffff'),
        Math.round(this.cx) - 6, Math.round(this.y + this.h) - frame.height);
      g.globalAlpha = 1;
    }

    if (this.hpShow > 0 && !this.dead) {
      const bw = 14, bx = Math.round(this.cx - bw / 2), by = Math.round(this.y) - 4;
      g.fillStyle = '#14101f';
      g.fillRect(bx - 1, by - 1, bw + 2, 4);
      g.fillStyle = '#d8d0a0';
      g.fillRect(bx, by, Math.round(bw * clamp(this.hp / this.maxHp, 0, 1)), 2);
    }
  }
}

class VespereEnemy {
  constructor(x, y, stage = 1) {
    this.kind = 'vespere';
    this.x = x; this.y = y;
    this.w = 10; this.h = 8;
    this.vx = 0; this.vy = 0;
    this.state = 'HOVER';
    this.hp = 16 * (1 + 0.26 * (stage - 1));
    this.maxHp = this.hp;
    this.dmg = Math.min(8 + 2 * (stage - 1), 16);
    this.t = 0; this.walkT = 0; this.cd = rand(1.2, 2.6);
    this.diveDx = 0; this.diveDy = 0;
    this.seed = rand(0, 10);
    this.flash = 0; this.hpShow = 0; this.stunT = 0;
    this.dead = false; this.onGround = false; this.spikeCd = 0;
    this.stunMult = 0.85;
  }
  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }

  moveFree(dt) {
    let nx = this.x + this.vx * dt;
    if (rectHitsSolid(nx, this.y, this.w, this.h)) { this.vx *= -0.55; }
    else this.x = nx;
    let ny = this.y + this.vy * dt;
    if (rectHitsSolid(this.x, ny, this.w, this.h)) { this.vy *= -0.55; }
    else this.y = ny;
  }

  update(dt) {
    this.flash = Math.max(0, this.flash - dt);
    this.hpShow = Math.max(0, this.hpShow - dt);
    this.cd = Math.max(0, this.cd - dt);
    this.walkT += dt;
    const p = G.player;
    const playing = p && G.state === 'PLAY';
    const dist = playing ? Math.hypot(p.cx - this.cx, p.cy - this.cy) : 999;

    if (this.stunT > 0) {
      this.stunT -= dt;
      this.vx *= Math.max(0, 1 - 4 * dt);
      this.vy *= Math.max(0, 1 - 4 * dt);
    } else {
      switch (this.state) {
        case 'HOVER': {
          const ty = playing ? p.cy - 52 + Math.sin(G.time * 2.1 + this.seed) * 14 : this.y;
          this.vy = lerp(this.vy, clamp((ty - this.cy) * 2.5, -90, 90), 3 * dt);
          const tx = playing ? p.cx + Math.sin(G.time * 1.3 + this.seed * 2) * 46 : this.cx;
          this.vx = lerp(this.vx, clamp((tx - this.cx) * 1.8, -75, 75), 2.6 * dt);
          if (playing && dist < 130 && this.cd <= 0 && Math.abs(p.cy - this.cy) < 90) {
            this.state = 'TELE';
            this.t = 0.3;
            AudioSys.play('whoosh');
          }
          break;
        }
        case 'TELE': {
          this.t -= dt;
          this.vx *= Math.max(0, 1 - 6 * dt);
          this.vy *= Math.max(0, 1 - 6 * dt);
          if (this.t <= 0 && playing) {
            const dx = p.cx - this.cx, dy = (p.cy - 4) - this.cy;
            const d = Math.hypot(dx, dy) || 1;
            this.diveDx = dx / d; this.diveDy = dy / d;
            this.state = 'DIVE';
            this.t = 0.5;
          }
          break;
        }
        case 'DIVE': {
          this.t -= dt;
          this.vx = this.diveDx * 245;
          this.vy = this.diveDy * 245;
          if (playing && rectsOverlap(this, p)) {
            p.hurt(this.dmg, sign(this.diveDx) || 1);
            this.state = 'CLIMB';
            this.t = 0.9;
          }
          if (this.t <= 0) { this.state = 'CLIMB'; this.t = 0.8; }
          break;
        }
        case 'CLIMB': {
          this.t -= dt;
          this.vx = lerp(this.vx, clamp((this.cx - p.cx) * 0.4, -60, 60), 2.5 * dt);
          this.vy = lerp(this.vy, -70, 2.5 * dt);
          if (this.t <= 0) { this.state = 'HOVER'; this.cd = rand(1.3, 2.4); }
          break;
        }
      }
    }

    this.moveFree(dt);

    if (playing && p) {
      const minY = Math.max(T * 2 + 4, p.cy - 110);
      if (this.cy < minY) { this.y = minY - this.h / 2; if (this.vy < 0) this.vy = 50; }
    }

    if (Math.random() < dt * 14) {
      ParticleSystem.spawn({
        x: this.cx + rand(-3, 3), y: this.cy + rand(-2, 2),
        vx: rand(-10, 10), vy: rand(-14, 2),
        ttl: rand(0.2, 0.4), size: rand(1, 1.5),
        color: '#a06fe0', add: true, flicker: true,
      });
    }
  }

  draw(g) {
    const frame = this.state === 'DIVE' ? SPR.l_dive
      : (Math.floor(this.walkT / 0.12) % 2 === 0 ? SPR.l_flyA : SPR.l_flyB);
    const flip = this.state === 'DIVE' ? this.diveDx < 0 : this.vx < 0;
    g.save();
    g.translate(Math.round(this.cx), Math.round(this.cy));
    g.scale(flip ? -1 : 1, 1);
    g.drawImage(frame, -Math.floor(frame.width / 2), -Math.floor(frame.height / 2));
    g.restore();

    g.globalCompositeOperation = 'lighter';
    drawGlow(g, this.cx, this.cy, 8, '160,111,224', this.state === 'TELE' ? 0.35 : 0.18);
    g.globalCompositeOperation = 'source-over';

    if (this.flash > 0) {
      g.globalAlpha = clamp(this.flash / 0.12, 0, 1) * 0.85;
      g.drawImage(PixelArtFactory.tinted('l_flyA', '#ffffff'),
        Math.round(this.cx) - 5, Math.round(this.cy) - 4);
      g.globalAlpha = 1;
    }

    if (this.hpShow > 0 && !this.dead) {
      const bw = 10, bx = Math.round(this.cx - bw / 2), by = Math.round(this.y) - 6;
      g.fillStyle = '#14101f';
      g.fillRect(bx - 1, by - 1, bw + 2, 4);
      g.fillStyle = '#a06fe0';
      g.fillRect(bx, by, Math.round(bw * clamp(this.hp / this.maxHp, 0, 1)), 2);
    }
  }
}

class GeoBoss {
  constructor(x, y, stage = 1) {
    this.kind = 'boss';
    this.x = x; this.y = y;
    this.w = 17; this.h = 20;
    this.vx = 0; this.vy = 0;
    this.dir = -1;
    this.state = 'IDLE';
    this.hp = 130 * (1 + 0.32 * (stage - 1));
    this.maxHp = this.hp;
    this.dmg = Math.min(22 + 3 * (stage - 1), 34);
    this.waveDmg = Math.max(10, this.dmg - 8);
    this.t = 0; this.walkT = 0; this.leapCd = 0; this.roarCd = 0;
    this.flash = 0; this.hpShow = 0; this.stunT = 0;
    this.hitDone = false; this.dead = false; this.spikeCd = 0;
    this.onGround = false; this.hitWall = false; this.dropTimer = 0;
    this.kbMult = 0.15;
    this.stunMult = 0.5;
    this.waves = [];
    this.leapBounds = null;
    this.attackCount = 0;
  }
  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }

  spawnWaves() {
    const y = this.y + this.h;
    this.waves.push({ x: this.cx - 10, y, dir: -1, dist: 0, hit: false, dead: false });
    this.waves.push({ x: this.cx + 10, y, dir: 1, dist: 0, hit: false, dead: false });
  }

  update(dt) {
    this.flash = Math.max(0, this.flash - dt);
    this.hpShow = Math.max(0, this.hpShow - dt);
    this.spikeCd = Math.max(0, this.spikeCd - dt);
    this.leapCd = Math.max(0, this.leapCd - dt);
    this.roarCd = Math.max(0, this.roarCd - dt);
    this.walkT += dt;

    const p = G.player;
    for (const w of this.waves) {
      if (w.dead) continue;
      const step = 190 * dt;
      w.x += w.dir * step;
      w.dist += step;
      if (w.dist > 120 || rectHitsSolid(w.x - 6, w.y - 10, 12, 10)) { w.dead = true; continue; }
      if (p && G.state === 'PLAY' && !w.hit && p.iframes <= 0 && p.dashT <= 0) {
        const wr = { x: w.x - 7, y: w.y - 12, w: 14, h: 12 };
        if (rectsOverlap(wr, p)) { if (p.hurt(this.waveDmg, w.dir)) w.hit = true; }
      }
      if (Math.random() < dt * 26) {
        ParticleSystem.spawn({
          x: w.x + rand(-4, 4), y: w.y - rand(0, 8),
          vx: rand(-12, 12), vy: rand(-60, -20),
          ttl: 0.35, size: rand(1, 2), color: COL.fire3, add: true, flicker: true,
        });
      }
    }
    this.waves = this.waves.filter(w => !w.dead);

    const playing = p && G.state === 'PLAY';

    if (this.stunT > 0) {
      this.stunT -= dt;
      this.vx *= Math.max(0, 1 - 6 * dt);
    } else {
      switch (this.state) {
        case 'IDLE': {
          this.vx *= Math.max(0, 1 - 8 * dt);
          if (playing) {
            const dist = Math.abs(p.cx - this.cx);
            if (dist > 170 && this.roarCd <= 0) {

              this.roarCd = 2.6;
              AudioSys.play('roar');
              Camera.addShake(0.15);
            }
            if (dist < 170) { this.state = 'CHASE'; AudioSys.play('roar'); }
          }
          break;
        }
        case 'CHASE': {
          if (!playing) { this.state = 'IDLE'; break; }
          this.dir = sign(p.cx - this.cx) || this.dir;
          this.vx = this.dir * 42;
          const pb = platformBounds(this);
          if (pb) {
            const edge = this.dir > 0 ? this.x + this.w + 5 : this.x - 5;
            if (edge <= pb.lo || edge >= pb.hi) this.vx = 0;
          }
          const dx = Math.abs(p.cx - this.cx);
          this.attackCount++;
          if (dx < 58 && Math.abs(p.cy - this.cy) < 30) {
            this.state = 'WINDUP';
            this.t = 0.5;
            this.vx = 0;
            AudioSys.play('charge');
          } else if (dx < 190 && Math.abs(p.cy - this.cy) < 90 && this.leapCd <= 0
                     && this.attackCount % 4 === 0) {
            this.state = 'CROUCH';
            this.t = 0.45;
            this.vx = 0;
            this.leapCd = 4.5;
            AudioSys.play('roar');
          }
          if (Math.abs(p.cx - this.cx) > 210) this.state = 'IDLE';
          break;
        }
        case 'WINDUP': {
          this.t -= dt;
          this.vx = 0;
          if (this.t <= 0) {
            const pb = platformBounds(this);
            const landX = this.cx + this.dir * 60;
            if (pb && (landX < pb.lo || landX > pb.hi)) { this.state = 'CHASE'; break; }
            this.state = 'SWIPE';
            this.t = 0.3;
            this.vx = this.dir * 130;
            this.hitDone = false;
            AudioSys.play('slash3');
          }
          break;
        }
        case 'SWIPE': {
          this.t -= dt;
          if (playing && !this.hitDone) {
            const hit = this.dir > 0
              ? { x: this.cx + 4, y: this.y - 2, w: 46, h: this.h + 2 }
              : { x: this.cx - 50, y: this.y - 2, w: 46, h: this.h + 2 };
            if (rectsOverlap(hit, p)) { p.hurt(this.dmg, this.dir); this.hitDone = true; }
          }
          if (this.t <= 0) { this.state = 'RECOVER'; this.t = 0.75; this.vx = 0; }
          break;
        }
        case 'CROUCH': {
          this.t -= dt;
          this.vx = 0;
          if (this.t <= 0 && playing) {

            this.leapBounds = platformBounds(this) || null;
            let dx = p.cx - this.cx;
            const dxMax = 130;
            dx = clamp(dx, -dxMax, dxMax);
            this.vx = dx * 1.7;
            this.vy = -350;
            this.dir = sign(dx) || this.dir;
            this.state = 'LEAP';
            this.hitDone = false;
            AudioSys.play('jump');
          }
          break;
        }
        case 'LEAP': {
          if (this.onGround && this.vy >= 0) {

            this.state = 'SLAM';
            this.t = 0.55;
            this.vx = 0;
            this.spawnWaves();
            AudioSys.play('boom');
            Camera.addShake(0.75);
            G.hitstop = Math.max(G.hitstop, 0.06);
            for (let i = 0; i < 26; i++) {
              ParticleSystem.spawn({
                x: this.cx + rand(-18, 18), y: this.y + this.h,
                vx: rand(-160, 160), vy: rand(-190, -30),
                ttl: rand(0.3, 0.7), size: rand(1.5, 3),
                color: ['#4d4170', '#5f5488', '#ff9a2e'][randi(0, 2)], grav: 800,
              });
            }
          }

          if (this.leapBounds) {
            if (this.x < this.leapBounds.lo + 2) { this.x = this.leapBounds.lo + 2; this.vx = Math.max(0, this.vx); }
            if (this.x + this.w > this.leapBounds.hi - 2) { this.x = this.leapBounds.hi - 2 - this.w; this.vx = Math.min(0, this.vx); }
          }
          break;
        }
        case 'SLAM': {
          this.t -= dt;
          this.vx = 0;
          if (this.t <= 0) { this.state = 'CHASE'; this.leapBounds = null; }
          break;
        }
        case 'RECOVER': {
          this.t -= dt;
          this.vx *= Math.max(0, 1 - 6 * dt);
          if (this.t <= 0) this.state = 'CHASE';
          break;
        }
      }
    }

    this.vy = Math.min(PHYS.MAX_FALL, this.vy + PHYS.GRAVITY * dt);
    moveEntity(this, dt);
    if (this.stunT <= 0 && this.state !== 'LEAP') clampToPlatform(this);
    spikeCheck(this, false);
  }

  draw(g) {
    g.fillStyle = 'rgba(0,0,0,0.4)';
    g.beginPath();
    g.ellipse(Math.round(this.cx), Math.round(this.y + this.h) - 1, this.w * 0.62, 3, 0, 0, 7);
    g.fill();

    const frame = this.state === 'WINDUP' || this.state === 'CROUCH' ? SPR.b_windup
      : this.state === 'LEAP' ? SPR.b_leap
      : this.state === 'SLAM' ? SPR.b_slam
      : (Math.floor(this.walkT / 0.26) % 2 === 0 ? SPR.b_walkA : SPR.b_walkB);

    g.save();
    g.translate(Math.round(this.cx), Math.round(this.y + this.h));
    g.scale(this.dir, 1);
    g.drawImage(frame, -Math.floor(frame.width / 2), -frame.height);

    g.globalCompositeOperation = 'lighter';
    g.fillStyle = 'rgba(255,46,99,0.8)';
    g.fillRect(7, 2, 3, 2);
    g.globalCompositeOperation = 'source-over';
    g.restore();

    if (this.state === 'WINDUP' || this.state === 'CROUCH') {
      const a = 0.3 + 0.25 * Math.sin(G.time * 20);
      g.globalAlpha = a;
      g.drawImage(PixelArtFactory.tinted('b_windup', '#ff2e63'),
        Math.round(this.cx) - 10, Math.round(this.y + this.h) - frame.height);
      g.globalAlpha = 1;
    }
    if (this.flash > 0) {
      g.globalAlpha = clamp(this.flash / 0.12, 0, 1) * 0.8;
      g.drawImage(PixelArtFactory.tinted('b_walkA', '#ffffff'),
        Math.round(this.cx) - 10, Math.round(this.y + this.h) - frame.height);
      g.globalAlpha = 1;
    }

    g.globalCompositeOperation = 'lighter';
    for (const w of this.waves) {
      if (w.dead) continue;
      const k = 1 - w.dist / 120;
      g.fillStyle = `rgba(255,154,46,${(0.6 * k).toFixed(2)})`;
      g.fillRect(Math.round(w.x) - 5, Math.round(w.y) - 7, 10, 7);
      g.fillStyle = `rgba(255,247,214,${(0.7 * k).toFixed(2)})`;
      g.fillRect(Math.round(w.x) - 2, Math.round(w.y) - 5, 4, 5);
    }
    g.globalCompositeOperation = 'source-over';
  }
}

/* ================================================================
   16ter. LE COLOSSE D'OS — gros boss des paliers (X, XV, XX…).
   Répertoire d'attaques différent du Géolier : gerbe d'os en cloche,
   fracture sismique (mini-ondes + roches tombantes), charge murale
   punie par un étourdissement, invocation de servitudes.
   ================================================================*/
class ColossusBoss {
  constructor(x, y, stage = 1) {
    this.kind = 'colossus';
    this.x = x; this.y = y;
    this.w = 28; this.h = 38;
    this.vx = 0; this.vy = 0;
    this.dir = -1;
    this.state = 'IDLE';
    this.hp = 320 * (1 + 0.3 * (stage - 1));
    this.maxHp = this.hp;
    this.dmg = Math.min(24 + 3 * (stage - 1), 38);
    this.t = 0; this.walkT = 0;
    this.throwCd = 2.2; this.slamCd = 3.5; this.chargeCd = 4.5; this.summonCd = 9;
    this.throwN = 0; this.hitDone = false;
    this.flash = 0; this.hpShow = 0; this.stunT = 0;
    this.dead = false; this.onGround = false; this.hitWall = false;
    this.spikeCd = 0; this.dropTimer = 0;
    this.kbMult = 0.05;
    this.stunMult = 0.35;
    this.bones = [];
    this.rocks = [];
    this.qwaves = [];
    this.attackCount = 0;
    this.enraged = false;
  }
  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }

  lobBone() {
    const p = G.player;
    if (!p) return;
    const dx = p.cx - this.cx + rand(-18, 18);
    const dy = (p.cy - 4) - (this.y + 8);
    const tf = 0.9;
    const bvx = clamp(dx / tf, -260, 260);
    const bvy = (dy - 0.5 * 860 * tf * tf) / tf;
    this.bones.push(new BoneBomb(this.cx + this.dir * 12, this.y + 6, bvx, bvy,
      Math.round(this.dmg * 0.6), { radius: 22 }));
    AudioSys.play('throw');
  }

  update(dt) {
    this.flash = Math.max(0, this.flash - dt);
    this.hpShow = Math.max(0, this.hpShow - dt);
    this.spikeCd = Math.max(0, this.spikeCd - dt);
    this.walkT += dt;
    const p = G.player;
    const playing = p && G.state === 'PLAY';
    this.enraged = this.hp < this.maxHp * 0.5;

    for (const b of this.bones) b.update(dt);
    this.bones = this.bones.filter(b => !b.dead);

    for (const r of this.rocks) {
      if (r.delay > 0) { r.delay -= dt; continue; }
      r.vy += 1250 * dt;
      r.y += r.vy * dt;
      r.rot += dt * 8;
      if (playing && p.iframes <= 0 && p.dashT <= 0
          && rectsOverlap({ x: r.x - 5, y: r.y - 4, w: 10, h: 8 }, p)) {
        p.hurt(Math.round(this.dmg * 0.5), sign(p.cx - r.x) || 1);
        r.dead = true;
      }
      if (rectHitsSolid(r.x - 3, r.y, 6, 6) || r.y > Level.H * T + 40) {
        ParticleSystem.smoke(r.x, r.y, 2, 6);
        r.dead = true;
      }
    }
    this.rocks = this.rocks.filter(r => !r.dead);

    for (const w of this.qwaves) {
      if (w.dead) continue;
      const step = 170 * dt;
      w.x += w.dir * step;
      w.dist += step;
      if (w.dist > 74 || rectHitsSolid(w.x - 5, w.y - 9, 10, 9)) { w.dead = true; continue; }
      if (playing && !w.hit && p.iframes <= 0 && p.dashT <= 0) {
        const wr = { x: w.x - 6, y: w.y - 11, w: 12, h: 11 };
        if (rectsOverlap(wr, p)) { if (p.hurt(Math.round(this.dmg * 0.45), w.dir)) w.hit = true; }
      }
    }
    this.qwaves = this.qwaves.filter(w => !w.dead);

    if (this.stunT > 0) {
      this.stunT -= dt;
      this.vx *= Math.max(0, 1 - 6 * dt);
    } else {
      const spd = this.enraged ? 1.3 : 1;
      switch (this.state) {
        case 'IDLE': {
          this.vx *= Math.max(0, 1 - 8 * dt);
          if (playing && Math.abs(p.cx - this.cx) < 220) {
            this.state = 'CHASE';
            AudioSys.play('roar');
            Camera.addShake(0.3);
          }
          break;
        }
        case 'CHASE': {
          if (!playing) { this.state = 'IDLE'; break; }
          this.dir = sign(p.cx - this.cx) || this.dir;
          this.vx = this.dir * 34;
          const pb = platformBounds(this);
          if (pb) {
            const edge = this.dir > 0 ? this.x + this.w + 5 : this.x - 5;
            if (edge <= pb.lo || edge >= pb.hi) this.vx = 0;
          }
          this.attackCount++;
          const dx = Math.abs(p.cx - this.cx);
          this.throwCd -= dt * spd; this.slamCd -= dt * spd;
          this.chargeCd -= dt * spd; this.summonCd -= dt * spd;
          if (dx < 64 && Math.abs(p.cy - this.cy) < 40 && this.slamCd <= 0) {
            this.state = 'CROUCH_S';
            this.t = 0.5;
            this.vx = 0;
            this.slamCd = 4.2;
            AudioSys.play('charge');
          } else if (dx > 70 && dx < 250 && Math.abs(p.cy - this.cy) < 70 && this.throwCd <= 0) {
            this.state = 'WIND_T';
            this.t = 0.55;
            this.vx = 0;
            this.throwCd = 3.4;
            this.throwN = this.enraged ? 4 : 3;
            AudioSys.play('charge');
          } else if (dx > 130 && this.chargeCd <= 0) {
            this.state = 'LEAN';
            this.t = 0.6;
            this.vx = 0;
            this.chargeCd = 5.5;
            AudioSys.play('roar');
          } else if (this.summonCd <= 0) {
            const minions = G.enemies.filter(e => !e.dead && e !== this
              && e.kind !== 'boss' && e.kind !== 'colossus').length;
            if (minions < 2) {
              this.state = 'ROAR_S';
              this.t = 0.8;
              this.vx = 0;
              this.summonCd = 13;
              AudioSys.play('roar');
            } else this.summonCd = 5;
          }
          if (Math.abs(p.cx - this.cx) > 260) this.state = 'IDLE';
          break;
        }
        case 'WIND_T': {
          this.t -= dt;
          this.vx = 0;
          if (playing) this.dir = sign(p.cx - this.cx) || this.dir;
          if (this.t <= 0) { this.state = 'THROW'; this.t = 0.42; this.hitDone = false; }
          break;
        }
        case 'THROW': {
          this.t -= dt;
          if (!this.hitDone) {
            this.lobBone();
            this.throwN--;
            this.hitDone = true;
          }
          if (this.t <= 0) {
            if (this.throwN > 0) { this.hitDone = false; this.t = 0.16; }
            else { this.state = 'RECOVER'; this.t = 0.7; }
          }
          break;
        }
        case 'CROUCH_S': {
          this.t -= dt;
          this.vx = 0;
          if (this.t <= 0) {
            this.vy = -300;
            this.state = 'LEAP_S';
            AudioSys.play('jump');
          }
          break;
        }
        case 'LEAP_S': {
          if (this.onGround && this.vy >= 0) {
            this.state = 'SLAM_S';
            this.t = 0.5;
            this.vx = 0;
            AudioSys.play('boom');
            Camera.addShake(0.85);
            G.hitstop = Math.max(G.hitstop, 0.06);
            this.qwaves.push({ x: this.cx - 12, y: this.y + this.h, dir: -1, dist: 0, hit: false, dead: false });
            this.qwaves.push({ x: this.cx + 12, y: this.y + this.h, dir: 1, dist: 0, hit: false, dead: false });
            const nR = this.enraged ? 6 : 4;
            const py2 = p ? Math.max(20, p.y - 170) : 40;
            for (let i = 0; i < nR; i++) {
              this.rocks.push({
                x: clamp(p.cx + rand(-70, 70), 20, Level.W * T - 20),
                y: py2 - rand(0, 40),
                vy: 0, rot: rand(0, 6), delay: i * 0.12, dead: false,
              });
            }
            for (let i = 0; i < 18; i++) {
              ParticleSystem.spawn({
                x: this.cx + rand(-20, 20), y: this.y + this.h,
                vx: rand(-170, 170), vy: rand(-200, -30),
                ttl: rand(0.3, 0.7), size: rand(1.5, 3),
                color: ['#4d4170', '#5f5488', '#d8ceb2'][randi(0, 2)], grav: 800,
              });
            }
          }
          break;
        }
        case 'SLAM_S': {
          this.t -= dt;
          if (this.t <= 0) this.state = 'CHASE';
          break;
        }
        case 'LEAN': {
          this.t -= dt;
          this.vx = 0;
          if (playing) this.dir = sign(p.cx - this.cx) || this.dir;
          if (this.t <= 0) {
            this.state = 'RUSH';
            this.t = 0.85;
            this.hitDone = false;
            this.vx = this.dir * (this.enraged ? 330 : 290);
            AudioSys.play('slash3');
          }
          break;
        }
        case 'RUSH': {
          this.t -= dt;
          if (playing && !this.hitDone && rectsOverlap(this, p)) {
            p.hurt(this.dmg, this.dir);
            this.hitDone = true;
          }
          if (this.hitWall) {
            this.state = 'STUNNED';
            this.t = 1.5;
            this.vx = 0;
            Camera.addShake(0.6);
            AudioSys.play('boom');
            ParticleSystem.smoke(this.cx + this.dir * 16, this.cy, 6, 12);
            break;
          }
          if (this.t <= 0) { this.state = 'RECOVER'; this.t = 0.9; this.vx = 0; }
          break;
        }
        case 'STUNNED': {
          this.t -= dt;
          this.vx = 0;
          if (Math.random() < dt * 20) {
            ParticleSystem.spawn({
              x: this.cx + rand(-10, 10), y: this.y - 8 + rand(-4, 4),
              vx: rand(-14, 14), vy: rand(-20, 0),
              ttl: 0.4, size: 1.5, color: '#ffe9b0', add: true, flicker: true,
            });
          }
          if (this.t <= 0) this.state = 'CHASE';
          break;
        }
        case 'ROAR_S': {
          this.t -= dt;
          this.vx = 0;
          if (this.t <= 0) {
            for (let i = 0; i < 2; i++) {
              const sx = this.cx + (i === 0 ? -32 : 32);
              if (!rectHitsSolid(sx - 6, this.y - 14, 12, 16)) {
                G.enemies.push(new ZombieEnemy(sx - 6, this.y - 14, G.stage));
                G.enemiesAlive++;
              }
            }
            this.state = 'RECOVER';
            this.t = 0.6;
          }
          break;
        }
        case 'RECOVER': {
          this.t -= dt;
          this.vx *= Math.max(0, 1 - 6 * dt);
          if (this.t <= 0) this.state = 'CHASE';
          break;
        }
      }
    }

    this.vy = Math.min(PHYS.MAX_FALL, this.vy + PHYS.GRAVITY * dt);
    moveEntity(this, dt);
    if (this.stunT <= 0 && this.state !== 'LEAP_S') clampToPlatform(this);
    spikeCheck(this, false);
  }

  draw(g) {
    g.fillStyle = 'rgba(0,0,0,0.4)';
    g.beginPath();
    g.ellipse(Math.round(this.cx), Math.round(this.y + this.h) - 1, this.w * 0.6, 4, 0, 0, 7);
    g.fill();

    const lean = this.state === 'LEAN' ? -this.dir * 3 : (this.state === 'RUSH' ? this.dir * 4 : 0);
    const step = this.state === 'CHASE' ? Math.sin(this.walkT * 7) : 0;
    const crouch = (this.state === 'CROUCH_S' || this.state === 'LEAP_S') ? 5 : 0;
    const bx = Math.round(this.cx + lean);
    const by = Math.round(this.y + this.h + crouch);

    g.save();
    g.translate(bx, by);
    g.scale(this.dir, 1);

    g.fillStyle = '#a89a7c';
    g.fillRect(-11, -14 + (step > 0 ? -1 : 0), 6, 14);
    g.fillRect(5, -14 + (step < 0 ? -1 : 0), 6, 14);
    g.fillStyle = '#d8ceb2';
    g.fillRect(-10, -13, 4, 12);
    g.fillRect(6, -13, 4, 12);
    g.fillRect(-10, -18, 20, 5);
    g.fillStyle = '#a89a7c';
    g.fillRect(-10, -15, 20, 2);
    g.fillStyle = '#d8ceb2';
    g.fillRect(-2, -32, 4, 15);
    g.fillStyle = '#c4b795';
    for (let i = 0; i < 3; i++) g.fillRect(-11, -31 + i * 4, 22, 2);
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = this.enraged ? 'rgba(255,46,99,0.9)' : 'rgba(125,255,208,0.85)';
    g.fillRect(-2, -27, 4, 3);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#d8ceb2';
    g.fillRect(-14, -33, 28, 4);
    g.fillRect(-17, -33 + (step > 0 ? -1 : 1), 5, 18);
    g.fillRect(12, -33 + (step < 0 ? -1 : 1), 5, 18);
    g.fillStyle = '#e8dcc0';
    g.fillRect(-5, -44, 11, 10);
    g.fillStyle = '#14101f';
    g.fillRect(2, -41, 3, 3);
    g.fillStyle = '#a89a7c';
    g.fillRect(-5, -36, 11, 2);
    g.fillStyle = '#6f6591';
    g.fillRect(-8, -30, 1, 6);
    g.fillRect(9, -22, 1, 7);
    g.restore();

    g.globalCompositeOperation = 'lighter';
    g.fillStyle = this.enraged ? 'rgba(255,46,99,0.8)' : 'rgba(125,255,208,0.75)';
    g.fillRect(bx + this.dir * 3, by - 42 + crouch, 3, 2);
    g.globalCompositeOperation = 'source-over';

    if (this.state === 'LEAN' || this.state === 'CROUCH_S' || this.state === 'WIND_T') {
      const a = 0.22 + 0.18 * Math.sin(G.time * 20);
      g.globalAlpha = a;
      g.fillStyle = '#ff9a2e';
      g.fillRect(bx - 17, by - 45 + crouch, 34, 46);
      g.globalAlpha = 1;
    }
    if (this.flash > 0) {
      g.globalAlpha = clamp(this.flash / 0.12, 0, 1) * 0.5;
      g.fillStyle = '#ffffff';
      g.fillRect(bx - 17, by - 45 + crouch, 34, 46);
      g.globalAlpha = 1;
    }

    for (const r of this.rocks) {
      if (r.delay > 0) {
        g.globalAlpha = 0.35 + 0.25 * Math.sin(G.time * 22);
        g.fillStyle = '#ff9a2e';
        g.fillRect(Math.round(r.x) - 4, Math.round(r.y) - 1, 8, 1);
        g.globalAlpha = 1;
        continue;
      }
      g.save();
      g.translate(Math.round(r.x), Math.round(r.y));
      g.rotate(r.rot);
      g.fillStyle = '#d8ceb2';
      g.fillRect(-4, -3, 8, 6);
      g.fillStyle = '#a89a7c';
      g.fillRect(-4, 1, 8, 2);
      g.restore();
    }

    for (const b of this.bones) b.draw(g);

    g.globalCompositeOperation = 'lighter';
    for (const w of this.qwaves) {
      if (w.dead) continue;
      const k = 1 - w.dist / 74;
      g.fillStyle = 'rgba(125,255,208,' + (0.55 * k).toFixed(2) + ')';
      g.fillRect(Math.round(w.x) - 5, Math.round(w.y) - 6, 10, 6);
    }
    g.globalCompositeOperation = 'source-over';
  }
}

/* ================================================================
   17. PROJECTILES — flèches néon (ennemis) & carreaux dorés (héros)
   ================================================================*/
class Arrow {
  constructor(x, y, dx, dy, dmg, opts = {}) {
    this.x = x; this.y = y;
    this.w = 8; this.h = 3;
    const sp = opts.speed || 210;
    this.vx = dx * sp; this.vy = dy * sp;
    this.ang = Math.atan2(dy, dx);
    this.dmg = dmg;
    this.friendly = !!opts.friendly;
    this.pierce = opts.pierce || 0;
    this.sprite = opts.sprite || 'arrow';
    this.hitSet = new Set();
    this.life = 3.5;
    this.dead = false;
    this.trailT = 0;
  }
  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }

  update(dt) {
    this.life -= dt;
    if (this.life <= 0) { this.dead = true; return; }

    const steps = Math.max(1, Math.ceil(Math.hypot(this.vx, this.vy) * dt / 8));
    const sdt = dt / steps;
    for (let s = 0; s < steps && !this.dead; s++) {
      this.x += this.vx * sdt;
      this.y += this.vy * sdt;
      if (rectHitsSolid(this.x, this.y, this.w, this.h)) {

        let broke = false;
        if (this.friendly) {
          const x0 = Math.floor(this.x / T), x1 = Math.floor((this.x + this.w - EPS) / T);
          const y0 = Math.floor(this.y / T), y1 = Math.floor((this.y + this.h - EPS) / T);
          for (let ty = y0; ty <= y1 && !broke; ty++) {
            for (let tx = x0; tx <= x1 && !broke; tx++) {
              if (Level.at(tx, ty) === 'W') {
                smashWalls({ x: tx * T, y: ty * T, w: T, h: T });
                AudioSys.play('crumble');
                Camera.addShake(0.32);
                broke = true;
              }
            }
          }
        }
        if (!broke) {
          this.dead = true;
          ParticleSystem.sparks(this.cx, this.cy, -sign(this.vx) || 1, 7);
          AudioSys.play('spark');
          break;
        }

      }
    }

    if (this.friendly && G.state === 'PLAY') {

      for (const e of G.enemies) {
        if (e.dead || this.hitSet.has(e)) continue;
        if (rectsOverlap(this, e)) {
          this.hitSet.add(e);
          hitEnemy(e, this.dmg, (sign(this.vx) || 1) * 180, -130, false);
          if (this.pierce > 0) this.pierce--;
          else { this.dead = true; break; }
        }
      }
    } else {
      const p = G.player;
      if (!this.dead && p && G.state === 'PLAY' && p.iframes <= 0 && p.dashT <= 0) {

        if (p.egideT > 0
            && rectsOverlap({ x: this.x - 7, y: this.y - 7, w: this.w + 14, h: this.h + 14 }, p)) {
          if (skillLv('egide') >= 3) {
            this.friendly = true;
            this.vx = -this.vx;
            this.vy = -Math.abs(this.vy) * 0.3 - 40;
            this.pierce = 1 + (this.pierce || 0);
            this.hitSet = new Set();
            ParticleSystem.sparks(this.cx, this.cy, -(sign(this.vx) || 1), 10);
          } else {
            this.dead = true;
            ParticleSystem.sparks(this.cx, this.cy, -(sign(this.vx) || 1), 10);
          }
          AudioSys.play('block');
          Camera.addShake(0.2);
        } else if (rectsOverlap(this, p) && p.guarding
                   && Math.cos(p.guardAngle() - Math.atan2(this.vy, this.vx)) < -0.25) {

          this.dead = true;
          ParticleSystem.sparks(this.cx, this.cy, p.facing, 10);
          AudioSys.play('block');
          Camera.addShake(0.18);
        } else if (rectsOverlap(this, p)) {
          if (p.hurt(this.dmg, sign(this.vx) || 1)) this.dead = true;
        }
      }
    }

    this.trailT -= dt;
    if (this.trailT <= 0 && !this.dead) {
      this.trailT = 0.028;
      ParticleSystem.spawn({
        x: this.cx, y: this.cy,
        vx: rand(-8, 8), vy: rand(-8, 8),
        ttl: 0.22, size: 1,
        color: this.friendly ? COL.gold : COL.cyan,
        add: true, flicker: true,
      });
    }
  }

  draw(g) {
    g.save();
    g.translate(Math.round(this.cx), Math.round(this.cy));
    g.rotate(this.ang);
    g.drawImage(SPR[this.sprite] || SPR.arrow, -4, -1);
    g.restore();
    g.globalCompositeOperation = 'lighter';
    drawGlow(g, this.cx, this.cy, 9, this.friendly ? '255,220,120' : '53,224,255', 0.28);
    g.globalCompositeOperation = 'source-over';
  }
}

/* ================================================================
   17bis. COMPÉTENCES & BUTIN — entités jouables
   ================================================================*/

function groundBelow(px, py) {
  const tx = Math.floor(px / T);
  let ty = Math.floor(py / T);
  if (ty < 0) ty = 0;
  for (let yy = ty; yy < Level.H; yy++) {
    if (Level.isSolid(tx, yy) || Level.isOneWay(tx, yy)) return yy * T;
  }
  return py;
}

class Grenade {
  constructor(x, y, vx, vy) {
    this.x = x; this.y = y;
    this.w = 4; this.h = 4;
    this.vx = vx; this.vy = vy;
    this.fuse = 0.95;
    this.t = 0;
    this.dead = false;
    this.onGround = false; this.hitWall = false; this.dropTimer = 0;
  }
  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }

  update(dt) {
    this.t += dt;
    this.fuse -= dt;
    this.vy = Math.min(PHYS.MAX_FALL, this.vy + 1500 * dt);
    const vyBefore = this.vy;
    moveEntity(this, dt);
    if (this.onGround) {
      this.vy = -Math.abs(vyBefore) * 0.42;
      if (Math.abs(this.vy) < 90) this.vy = 0;
      this.vx *= 0.55;
    }
    if (this.hitWall) this.vx *= -0.5;

    for (const e of G.enemies) {
      if (!e.dead && rectsOverlap(this, e)) { this.fuse = Math.min(this.fuse, 0.05); break; }
    }
    if (this.fuse <= 0) this.explode();
  }

  explode() {
    this.dead = true;
    const R = skillLv('grenade') >= 2 ? 46 : 38;
    for (const e of G.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.cx - this.cx, e.cy - this.cy);
      if (d < R + 10) {
        hitEnemy(e, 46 * clamp(1 - (d - 12) / R, 0.45, 1),
                 (sign(e.cx - this.cx) || 1) * 240, -260, true, 'bash');
      }
    }

    smashWalls({ x: this.cx - R, y: this.cy - R, w: R * 2, h: R * 2 });

    if (skillLv('grenade') >= 3) {
      const gy = groundBelow(this.cx, this.cy);
      if (gy - this.cy < 56) G.skillEnts.push(new FirePool(this.cx, gy));
    }

    Camera.addShake(0.65);
    G.hitstop = Math.max(G.hitstop, 0.07);
    G.whiteFlash = Math.min(0.35, G.whiteFlash + 0.25);
    AudioSys.play('boom');
    for (let i = 0; i < 26; i++) {
      ParticleSystem.spawn({
        x: this.cx, y: this.cy,
        vx: rand(-160, 160), vy: rand(-230, -20),
        ttl: rand(0.3, 0.8), size: rand(1, 3),
        color: [COL.fire1, COL.fire2, COL.fire3, COL.fire5][randi(0, 3)],
        add: true, grav: 240, flicker: true,
      });
    }
    ParticleSystem.smoke(this.cx, this.cy, 10, 26);
    ParticleSystem.sparks(this.cx, this.cy, 0, 10);
  }

  draw(g) {
    const blink = this.fuse < 0.45 && Math.floor(this.t * (this.fuse < 0.2 ? 24 : 12)) % 2 === 0;
    const x = Math.round(this.x), y = Math.round(this.y);
    g.drawImage(SPR.grenade, x - 2, y - 3);
    g.globalCompositeOperation = 'lighter';
    if (blink) {
      g.fillStyle = '#ff2e63';
      g.fillRect(x + 1, y - 4, 2, 2);
      drawGlow(g, x + 2, y - 3, 9, '255,46,99', 0.5);
    } else {
      drawGlow(g, x + 2, y - 3, 5, '255,170,80', 0.18);
    }
    g.globalCompositeOperation = 'source-over';
  }
}

class FirePool {
  constructor(x, gy) {
    this.x = x - 10; this.y = gy - 3;
    this.w = 20; this.h = 4;
    this.t = 0; this.ttl = 2; this.tick = 0.25;
    this.dead = false;
  }
  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y; }

  update(dt) {
    this.t += dt;
    this.ttl -= dt;
    if (this.ttl <= 0) { this.dead = true; return; }
    this.tick -= dt;
    if (this.tick <= 0) {
      this.tick = 0.4;
      for (const e of G.enemies) {
        if (!e.dead && rectsOverlap(this, e)) hitEnemy(e, 7, 0, -50, false);
      }
    }
    if (Math.random() < dt * 26) {
      ParticleSystem.spawn({
        x: this.x + rand(0, this.w), y: this.y,
        vx: rand(-8, 8), vy: rand(-52, -20),
        ttl: rand(0.25, 0.55), size: rand(1, 2),
        color: [COL.fire2, COL.fire3, COL.fire4][randi(0, 2)],
        add: true, flicker: true,
      });
    }
  }

  draw(g) {
    g.globalCompositeOperation = 'lighter';
    drawGlow(g, this.cx, this.y, 15 + Math.sin(this.t * 9) * 3, '255,150,40', 0.26);
    g.fillStyle = Math.floor(this.t * 12) % 2 ? 'rgba(255,120,30,0.45)' : 'rgba(255,180,50,0.45)';
    g.fillRect(this.x, this.y - 1, this.w, 2);
    g.globalCompositeOperation = 'source-over';
  }
}

class Turret {
  constructor(x, y) {
    this.x = x; this.y = y;
    this.w = 9; this.h = 7;
    this.vx = 0; this.vy = 0;
    const lv = skillLv('tourelle');
    this.life = lv >= 3 ? 13 : (lv >= 2 ? 11 : 9);
    this.fireCd0 = lv >= 2 ? 0.59 : 0.8;
    this.burst = lv >= 3;
    this.fireCd = 0.5;
    this.dir = -1;
    this.t = 0;
    this.deployT = 0.35;
    this.dead = false;
    this.onGround = false; this.hitWall = false; this.dropTimer = 0;
  }
  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }

  update(dt) {
    this.t += dt;
    this.life -= dt;
    this.fireCd -= dt;
    this.deployT = Math.max(0, this.deployT - dt);
    this.vy = Math.min(PHYS.MAX_FALL, this.vy + PHYS.GRAVITY * dt);
    moveEntity(this, dt);
    if (this.life <= 0) {
      this.dead = true;
      ParticleSystem.smoke(this.cx, this.cy, 7, 12);
      return;
    }
    if (this.deployT > 0 || !this.onGround) return;

    let best = null, bd = 150;
    for (const e of G.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.cx - this.cx, e.cy - this.cy);
      if (d >= bd || Math.abs(e.cy - this.cy) >= 70) continue;
      if (!lineOfSight(this.cx, this.cy, e.cx, e.cy)) continue;
      best = e; bd = d;
    }
    if (best) {
      this.dir = sign(best.cx - this.cx) || this.dir;
      if (this.fireCd <= 0) {
        this.fireCd = this.fireCd0;
        const ox = this.cx + this.dir * 7, oy = this.y + 2;
        let dx = best.cx - ox, dy = best.cy - oy;
        const d = Math.hypot(dx, dy) || 1;
        G.arrows.push(new Arrow(ox, oy, dx / d, dy / d, 11, { friendly: true, speed: 300, sprite: 'arrowP' }));
        if (this.burst) {
          const a2 = Math.atan2(dy, dx) + 0.09;
          G.arrows.push(new Arrow(ox, oy, Math.cos(a2), Math.sin(a2), 11, { friendly: true, speed: 300, sprite: 'arrowP' }));
        }
        AudioSys.play('bolt');
        ParticleSystem.sparks(ox, oy, this.dir, 3);
      }
    }
  }

  draw(g) {
    const x = Math.round(this.cx), y = Math.round(this.y + this.h);
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.beginPath();
    g.ellipse(x, y - 1, 6, 2, 0, 0, 7);
    g.fill();
    g.save();
    g.translate(x, y);
    g.scale(this.dir, 1);
    g.drawImage(SPR.turret, -5, -this.h);

    g.fillStyle = '#453f63';
    g.fillRect(3, -5, 7, 2);

    const blink = this.deployT > 0 || this.life < 1.5;
    g.globalCompositeOperation = 'lighter';
    if (!blink || Math.floor(this.t * 10) % 2 === 0) {
      g.fillStyle = 'rgba(53,224,255,0.85)';
      g.fillRect(2, -3, 2, 2);
    }
    g.globalCompositeOperation = 'source-over';
    g.restore();
  }
}

class Trap {
  constructor(x, y, vx = null, vy = 0) {
    this.w = 12; this.h = 5;
    this.vx = 0; this.vy = 0;
    this.t = 0;
    this.snapped = false;
    this.snapAnim = 0;
    this.dead = false;
    this.rot = 0;
    this.onGround = false; this.hitWall = false; this.dropTimer = 0;
    this.thrown = vx !== null;
    if (this.thrown) {
      this.x = x - 6; this.y = y;
      this.vx = vx; this.vy = vy;
      this.armT = 99;
    } else {
      const gy = groundBelow(x, y);
      this.x = x - 6; this.y = gy - 5;
      this.armT = 0.4;
    }
  }
  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }

  update(dt) {
    this.t += dt;
    if (this.snapped) {
      this.snapAnim += dt;
      if (this.snapAnim > 1.1) this.dead = true;
      return;
    }
    if (this.thrown) {
      this.vy = Math.min(PHYS.MAX_FALL, this.vy + 1500 * dt);
      this.rot += (this.vx >= 0 ? 1 : -1) * 9 * dt;
      moveEntity(this, dt);
      if (this.hitWall) this.vx *= -0.4;
      if (this.y > (Level.H + 2) * T) { this.dead = true; return; }
      if (this.onGround) {
        this.thrown = false;
        this.armT = 0.35;
        this.rot = 0;
        this.x = Math.round(this.x);
        ParticleSystem.smoke(this.cx, this.y + this.h, 4, 9);
        AudioSys.play('clank');
        Camera.addShake(0.1);
      }
      return;
    }
    this.armT = Math.max(0, this.armT - dt);
    if (this.armT > 0) return;
    for (const e of G.enemies) {
      if (e.dead) continue;
      if (rectsOverlap(this, e) && e.y + e.h > this.y + 1) {
        this.snapped = true;
        this.snapAnim = 0;
        hitEnemy(e, skillLv('piege') >= 2 ? 40 : 30, 0, -60, true);
        e.stunT = Math.max(e.stunT, skillLv('piege') >= 2 ? 2.4 : 1.6);
        AudioSys.play('trapSnap');
        Camera.addShake(0.35);
        break;
      }
    }
  }

  draw(g) {
    const x = Math.round(this.x), y = Math.round(this.y);
    if (this.thrown) {
      g.save();
      g.translate(x + 6, y + 2);
      g.rotate(this.rot);
      g.drawImage(SPR.trap, -6, -2);
      g.restore();
    } else {
      g.drawImage(SPR.trap, x, y);
    }
    if (!this.snapped && !this.thrown && this.armT <= 0) {
      g.globalCompositeOperation = 'lighter';
      drawGlow(g, x + 6, y + 2, 9, '255,46,99', 0.14 + 0.1 * Math.sin(this.t * 8));
      g.globalCompositeOperation = 'source-over';
    }
  }
}

class ShockWave {
  constructor(x, y, dir, axis = 'x') {
    this.x = x; this.y = y;
    this.dir = dir;
    this.axis = axis;
    this.dist = 0;
    this.maxD = 210;
    this.t = 0;
    this.dead = false;
    this.hitSet = new Set();
  }

  update(dt) {
    this.t += dt;
    const step = 250 * dt;
    if (this.axis === 'y') this.y += this.dir * step;
    else this.x += this.dir * step;
    this.dist += step;
    let blocked = this.axis === 'y'
      ? rectHitsSolid(this.x - 4, this.y - 2, 8, 4)
      : rectHitsSolid(this.x - 1, this.y - 4, 2, 8);
    if (blocked) {
      const brick = this.axis === 'y'
        ? { x: this.x - 4, y: this.y - 2, w: 8, h: 4 }
        : { x: this.x - 1, y: this.y - 4, w: 2, h: 8 };
      if (smashWalls(brick) > 0) blocked = false;
    }
    if (this.dist > this.maxD || blocked) {
      this.dead = true;
      ParticleSystem.sparks(this.x, this.y, this.axis === 'y' ? 0 : -this.dir, 6);
      return;
    }
    for (const e of G.enemies) {
      if (e.dead || this.hitSet.has(e)) continue;
      const hit = this.axis === 'y'
        ? (Math.abs(e.cx - this.x) < 22 && Math.abs(e.cy - this.y) < 12)
        : (Math.abs(e.cx - this.x) < 10 && Math.abs(e.cy - this.y) < 22);
      if (hit) {
        this.hitSet.add(e);
        const od = skillLv('onde') >= 2 ? 34 : 24;
        if (this.axis === 'y') {
          hitEnemy(e, od, sign(e.cx - this.x) * (skillLv('onde') >= 2 ? 170 : 60), this.dir < 0 ? -280 : 140, false);
        } else {
          hitEnemy(e, od, this.dir * (skillLv('onde') >= 2 ? 380 : 300), skillLv('onde') >= 2 ? -220 : -170, false);
        }
      }
    }
    if (Math.random() < dt * 40) {
      ParticleSystem.spawn({
        x: this.x + rand(-3, 3), y: this.y - rand(0, 12),
        vx: rand(-10, 10), vy: rand(-30, -6),
        ttl: 0.3, size: rand(1, 2), color: COL.cyan, add: true, flicker: true,
      });
    }
  }

  draw(g) {
    const x = Math.round(this.x), y = Math.round(this.y);
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) {
      const a = 0.7 - i * 0.2;
      if (this.axis === 'y') {

        const w = 15 - i * 4;
        g.fillStyle = `rgba(53,224,255,${(a * 0.35).toFixed(2)})`;
        g.fillRect(x - w, y - this.dir * i * 3 - 1, w * 2, 3);
        g.fillStyle = `rgba(234,255,255,${(a * 0.7).toFixed(2)})`;
        g.fillRect(x - 1, y - this.dir * i * 3 - 1, 2, 3);
      } else {
        const h = 15 - i * 4;
        g.fillStyle = `rgba(53,224,255,${(a * 0.35).toFixed(2)})`;
        g.fillRect(x - this.dir * i * 3, y - h, 3, h);
        g.fillStyle = `rgba(234,255,255,${(a * 0.7).toFixed(2)})`;
        g.fillRect(x - this.dir * i * 3, y - h, 1, h);
      }
    }
    g.globalCompositeOperation = 'source-over';
  }
}


/* ================================================================
   LOT 8 — LE COLLECTIONNEUR AMBULANT
   ----------------------------------------------------------------
   Marcheur encapuchonné qui descend la crypte en même temps que le
   joueur. Rencontré tous les 3-4 étages ; vend 3 objets payés avec
   les cellules DE LA RUN : une gourde, une arme de mêlée puissante,
   un arc puissant (jamais ceux déjà équipés).
   ================================================================ */
class Merchant {
  constructor(x, y) {
    this.x = x;
    this.y = groundBelow(x, y);
    this.t = rand(0, 6);
    this.dead = false;
    this.near = false;
    const main = G.player ? G.player.equip.main : 'sword';
    const off = G.player ? G.player.equip.off : 'bow';
    const meleePool = ['colosse', 'lance', 'spasm'].filter(id => id !== main);
    const rangePool = ['arcguerre', 'arctriple', 'arbalete'].filter(id => id !== off);
    const st = Math.max(1, G.stage);
    this.offers = [
      { id: 'flask', name: 'GOURDE DE CRYPTE',
        desc: 'UNE GOURDE EN PLUS (MAX 3)', sprite: 'relic_flask2', cost: 18 + st * 2 },
      { id: 'melee', wid: meleePool[randi(0, meleePool.length - 1)], cost: 50 + st * 3 },
      { id: 'range', wid: rangePool[randi(0, rangePool.length - 1)], cost: 50 + st * 3 },
    ];
  }
  get cx() { return this.x; }
  get cy() { return this.y - 10; }

  update(dt) {
    this.t += dt;
    this.near = false;
    const p = G.player;
    if (!p || G.state !== 'PLAY' || G.inHub) return;
    if (Math.abs(p.cx - this.x) < 20 && Math.abs((p.y + p.h) - this.y) < 26) {
      this.near = true;
      if (InputHandler.just('interact')) openMerchant();
    }
  }

  draw(g) {
    const x = Math.round(this.x), y = Math.round(this.y);
    const bob = Math.round(Math.sin(this.t * 2.2));
    const lx = x + 8, ly = y - 9 + Math.round(Math.sin(this.t * 3));
    g.globalCompositeOperation = 'lighter';
    drawGlow(g, lx, ly, 13, '255,170,80', 0.16);
    g.globalCompositeOperation = 'source-over';
    /* cape */
    g.fillStyle = '#241d3e';
    g.fillRect(x - 5, y - 14, 10, 14);
    g.fillStyle = '#3f3562';
    g.fillRect(x - 5, y - 14, 10, 1);
    g.fillRect(x - 4, y - 11, 8, 1);
    g.fillRect(x - 6, y - 4, 12, 4);
    /* capuche + yeux luisants */
    g.fillStyle = '#191430';
    g.fillRect(x - 4, y - 18, 8, 5);
    g.fillStyle = '#35e0ff';
    g.fillRect(x - 3, y - 16, 2, 1);
    g.fillRect(x + 1, y - 16, 2, 1);
    /* lanterne suspendue */
    g.fillStyle = '#4a3a2a';
    g.fillRect(x + 7, y - 12, 1, 3);
    g.fillStyle = '#2a2440';
    g.fillRect(lx - 2, ly - 2, 5, 5);
    g.fillStyle = '#ffd23d';
    g.fillRect(lx - 1, ly - 1, 3, 3);
    /* sac de butin */
    g.fillStyle = '#5a4f85';
    g.fillRect(x - 9 + bob, y - 6, 3, 4);
    if (this.near) {
      drawText(g, 'F : PARLER AU COLLECTIONNEUR', x, y - 26, 1, '#ffe9b0', 'center');
    }
  }
}

function findMerchantSpot() {
  const sp = Level.spawns.player;
  if (!sp) return null;
  const sx = Math.floor(sp.x / T);
  for (const d of [1, -1]) {
    for (let dx = 4; dx <= 30; dx++) {
      const tx = sx + dx * d;
      if (tx < 3 || tx > Level.W - 4) continue;
      for (let ty = 6; ty <= Level.H - 4; ty++) {
        if (Level.at(tx, ty) === '.' && Level.at(tx, ty - 1) === '.' && Level.at(tx, ty - 2) === '.'
            && Level.isSolid(tx, ty + 1)) {
          if (Math.abs(tx * T - sp.x) < 40) continue;
          return { x: tx * T + 2, y: ty * T + T };
        }
      }
    }
  }
  return null;
}

function openMerchant() {
  if (G.state !== 'PLAY' || !G.merchants.length) return;
  G.state = 'PAUSE';
  InputHandler.clearQueues();
  AudioSys.play('select');
  UI.show('merchant');
}

class Pedestal {
  constructor(x, y, itemId, blueprint = false) {
    this.itemId = itemId;
    this.item = ARSENAL[itemId];
    this.blueprint = blueprint;
    this.x = x;
    this.y = groundBelow(x, y);
    this.taken = false;
    this.near = false;
    this.dead = false;
    this.fade = 0;
    this.t = rand(0, 6);
  }
  get cx() { return this.x; }
  get cy() { return this.y - 12; }

  update(dt) {
    this.t += dt;
    if (this.taken) {
      this.fade += dt;
      if (this.fade > 0.6) this.dead = true;
      return;
    }
    this.near = false;
    const p = G.player;
    if (p && G.state === 'PLAY' && !G.inHub) {
      const r = { x: this.x - 9, y: this.y - 26, w: 18, h: 26 };
      if (rectsOverlap(r, p)) {
        if (this.blueprint) { this.take(); return; }
        this.near = true;
        if (InputHandler.just('interact')) this.take();
      }
    }
  }

  take() {
    const p = G.player;
    const def = this.item;
    this.taken = true;
    ParticleSystem.sparks(this.x, this.y - 16, 0, 14);
    AudioSys.play('powerup');

    if (this.blueprint) {

      if (!Save.data.progress.skillsFound.includes(this.itemId)) {
        Save.data.progress.skillsFound.push(this.itemId);
        if (SKILL_IDS.every(s => Save.data.progress.skillsFound.includes(s))) unlockAch('plans');
        Save.save();
        G.banner = {
          text: 'PLAN DÉCOUVERT',
          sub: def.name + ' — EN VENTE À LA BOUTIQUE',
          t: 0, dur: 3,
        };
        ParticleSystem.cellBurst(this.x, this.y - 14, 8);
      }
      return;
    }

    const role = roleOf(this.itemId);
    const mainRole = roleOf(p.equip.main), offRole = roleOf(p.equip.off);
    const slot = (mainRole === role) ? 'main' : (offRole === role ? 'off' : 'main');
    p.equip[slot] = this.itemId;
    HUD.refreshEquip();
    const slotLabel = slot === 'main'
      ? Bindings.label('attack').split(' / ')[0]
      : Bindings.label('secondary').split(' / ')[0];
    G.banner = { text: def.name, sub: 'ÉQUIPÉE AU ' + slotLabel, t: 0, dur: 2.4 };
    ParticleSystem.cellBurst(p.cx, p.cy, 6);
  }

  draw(g) {
    const a = this.taken ? clamp(1 - this.fade / 0.6, 0, 1) : 1;
    g.globalAlpha = a;
    const x = Math.round(this.x), y = Math.round(this.y);

    g.fillStyle = '#1e1833'; g.fillRect(x - 6, y - 2, 12, 2);
    g.fillStyle = '#2b2342'; g.fillRect(x - 5, y - 8, 10, 6);
    g.fillStyle = '#3a3157'; g.fillRect(x - 6, y - 10, 12, 2);
    g.fillStyle = '#4d4170'; g.fillRect(x - 6, y - 10, 12, 1);
    if (!this.taken) {
      const bob = Math.sin(this.t * 2.6) * 2;
      const spr = this.blueprint ? SPR.plan : SPR[this.item.sprite];
      if (spr) g.drawImage(spr, Math.round(x - spr.width / 2), Math.round(y - 13 - spr.height + bob));
      const rgb = this.blueprint ? '53,224,255' : (this.item.type === 'skill' ? '53,224,255' : '255,46,99');
      g.globalCompositeOperation = 'lighter';
      drawGlow(g, x, y - 15 + bob * 0.5, 13 + Math.sin(this.t * 5) * 2, rgb, 0.22);
      g.globalCompositeOperation = 'source-over';
      if (this.blueprint) {
        drawText(g, 'PLAN', x, y - 26 + Math.sin(this.t * 2.6) * 2, 1, 'rgba(189,250,255,0.85)', 'center');
      }
    }

    const p = G.player;
    if (!this.taken && p && G.state === 'PLAY' && !G.inHub
        && Math.abs(p.cx - this.x) < 26 && Math.abs((p.y + p.h) - this.y) < 30) {
      drawTextWrap(g, this.blueprint ? 'PLAN : ' + this.item.name : this.item.name,
                   x, y - 34, 1, 'rgba(238,242,255,0.9)', 100);
      if (this.near) drawText(g, Bindings.label('interact') + ' : ÉQUIPER', x, y - 43, 1, COL.cyanHi, 'center');
    }
    g.globalAlpha = 1;
  }
}

/* ================================================================
   17ter. HUB — murs cassables, piédestaux de sélection, portail
   ================================================================*/

function breakWallTile(tx, ty) {
  if (Level.at(tx, ty) !== 'W') return false;
  const row = Level.grid[ty].split('');
  row[tx] = '.';
  Level.grid[ty] = row.join('');
  if (Level.tilesC) {
    Level.tilesC.getContext('2d').clearRect(tx * T, ty * T, T, T);
  }
  const cx = tx * T + T / 2, cy = ty * T + T / 2;
  for (let i = 0; i < 9; i++) {
    ParticleSystem.spawn({
      x: cx + rand(-6, 6), y: cy + rand(-6, 6),
      vx: rand(-150, 150), vy: rand(-210, -40),
      ttl: rand(0.35, 0.8), size: rand(1.5, 3.2),
      color: ['#4d4170', '#3a3157', '#2b2342', '#5f5488'][randi(0, 3)],
      grav: 900, bounce: 0.3,
    });
  }
  ParticleSystem.smoke(cx, cy, 4, 14);
  AudioSys.play('crumble');
  Camera.addShake(0.32);

  if (!G.inHub && !Level.grid.some(row => row.includes('W'))) {
    AudioSys.play('secret');
    G.banner = { text: 'SALLE SECRETE', sub: 'BUTIN SOUSTRAIT AUX MORTS', t: 0, dur: 2.4 };
  }
  return true;
}

function damageFissure(tx, ty) {
  if (Level.at(tx, ty) !== 'M') return false;
  const k = tx + ',' + ty;
  const hp = (Level.fissures[k] === undefined ? 3 : Level.fissures[k]) - 1;
  Level.fissures[k] = hp;
  const cx = tx * T + T / 2, cy = ty * T + T / 2;
  ParticleSystem.sparks(cx, cy, 0, 5);
  ParticleSystem.smoke(cx, cy, 2, 8);
  AudioSys.play('clank');
  if (hp > 0) {
    Level.paintTile(tx, ty);
    Camera.addShake(0.16);
    return true;
  }
  const row = Level.grid[ty].split('');
  row[tx] = '.';
  Level.grid[ty] = row.join('');
  Level.paintTile(tx, ty);
  for (let i = 0; i < 10; i++) {
    ParticleSystem.spawn({
      x: cx + rand(-5, 5), y: cy + rand(-5, 5),
      vx: rand(-140, 140), vy: rand(-200, -40),
      ttl: rand(0.4, 0.8), size: rand(1.5, 3),
      color: ['#4d4170', '#3a3157', '#5f5488'][randi(0, 2)],
      grav: 900, bounce: 0.3,
    });
  }
  ParticleSystem.smoke(cx, cy, 6, 14);
  AudioSys.play('crumble');
  Camera.addShake(0.42);
  if (Level.secretPlans && Level.secretPlans[k]) {
    carveSecret(Level.secretPlans[k]);
    delete Level.secretPlans[k];
  }
  if (Level.hubSecret && k === Level.hubSecret.key) {
    Level.hubSecret = null;
    const hid = G.hubSecretWeapon || HUB_SECRET_POOL[randi(0, HUB_SECRET_POOL.length - 1)];
    G.hubEnts.push(new HubStand(HUB_SECRET.px, HUB_SECRET.py, 'attack', hid));
    G.torches.push({ x: HUB_SECRET.torchX, y: HUB_SECRET.torchY, seed: rand(0, 10) });
  }
  if (G.run) G.run.score = (G.run.score || 0) + 200;
  const st = Save.data.progress.stats;
  st.fissures = (st.fissures || 0) + 1;
  unlockAch('fissure');
  if (st.fissures >= 10) unlockAch('fissure10');
  G.banner = { text: 'SALLE SECRETE', sub: 'LA FISSURE S\u2019EST OUVERTE', t: 0, dur: 2.2 };
  AudioSys.play('secret');
  return true;
}

function carveSecret(plan) {
  for (const c of plan.tiles) {
    const row = Level.grid[c[1]].split('');
    row[c[0]] = '.';
    Level.grid[c[1]] = row.join('');
    Level.paintTile(c[0], c[1]);
  }
  for (const c of plan.planks) {
    const row = Level.grid[c[1]].split('');
    row[c[0]] = '=';
    Level.grid[c[1]] = row.join('');
    Level.paintTile(c[0], c[1]);
  }
  for (const L of plan.loot) {
    const px = L.x * T + 8, py = L.y * T + 8;
    if (L.ch === 'C') {
      for (let i = 0; i < 6; i++) {
        G.pickups.push(new Cell(px + rand(-7, 7), py + rand(-5, 2), rand(-70, 70), rand(-130, 0)));
      }
    } else if (L.ch === 'F') {
      G.pickups.push(new FlaskPickup(px, groundBelow(px, py) - 9));
    } else {
      let id = null, bp = false;
      if (L.ch === '&') {
        const unf = SKILL_IDS.filter(s => !Save.data.progress.skillsFound.includes(s));
        if (unf.length) { id = unf[randi(0, unf.length - 1)]; bp = true; }
      }
      if (!id) {
        const pool = runUpgradePool();
        if (pool.length) id = pool[randi(0, pool.length - 1)];
      }
      if (id) G.pedestals.push(new Pedestal(px, py - 4, id, bp));
    }
  }
}

function smashWalls(rect, hitFissures = true) {
  const x0 = Math.floor(rect.x / T), x1 = Math.floor((rect.x + rect.w - EPS) / T);
  const y0 = Math.floor(rect.y / T), y1 = Math.floor((rect.y + rect.h - EPS) / T);
  const hits = [];
  const hitF = new Set();
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (breakWallTile(tx, ty)) hits.push([tx, ty]);
      else if (hitFissures && Level.at(tx, ty) === 'M' && !hitF.has(tx + ',' + ty)) {
        hitF.add(tx + ',' + ty);
        damageFissure(tx, ty);
      }
    }
  }

  for (const [tx, ty] of hits) {
    if (Level.at(tx + 1, ty) === 'W') breakWallTile(tx + 1, ty);
    if (Level.at(tx - 1, ty) === 'W') breakWallTile(tx - 1, ty);
  }
  return hits.length;
}

class BreakWall {
  constructor(tiles) {
    this.tiles = tiles;
    this.dead = false;
    this.t = rand(0, 6);
  }

  aliveTiles() { return this.tiles.filter(t => Level.at(t.x, t.y) === 'W'); }

  update(dt) {
    this.t += dt;
    if (!this.aliveTiles().length) this.dead = true;
  }

  draw(g) {
    const alive = this.aliveTiles();
    if (!alive.length) return;
    const p = G.player;
    if (!p || G.state !== 'PLAY') return;

    let sx = 0, sy = 0;
    for (const t of alive) { sx += t.x; sy += t.y; }
    const cx = (sx / alive.length) * T + T / 2;
    const cy = (sy / alive.length) * T + T / 2;
    g.globalCompositeOperation = 'lighter';
    drawGlow(g, cx, cy, 14 + Math.sin(this.t * 3) * 3, '255,46,99', 0.07);
    g.globalCompositeOperation = 'source-over';

    if (Math.hypot(p.cx - cx, p.cy - cy) < 64) {
      const a = 0.55 + 0.3 * Math.sin(this.t * 4);
      g.globalAlpha = a;
      drawText(g, 'FRAPPEZ POUR BRISER', cx, cy - alive.length * T / 2 - 12, 1, '#eef2ff', 'center');
      g.globalAlpha = 1;
    }
  }
}

function collectBreakWalls() {
  const walls = [];
  const seen = new Set();
  for (let y = 0; y < Level.H; y++) {
    for (let x = 0; x < Level.W; x++) {
      if (Level.at(x, y) !== 'W' || seen.has(x + ',' + y)) continue;
      const tiles = [];
      const stack = [[x, y]];
      while (stack.length) {
        const [cx, cy] = stack.pop();
        const k = cx + ',' + cy;
        if (seen.has(k) || Level.at(cx, cy) !== 'W') continue;
        seen.add(k);
        tiles.push({ x: cx, y: cy });
        stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
      }
      walls.push(new BreakWall(tiles));
    }
  }
  return walls;
}

class OathStatue {
  constructor(x, y, oathId) {
    this.oathId = oathId;
    this.oath = OATHS.find(o => o.id === oathId);
    this.x = x;
    this.y = groundBelow(x, y);
    this.t = rand(0, 6);
    this.dead = false;
  }

  update(dt) {
    this.t += dt;
    const p = G.player;
    if (!p || G.state !== 'PLAY' || !G.inHub) return;
    if (Math.abs(p.cx - this.x) >= 18 || Math.abs((p.y + p.h) - this.y) >= 40) return;
    if (InputHandler.just('interact')) {
      const pr = Save.data.progress;
      const i = pr.oaths.indexOf(this.oathId);
      if (i >= 0) {
        pr.oaths.splice(i, 1);
        AudioSys.play('select');
      } else {
        pr.oaths.push(this.oathId);
        AudioSys.play('powerup');
        ParticleSystem.cellBurst(this.x, this.y - 14, 10);
      }
      Save.save();
      ParticleSystem.sparks(this.x, this.y - 12, 0, 8);
    }
  }

  draw(g) {
    const on = oathOn(this.oathId);
    const x = Math.round(this.x), y = Math.round(this.y);
    g.fillStyle = '#1e1833'; g.fillRect(x - 7, y - 2, 14, 2);
    g.fillStyle = '#2b2342'; g.fillRect(x - 6, y - 7, 12, 5);
    g.fillStyle = '#3a3157'; g.fillRect(x - 7, y - 9, 14, 2);
    g.fillStyle = on ? '#4a3f6e' : '#241d3a';
    g.fillRect(x - 5, y - 21, 10, 12);
    g.fillRect(x - 3, y - 25, 6, 5);
    g.fillStyle = '#191430';
    g.fillRect(x - 5, y - 12, 10, 2);
    if (on) {
      g.fillStyle = '#ffd23d';
      g.fillRect(x - 2, y - 24, 1, 1);
      g.fillRect(x + 1, y - 24, 1, 1);
      g.globalCompositeOperation = 'lighter';
      drawGlow(g, x, y - 16, 16 + Math.sin(this.t * 4) * 3, '217,160,61', 0.3);
      g.fillStyle = 'rgba(255,210,61,0.7)';
      g.fillRect(x - 1, y - 31 + Math.round(Math.sin(this.t * 5)), 2, 2);
      g.globalCompositeOperation = 'source-over';
    } else {
      g.fillStyle = '#3a3157';
      g.fillRect(x - 2, y - 24, 1, 1);
      g.fillRect(x + 1, y - 24, 1, 1);
    }
    const p = G.player;
    if (p && G.state === 'PLAY' && G.inHub
        && Math.abs(p.cx - this.x) < 26 && Math.abs((p.y + p.h) - this.y) < 40) {
      drawText(g, this.oath.name, x, y - 46, 1, on ? '#ffd23d' : '#8f86b8', 'center');
      drawText(g, this.oath.desc, x, y - 38, 1, '#6f6591', 'center');
      drawText(g, '+' + Math.round(this.oath.bonus * 100) + ' % CELLULES', x, y - 31, 1,
               on ? '#ffd23d' : '#5f5488', 'center');
      drawText(g, Bindings.label('interact') + ' : ' + (on ? 'RETIRER' : 'PRÊTER'),
               x, y - 54, 1, COL.cyanHi, 'center');
    }
  }
}

class HubStand {
  constructor(x, y, kind, itemId) {
    this.kind = kind;
    this.itemId = itemId;
    this.item = ARSENAL[itemId];
    this.x = x;
    this.y = groundBelow(x, y);
    this.t = rand(0, 6);
    this.pulse = 0;
    this.dead = false;
  }

  isNear(p) {
    return Math.abs(p.cx - this.x) < 16
        && Math.abs((p.y + p.h) - this.y) < 34;
  }

  update(dt) {
    this.t += dt;
    if (this.pulse > 0) this.pulse -= dt;
    const p = G.player;
    if (!p || G.state !== 'PLAY' || !G.inHub || !this.isNear(p)) return;

    let slot = null;
    if (this.kind === 'attack') {
      if (InputHandler.just('attack')) slot = 'main';
      else if (InputHandler.just('secondary')) slot = 'off';
    } else {
      if (InputHandler.just('skill1')) slot = 'skill1';
      else if (InputHandler.just('skill2')) slot = 'skill2';
    }
    if (!slot) return;

    if (this.kind === 'skill' && !Save.data.progress.skillsOwned.includes(this.itemId)) {
      AudioSys.play('deny');
      G.banner = {
        text: 'SORT VERROUILLÉ',
        sub: 'ACHETEZ-LE À LA BOUTIQUE DE L\'ACCUEIL',
        t: 0, dur: 2,
      };
      this.pulse = 0.5;
      return;
    }

    const other = slot === 'main' ? 'off'
      : slot === 'off' ? 'main'
      : (slot === 'skill1' ? 'skill2' : 'skill1');

    if (p.equip[slot] === this.itemId) {
      AudioSys.play('select');
      this.pulse = 0.3;
      return;
    }
    if (p.equip[other] === this.itemId) {

      const tmp = p.equip[slot];
      p.equip[slot] = p.equip[other];
      p.equip[other] = tmp;
      G.banner = { text: this.item.name, sub: 'EMPLACEMENTS ÉCHANGÉS', t: 0, dur: 1.6 };
    } else {
      p.equip[slot] = this.itemId;
      const slotLabel = slot === 'main' ? Bindings.label('attack').split(' / ')[0]
        : slot === 'off' ? Bindings.label('secondary').split(' / ')[0]
        : Bindings.label(slot).split(' / ')[0];
      G.banner = { text: this.item.name, sub: 'LIÉ À ' + slotLabel, t: 0, dur: 1.6 };
    }
    this.pulse = 0.5;
    HUD.refreshEquip();
    AudioSys.play('powerup');
    ParticleSystem.sparks(this.x, this.y - 16, 0, 10);
  }

  drawSlots(g) {
    const p = G.player;
    if (!p) return;
    const y = this.y - 34;
    const entries = this.kind === 'attack'
      ? [['main', Bindings.label('attack').split(' / ')[0]], ['off', Bindings.label('secondary').split(' / ')[0]]]
      : [['skill1', Bindings.label('skill1')], ['skill2', Bindings.label('skill2')]];
    let dx = -((entries.length - 1) * 9) / 2;
    for (const [slot, label] of entries) {
      const active = p.equip[slot] === this.itemId;
      const bx = Math.round(this.x + dx), by = Math.round(y);
      g.fillStyle = active ? '#0d1a24' : '#14101f';
      g.fillRect(bx - 1, by - 1, 8, 9);
      g.fillStyle = active ? COL.cyan : '#3a3157';
      g.fillRect(bx - 1, by - 1, 8, 1);
      g.fillRect(bx - 1, by + 7, 8, 1);
      drawText(g, label.slice(0, 4), bx + 3, by + 2, 1,
               active ? '#bdfaff' : '#6f6591', 'center');
      dx += 14;
    }
  }

  draw(g) {
    const locked = this.kind === 'skill' && !Save.data.progress.skillsOwned.includes(this.itemId);
    const x = Math.round(this.x), y = Math.round(this.y);

    g.fillStyle = '#1e1833'; g.fillRect(x - 6, y - 2, 12, 2);
    g.fillStyle = '#2b2342'; g.fillRect(x - 5, y - 8, 10, 6);
    g.fillStyle = '#3a3157'; g.fillRect(x - 6, y - 10, 12, 2);
    g.fillStyle = '#4d4170'; g.fillRect(x - 6, y - 10, 12, 1);

    const bob = Math.sin(this.t * 2.6) * 2;
    const spr = SPR[this.item.sprite];
    if (locked) g.globalAlpha = 0.32;
    if (spr) g.drawImage(spr, Math.round(x - spr.width / 2), Math.round(y - 13 - spr.height + bob));
    g.globalAlpha = 1;

    g.globalCompositeOperation = 'lighter';
    const rgb = this.kind === 'skill' ? '53,224,255' : '255,46,99';
    drawGlow(g, x, y - 15 + bob * 0.5, (this.pulse > 0 ? 18 : 13) + Math.sin(this.t * 5) * 2, rgb,
             locked ? 0.06 : 0.22);
    g.globalCompositeOperation = 'source-over';

    if (locked) {

      g.fillStyle = '#6f6591';
      g.fillRect(x - 8, y - 24, 16, 1);
      g.fillRect(x - 8, y - 19, 16, 1);
      g.fillStyle = '#3a3157';
      g.fillRect(x - 3, y - 23, 6, 6);
      g.fillStyle = '#6f6591';
      g.fillRect(x - 1, y - 26, 2, 3);
      g.fillStyle = '#0d0a1e';
      g.fillRect(x - 1, y - 21, 2, 3);
    } else {
      this.drawSlots(g);
    }

    const p = G.player;
    if (p && G.state === 'PLAY' && this.isNear(p)) {
      const col = locked ? '#ff8fa6' : '#bdfaff';

      if (locked) {
        drawText(g, 'VERROUILLÉ', x, y - 42, 1, col, 'center');
      } else {
        const lines = drawTextWrap(g, this.item.name, x, y - 40, 1, col, 104);
        void lines;
      }
      if (!locked) {
        const hint = this.kind === 'attack'
          ? Bindings.label('attack').split(' / ')[0] + ' OU ' + Bindings.label('secondary').split(' / ')[0]
          : Bindings.label('skill1') + ' OU ' + Bindings.label('skill2');
        drawText(g, hint, x, y + 4, 1, '#6f6591', 'center');
      } else {
        drawText(g, 'BOUTIQUE', x, y + 4, 1, '#6f6591', 'center');
      }
    }
  }
}

class HubPortal {
  constructor(x, y) {
    this.x = x; this.y = y;
    this.kind = 'portal';
    this.t = 0;
    this.dead = false;
    this.cooldown = 0;
  }
  get cx() { return this.x; }
  get cy() { return this.y - 16; }

  update(dt) {
    this.t += dt;
    this.near = false;
    if (G.state !== 'PLAY' || !G.inHub) return;
    const p = G.player;
    if (!p) return;
    const r = { x: this.x - 12, y: this.y - 32, w: 24, h: 32 };
    this.near = rectsOverlap(r, p);
    if (this.near && InputHandler.just('interact')) startRun();
  }

  draw(g) {
    const x = Math.round(this.x), y = Math.round(this.y);
    const breathe = Math.sin(this.t * 2.2) * 1.5;
    if (this.near && G.state === 'PLAY') {
      drawText(g, Bindings.label('interact') + ' : ENTRER', x, y - 48, 1, COL.cyanHi, 'center');
    }

    if (Math.random() < 0.35) {
      ParticleSystem.spawn({
        x: x + rand(-8, 8), y: y - rand(0, 6),
        vx: rand(-6, 6), vy: rand(-46, -20),
        ttl: rand(0.5, 1.1), size: rand(1, 2),
        color: Math.random() < 0.5 ? COL.cyan : '#9aa8ff',
        add: true, flicker: true, drag: 1,
      });
    }

    g.fillStyle = '#1f1937';
    g.fillRect(x - 13, y - 38, 5, 38);
    g.fillRect(x + 8, y - 38, 5, 38);
    g.fillRect(x - 13, y - 40, 26, 4);
    g.fillStyle = '#332a52';
    g.fillRect(x - 13, y - 40, 26, 1);
    g.fillRect(x - 12, y - 38, 1, 38);
    g.fillRect(x + 12, y - 38, 1, 38);

    const grd = g.createLinearGradient(0, y - 34, 0, y);
    grd.addColorStop(0, 'rgba(53,224,255,0.06)');
    grd.addColorStop(0.6, 'rgba(53,224,255,0.28)');
    grd.addColorStop(1, 'rgba(53,224,255,0.5)');
    g.fillStyle = '#05030c';
    g.fillRect(x - 8, y - 34, 16, 34);
    g.fillStyle = grd;
    g.fillRect(x - 8, y - 34, 16, 34);

    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) {
      const ang = this.t * 2.4 + i * Math.PI / 2;
      const rx = x + Math.cos(ang) * 5;
      const ry = y - 17 + Math.sin(ang) * 11;
      g.fillStyle = `rgba(189,250,255,${0.5 + 0.3 * Math.sin(this.t * 6 + i)})`;
      g.fillRect(Math.round(rx) - 1, Math.round(ry) - 1, 2, 2);
    }
    drawGlow(g, x, y - 17, 20 + breathe, '53,224,255', 0.25);
    g.strokeStyle = 'rgba(255,46,99,0.5)';
    g.lineWidth = 1;
    g.beginPath();
    g.ellipse(x, y - 17, 9 + breathe * 0.5, 17 + breathe, 0, 0, 7);
    g.stroke();
    g.globalCompositeOperation = 'source-over';
  }
}

/* ================================================================
   18. PICKUPS — cellules (monnaie) & gourdes
   ================================================================*/
class Cell {
  constructor(x, y, vx = 0, vy = 0) {
    this.x = x; this.y = y;
    this.w = 5; this.h = 5;
    this.vx = vx; this.vy = vy;
    this.dead = false;
    this.t = rand(0, 10);
    this.onGround = false; this.hitWall = false; this.dropTimer = 0;
  }
  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }

  update(dt) {
    this.t += dt;
    const p = G.player;
    if (p && G.state === 'PLAY') {
      const dx = p.cx - this.cx, dy = p.cy - this.cy;
      const d = Math.hypot(dx, dy);
      if (d < 58 && d > 0.1) {
        this.vx += (dx / d) * 1050 * dt;
        this.vy += (dy / d) * 1050 * dt;
      }
      if (d < 11) {
        this.dead = true;
        G.cells++;
        G.totalCells++;

        G.cellFrac += hasRelic('amulet') ? 0.2 : 0;
        if (G.cellFrac >= 1) { G.cellFrac -= 1; G.cells++; G.totalCells++; }
        AudioSys.play('pickup');
        ParticleSystem.spawn({
          x: this.cx, y: this.cy, vx: 0, vy: -20,
          ttl: 0.3, size: 2, color: '#eaffff', add: true, flicker: true,
        });
        return;
      }
    }
    this.vy += 950 * dt;
    if (this.onGround) { this.vx *= Math.max(0, 1 - 8 * dt); }
    moveEntity(this, dt);
  }

  draw(g) {
    const bob = Math.sin(this.t * 5) * 1.2;
    const x = Math.round(this.cx - 3.5), y = Math.round(this.cy - 3.5 + bob);
    g.drawImage(SPR.cell, x, y);
    g.globalCompositeOperation = 'lighter';
    drawGlow(g, this.cx, this.cy + bob, 7 + Math.sin(this.t * 7) * 2, '53,224,255', 0.3);
    g.globalCompositeOperation = 'source-over';
  }
}

class FlaskPickup {
  constructor(x, y) {
    this.x = x; this.y = y;
    this.w = 7; this.h = 9;
    this.dead = false;
    this.t = rand(0, 10);
  }
  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }

  update(dt) {
    this.t += dt;
    const p = G.player;
    if (p && G.state === 'PLAY' && rectsOverlap(this, p)) {
      this.dead = true;
      if (p.flasks < PHYS.MAX_FLASKS) {
        p.flasks++;
        G.banner = { text: 'GOURDE RECUPEREE', sub: null, t: 0, dur: 1.4 };
      } else {
        p.hp = Math.min(p.maxHp, p.hp + 15);
        G.banner = { text: 'VIE +15', sub: null, t: 0, dur: 1.4 };
      }
      AudioSys.play('pickup');
      ParticleSystem.healFx(this.cx, this.cy);
    }
  }

  draw(g) {
    const bob = Math.sin(this.t * 3) * 1.5;
    g.drawImage(SPR.flask, Math.round(this.x), Math.round(this.y + bob));
    g.globalCompositeOperation = 'lighter';
    drawGlow(g, this.cx, this.cy + bob, 10, '255,80,110', 0.22);
    g.globalCompositeOperation = 'source-over';
  }
}

/* ================================================================
   19. PORTE DE SORTIE (s'ouvre quand la zone est purgée)
   ================================================================*/
class Door {
  constructor(x, y) {
    this.x = x; this.y = y;
    this.w = 16; this.h = 30;
    this.open = false;
    this.openT = 0;
    this.t = 0;
  }

  rect() { return { x: this.x - 8, y: this.y - this.h, w: this.w, h: this.h }; }

  update(dt) {
    this.t += dt;
    if (this.open) this.openT += dt;

    if (!this.open && G.enemiesAlive <= 0) {
      this.open = true;
      this.openT = 0;
      AudioSys.play('door');
      Camera.addShake(0.25);
      G.banner = { text: 'LA PORTE EST OUVERTE', sub: 'DESCENDEZ DANS LA CRYPTE', t: 0, dur: 2 };
      for (let i = 0; i < 22; i++) {
        ParticleSystem.spawn({
          x: this.x + rand(-8, 8), y: this.y - rand(0, 26),
          vx: rand(-12, 12), vy: rand(-45, -14),
          ttl: rand(0.5, 1.2), size: rand(1, 2),
          color: COL.cyan, add: true, flicker: true,
        });
      }
    }

    if (this.open && Math.random() < dt * 4) {
      ParticleSystem.spawn({
        x: this.x + rand(-6, 6), y: this.y - rand(4, 24),
        vx: 0, vy: rand(-30, -12),
        ttl: rand(0.6, 1.2), size: 1, color: COL.cyan, add: true, flicker: true,
      });
    }

    const p = G.player;
    this.near = !!(this.open && p && G.state === 'PLAY' && rectsOverlap(this.rect(), p));
    if (this.near && InputHandler.just('interact')) stageClear();
  }

  draw(g) {
    const x = Math.round(this.x), y = Math.round(this.y);
    if (this.near && this.open) {
      drawText(g, Bindings.label('interact') + ' : DESCENDRE', x, y - 44, 1, COL.cyanHi, 'center');
    }

    g.fillStyle = '#1f1937';
    g.fillRect(x - 11, y - 34, 5, 34);
    g.fillRect(x + 6, y - 34, 5, 34);
    g.fillRect(x - 11, y - 36, 22, 4);
    g.fillStyle = '#332a52';
    g.fillRect(x - 11, y - 36, 22, 1);
    g.fillRect(x - 10, y - 34, 1, 34);
    g.fillRect(x + 10, y - 34, 1, 34);

    if (this.open) {
      const grd = g.createLinearGradient(0, y - 30, 0, y);
      grd.addColorStop(0, 'rgba(53,224,255,0.05)');
      grd.addColorStop(1, 'rgba(53,224,255,0.4)');
      g.fillStyle = '#05030c';
      g.fillRect(x - 6, y - 30, 12, 30);
      g.fillStyle = grd;
      g.fillRect(x - 6, y - 30, 12, 30);

      g.globalCompositeOperation = 'lighter';
      const a = 0.5 + 0.4 * Math.sin(this.t * 4);
      g.fillStyle = `rgba(53,224,255,${a})`;
      for (let r = 0; r < 3; r++) {
        g.fillRect(x - 4 + (r % 2) * 6, y - 24 + r * 8, 2, 3);
      }
      g.globalCompositeOperation = 'source-over';
    } else {
      g.fillStyle = '#0a0716';
      g.fillRect(x - 6, y - 30, 12, 30);

      g.fillStyle = '#52193a';
      for (let i = 0; i < 3; i++) g.fillRect(x - 5 + i * 5, y - 30, 2, 30);
      g.fillStyle = COL.magenta;
      g.fillRect(x - 5, y - 30, 2, 1);
      g.fillRect(x, y - 30, 2, 1);
      g.fillRect(x + 5, y - 30, 2, 1);

      const p = G.player;
      if (p && Math.hypot(p.cx - x, p.cy - (y - 15)) < 56) {
        drawText(g, `${G.enemiesAlive} RESTANTS`, x, y - 46, 1, 'rgba(207,214,255,0.8)', 'center');
      }
    }
    g.globalCompositeOperation = 'lighter';
    if (this.open) drawGlow(g, x, y - 15, 22, '53,224,255', 0.2);
    g.globalCompositeOperation = 'source-over';
  }
}

/* ================================================================
   20. COMBAT — application des dégâts, mort, cellules
   ================================================================*/

function breakGuard(e) {
  e.state = 'RECOVER';
  e.t = 1.1;
  e.vx = -e.dir * 60;
  e.guardCd = 4.5;
  e.stunT = Math.max(e.stunT || 0, 0.45);
  AudioSys.play('guardBreak');
  G.whiteFlash = Math.min(0.3, G.whiteFlash + 0.15);
  ParticleSystem.sparks(e.cx, e.cy - 2, -e.dir, 10);
}

function hitEnemy(e, dmg, kx, ky, heavy, src) {
  if (e.dead) return;

  if (e.kind === 'knight' && e.state === 'GUARD' && src !== 'bash') {
    if ((sign(kx) || 1) === e.dir) {
      AudioSys.play('clank');
      ParticleSystem.sparks(e.cx + e.dir * 8, e.cy - 2, e.dir, 6);
      Camera.addShake(0.18);
      e.hp -= dmg * 0.15;
      e.flash = 0.08;
      e.hpShow = 1.2;
      e.t -= 0.3;
      if (G.player) G.player.vx = -e.dir * 170;
      if (e.hp <= 0) { killEnemy(e); return; }
      if (e.t <= 0) breakGuard(e);
      return;
    }
    breakGuard(e);
  }
  e.hp -= dmg;
  e.flash = 0.12;
  e.hpShow = 1.4;

  const kb = e.kbMult === undefined ? 1 : e.kbMult;
  e.stunT = 0.22 * (e.stunMult === undefined ? 1 : e.stunMult);
  e.vx = kx * kb;
  e.vy = ky * kb;
  G.hitstop = Math.max(G.hitstop, heavy ? 0.07 : 0.045);
  Camera.addShake(heavy ? 0.5 : 0.3);
  G.whiteFlash = Math.min(0.3, G.whiteFlash + (heavy ? 0.25 : 0.1));
  ParticleSystem.blood(e.cx, e.cy, sign(kx) || 1, heavy ? 14 : 8);
  ParticleSystem.sparks(e.cx, e.cy, sign(kx) || 1, heavy ? 7 : 4);
  AudioSys.play(heavy ? 'hitHeavy' : 'hit');
  if (e.hp <= 0) killEnemy(e);
}

function killEnemy(e) {
  if (e.dead) return;
  e.dead = true;
  G.enemiesAlive--;
  Camera.addShake(0.45);
  G.hitstop = Math.max(G.hitstop, 0.055);
  AudioSys.play('groan');
  AudioSys.play('kill');
  if (G.run) {
    G.run.kills++;
    G.run.hurts = G.run.hurts || 0;
    G.run.score = (G.run.score || 0) + 15 + (e.elite ? 60 : 0)
      + (e.actBoss ? 1500 : (e.kind === 'colossus' ? 800 : (e.kind === 'boss' ? 400 : 0)));
  }
  unlockAch('blood');
  const totKills = Save.data.progress.stats.kills + (G.run ? G.run.kills : 0);
  if (totKills >= 100) unlockAch('kills100');
  if (totKills >= 500) unlockAch('kills500');

  const boss = e.kind === 'boss' || e.kind === 'colossus';
  if (boss || Math.random() < 0.7) {
    let base = e.kind === 'colossus' ? (e.actBoss ? 40 : 24)
      : (e.kind === 'boss' ? 14 : 3 + Math.min(3, Math.floor(G.stage / 2)) + (e.kind === 'zombie' ? 1 : 0));
    if (e.elite) base = Math.round(base * 2.2) + 3;
    const n = Math.round((base + (G.player ? G.player.cellsBonus : 0)) * oathMult());
    for (let i = 0; i < n; i++) {
      G.pickups.push(new Cell(e.cx, e.cy - 4, rand(-120, 120), rand(-260, -80)));
    }
  }

  ParticleSystem.blood(e.cx, e.cy, 0, 16);
  ParticleSystem.cellBurst(e.cx, e.cy, 8);

  const TINTS = { zombie: '#8fbf6a', archer: '#c9a86a', goule: '#ff5a8a',
                  knight: '#9aa8ff', wisp: '#35e0ff', boss: '#ff2e63',
                  egorgeur: '#e85d75', balistier: '#d8d0a0', vespere: '#a06fe0',
                  colossus: '#e8dcc0' };
  const tint = TINTS[e.kind] || '#7dffd0';
  for (let i = 0; i < 14; i++) {
    ParticleSystem.spawn({
      x: e.cx + rand(-5, 5), y: e.cy + rand(-7, 4),
      vx: rand(-170, 170), vy: rand(-230, -30),
      ttl: rand(0.4, 0.9), size: rand(1, 2.5),
      color: tint, add: true, flicker: true,
    });
  }
  G.whiteFlash = Math.min(0.35, G.whiteFlash + 0.1);
  for (let i = 0; i < 8; i++) {
    ParticleSystem.spawn({
      x: e.cx + rand(-4, 4), y: e.cy - 6,
      vx: rand(-20, 20), vy: rand(-130, -60),
      ttl: rand(0.6, 1.2), size: rand(1, 2),
      color: '#7dffd0', add: true, flicker: true,
    });
  }

  if (e.kind === 'boss') {
    unlockAch('boss');
    if (G.run && (G.run.hurts || 0) === 0) unlockAch('bossHoly');
    G.banner = { text: 'LE GÉOLIER EST TOMBÉ',
                 sub: G.enemiesAlive > 0 ? 'PURGEZ LA CRYPTE POUR OUVRIR LE PORTAIL' : 'LE PORTAIL EST À VOUS',
                 t: 0, dur: 3 };
    G.slowmo = 0.5;
    Camera.addShake(0.9);
    AudioSys.play('roar');
    ParticleSystem.cellBurst(e.cx, e.cy, 20);
  }
  if (e.kind === 'colossus') {
    unlockAch('colossus');
    if (e.actBoss) unlockAch('gardien');
    if (e.bones) for (const b of e.bones) G.arrows.push(b);
    if (e.rocks) e.rocks.length = 0;
    G.banner = e.actBoss
      ? { text: 'LE GARDIEN DE L’ACTE EST TOMBÉ',
          sub: 'LA ROUTE DE L’ACTE SUIVANT EST OUVERTE', t: 0, dur: 3.2 }
      : { text: 'LE COLOSSE D’OS S’EFFONDRE',
          sub: G.enemiesAlive > 0 ? 'PURGEZ LA CRYPTE POUR OUVRIR LE PORTAIL' : 'LE PORTAIL EST À VOUS',
          t: 0, dur: 3 };
    G.slowmo = 0.7;
    Camera.addShake(1.1);
    AudioSys.play('roar');
    ParticleSystem.cellBurst(e.cx, e.cy, 30);
  }
}

/* ================================================================
   21. HUD — synchronisation de l'overlay DOM
   ================================================================*/
const HUD = {
  el: {}, ghostHp: 100, flaskSlots: [], eq: {},

  init() {
    const ids = ['hp-panel', 'hp-fill', 'hp-ghost', 'hp-text', 'flask-row',
                 'dash-chip', 'chip-cd', 'cells-count', 'cells-icon', 'stage-num',
                 'oath-panel', 'oath-list', 'score-panel', 'score-num'];
    ids.forEach(id => this.el[id] = document.getElementById(id));

    const cellC = makeCanvas(7, 7);
    cellC.getContext('2d').drawImage(SPR.cell, 0, 0);
    this.el['cells-icon'].appendChild(cellC);

    /* Icône du dash : double chevron pixel ( » ) */
    const dc = makeCanvas(7, 7);
    const dg = dc.getContext('2d');
    dg.fillStyle = '#35e0ff';
    for (const [ax, ay] of [[0, 0], [1, 1], [2, 2], [1, 3], [0, 4],
                            [3, 0], [4, 1], [5, 2], [4, 3], [3, 4]]) dg.fillRect(ax, ay, 1, 1);
    this.el['dash-chip'].appendChild(dc);
    const dk = this.el['dash-chip'].querySelector('.eq-key');
    if (dk) dk.textContent = Bindings.label('dash').split(' / ')[0];

    for (let i = 0; i < PHYS.MAX_FLASKS; i++) {
      const slot = document.createElement('div');
      slot.className = 'flask-slot';
      const fc = makeCanvas(7, 9);
      fc.getContext('2d').drawImage(SPR.flask, 0, 0);
      slot.appendChild(fc);
      this.el['flask-row'].appendChild(slot);
      this.flaskSlots.push(slot);
    }

    for (const slot of ['main', 'off', 'skill1', 'skill2']) {
      const el = document.getElementById('eq-' + slot);
      if (!el) continue;
      this.eq[slot] = {
        el,
        cv: el.querySelector('canvas'),
        key: el.querySelector('.eq-key'),
        cd: el.querySelector('.eq-cd'),
      };
    }
    this.refreshEquip();
    Bindings.refreshHint();
  },

  refreshEquip() {
    const p = G.player;
    const keyFor = { main: 'attack', off: 'secondary', skill1: 'skill1', skill2: 'skill2' };
    for (const slot in this.eq) {
      const s = this.eq[slot];
      const id = p ? p.equip[slot] : null;
      const def = id ? ARSENAL[id] : null;
      s.cv.width = 16; s.cv.height = 16;
      const g = s.cv.getContext('2d');
      g.imageSmoothingEnabled = false;
      if (def && SPR[def.sprite]) {
        const spr = SPR[def.sprite];
        g.drawImage(spr, Math.floor((16 - spr.width) / 2), Math.floor((16 - spr.height) / 2));
      }
      s.el.classList.toggle('empty', !def);
      s.el.title = def ? def.name : 'EMPLACEMENT VIDE';
      s.key.textContent = Bindings.label(keyFor[slot]).split(' / ')[0];
      if (def && (slot === 'skill1' || slot === 'skill2')) {
        const lv = skillLv(id);
        g.fillStyle = '#35e0ff';
        for (let i = 0; i < lv - 1; i++) g.fillRect(2 + i * 4, 13, 3, 2);
      }
    }
  },

  setEqCd(slot, pct, active) {
    const s = this.eq[slot];
    if (!s) return;
    s.cd.style.height = (clamp(pct, 0, 1) * 100).toFixed(1) + '%';
    s.el.classList.toggle('active', !!active && pct <= 0);
  },

  sync(dt) {
    const p = G.player;
    if (!p) return;
    const pct = clamp(p.hp / p.maxHp, 0, 1);

    if (this.ghostHp > p.hp) this.ghostHp = Math.max(p.hp, this.ghostHp - p.maxHp * 0.5 * dt);
    else this.ghostHp = p.hp;

    this.el['hp-fill'].style.width = (pct * 100).toFixed(1) + '%';
    this.el['hp-ghost'].style.width = (clamp(this.ghostHp / p.maxHp, 0, 1) * 100).toFixed(1) + '%';
    this.el['hp-text'].textContent = `${Math.ceil(p.hp)}/${p.maxHp}`;
    this.el['hp-panel'].classList.toggle('low', p.hp < p.maxHp * 0.3);

    this.flaskSlots.forEach((s, i) => s.classList.toggle('empty', i >= p.flasks));

    const dcd = PHYS.DASH_CD * (p.dashCdMult || 1);
    const dpct = clamp(1 - p.dashCd / dcd, 0, 1);
    this.el['chip-cd'].style.height = ((1 - dpct) * 100).toFixed(1) + '%';
    this.el['dash-chip'].classList.toggle('ready', p.dashCd <= 0);

    const rangeDef = p.bowDef || p.xbowDef;
    const rangeSlot = rangeDef ? (ARSENAL[p.equip.main] === rangeDef ? 'main' : 'off') : null;
    this.setEqCd('main', rangeSlot === 'main' && rangeDef ? p.offCd / Math.max(0.01, rangeDef.cd) : 0,
                 rangeSlot === 'main' && p.bowCharge >= 0);
    this.setEqCd('off', rangeSlot === 'off' && rangeDef ? p.offCd / Math.max(0.01, rangeDef.cd) : 0,
                 rangeSlot === 'off' && p.bowCharge >= 0);
    for (let s = 1; s <= 2; s++) {
      const slot = 'skill' + s;
      const def = ARSENAL[p.equip[slot]];
      this.setEqCd(slot, def ? p.skillCd[s] / Math.max(0.01, def.cd) : 0,
                   s === 1 ? p.egideT > 0 && p.equip.skill1 === 'egide'
                           : p.egideT > 0 && p.equip.skill2 === 'egide');
    }

    this.el['cells-count'].textContent = G.cells;
    this.el['stage-num'].textContent = G.inHub ? 'HUB' : roman(G.stage);
    if (this.el['score-panel']) {
      this.el['score-panel'].style.display = G.run ? '' : 'none';
      this.el['score-num'].textContent = G.run ? (G.run.score || 0) : 0;
    }
    if (this.el['oath-panel']) {
      const acts = OATHS.filter(o => oathOn(o.id));
      this.el['oath-panel'].style.display = acts.length ? '' : 'none';
      this.el['oath-list'].textContent = acts.map(o => o.short).join(' + ');
    }
  },
};

function roman(n) { return ROMAN[n - 1] || String(n); }

/* ================================================================
   22. ÉCLAIRAGE — obscurité percée par les sources de lumière
   ================================================================*/
function collectLights() {
  const L = [];
  const p = G.player;
  if (p) {
    if (G.state === 'DEAD') {

    } else {
      const darkHere = actGimmick().dark;
      L.push({ x: p.headX(), y: p.headY(), r: (darkHere ? 36 : 56) + Math.sin(G.time * 11) * 5, int: 0.95, warm: 1 });
      if (p.swingActive()) L.push({ x: p.cx + p.facing * 10, y: p.cy, r: 46, int: 0.6, warm: 0.8 });
      if (p.drinkT > 0) L.push({ x: p.cx, y: p.cy, r: 40, int: 0.6, warm: 0 });
      if (p.egideT > 0) L.push({ x: p.cx, y: p.cy, r: 26, int: 0.7, warm: 0 });
      if (p.bowCharge >= 0) L.push({ x: p.cx + p.facing * 6, y: p.cy - 2, r: 14, int: 0.5, warm: 0.6 });
    }
  }
  for (const t of G.torches) {
    L.push({ x: t.x, y: t.y - 14, r: 46 + Math.sin(G.time * 9 + t.seed) * 7, int: 0.8, warm: 1 });
  }
  if (G.door && G.door.open) L.push({ x: G.door.x, y: G.door.y - 15, r: 44, int: 0.75, warm: 0 });
  for (const ped of G.pedestals) {
    if (!ped.dead && !ped.taken) L.push({ x: ped.x, y: ped.y - 14, r: 20, int: 0.5, warm: 0 });
  }

  for (const m of G.merchants) {
    if (!m.dead) L.push({ x: m.x + 8, y: m.y - 10, r: 40 + Math.sin(G.time * 6 + m.t) * 4, int: 0.8, warm: 1 });
  }
  if (G.inHub) {
    for (const he of G.hubEnts) {
      if (he.dead) continue;
      if (he instanceof HubPortal) L.push({ x: he.x, y: he.y - 16, r: 42 + Math.sin(G.time * 4) * 4, int: 0.85, warm: 0 });
      else if (he instanceof HubStand) L.push({ x: he.x, y: he.y - 14, r: 18, int: 0.5, warm: 0 });
    }
  }
  if (p && p.guarding) {
    const ga = p.guardAngle();
    L.push({ x: p.cx + Math.cos(ga) * 8, y: p.cy - 2 + Math.sin(ga) * 8, r: 18, int: 0.5, warm: 0 });
  }
  for (const se of G.skillEnts) {
    if (se.dead) continue;
    if (se instanceof Turret) L.push({ x: se.cx, y: se.cy - 2, r: 18, int: 0.5, warm: 0 });
    else if (se instanceof Grenade) L.push({ x: se.cx, y: se.cy, r: 10, int: 0.6, warm: 1 });
    else if (se instanceof ShockWave) L.push({ x: se.x, y: se.y, r: 16, int: 0.6, warm: 0 });
  }
  for (const a of G.arrows) if (!a.dead) L.push({ x: a.cx, y: a.cy, r: 15, int: 0.5, warm: 0 });
  for (const c of G.pickups) if (!c.dead && c instanceof Cell) L.push({ x: c.cx, y: c.cy, r: 9, int: 0.4, warm: 0 });
  return L;
}

function renderLighting(camL, camT, lights) {
  lightG.clearRect(0, 0, GW, GH);
  lightG.fillStyle = actGimmick().dark ? 'rgba(6,4,16,0.68)' : 'rgba(7,4,18,0.52)';
  lightG.fillRect(0, 0, GW, GH);
  lightG.globalCompositeOperation = 'destination-out';
  for (const l of lights) {
    const sx = l.x - camL, sy = l.y - camT;
    if (sx < -l.r || sx > GW + l.r || sy < -l.r || sy > GH + l.r) continue;
    const grd = lightG.createRadialGradient(sx, sy, 1, sx, sy, l.r);
    grd.addColorStop(0, `rgba(0,0,0,${l.int})`);
    grd.addColorStop(0.55, `rgba(0,0,0,${l.int * 0.55})`);
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    lightG.fillStyle = grd;
    lightG.beginPath();
    lightG.arc(sx, sy, l.r, 0, 7);
    lightG.fill();
  }
  lightG.globalCompositeOperation = 'source-over';
  ctx.drawImage(lightC, 0, 0);
}

function renderGlows(camL, camT, lights) {
  ctx.globalCompositeOperation = 'lighter';
  for (const l of lights) {
    const sx = l.x - camL, sy = l.y - camT;
    if (sx < -l.r || sx > GW + l.r || sy < -l.r || sy > GH + l.r) continue;
    const rgb = l.warm > 0.5 ? '255,150,70' : '80,220,255';
    drawGlow(ctx, sx, sy, l.r * 0.55, rgb, l.warm > 0.5 ? 0.14 : 0.1);
  }
  ctx.globalCompositeOperation = 'source-over';
}

function renderFog(camL) {
  for (let i = 0; i < 5; i++) {
    const speed = 3 + i * 1.6;
    let x = (G.time * speed + i * 230 - camL * 1.22) % (GW + 280);
    if (x < 0) x += GW + 280;
    x -= 140;
    const y = 168 + i * 17 + Math.sin(G.time * 0.5 + i * 2) * 7;
    drawGlow(ctx, x, y, 58 + i * 13, '70,40,120', 0.045);
  }
}

function drawTorches(g) {
  for (const t of G.torches) {
    const x = Math.round(t.x), y = Math.round(t.y);
    g.fillStyle = '#4a3a2a';
    g.fillRect(x - 1, y - 14, 2, 14);
    g.fillStyle = '#2e2418';
    g.fillRect(x - 3, y - 15, 6, 2);
    g.fillStyle = '#6b4a2a';
    g.fillRect(x - 1, y - 14, 1, 14);
    drawFlame(g, x, y - 14, 0.75, G.time, t.seed);
  }
}

function drawGhosts(g) {
  for (const gh of G.ghosts) {
    const img = PixelArtFactory.tinted(gh.img, gh.tint);
    g.globalAlpha = clamp(gh.t / gh.ttl, 0, 1) * 0.55;
    g.save();
    g.translate(Math.round(gh.x + 5), Math.round(gh.y + 13));
    g.scale(gh.flip ? -1 : 1, 1);
    g.drawImage(img, -6, -13);
    g.restore();
  }
  g.globalAlpha = 1;
}

/* ================================================================
   23. GAME — progression, étages, écrans
   ================================================================*/
/* ================================================================
   TUTORIEL — trois messages au tout premier lancement, dans le
   Sanctuaire. Une fois le portail franchi, plus jamais revu.
   ================================================================*/
function updateHubRooms() {
  if (!G.inHub || G.state !== 'PLAY' || !G.player) return;
  let idx = 0;
  while (idx < HUB_ROOMS.length && G.player.cx >= HUB_ROOMS[idx].x) idx++;
  if (idx === G.hubRoom) return;
  G.hubRoom = idx;
  if (idx === 0) {
    G.banner = { text: 'SALLE SECRETE', sub: 'UNE ARME DE MAÎTRE REPOSE ICI', t: 0, dur: 2.6 };
  } else {
    G.banner = { text: HUB_ROOMS[idx - 1].name, sub: HUB_ROOMS[idx - 1].sub, t: 0, dur: 2.8 };
  }
}

function updateTutorial(dt) {
  const T = G.tut;
  if (!T || !G.inHub || G.state !== 'PLAY') return;
  T.t += dt;
  const p = G.player;
  if (!p) return;
  if (T.step === 0 && T.t > 1.8) {
    G.banner = { text: 'Q / D POUR SE DEPLACER — ESPACE POUR SAUTER',
                 sub: 'MAJ : DASH', t: 0, dur: 3.4 };
    T.step = 1; T.t = 0;
  } else if (T.step === 1 && (Math.abs(p.vx) > 12 || T.t > 8)) {
    T.step = 2; T.t = 0;
  } else if (T.step === 2 && T.t > 0.8) {
    const near = G.hubEnts.some(he => he.isNear && he.isNear(p));
    if (near || T.t > 7) {
      G.banner = { text: 'PIEDESTAUX : CLIC GAUCHE ET CLIC DROIT POUR LIER',
                   sub: 'SORTS : TOUCHES A ET E', t: 0, dur: 3.4 };
      T.step = 3; T.t = 0;
    }
  } else if (T.step === 3 && T.t > 0.8) {
    const portal = G.hubEnts.find(he => he.kind === 'portal');
    if ((portal && Math.abs(p.cx - portal.x) < 46) || T.t > 10) {
      G.banner = { text: 'APPUIYEZ SUR F DEVANT LE PORTAIL',
                   sub: 'BONNE DESCENTE !', t: 0, dur: 3 };
      T.step = 4; T.t = 0;
    }
  } else if (T.step === 4 && T.t > 3.5) {
    Save.data.progress.tut = 1;
    Save.save();
    G.tut = null;
  }
}

function bannerStage() {
  const act = actOfStage(G.stage);
  if (G.boss && G.boss.actBoss) {
    G.banner = { text: 'LE GARDIEN DE L’ACTE ' + roman(act.id) + ' VEILLE',
                 sub: act.title + ' — ÉTAGE ' + roman(G.stage), t: 0, dur: 3.2 };
    return;
  }
  if (G.stage === act.from) {
    G.banner = G.boss
      ? { text: G.boss.kind === 'colossus' ? 'LE COLOSSE D’OS BARRE LA ROUTE'
                                           : 'UN GÉOLIER GARDE LE PORTAIL',
          sub: act.name + ' : ' + act.title, t: 0, dur: 3 }
      : { text: 'ACTE ' + roman(act.id) + ' : ' + act.title,
          sub: 'ÉTAGE ' + roman(G.stage), t: 0, dur: 3 };
    return;
  }
  G.banner = G.boss
    ? { text: G.boss.kind === 'colossus' ? 'LE COLOSSE D’OS BARRE LA ROUTE'
                                         : 'UN GÉOLIER GARDE LE PORTAIL',
        sub: STAGE_NAMES[(G.stage - 1) % STAGE_NAMES.length], t: 0, dur: 3 }
    : {
        text: 'ETAGE ' + roman(G.stage),
        sub: STAGE_NAMES[(G.stage - 1) % STAGE_NAMES.length],
        t: 0, dur: 2.6,
      };
}

/* Élites : monstres marqués d'un éclat rouge, PV x2,2, dégâts x1,3,
   butin x2,2. Apparaissent à partir de l'étage 5 (1 à 3 par étage). */
function applyElites() {
  if (G.stage < 5) return;
  const cands = G.enemies.filter(e => !e.dead && e.kind !== 'boss' && e.kind !== 'colossus');
  if (!cands.length) return;
  let n = 1;
  if (G.stage >= 8 && Math.random() < 0.45) n++;
  if (G.stage >= 14 && Math.random() < 0.35) n++;
  const picked = [];
  for (let i = 0; i < n; i++) {
    const pool = cands.filter(e => !picked.includes(e)
      && picked.every(p2 => Math.abs(p2.cx - e.cx) > 40));
    if (!pool.length) break;
    const e = pool[randi(0, pool.length - 1)];
    picked.push(e);
    e.elite = true;
    e.eliteT = rand(0, 6);
    e.maxHp = Math.round(e.maxHp * 2.2);
    e.hp = e.maxHp;
    e.dmg = Math.round((e.dmg || 10) * 1.3);
  }
}

function drawEliteMarks(g) {
  for (const e of G.enemies) {
    if (e.dead || !e.elite) continue;
    const pulse = 0.6 + Math.sin(G.time * 6 + (e.eliteT || 0)) * 0.4;
    drawGlow(g, e.cx, e.cy, 15, '255,46,99', 0.09 + pulse * 0.05);
    const x = Math.round(e.cx), fy = Math.round(e.y + e.h);
    g.globalAlpha = 0.35 + pulse * 0.3;
    g.strokeStyle = '#ff2e63';
    g.beginPath();
    g.ellipse(x, fy - 1, 8, 2.6, 0, 0, 7);
    g.stroke();
    const gy = Math.round(e.y - 5 + Math.sin(G.time * 4 + (e.eliteT || 0)) * 1.2);
    g.fillStyle = '#ff2e63';
    g.fillRect(x - 1, gy, 3, 3);
    g.fillStyle = '#ffb3c4';
    g.fillRect(x, gy - 1, 1, 1);
    g.fillRect(x, gy + 3, 1, 1);
    g.globalAlpha = 1;
  }
}

function loadStage(idx) {

  Level.load(idx === undefined ? G.stage : idx, G.mapSeed);
  Background.setAct(Level.act ? Level.act.id : 1);
  G.enemies = [];
  G.arrows = [];
  G.pickups = [];
  G.ghosts = [];
  G.skillEnts = [];
  G.pedestals = [];
  G.merchants = [];
  G.hubEnts = [];
  G.torches = Level.spawns.torches;
  G.secretWalls = [];
  for (const w of collectBreakWalls()) G.secretWalls.push(w);

  for (const z of Level.spawns.zombies) G.enemies.push(new ZombieEnemy(z.x, z.y, G.stage));
  for (const a of Level.spawns.archers) G.enemies.push(new ArcherEnemy(a.x, a.y, G.stage));

  for (const go of Level.spawns.goules) G.enemies.push(new GouleEnemy(go.x, go.y + 6, G.stage));
  for (const k of Level.spawns.knights) G.enemies.push(new KnightEnemy(k.x, k.y - 1, G.stage));
  for (const v of Level.spawns.wisps) G.enemies.push(new WispEnemy(v.x, v.y + 2, G.stage));
  for (const eg of Level.spawns.egorgeurs) G.enemies.push(new EgorgeurEnemy(eg.x, eg.y, G.stage));
  for (const ba of Level.spawns.balistiers) G.enemies.push(new BalistierEnemy(ba.x, ba.y, G.stage));
  for (const ve of Level.spawns.vesperes) G.enemies.push(new VespereEnemy(ve.x, ve.y + 4, G.stage));
  G.boss = null;
  for (const b of Level.spawns.boss) {
    G.boss = new GeoBoss(b.x, b.y - 6, G.stage);
    G.enemies.push(G.boss);
  }
  for (const b2 of Level.spawns.bigboss) {
    G.boss = new ColossusBoss(b2.x, b2.y - 26, G.stage);
    if (G.stage >= 20 && G.stage % 20 === 0) {
      G.boss.actBoss = true;
      G.boss.maxHp = Math.round(G.boss.maxHp * 1.5);
      G.boss.hp = G.boss.maxHp;
      G.boss.dmg = Math.round((G.boss.dmg || 20) + 6);
    }
    G.enemies.push(G.boss);
  }
  if (oathOn('fer')) {
    for (const e of G.enemies) {
      e.maxHp = Math.round(e.maxHp * 1.3);
      e.hp = e.maxHp;
    }
  }
  if (G.stage >= 5 && !G.inHub) applyElites();
  G.enemiesAlive = G.enemies.length;

  for (const c of Level.spawns.cells) {
    for (let i = 0; i < 10; i++) {
      G.pickups.push(new Cell(c.x + rand(-7, 7), c.y + rand(-5, 2), rand(-70, 70), rand(-130, 0)));
    }
  }
  for (const f of Level.spawns.flasks) G.pickups.push(new FlaskPickup(f.x, f.y));

  const wpool = runUpgradePool();
  for (const w of Level.spawns.weapons) {
    if (!wpool.length || Math.random() > 0.65) continue;
    const id = wpool[randi(0, wpool.length - 1)];
    G.pedestals.push(new Pedestal(w.x, w.y, id));
  }
  const unfound = SKILL_IDS.filter(id => !Save.data.progress.skillsFound.includes(id));
  for (const s of Level.spawns.skills) {
    if (!unfound.length || Math.random() > 0.5) continue;
    const id = unfound[randi(0, unfound.length - 1)];
    G.pedestals.push(new Pedestal(s.x, s.y, id, true));
  }

  /* Collectionneur ambulant : traverse la crypte tous les 3-4 étages. */
  if (!G.inHub && G.stage >= G.nextMerchant) {
    const mt = findMerchantSpot();
    if (mt) G.merchants.push(new Merchant(mt.x, mt.y));
    G.nextMerchant = G.stage + 3 + randi(0, 1);
  }

  const d = Level.spawns.door;
  G.door = d ? new Door(d.x, d.y) : null;

  for (const p of ParticleSystem.pool) p.on = false;

  if (G.player) {
    const sp = Level.spawns.player;
    if (sp) { G.player.x = sp.x; G.player.y = sp.y; }
    G.player.vx = 0; G.player.vy = 0;
    G.player.scarf.forEach(pt => { pt.x = G.player.cx; pt.y = G.player.y + 3; });
    Camera.snap(G.player.cx, G.player.cy);
  }
}

function startGame() {
  G.inHub = true;
  G.stage = 0;
  G.cells = 0;
  G.totalCells = 0;
  G.transitioning = false;
  G.deadT = 0;
  G.run = null;
  loadHub();
  G.state = 'PLAY';
  G.fade.a = 1;
  G.fadeTo(0, 1.4);
  AudioSys.play('door');
}

function loadHub() {
  Level.load('HUB');
  Background.setAct(1);
  G.boss = null;
  G.enemies = [];
  G.arrows = [];
  G.pickups = [];
  G.ghosts = [];
  G.skillEnts = [];
  G.pedestals = [];
  G.door = null;
  G.enemiesAlive = 0;
  G.torches = Level.spawns.torches;
  G.secretWalls = [];

  G.player = new Player(Level.spawns.player.x, Level.spawns.player.y);

  G.hubSecretWeapon = HUB_SECRET_POOL[randi(0, HUB_SECRET_POOL.length - 1)];
  if (G.cheatPending) {
    const n = G.cheatPending; G.cheatPending = 0;
    const cid = CHEAT_WEAPONS[n - 1] || CHEAT_WEAPONS[randi(0, CHEAT_WEAPONS.length - 1)];
    if (roleOf(cid) === 'range') G.player.equip.off = cid; else G.player.equip.main = cid;
    G.toasts.push({ text: 'MODE TEST : ' + ARSENAL[cid].name + ' ÉQUIPÉE', t0: G.time, dur: 3 });
  }

  G.hubEnts = [];
  for (const a of Level.spawns.hubAttacks) {
    G.hubEnts.push(new HubStand(a.x, a.y, 'attack', HUB_ATTACKS[a.idx]));
  }
  Level.spawns.hubSkills.forEach((s, i) => {
    G.hubEnts.push(new HubStand(s.x, s.y, 'skill', SKILL_IDS[i % SKILL_IDS.length]));
  });
  for (const o of Level.spawns.hubOaths) {
    G.hubEnts.push(new OathStatue(o.x, o.y, o.oath));
  }
  for (const w of collectBreakWalls()) G.hubEnts.push(w);
  if (Level.spawns.hubPortal) {
    G.hubEnts.push(new HubPortal(Level.spawns.hubPortal.x, Level.spawns.hubPortal.y));
  }

  for (const p of ParticleSystem.pool) p.on = false;
  Camera.snap(G.player.cx, G.player.cy);
  HUD.refreshEquip();

  G.tut = Save.data.progress.tut ? null : { t: 0, step: 0 };
  G.hubRoom = -1;
}

function startRun() {
  if (G.tut) { Save.data.progress.tut = 1; Save.save(); G.tut = null; }
  G.fadeTo(1, 0.9, () => {
    G.inHub = false;
    G.stage = 1;
    G.mapSeed = randi(1, 999999);
    G.cells = 0;
    G.totalCells = 0;
    G.cellFrac = 0;
    G.nextMerchant = 3 + randi(0, 1);
    RECENT_SECRET_SHAPES = [];
    G.run = { kills: 0, cells: 0, hurts: 0,
              oathCount: OATHS.filter(o => oathOn(o.id)).length,
              oathMult: oathMult() };
    G.descendFx = { t: 0, dur: 2.3, parts: [] };
    const p = G.player;
    p.hp = p.maxHp;
    p.flasks = hasRelic('flask3') ? 3 : 2;
    if (oathOn('faim')) p.flasks = Math.max(1, p.flasks - 1);
    p.skillCd[1] = 0; p.skillCd[2] = 0;
    p.offCd = 0; p.bashCd = 0; p.bowCharge = -1;
    loadStage(G.stage);
    Save.data.progress.stats.runs++;
    Save.save();
    HUD.refreshEquip();
    G.state = 'PLAY';
    bannerStage();
    AudioSys.play('stage');
    InputHandler.clearQueues();
    G.fadeTo(0, 1.2);
  });
}

function stageClear() {
  if (G.state !== 'PLAY' || G.transitioning || G.inHub) return;
  G.transitioning = true;
  G.descendFx = { t: 0, dur: 2.5, parts: [] };
  G.fadeTo(1, 1.1, () => {
    if (G.state !== 'PLAY') { G.transitioning = false; return; }
    G.stage++;
    const p = G.player;
    p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.25));
    if (G.run) G.run.score = (G.run.score || 0) + 150 * G.stage;
    Save.data.progress.stats.bestStage = Math.max(Save.data.progress.stats.bestStage, G.stage);
    if (G.stage >= 21) unlockAch('act2');
    if (G.stage >= 41) unlockAch('act3');
    if (G.stage >= 5) unlockAch('stage5');
    if (G.stage >= 10) unlockAch('stage10');
    const nOath = OATHS.filter(o => oathOn(o.id)).length;
    if (nOath >= 2) unlockAch('oaths2');
    if (nOath >= 3) unlockAch('oaths3');
    Save.save();
    loadStage(G.stage);
    bannerStage();
    AudioSys.play('stage');
    G.transitioning = false;
    InputHandler.clearQueues();
    G.fadeTo(0, 1.1);
  });
}

function drawTitleScene(g) {

  g.fillStyle = '#2b2342';
  g.fillRect(0, 208, GW, GH - 208);
  g.fillStyle = COL.stoneL;
  g.fillRect(0, 208, GW, 2);
  g.fillStyle = '#1e1833';
  for (let x = 0; x < GW; x += 16) g.fillRect(x + 8, 211, 1, 6);
  for (let x = 0; x < GW; x += 16) g.fillRect(x, 217, 16, 1);

  for (let i = 0; i < 56; i++) {
    const h = hash2(i * 7, 13);
    g.fillStyle = h < 0.5 ? '#241d3a' : '#332a52';
    g.fillRect(Math.floor(h * 470), 220 + Math.floor(hash2(i, 3) * 46), 2, 1);
  }
  if (G.player) G.player.draw(g);
  drawTorches(g);
}

const DEATH_BTNS = [
  { act: 'hub',  label: 'RETOUR AU SANCTUAIRE', x: 88,  y: 188, w: 158, h: 17 },
  { act: 'menu', label: 'MENU PRINCIPAL',       x: 256, y: 188, w: 136, h: 17 },
];
function deathBtnAt(mx, my) {
  for (const b of DEATH_BTNS) {
    if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) return b.act;
  }
  return null;
}

function drawDeathScreen(g) {
  const a = clamp((G.deadT - 0.6) * 1.3, 0, 0.8);
  if (a > 0) {
    g.fillStyle = `rgba(4,2,10,${a})`;
    g.fillRect(0, 0, GW, GH);
  }
  if (G.deadT > 0.9) {
    drawTitleText(g, 'VOUS ETES MORT', GW / 2, 84, 3, '#eef2ff', COL.blood);
    const runScore = (G.run && G.run.score) || (G.lastRun && G.lastRun.score) || 0;
    drawText(g, 'SCORE DE LA RUN : ' + runScore, GW / 2, 108, 1, COL.gold, 'center');
    if (G.lastRun && G.lastRun.newRecord) {
      drawText(g, 'NOUVEAU RECORD !', GW / 2, 120, 1, '#ffe9b0', 'center');
    } else {
      drawText(g, 'RECORD : ' + (Save.data.progress.stats.bestScore || 0), GW / 2, 120, 1, '#8f86b8', 'center');
    }
    drawText(g, `CELLULES RÉCUPÉRÉES : ${G.cells}`, GW / 2, 134, 1, COL.cyan, 'center');
    drawText(g, `BANQUE : ${Save.data.progress.cells}`, GW / 2, 146, 1, COL.cyan, 'center');
    const actNow = actOfStage(G.stage);
    drawText(g, `ETAGE ATTEINT : ${roman(G.stage)}` + (actNow.id > 1 ? ' — ' + actNow.title : ''),
             GW / 2, 158, 1, '#8f86b8', 'center');
    drawText(g, `ENNEMIS ABATTUS : ${(G.lastRun ? G.lastRun.kills : 0)}`, GW / 2, 170, 1, '#8f86b8', 'center');
    if (G.lastRun && G.lastRun.oathCount > 0) {
      drawText(g, 'SERMENTS : x' + G.lastRun.oathMult.toFixed(1).replace('.', ','),
               GW / 2, 180, 1, COL.gold, 'center');
    }
    const hover = deathBtnAt(InputHandler.mouseX, InputHandler.mouseY);
    for (const b of DEATH_BTNS) {
      const hot = hover === b.act;
      g.fillStyle = hot ? 'rgba(122,16,56,0.9)' : 'rgba(14,9,26,0.9)';
      g.fillRect(b.x, b.y, b.w, b.h);
      g.fillStyle = hot ? '#ffb3c4' : '#7a1038';
      g.fillRect(b.x, b.y, b.w, 1);
      g.fillRect(b.x, b.y + b.h - 1, b.w, 1);
      g.fillRect(b.x, b.y, 1, b.h);
      g.fillRect(b.x + b.w - 1, b.y, 1, b.h);
      drawText(g, b.label, b.x + b.w / 2, b.y + 6, 1, hot ? '#ffe9b0' : '#eef2ff', 'center');
    }
    drawText(g, 'ENTRÉE : SANCTUAIRE    ÉCHAP : MENU', GW / 2, 212, 1, '#6f6591', 'center');
  }
}

function drawPauseScreen(g) {
  g.fillStyle = 'rgba(4,2,10,0.6)';
  g.fillRect(0, 0, GW, GH);
  drawTitleText(g, 'PAUSE', GW / 2, 100, 3, '#eef2ff', '#7a1038');
  drawText(g, 'P : REPRENDRE   M : SON', GW / 2, 136, 1, '#cfd6ff', 'center');
}

function drawCrosshair(g) {
  const x = Math.round(InputHandler.mouseX), y = Math.round(InputHandler.mouseY);
  let hot = false;
  for (const e of G.enemies) {
    if (e.dead) continue;
    if (x >= e.x - 2 && x <= e.x + e.w + 2 && y >= e.y - 2 && y <= e.y + e.h + 2) { hot = true; break; }
  }
  const col = hot ? '#ff2e63' : '#35e0ff';
  const hi = hot ? '#ffb3c4' : '#bdfaff';
  const gap = hot ? 3 : 2, arm = hot ? 4 : 3;
  g.globalAlpha = 0.9;

  g.fillStyle = hi;
  g.fillRect(x, y, 1, 1);

  g.fillStyle = col;
  g.fillRect(x, y - gap - arm, 1, arm);
  g.fillRect(x, y + gap + 1, 1, arm);
  g.fillRect(x - gap - arm, y, arm, 1);
  g.fillRect(x + gap + 1, y, arm, 1);

  g.globalCompositeOperation = 'lighter';
  drawGlow(g, x, y, hot ? 9 : 6, hot ? '255,46,99' : '53,224,255', 0.22);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
}

function drawToasts(g) {
  for (let i = G.toasts.length - 1; i >= 0; i--) {
    const t = G.toasts[i];
    const age = G.time - t.t0;
    if (age > t.dur) { G.toasts.splice(i, 1); continue; }
    const a = age < 0.25 ? age / 0.25 : (age > t.dur - 0.4 ? (t.dur - age) / 0.4 : 1);
    const w = t.text.length * 6 + 10;
    const x = GW - 4, y = 30 + i * 14;
    g.globalAlpha = clamp(a, 0, 1);
    g.fillStyle = 'rgba(10,7,20,0.88)';
    g.fillRect(x - w, y, w, 11);
    g.fillStyle = '#d9a03d';
    g.fillRect(x - w, y, w, 1);
    g.fillRect(x - w, y + 10, w, 1);
    g.fillRect(x - w, y, 1, 11);
    g.fillRect(x - 1, y, 1, 11);
    drawText(g, t.text, x - 5, y + 3, 1, '#ffe9b0', 'right');
    g.globalAlpha = 1;
  }
}
function drawBanner(g) {
  const b = G.banner;
  if (!b) return;
  const prog = b.t / b.dur;
  const alpha = prog < 0.12 ? prog / 0.12
    : prog > 0.78 ? clamp((1 - prog) / 0.22, 0, 1) : 1;
  g.globalAlpha = alpha;
  drawTitleText(g, b.text, GW / 2, 52, 2, '#eef2ff', '#7a1038');
  if (b.sub) drawText(g, b.sub, GW / 2, 70, 1, COL.cyan, 'center');
  g.globalAlpha = 1;
}

function drawBossBar(g) {
  const b = G.boss;
  if (!b || b.dead) return;
  const bw = 120, x = Math.round((GW - bw) / 2), y = 14;
  g.fillStyle = '#05030c';
  g.fillRect(x - 2, y - 2, bw + 4, 8);
  g.fillStyle = '#2b2342';
  g.fillRect(x, y, bw, 4);
  g.fillStyle = COL.magenta;
  g.fillRect(x, y, Math.round(bw * clamp(b.hp / b.maxHp, 0, 1)), 4);
  g.fillStyle = 'rgba(255,46,99,0.35)';
  g.fillRect(x, y + 3, Math.round(bw * clamp(b.hp / b.maxHp, 0, 1)), 1);
  drawText(g, b.actBoss ? 'LE GARDIEN DE L’ACTE ' + roman(actOfStage(G.stage).id)
           : (b.kind === 'colossus' ? 'LE COLOSSE D’OS' : 'LE GÉOLIER'),
           GW / 2, y + 7, 1, '#eef2ff', 'center');
}

/* ================================================================
   24. BOUCLE PRINCIPALE — Engine (dt, hitstop, slow-motion)
   ================================================================*/
function update(dt, rawDt) {

  const f = G.fade;
  if (f.a !== f.target) {
    const dir = sign(f.target - f.a);
    f.a = clamp(f.a + dir * f.speed * rawDt, Math.min(f.a, f.target), Math.max(f.a, f.target));
    if (f.a === f.target && f.cb) { const cb = f.cb; f.cb = null; cb(); }
  }
  if (G.banner) { G.banner.t += rawDt; if (G.banner.t >= G.banner.dur) G.banner = null; }

  if (G.descendFx) {
    const F = G.descendFx;
    F.t += rawDt;
    if (F.t < F.dur - 1.0 && F.parts.length < 90) {
      for (let i = 0; i < 2; i++) {
        F.parts.push({
          x: rand(0, GW), y: GH + 3,
          vx: rand(-7, 7), vy: -rand(24, 64),
          s: rand(1, 2.4), life: 0, ttl: rand(1.4, 2.4),
        });
      }
    }
    for (const p of F.parts) { p.life += rawDt; p.x += p.vx * rawDt; p.y += p.vy * rawDt; }
    F.parts = F.parts.filter(p => p.life < p.ttl && p.y > -6);
    if (F.t >= F.dur) G.descendFx = null;
  }
  G.redFlash = Math.max(0, G.redFlash - rawDt * 1.7);
  G.whiteFlash = Math.max(0, G.whiteFlash - rawDt * 3);
  if (G.inputLock > 0) G.inputLock = Math.max(0, G.inputLock - rawDt);

  switch (G.state) {
    case 'TITLE':
      G.titleCam += rawDt * 14;
      if (G.player) G.player.updateCosmetics(rawDt);

      if (Math.random() < rawDt * 2.2) ParticleSystem.embers(rand(30, 450), 206, 1);
      ParticleSystem.update(rawDt);
      break;

    case 'PAUSE':

      break;

    case 'PLAY':
      if (InputHandler.just('pause') && G.inputLock <= 0) {
        G.state = 'PAUSE';
        UI.show('pause');
        AudioSys.play('select');
        break;
      }
      G.player.update(dt);
      for (const e of G.enemies) if (!e.dead) e.update(dt);
      for (const a of G.arrows) a.update(dt);
      for (const pk of G.pickups) pk.update(dt);
      for (const se of G.skillEnts) se.update(dt);
      for (const ped of G.pedestals) ped.update(dt);
      for (const m of G.merchants) m.update(dt);
      for (const he of G.hubEnts) he.update(dt);
      for (const sw of G.secretWalls) sw.update(dt);
      updateTutorial(dt);
      updateHubRooms();
      if (G.door) G.door.update(dt);
      ParticleSystem.update(dt);
      for (const t of G.torches) {
        if (Math.random() < dt * 1.4) ParticleSystem.embers(t.x, t.y - 15, 1);
      }
      const gmk = actGimmick();
      if (gmk.embers && Math.random() < dt * 3) {
        ParticleSystem.embers(Camera.x + rand(-GW / 2, GW / 2), Camera.y + GH / 2 - 6, 1);
      }
      if (gmk.snow && Math.random() < dt * 24) {
        ParticleSystem.spawn({ x: Camera.x + rand(-GW / 2, GW / 2), y: Camera.y - GH / 2 - 4,
          vx: rand(-12, 12) + windForce() * 0.4, vy: rand(16, 30), ttl: rand(2.2, 3.6),
          size: 1, color: '#cfe0ff', add: false });
      }
      if (gmk.ash && Math.random() < dt * 14) {
        ParticleSystem.spawn({ x: Camera.x + rand(-GW / 2, GW / 2), y: Camera.y - GH / 2 - 4,
          vx: windForce() * 1.2 + rand(-8, 8), vy: rand(-4, 12), ttl: rand(1.8, 3),
          size: 1, color: '#b7aecb', add: false });
      }
      G.ghosts = G.ghosts.filter(gh => (gh.t -= rawDt) > 0);
      G.enemies = G.enemies.filter(e => !e.dead);
      G.arrows = G.arrows.filter(a => !a.dead);
      G.pickups = G.pickups.filter(p => !p.dead);
      G.skillEnts = G.skillEnts.filter(s => !s.dead);
      G.pedestals = G.pedestals.filter(p => !p.dead);
      G.hubEnts = G.hubEnts.filter(h => !h.dead);
      G.merchants = G.merchants.filter(m => !m.dead);
      G.secretWalls = G.secretWalls.filter(w => !w.dead);
      Camera.update(dt, G.player.cx, G.player.cy, G.player.facing);
      HUD.sync(rawDt);
      break;

    case 'DEAD':
      G.deadT += rawDt;
      G.player.update(dt);
      for (const e of G.enemies) if (!e.dead) e.update(dt);
      for (const a of G.arrows) a.update(dt);
      ParticleSystem.update(dt);
      G.ghosts = G.ghosts.filter(gh => (gh.t -= rawDt) > 0);
      Camera.update(dt, G.player.cx, G.player.cy, 0);
      HUD.sync(rawDt);
      if (G.deadT > 1.1) {
        if (InputHandler.just('pause')) {
          UI.toTitle();
        } else if (InputHandler.just('confirm') || InputHandler.just('heal')) {
          startGame();
        } else if (InputHandler.justClick()) {
          const act = deathBtnAt(InputHandler.mouseX, InputHandler.mouseY);
          if (act === 'hub') startGame();
          else if (act === 'menu') UI.toTitle();
        }
      }
      break;
  }
}

function render() {
  ctx.imageSmoothingEnabled = false;
  const camL = Camera.left(), camT = Camera.top();

  ctx.drawImage(Background.sky, 0, 0);
  const parL = G.state === 'TITLE' ? G.titleCam : camL;
  const parT = G.state === 'TITLE' ? 0 : camT;
  Background.drawLayer(ctx, Background.far, 0.12, parL, parT, 0.05);
  Background.drawLayer(ctx, Background.mid, 0.38, parL, parT, 0.14);

  const biomeNow = Level.biome || BIOMES[0];
  if (biomeNow.tint) {
    ctx.fillStyle = biomeNow.tint;
    ctx.fillRect(0, 0, GW, GH);
  }

  if (G.state === 'TITLE') {
    drawTitleScene(ctx);
  } else {
    ctx.save();
    Camera.apply(ctx);
    Level.draw(ctx);
    if (ParticleSystem.decalC) ctx.drawImage(ParticleSystem.decalC, 0, 0);
    if (G.door) G.door.draw(ctx);
    drawTorches(ctx);
    for (const he of G.hubEnts) he.draw(ctx);
    for (const m of G.merchants) m.draw(ctx);
    for (const sw of G.secretWalls) sw.draw(ctx);
    for (const ped of G.pedestals) ped.draw(ctx);
    for (const se of G.skillEnts) se.draw(ctx);
    for (const pk of G.pickups) pk.draw(ctx);
    for (const e of G.enemies) e.draw(ctx);
    drawEliteMarks(ctx);
    for (const a of G.arrows) a.draw(ctx);
    drawGhosts(ctx);
    if (G.player) G.player.draw(ctx);
    ParticleSystem.draw(ctx);
    ctx.restore();
  }

  const lights = collectLights();
  renderLighting(camL, camT, lights);
  renderGlows(camL, camT, lights);
  if (G.state !== 'TITLE') renderFog(camL);

  ctx.drawImage(vigC, 0, 0);

  if (G.whiteFlash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${clamp(G.whiteFlash, 0, 1)})`;
    ctx.fillRect(0, 0, GW, GH);
  }
  if (G.redFlash > 0) {
    ctx.fillStyle = `rgba(255,20,60,${clamp(G.redFlash * 0.45, 0, 0.35)})`;
    ctx.fillRect(0, 0, GW, GH);
  }

  if (G.state === 'DEAD') drawDeathScreen(ctx);
  drawBanner(ctx);
  drawToasts(ctx);
  if (G.state === 'PLAY' && G.boss && !G.boss.dead) drawBossBar(ctx);

  if (G.state === 'PLAY' && InputHandler.hasMouse) drawCrosshair(ctx);

  if (G.fade.a > 0.001) {
    ctx.fillStyle = `rgba(4,2,10,${clamp(G.fade.a, 0, 1)})`;
    ctx.fillRect(0, 0, GW, GH);
  }

  if (G.descendFx) {
    ctx.globalCompositeOperation = 'lighter';
    for (const p of G.descendFx.parts) {
      const a = clamp(1 - p.life / p.ttl, 0, 1) * 0.85;
      ctx.globalAlpha = a;
      ctx.fillStyle = Math.random() < 0.5 ? '#ffd23d' : '#ff9a2e';
      ctx.fillRect(Math.round(p.x), Math.round(p.y), Math.ceil(p.s), Math.ceil(p.s));
      drawGlow(ctx, p.x, p.y, 3 + p.s * 2, '255,160,60', a * 0.35);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}

let lastT = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  let rawDt = (now - lastT) / 1000;
  lastT = now;
  if (!(rawDt > 0)) rawDt = 0.016;
  rawDt = Math.min(rawDt, 0.05);
  G.time += rawDt;

  if (document.body.dataset.state !== G.state) document.body.dataset.state = G.state;
  InputHandler.poll();
  if (InputHandler.just('mute')) { AudioSys.toggleMute(); UI.refreshMuteBtn(); }

  let dt = rawDt;
  if (G.hitstop > 0) { G.hitstop -= rawDt; dt = 0; }
  else if (G.slowmo > 0) { G.slowmo -= rawDt; dt *= 0.35; }

  update(dt, rawDt);
  render();
  InputHandler.postUpdate();
}

/* ================================================================
   25. BOOT
   ================================================================*/
function boot() {
  Save.load();
  PixelArtFactory.buildAll();
  Bindings.install();
  InputHandler.init();
  ParticleSystem.init();
  Background.build();
  AudioSys.applyVolumes();
  HUD.init();
  UI.init();
  fitCanvas();

  TITLE_TORCHES = [
    { x: 46,  y: 208, seed: rand(0, 10) },
    { x: 150, y: 208, seed: rand(0, 10) },
    { x: 330, y: 208, seed: rand(0, 10) },
    { x: 436, y: 208, seed: rand(0, 10) },
  ];
  G.torches = TITLE_TORCHES;
  G.player = new Player(65, 195);
  G.fade.a = 1;
  G.fadeTo(0, 1.8);
  G.state = 'TITLE';
  UI.show('title');

  requestAnimationFrame(loop);

  window.__BH = { G, start: startGame, startGame, startRun, loadHub, loadStage,
                  Level, HUD, Save, ARSENAL, UI, Bindings, InputHandler,
                  breakWallTile, smashWalls, generateStageMap, mulberry32,
                  platformBounds, clampToPlatform,
                  ZombieEnemy, ArcherEnemy, GouleEnemy, KnightEnemy, WispEnemy, GeoBoss };
}

boot();
