/**
 * Fireworks engine
 * ────────────────
 * - Struct-of-arrays particle pool on typed arrays: zero allocation per frame.
 * - Particles are counting-sorted into colour/alpha/width buckets and stroked
 *   as one path per bucket, so a frame costs a few dozen draw calls, not thousands.
 * - Trails come from a time-based "destination-out" fade, keeping the canvas
 *   transparent so the sky artwork shows through.
 * - The frame is mirrored at low resolution into a second canvas for the water.
 * - Quality adapts to the measured frame time; the loop sleeps when the tab is hidden.
 */
import { DISPLAY_STACK } from "../lib/util";

const TAU = Math.PI * 2;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

export const C = {
  GOLD: 0,
  CHAMP: 1,
  CORAL: 2,
  ROSE: 3,
  MAGENTA: 4,
  VIOLET: 5,
  AZURE: 6,
  CYAN: 7,
  MINT: 8,
  LIME: 9,
  AMBER: 10,
  WHITE: 11,
  EMBER: 12,
  SILVER: 13,
} as const;

const PALETTE: [number, number, number][] = [
  [255, 210, 122],
  [255, 241, 207],
  [255, 107, 94],
  [255, 77, 141],
  [232, 92, 255],
  [155, 123, 255],
  [92, 184, 255],
  [111, 243, 224],
  [125, 255, 168],
  [214, 255, 107],
  [255, 162, 58],
  [255, 255, 255],
  [255, 122, 47],
  [207, 224, 255],
];
const CSS_COL = PALETTE.map(([r, g, b]) => `rgb(${r},${g},${b})`);
const ALPHAS = [0.16, 0.34, 0.55, 0.78, 1];
const WIDTHS = [1.4, 2.4];
const NA = ALPHAS.length;
const NW = WIDTHS.length;
const NB = PALETTE.length * NA * NW;
const SKIP = 255;
const CELL = 96;

const F_TWINKLE = 1;
const F_TRAIL = 2;
const F_SPLIT = 4;
const F_TARGET = 8;
const F_CRACKLE = 16;

export type ShellType =
  | "peony"
  | "duo"
  | "ring"
  | "saturn"
  | "willow"
  | "crossette"
  | "palm"
  | "glitter"
  | "star"
  | "heart";

const TYPE_WEIGHTS: [ShellType, number][] = [
  ["peony", 20],
  ["duo", 18],
  ["ring", 9],
  ["saturn", 8],
  ["willow", 12],
  ["crossette", 8],
  ["palm", 8],
  ["glitter", 9],
  ["star", 4],
  ["heart", 4],
];
const TYPE_TOTAL = TYPE_WEIGHTS.reduce((s, t) => s + t[1], 0);

const COMBOS: [number, number][] = [
  [C.GOLD, C.CHAMP],
  [C.CORAL, C.GOLD],
  [C.ROSE, C.WHITE],
  [C.MAGENTA, C.CYAN],
  [C.VIOLET, C.ROSE],
  [C.AZURE, C.WHITE],
  [C.CYAN, C.MINT],
  [C.MINT, C.LIME],
  [C.AMBER, C.CORAL],
  [C.SILVER, C.AZURE],
  [C.CHAMP, C.VIOLET],
  [C.CORAL, C.AZURE],
];

export interface EngineEvents {
  onBurst?: (pan: number, power: number, crackle: boolean) => void;
  onLaunch?: (pan: number) => void;
  onUser?: () => void;
}

interface Rocket {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  x: number;
  y: number;
  px: number;
  py: number;
  t: number;
  dur: number;
  wob: number;
  amp: number;
  acc: number;
  type: ShellType | "text";
  c1: number;
  c2: number;
  size: number;
  pts?: Float32Array;
  tcx?: number;
  tby?: number;
}
interface Flash {
  x: number;
  y: number;
  r: number;
  life: number;
  ttl: number;
  col: number;
  a: number;
}
interface Fountain {
  x: number;
  t: number;
  acc: number;
  col: number;
}
interface Task {
  t: number;
  fn: () => void;
}
interface Layer {
  el: HTMLElement | SVGElement;
  depth: number;
  xOnly: boolean;
}

const starPoint = (t: number): [number, number] => {
  const seg = Math.floor(t * 10) % 10;
  const f = t * 10 - Math.floor(t * 10);
  const a0 = (seg / 10) * TAU - Math.PI / 2;
  const a1 = ((seg + 1) / 10) * TAU - Math.PI / 2;
  const r0 = seg % 2 === 0 ? 1 : 0.44;
  const r1 = seg % 2 === 0 ? 0.44 : 1;
  return [
    Math.cos(a0) * r0 + (Math.cos(a1) * r1 - Math.cos(a0) * r0) * f,
    Math.sin(a0) * r0 + (Math.sin(a1) * r1 - Math.sin(a0) * r0) * f,
  ];
};
const heartPoint = (t: number): [number, number] => {
  const a = t * TAU;
  const s = Math.sin(a);
  return [
    (16 * s * s * s) / 17,
    -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17,
  ];
};

export class Engine {
  auto = false;
  /** Short words that occasionally burst in the open sky on wide screens. */
  wishes: string[] = [];

  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private refl: HTMLCanvasElement | null;
  private rctx: CanvasRenderingContext2D | null = null;
  private ev: EngineEvents;

  private W = 1;
  private H = 1;
  private dpr = 1;
  private horizon = 1;
  private scale = 1;
  private density = 1;
  private quality = 1;

  // particle pool
  private max: number;
  private n = 0;
  private x: Float32Array;
  private y: Float32Array;
  private px: Float32Array;
  private py: Float32Array;
  private vx: Float32Array;
  private vy: Float32Array;
  private life: Float32Array;
  private ttl: Float32Array;
  private drag: Float32Array;
  private grav: Float32Array;
  private aux: Float32Array;
  private tx: Float32Array;
  private ty: Float32Array;
  private col: Uint8Array;
  private size: Uint8Array;
  private flags: Uint8Array;
  // draw batching
  private keys: Uint8Array;
  private order: Uint16Array;
  private counts = new Uint16Array(NB);
  private offs = new Uint16Array(NB);

  private rockets: Rocket[] = [];
  private flashes: Flash[] = [];
  private fountains: Fountain[] = [];
  private tasks: Task[] = [];
  private sprites: (HTMLCanvasElement | undefined)[] = [];
  private textCache = new Map<string, Float32Array>();

  private time = 0;
  private last = 0;
  private raf = 0;
  private running = false;
  private autoT = 0.6;
  private wishT = 5;
  private wishN = 0;
  private finaleT = 0;
  private finaleAcc = 0;
  private idle = 0;
  private clean = true;
  private ema = 1 / 60;
  private mTick = 0;
  // activity grid (device-pixel cells) used to wipe 8-bit fade residue from quiet areas
  private gk = 1;
  private gcols = 1;
  private grows = 1;
  private gLast = new Float32Array(1);
  private gDirty = new Uint8Array(1);
  private slow = 0;
  private fast = 0;

  // parallax
  private layers: Layer[] = [];
  private ptx = 0;
  private pty = 0;
  private pcx = 0;
  private pcy = 0;
  private lastUser = 0;
  private ro: ResizeObserver | null = null;

  constructor(canvas: HTMLCanvasElement, reflection: HTMLCanvasElement | null, events: EngineEvents = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: true, desynchronized: true })!;
    this.refl = reflection;
    this.rctx = reflection ? reflection.getContext("2d") : null;
    this.ev = events;

    const small = Math.min(window.innerWidth, window.innerHeight) < 620 || matchMedia("(pointer: coarse)").matches;
    const max = small ? 3200 : 6500;
    this.max = max;
    this.x = new Float32Array(max);
    this.y = new Float32Array(max);
    this.px = new Float32Array(max);
    this.py = new Float32Array(max);
    this.vx = new Float32Array(max);
    this.vy = new Float32Array(max);
    this.life = new Float32Array(max);
    this.ttl = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.grav = new Float32Array(max);
    this.aux = new Float32Array(max);
    this.tx = new Float32Array(max);
    this.ty = new Float32Array(max);
    this.col = new Uint8Array(max);
    this.size = new Uint8Array(max);
    this.flags = new Uint8Array(max);
    this.keys = new Uint8Array(max);
    this.order = new Uint16Array(max);

    this.resize();
    if (typeof ResizeObserver !== "undefined") {
      this.ro = new ResizeObserver(this.resize);
      this.ro.observe(canvas);
    }
    window.addEventListener("resize", this.resize);
    canvas.addEventListener("pointerdown", this.onDown);
    canvas.addEventListener("pointermove", this.onMove);
    window.addEventListener("pointermove", this.onPointer, { passive: true });
    document.addEventListener("visibilitychange", this.onVisibility);
  }

  /* ───────────── lifecycle ───────────── */

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  destroy() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.ro?.disconnect();
    window.removeEventListener("resize", this.resize);
    this.canvas.removeEventListener("pointerdown", this.onDown);
    this.canvas.removeEventListener("pointermove", this.onMove);
    window.removeEventListener("pointermove", this.onPointer);
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.tasks.length = 0;
  }

  /** Clears everything in the air and every scheduled cue. */
  reset() {
    this.n = 0;
    this.rockets.length = 0;
    this.flashes.length = 0;
    this.fountains.length = 0;
    this.tasks.length = 0;
    this.finaleT = 0;
    this.ctx.clearRect(0, 0, this.W, this.H);
    this.gDirty.fill(0);
    this.mirror();
    this.clean = true;
  }

  /** Run `fn` after `delay` seconds of engine time (pauses with the tab). */
  after(delay: number, fn: () => void) {
    this.tasks.push({ t: this.time + delay, fn });
  }

  setParallax(els: Iterable<Element>, enabled: boolean) {
    this.layers = [];
    if (!enabled) return;
    for (const el of els) {
      const h = el as HTMLElement;
      this.layers.push({
        el: h,
        depth: parseFloat(h.dataset.depth || "0"),
        xOnly: h.dataset.axis === "x",
      });
    }
  }

  /* ───────────── events ───────────── */

  private resize = () => {
    const W = this.canvas.clientWidth;
    const H = this.canvas.clientHeight;
    if (!W || !H) return;
    const smallScreen = W < 700;
    let dpr = Math.min(window.devicePixelRatio || 1, smallScreen ? 2 : 1.5);
    const cap = 2.6e6; // device pixels we are willing to fill every frame
    if (W * H * dpr * dpr > cap) dpr = Math.max(1, Math.sqrt(cap / (W * H)));
    const pw = Math.round(W * dpr);
    const ph = Math.round(H * dpr);
    if (pw === this.canvas.width && ph === this.canvas.height && W === this.W && this.horizon > 1) {
      if (!this.refl || this.horizon === H - this.refl.offsetHeight) return;
    }
    this.W = W;
    this.H = H;
    this.dpr = dpr;
    this.canvas.width = pw;
    this.canvas.height = ph;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.lineCap = "butt";
    this.gk = dpr / CELL;
    this.gcols = Math.ceil(pw / CELL);
    this.grows = Math.ceil(ph / CELL);
    this.gLast = new Float32Array(this.gcols * this.grows);
    this.gDirty = new Uint8Array(this.gcols * this.grows);
    this.scale = clamp(Math.min(W, H * 1.25) / 900, 0.5, 1.25);
    this.density = W < 700 ? 0.55 : 1;
    if (this.refl && this.rctx) {
      const wh = this.refl.offsetHeight || H * 0.1;
      this.horizon = H - wh;
      this.refl.width = Math.max(32, Math.round(W / 6));
      this.refl.height = Math.max(8, Math.round(wh / 4));
      this.rctx.setTransform(1, 0, 0, -1, 0, this.refl.height);
    } else {
      this.horizon = H * 0.86;
    }
    this.textCache.clear();
    this.clean = true;
  };

  private onVisibility = () => {
    if (!this.running) return;
    cancelAnimationFrame(this.raf);
    if (!document.hidden) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.frame);
    }
  };

  private onPointer = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    this.ptx = (e.clientX / this.W) * 2 - 1;
    this.pty = (e.clientY / this.H) * 2 - 1;
  };

  private onDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    this.lastUser = performance.now();
    this.user(e.clientX, e.clientY);
  };

  private onMove = (e: PointerEvent) => {
    if (e.pointerType === "mouse" && (e.buttons & 1) === 0) return;
    const now = performance.now();
    if (now - this.lastUser < 120) return;
    this.lastUser = now;
    this.user(e.clientX, e.clientY);
  };

  private user(cx: number, cy: number) {
    const r = this.canvas.getBoundingClientRect();
    const x = clamp(cx - r.left, 8, this.W - 8);
    const y = clamp(cy - r.top, 24, this.horizon - 70);
    const [c1, c2] = COMBOS[(Math.random() * COMBOS.length) | 0];
    this.launch(x, y, this.pickType(), c1, c2, rnd(0.85, 1.15));
    this.ev.onUser?.();
  }

  /* ───────────── public choreography ───────────── */

  /** Launch towards a point given in 0..1 viewport fractions. */
  launchAt(nx: number, ny: number, type: ShellType, c1: number, c2: number, size = 1) {
    this.launch(nx * this.W, Math.min(ny * this.H, this.horizon - 70), type, c1, c2, size);
  }

  launchRandom(big = false) {
    if (this.n > this.max * 0.78) return;
    const type = this.pickType();
    let [c1, c2] = COMBOS[(Math.random() * COMBOS.length) | 0];
    if (type === "willow" || type === "palm") {
      c1 = C.GOLD;
      c2 = type === "palm" ? C.AMBER : C.CHAMP;
    } else if (type === "heart") {
      c1 = Math.random() < 0.5 ? C.ROSE : C.CORAL;
      c2 = C.CHAMP;
    } else if (type === "glitter") {
      c1 = Math.random() < 0.5 ? C.WHITE : C.SILVER;
    }
    const top = this.H * 0.09;
    const bottom = Math.max(top + 30, Math.min(this.horizon - 120, this.H * 0.56));
    this.launch(
      this.W * rnd(0.06, 0.94),
      rnd(top, bottom),
      type,
      c1,
      c2,
      big ? rnd(1.1, 1.45) : rnd(0.8, 1.2),
    );
  }

  /** A fan of matching shells across the sky. */
  volley() {
    const n = this.W < 700 ? 2 : 3 + ((Math.random() * 2) | 0);
    const type = this.pickType();
    const [c1, c2] = COMBOS[(Math.random() * COMBOS.length) | 0];
    const flip = Math.random() < 0.5;
    for (let k = 0; k < n; k++) {
      const u = n === 1 ? 0.5 : k / (n - 1);
      const nx = 0.12 + 0.76 * (flip ? 1 - u : u);
      const ny = 0.14 + 0.16 * Math.abs(u - 0.5) * 2;
      this.after(k * 0.1, () => this.launchAt(nx, ny, type, c1, c2, 1.05));
    }
  }

  /** Several seconds of everything at once. */
  finale(onPeak?: () => void) {
    if (this.finaleT > 0) return;
    this.finaleT = 5.5;
    this.finaleAcc = 0;
    const n = this.W < 700 ? 2 : 4;
    for (let k = 0; k < n; k++) {
      this.fountains.push({ x: (this.W * (k + 1)) / (n + 1), t: 3, acc: 0, col: k % 2 ? C.CHAMP : C.GOLD });
    }
    this.after(1.1, () => this.volley());
    this.after(2.6, () => this.volley());
    this.after(4.1, () => this.volley());
    this.after(5.5, () => {
      this.launchAt(0.22, 0.26, "willow", C.GOLD, C.CHAMP, 1.5);
      this.launchAt(0.5, 0.15, "willow", C.GOLD, C.CHAMP, 1.6);
      this.launchAt(0.78, 0.26, "willow", C.GOLD, C.CHAMP, 1.5);
    });
    if (onPeak) this.after(5.7, onPeak);
  }

  /**
   * A shell whose sparks settle into the shape of `text`.
   * `cx`/`baseline` are the text's centre and baseline in CSS pixels.
   */
  textShell(text: string, cx: number, baseline: number, fontPx: number, rocket = true, col: number = C.GOLD, hold = 1.9, cap = 1400) {
    const pts = this.sample(text, fontPx, cap);
    if (!pts.length) return;
    const oy = baseline - fontPx * 0.36;
    if (!rocket) {
      this.textBurst(cx, oy, pts, cx, baseline, col, hold);
      return;
    }
    const y0 = this.horizon - 6;
    this.rockets.push({
      x0: cx,
      y0,
      x1: cx,
      y1: oy,
      x: cx,
      y: y0,
      px: cx,
      py: y0,
      t: 0,
      dur: 1.15,
      wob: 9,
      amp: 5,
      acc: 0,
      type: "text",
      c1: col,
      c2: C.CHAMP,
      size: hold,
      pts,
      tcx: cx,
      tby: baseline,
    });
    this.ev.onLaunch?.(0);
  }

  /** A small word shell in the free sky to the left or right of the greeting. */
  wish() {
    if (!this.wishes.length || this.W < 1100 || this.n > this.max * 0.7) return;
    const k = this.wishN++;
    const word = this.wishes[k % this.wishes.length];
    const tints = [C.CYAN, C.ROSE, C.MINT, C.VIOLET, C.CORAL, C.AZURE];
    const side = k % 2 === 0 ? rnd(0.12, 0.17) : rnd(0.83, 0.88);
    const font = clamp(this.W * 0.05, 56, 92);
    const top = this.H * 0.34;
    const bottom = Math.max(top + 10, Math.min(this.horizon - 150, this.H * 0.56));
    this.textShell(word, this.W * side, rnd(top, bottom), font, true, tints[k % tints.length], 1.6, 420);
  }

  /* ───────────── internals: spawning ───────────── */

  private pickType(): ShellType {
    let r = Math.random() * TYPE_TOTAL;
    for (const [t, w] of TYPE_WEIGHTS) {
      r -= w;
      if (r <= 0) return t;
    }
    return "peony";
  }

  private spawn(
    x: number,
    y: number,
    vx: number,
    vy: number,
    life: number,
    col: number,
    size: number,
    drag: number,
    grav: number,
    flags = 0,
    aux = 0,
    tx = 0,
    ty = 0,
  ): number {
    if (this.n >= this.max) return -1;
    const i = this.n++;
    this.x[i] = this.px[i] = x;
    this.y[i] = this.py[i] = y;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.life[i] = this.ttl[i] = life;
    this.col[i] = col;
    this.size[i] = size;
    this.drag[i] = drag;
    this.grav[i] = grav;
    this.flags[i] = flags;
    this.aux[i] = aux;
    this.tx[i] = tx;
    this.ty[i] = ty;
    return i;
  }

  private kill(i: number) {
    const l = --this.n;
    if (i === l) return;
    this.x[i] = this.x[l];
    this.y[i] = this.y[l];
    this.px[i] = this.px[l];
    this.py[i] = this.py[l];
    this.vx[i] = this.vx[l];
    this.vy[i] = this.vy[l];
    this.life[i] = this.life[l];
    this.ttl[i] = this.ttl[l];
    this.col[i] = this.col[l];
    this.size[i] = this.size[l];
    this.drag[i] = this.drag[l];
    this.grav[i] = this.grav[l];
    this.flags[i] = this.flags[l];
    this.aux[i] = this.aux[l];
    this.tx[i] = this.tx[l];
    this.ty[i] = this.ty[l];
  }

  private launch(x1: number, y1: number, type: ShellType, c1: number, c2: number, size: number, x0?: number) {
    if (this.rockets.length > 24) return;
    const y0 = this.horizon - 6;
    const sx = x0 ?? clamp(x1 + (Math.random() - 0.5) * this.W * 0.16, 8, this.W - 8);
    const dist = Math.max(60, y0 - y1);
    this.rockets.push({
      x0: sx,
      y0,
      x1,
      y1,
      x: sx,
      y: y0,
      px: sx,
      py: y0,
      t: 0,
      dur: 0.68 + (dist / this.H) * 0.78 + Math.random() * 0.12,
      wob: rnd(6, 12),
      amp: rnd(-9, 9),
      acc: 0,
      type,
      c1,
      c2,
      size,
    });
    this.ev.onLaunch?.((sx / this.W) * 2 - 1);
  }

  private flash(x: number, y: number, r: number, col: number, a: number, ttl = 0.5) {
    if (this.flashes.length > 28) return;
    this.flashes.push({ x, y, r, life: ttl, ttl, col, a });
  }

  private sphere(
    x: number,
    y: number,
    n: number,
    speed: number,
    col: number,
    flags: number,
    life: number,
    size = 0,
    drag = 1.9,
    grav = 55,
  ) {
    for (let k = 0; k < n; k++) {
      const z = Math.random() * 2 - 1;
      const rr = Math.sqrt(1 - z * z);
      const a = Math.random() * TAU;
      const sp = speed * (0.93 + Math.random() * 0.14);
      this.spawn(
        x,
        y,
        Math.cos(a) * rr * sp,
        Math.sin(a) * rr * sp,
        life * (0.75 + Math.random() * 0.5),
        col,
        size,
        drag,
        grav,
        flags,
      );
    }
  }

  private ring(x: number, y: number, n: number, speed: number, col: number, squash: number, rot: number, flags = 0) {
    const cr = Math.cos(rot);
    const sr = Math.sin(rot);
    const life = rnd(1.15, 1.4);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU;
      const ux = Math.cos(a);
      const uy = Math.sin(a) * squash;
      this.spawn(x, y, (ux * cr - uy * sr) * speed, (ux * sr + uy * cr) * speed, life, col, 0, 1.9, 50, flags);
    }
  }

  private shape(
    x: number,
    y: number,
    fn: (t: number) => [number, number],
    n: number,
    speed: number,
    col: number,
    rot: number,
  ) {
    const cr = Math.cos(rot);
    const sr = Math.sin(rot);
    for (let k = 0; k < n; k++) {
      const [ux, uy] = fn(k / n);
      this.spawn(x, y, (ux * cr - uy * sr) * speed, (ux * sr + uy * cr) * speed, 1.5, col, 0, 1.9, 42, 0);
    }
  }

  private burst(x: number, y: number, type: ShellType, c1: number, c2: number, size: number) {
    const q = this.quality * this.density;
    const S = this.scale * size;
    const N = (v: number) => Math.max(6, Math.round(v * q * 0.85));
    let crackle = false;
    switch (type) {
      case "peony":
        this.sphere(x, y, N(140), 330 * S, c1, 0, 1.35);
        this.sphere(x, y, N(24), 120 * S, C.WHITE, F_TWINKLE, 0.9);
        break;
      case "duo":
        this.sphere(x, y, N(110), 350 * S, c1, 0, 1.4);
        this.sphere(x, y, N(64), 195 * S, c2, 0, 1.25);
        break;
      case "ring":
        this.ring(x, y, N(84), 330 * S, c1, rnd(0.3, 0.95), rnd(-0.7, 0.7));
        this.sphere(x, y, N(40), 130 * S, c2, F_TWINKLE, 1.2);
        break;
      case "saturn":
        this.sphere(x, y, N(96), 225 * S, c1, 0, 1.3);
        this.ring(x, y, N(72), 410 * S, c2, 0.3, rnd(-0.5, 0.5));
        break;
      case "willow":
        this.sphere(x, y, N(118), 255 * S, C.GOLD, F_TWINKLE, 2.7, 0, 1.3, 96);
        this.sphere(x, y, N(20), 110 * S, C.CHAMP, 0, 1.0);
        break;
      case "crossette": {
        const n = N(26);
        const off = Math.random() * TAU;
        for (let k = 0; k < n; k++) {
          const a = off + (k / n) * TAU + rnd(-0.05, 0.05);
          const sp = 300 * S * rnd(0.92, 1.08);
          this.spawn(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 1.3, c1, 1, 1.7, 40, F_SPLIT, rnd(0.5, 0.62));
        }
        break;
      }
      case "palm": {
        const n = Math.max(7, Math.round(13 * Math.max(0.7, q)));
        for (let k = 0; k < n; k++) {
          const a = (k / n) * TAU + rnd(-0.18, 0.18);
          const sp = 340 * S * rnd(0.8, 1.05);
          this.spawn(x, y, Math.cos(a) * sp, Math.sin(a) * sp - 40 * S, rnd(1.7, 2.1), c1, 1, 1.25, 125, F_TRAIL);
        }
        this.sphere(x, y, N(30), 120 * S, c2, F_TWINKLE, 1.0);
        break;
      }
      case "glitter": {
        const n = N(130);
        for (let k = 0; k < n; k++) {
          const z = Math.random() * 2 - 1;
          const rr = Math.sqrt(1 - z * z);
          const a = Math.random() * TAU;
          const sp = 275 * S * rnd(0.6, 1.05);
          this.spawn(
            x,
            y,
            Math.cos(a) * rr * sp,
            Math.sin(a) * rr * sp,
            rnd(1.4, 2.3),
            c1,
            0,
            2.4,
            30,
            F_TWINKLE | (k % 3 === 0 ? F_CRACKLE : 0),
          );
        }
        crackle = true;
        break;
      }
      case "star":
        this.shape(x, y, starPoint, N(120), 330 * S, c1, rnd(-0.3, 0.3));
        this.sphere(x, y, N(36), 110 * S, c2, F_TWINKLE, 1.1);
        break;
      case "heart":
        this.shape(x, y, heartPoint, N(110), 310 * S, c1, rnd(-0.2, 0.2));
        this.sphere(x, y, N(30), 90 * S, c2, F_TWINKLE, 1.1);
        break;
    }
    this.flash(x, y, 135 * S, c1, 0.5);
    this.ev.onBurst?.((x / this.W) * 2 - 1, clamp(0.5 + size * 0.36, 0.3, 1), crackle);
  }

  private split(i: number) {
    const base = Math.atan2(this.vy[i], this.vx[i]) + Math.PI / 4;
    const sp = 175 * this.scale;
    for (let k = 0; k < 4; k++) {
      const a = base + (k * Math.PI) / 2;
      this.spawn(this.x[i], this.y[i], Math.cos(a) * sp, Math.sin(a) * sp, rnd(0.6, 0.9), this.col[i], 0, 2.2, 50, 0);
    }
  }

  private textBurst(x: number, y: number, pts: Float32Array, cx: number, by: number, col: number, holdBase: number) {
    const n = pts.length >> 1;
    const big = n > 700;
    for (let k = 0; k < n; k++) {
      const r = Math.random();
      const c = r < 0.66 ? col : r < 0.9 ? C.CHAMP : C.WHITE;
      const hold = holdBase + Math.random() * 0.55;
      this.spawn(
        x + rnd(-3, 3),
        y + rnd(-3, 3),
        0,
        0,
        hold + rnd(0.8, 1.9),
        c,
        Math.random() < 0.12 ? 1 : 0,
        1.4,
        78,
        F_TARGET,
        hold,
        cx + pts[k * 2],
        by + pts[k * 2 + 1],
      );
    }
    this.sphere(x, y, Math.round((big ? 60 : 24) * this.quality * this.density), (big ? 430 : 240) * this.scale, C.CHAMP, F_TWINKLE, 1.1);
    this.flash(x, y, (big ? 280 : 150) * this.scale, col, big ? 0.75 : 0.55, 0.7);
    this.ev.onBurst?.((x / this.W) * 2 - 1, big ? 1 : 0.7, true);
  }

  /** Rasterise text off-screen and return spark targets relative to (centre, baseline). */
  private sample(text: string, fontPx: number, cap = 1700): Float32Array {
    const key = `${text}|${Math.round(fontPx)}|${cap}`;
    const hit = this.textCache.get(key);
    if (hit) return hit;
    const c = document.createElement("canvas");
    const g = c.getContext("2d", { willReadFrequently: true });
    if (!g) return new Float32Array(0);
    const font = `700 ${fontPx}px ${DISPLAY_STACK}`;
    g.font = font;
    const m = g.measureText(text);
    const w = Math.ceil(m.width + fontPx * 0.24);
    const asc = Math.ceil((m.actualBoundingBoxAscent || fontPx * 0.8) + 4);
    const desc = Math.ceil((m.actualBoundingBoxDescent || fontPx * 0.1) + 4);
    const h = asc + desc;
    c.width = w;
    c.height = h;
    g.font = font;
    g.textAlign = "center";
    g.textBaseline = "alphabetic";
    g.fillStyle = "#fff";
    g.fillText(text, w / 2, asc);
    const data = g.getImageData(0, 0, w, h).data;
    const budget = Math.max(200, Math.min(cap, Math.floor(this.max * 0.3)) * Math.max(0.6, this.quality));
    let step = Math.max(2, Math.round(fontPx / 64));
    let out: number[] = [];
    for (let guard = 0; guard < 8; guard++) {
      out = [];
      for (let cy = 0; cy < h; cy += step) {
        for (let cx = 0; cx < w; cx += step) {
          let sx = 0;
          let sy = 0;
          let cnt = 0;
          const ye = Math.min(cy + step, h);
          const xe = Math.min(cx + step, w);
          for (let yy = cy; yy < ye; yy++) {
            for (let xx = cx; xx < xe; xx++) {
              if (data[(yy * w + xx) * 4 + 3] > 110) {
                sx += xx;
                sy += yy;
                cnt++;
              }
            }
          }
          if (cnt > 0) {
            const j = step * 0.7;
            out.push(sx / cnt - w / 2 + (Math.random() - 0.5) * j, sy / cnt - asc + (Math.random() - 0.5) * j);
          }
        }
      }
      if (out.length / 2 <= budget) break;
      step++;
    }
    const arr = new Float32Array(out);
    this.textCache.set(key, arr);
    return arr;
  }

  private sprite(col: number): HTMLCanvasElement {
    let s = this.sprites[col];
    if (s) return s;
    s = document.createElement("canvas");
    s.width = s.height = 96;
    const g = s.getContext("2d")!;
    const [r, gg, b] = PALETTE[col];
    const grd = g.createRadialGradient(48, 48, 0, 48, 48, 48);
    grd.addColorStop(0, "rgba(255,255,255,1)");
    grd.addColorStop(0.1, `rgba(${r},${gg},${b},0.8)`);
    grd.addColorStop(0.42, `rgba(${r},${gg},${b},0.17)`);
    grd.addColorStop(1, `rgba(${r},${gg},${b},0)`);
    g.fillStyle = grd;
    g.fillRect(0, 0, 96, 96);
    this.sprites[col] = s;
    return s;
  }

  /* ───────────── internals: frame ───────────── */

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (dt <= 0) return;
    if (dt > 0.05) dt = 0.05;

    // adaptive quality from a smoothed frame time
    this.ema += (dt - this.ema) * 0.06;
    if (this.ema > 1 / 50) {
      this.fast = 0;
      if (++this.slow > 30) {
        this.quality = Math.max(0.35, this.quality * 0.8);
        this.slow = 0;
      }
    } else {
      this.slow = 0;
      if (this.quality < 1 && this.ema < 1 / 56 && ++this.fast > 500) {
        this.quality = Math.min(1, this.quality * 1.12);
        this.fast = 0;
      }
    }

    this.step(dt);
    this.draw(dt);
    this.parallax();
  };

  private step(dt: number) {
    this.time += dt;
    const tasks = this.tasks;
    for (let i = tasks.length - 1; i >= 0; i--) {
      if (tasks[i].t <= this.time) {
        const fn = tasks[i].fn;
        tasks.splice(i, 1);
        fn();
      }
    }

    // show direction
    if (this.finaleT > 0) {
      this.finaleT -= dt;
      this.finaleAcc -= dt;
      if (this.finaleAcc <= 0) {
        this.finaleAcc = rnd(0.16, 0.28);
        this.launchRandom(true);
      }
    } else if (this.auto) {
      this.autoT -= dt;
      if (this.autoT <= 0) {
        if (Math.random() < 0.16) this.volley();
        else {
          this.launchRandom();
          if (Math.random() < 0.35) this.after(rnd(0.12, 0.3), () => this.launchRandom());
        }
        this.autoT = rnd(0.65, 1.6);
      }
      this.wishT -= dt;
      if (this.wishT <= 0) {
        this.wishT = rnd(7, 11);
        this.wish();
      }
    }

    // ground fountains
    const fs = this.fountains;
    for (let i = fs.length - 1; i >= 0; i--) {
      const f = fs[i];
      f.t -= dt;
      if (f.t <= 0) {
        fs[i] = fs[fs.length - 1];
        fs.pop();
        continue;
      }
      f.acc += dt * 110 * this.quality * this.density;
      while (f.acc >= 1) {
        f.acc--;
        this.spawn(
          f.x + rnd(-2, 2),
          this.horizon - 4,
          rnd(-46, 46) * this.scale,
          -rnd(300, 470) * this.scale,
          rnd(0.9, 1.4),
          Math.random() < 0.8 ? f.col : C.WHITE,
          0,
          0.4,
          420 * this.scale,
          F_TWINKLE,
        );
      }
    }

    // rockets
    const rs = this.rockets;
    for (let i = rs.length - 1; i >= 0; i--) {
      const r = rs[i];
      r.t += dt;
      const k = Math.min(1, r.t / r.dur);
      const e = 1 - (1 - k) * (1 - k);
      r.px = r.x;
      r.py = r.y;
      r.x = r.x0 + (r.x1 - r.x0) * k + Math.sin(k * r.wob) * r.amp * (1 - k);
      r.y = r.y0 + (r.y1 - r.y0) * e;
      r.acc += dt * 60;
      while (r.acc >= 1) {
        r.acc--;
        this.spawn(
          r.x + rnd(-1, 1),
          r.y + rnd(-1, 1),
          rnd(-14, 14),
          rnd(20, 70),
          rnd(0.25, 0.55),
          Math.random() < 0.5 ? C.GOLD : C.EMBER,
          0,
          1.5,
          60,
          0,
        );
      }
      if (k >= 1) {
        rs[i] = rs[rs.length - 1];
        rs.pop();
        if (r.type === "text") this.textBurst(r.x1, r.y1, r.pts!, r.tcx!, r.tby!, r.c1, r.size);
        else this.burst(r.x1, r.y1, r.type, r.c1, r.c2, r.size);
      }
    }

    // particles
    const { x, y, px, py, vx, vy, life, drag, grav, aux, tx, ty, flags } = this;
    const floor = this.horizon + 24;
    const pull = 1 - Math.exp(-dt * 7);
    let i = 0;
    while (i < this.n) {
      const l = life[i] - dt;
      if (l <= 0 || y[i] > floor) {
        if (flags[i] & F_CRACKLE && l <= 0) {
          for (let k = 0; k < 4; k++) {
            const a = Math.random() * TAU;
            const sp = rnd(40, 110);
            this.spawn(x[i], y[i], Math.cos(a) * sp, Math.sin(a) * sp, rnd(0.15, 0.32), C.WHITE, 0, 3, 40, 0);
          }
        }
        this.kill(i);
        continue;
      }
      life[i] = l;
      const f = flags[i];
      px[i] = x[i];
      py[i] = y[i];
      if (f & F_TARGET) {
        aux[i] -= dt;
        if (aux[i] > 0) {
          x[i] += (tx[i] - x[i]) * pull;
          y[i] += (ty[i] - y[i]) * pull;
          i++;
          continue;
        }
        flags[i] = (f & ~F_TARGET) | F_TWINKLE;
        vx[i] = rnd(-24, 24);
        vy[i] = rnd(-34, 8);
      } else if (f & F_SPLIT) {
        aux[i] -= dt;
        if (aux[i] <= 0) {
          this.split(i);
          this.kill(i);
          continue;
        }
      }
      if (f & F_TRAIL && Math.random() < dt * 45) {
        this.spawn(x[i], y[i], vx[i] * 0.08 + rnd(-8, 8), vy[i] * 0.08 + rnd(-8, 8), rnd(0.35, 0.7), C.GOLD, 0, 1.2, 70, F_TWINKLE);
      }
      const d = 1 - drag[i] * dt;
      vx[i] *= d;
      vy[i] = vy[i] * d + grav[i] * dt;
      x[i] += vx[i] * dt;
      y[i] += vy[i] * dt;
      i++;
    }
  }

  private mirror() {
    const r = this.rctx;
    const rc = this.refl;
    if (!r || !rc) return;
    r.clearRect(0, 0, rc.width, rc.height);
    const sh = Math.round(this.horizon * this.dpr);
    if (sh > 0) r.drawImage(this.canvas, 0, 0, this.canvas.width, sh, 0, 0, rc.width, rc.height);
  }

  private draw(dt: number) {
    const ctx = this.ctx;
    const n = this.n;
    const busy = n > 0 || this.rockets.length > 0 || this.flashes.length > 0;
    if (busy) {
      this.idle = 0;
      this.clean = false;
    } else {
      if (this.clean) return; // nothing in the air: skip all drawing
      this.idle += dt;
      if (this.idle > 0.9) {
        ctx.globalCompositeOperation = "source-over";
        ctx.clearRect(0, 0, this.W, this.H);
        this.gDirty.fill(0);
        this.mirror();
        this.clean = true;
        return;
      }
    }

    // fade previous frame towards transparent (time-based, so trails match at any refresh rate)
    ctx.globalCompositeOperation = "destination-out";
    ctx.globalAlpha = 1 - Math.pow(0.81, dt * 60);
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, this.W, Math.min(this.H, this.horizon + 30));
    ctx.globalCompositeOperation = "lighter";

    // counting sort into style buckets
    const { keys, order, counts, offs, life, ttl, col, size, flags, x, y, px, py } = this;
    counts.fill(0);
    const { gk, gcols, grows, gLast, gDirty } = this;
    const tnow = this.time;
    for (let i = 0; i < n; i++) {
      const a = life[i] / ttl[i];
      const f = flags[i];
      let gx = ((x[i] - 2) * gk) | 0;
      let gy = ((y[i] - 2) * gk) | 0;
      if (gx >= 0 && gy >= 0 && gx < gcols && gy < grows) {
        gLast[gy * gcols + gx] = tnow;
        gDirty[gy * gcols + gx] = 1;
      }
      gx = ((x[i] + 2) * gk) | 0;
      gy = ((y[i] + 2) * gk) | 0;
      if (gx >= 0 && gy >= 0 && gx < gcols && gy < grows) {
        gLast[gy * gcols + gx] = tnow;
        gDirty[gy * gcols + gx] = 1;
      }
      if (
        (f & F_TWINKLE && a < 0.66 && Math.random() < 0.45) ||
        (f & F_TARGET && Math.random() < 0.22)
      ) {
        keys[i] = SKIP;
        continue;
      }
      let lvl = (a * 2.4 * NA) | 0;
      if (lvl >= NA) lvl = NA - 1;
      const k = (col[i] * NA + lvl) * NW + size[i];
      keys[i] = k;
      counts[k]++;
    }
    let acc = 0;
    for (let b = 0; b < NB; b++) {
      offs[b] = acc;
      acc += counts[b];
    }
    for (let i = 0; i < n; i++) {
      const k = keys[i];
      if (k !== SKIP) order[offs[k]++] = i;
    }
    let start = 0;
    for (let b = 0; b < NB; b++) {
      const cnt = counts[b];
      if (!cnt) continue;
      const end = start + cnt;
      const w = b % NW;
      const lvl = ((b / NW) | 0) % NA;
      const c = (b / (NW * NA)) | 0;
      ctx.strokeStyle = CSS_COL[c];
      ctx.globalAlpha = ALPHAS[lvl];
      ctx.lineWidth = WIDTHS[w];
      ctx.beginPath();
      for (let j = start; j < end; j++) {
        const i = order[j];
        let ax = px[i];
        let ay = py[i];
        let bx = x[i];
        const by = y[i];
        const dx = bx - ax;
        const dy = by - ay;
        if (dx * dx + dy * dy < 0.8) {
          ax = bx - 0.65;
          ay = by;
          bx += 0.65;
        }
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
      }
      ctx.stroke();
      start = end;
    }

    // burst flashes
    const fl = this.flashes;
    for (let i = fl.length - 1; i >= 0; i--) {
      const f = fl[i];
      f.life -= dt;
      if (f.life <= 0) {
        fl[i] = fl[fl.length - 1];
        fl.pop();
        continue;
      }
      const k = f.life / f.ttl;
      const r = f.r * (1.35 - 0.35 * k);
      this.markBox(f.x - r, f.y - r, f.x + r, f.y + r);
      ctx.globalAlpha = k * k * f.a;
      ctx.drawImage(this.sprite(f.col), f.x - r, f.y - r, r * 2, r * 2);
    }

    // rocket heads
    const rs = this.rockets;
    if (rs.length) {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < rs.length; i++) {
        ctx.moveTo(rs[i].px, rs[i].py);
        ctx.lineTo(rs[i].x, rs[i].y);
      }
      ctx.stroke();
      ctx.globalAlpha = 0.9;
      const sp = this.sprite(C.CHAMP);
      for (let i = 0; i < rs.length; i++) {
        ctx.drawImage(sp, rs[i].x - 10, rs[i].y - 10, 20, 20);
        this.markBox(rs[i].x - 12, rs[i].y - 12, rs[i].x + 12, rs[i].y + 12);
      }
    }

    this.sweep();
    if ((this.mTick++ & 1) === 0) this.mirror();
  }

  private markBox(x0: number, y0: number, x1: number, y1: number) {
    const { gk, gcols, grows } = this;
    const c0 = Math.max(0, (x0 * gk) | 0);
    const c1 = Math.min(gcols - 1, (x1 * gk) | 0);
    const r0 = Math.max(0, (y0 * gk) | 0);
    const r1 = Math.min(grows - 1, (y1 * gk) | 0);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        this.gLast[r * gcols + c] = this.time;
        this.gDirty[r * gcols + c] = 1;
      }
    }
  }

  /**
   * The multiplicative trail fade can never take an 8-bit channel from 1 or 2 down to 0,
   * which would leave a faint permanent haze. Cells nothing has touched for a while hold
   * only that residue, so they are cleared outright (on device-pixel boundaries).
   */
  private sweep() {
    const { gDirty, gLast, gcols, ctx } = this;
    const limit = this.time - 1.3;
    let open = false;
    for (let c = 0; c < gDirty.length; c++) {
      if (gDirty[c] && gLast[c] < limit) {
        if (!open) {
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          open = true;
        }
        ctx.clearRect((c % gcols) * CELL, ((c / gcols) | 0) * CELL, CELL, CELL);
        gDirty[c] = 0;
      }
    }
    if (open) ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  private parallax() {
    if (!this.layers.length) return;
    const dx = this.ptx - this.pcx;
    const dy = this.pty - this.pcy;
    if (Math.abs(dx) < 0.0008 && Math.abs(dy) < 0.0008) return;
    this.pcx += dx * 0.06;
    this.pcy += dy * 0.06;
    for (const p of this.layers) {
      const tx = (-this.pcx * p.depth).toFixed(2);
      const ty = p.xOnly ? "0" : (-this.pcy * p.depth * 0.5).toFixed(2);
      p.el.style.transform = `translate3d(${tx}px,${ty}px,0)`;
    }
  }
}
