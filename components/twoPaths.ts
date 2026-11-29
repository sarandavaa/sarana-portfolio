/**
 * The Two Paths mark, drawn to its spec ("Two Paths — Logo Intention & Spec"):
 * a Fermat double spiral, 3 half-turns per arm, in a 200 × 200 box centred on
 * (100, 100) with an outer radius of 84. One continuous stroke runs from the
 * red tip (p = 0), in through heart green at the centre (p = 0.5), and out to
 * the white tip (p = 1). The stroke swells through the S and tapers at both
 * tips; colour blends between the chakra stops in OKLab.
 *
 * Geometry, widths and colours come from the spec's reference renderer. The
 * look is painterly rather than solid: the stroke is laid down as a bundle of
 * fine bristles with dry-brush gaps, blended additively so overlapping colour
 * glows like light, with glints twinkling along the stroke. Pair it with
 * `bloom()` for a soft glow around the whole mark.
 * `pointAt(p)` lets other things travel along the stroke.
 */

const STOPS = ["#F0383A", "#FF7A1A", "#FFC93C", "#2BC48A", "#1FA9E8", "#5B4BF0", "#A66BFF", "#FFFFFF"];
const LILAC = "#D8C8FF";

/** Outer radius of the mark inside its 200-unit box. */
export const MARK_RADIUS = 84;

type Vec = [number, number];
type Lab = [number, number, number];

const toLin = (c: number) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGam = (c: number) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function toLab(hex: string): Lab {
  const [r, g, b] = [1, 3, 5].map((i) => toLin(parseInt(hex.slice(i, i + 2), 16)));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function fromLab([L, A, B]: Lab): string {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.70769494 * s,
  ];
  return `rgb(${rgb.map((c) => Math.round(Math.min(255, Math.max(0, toGam(Math.max(0, c)))))).join(",")})`;
}

function colourAt(p: number, stops: string[]): string {
  // Heart green lands at p = 0.5: 3 spans before it, 4 after.
  let t = p < 0.5 ? (p / 0.5) * (3 / 7) : 3 / 7 + ((p - 0.5) / 0.5) * (4 / 7);
  t = Math.min(1, Math.max(0, t));
  const n = stops.length - 1;
  const i = Math.min(Math.floor(t * n), n - 1);
  let u = t * n - i;
  u = 0.5 * u + 0.5 * u * u * (3 - 2 * u);
  const a = toLab(stops[i]);
  const b = toLab(stops[i + 1]);
  return fromLab(a.map((v, k) => v + (b[k] - v) * u) as Lab);
}

function centerline(N: number): Vec[] {
  const arm: Vec[] = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const th = 3 * Math.PI * u * u;
    const r = MARK_RADIUS * u;
    arm.push([r * Math.cos(th), r * Math.sin(th)]);
  }
  const other = arm.map(([x, y]) => [-x, -y] as Vec).reverse(); // red arm, tip → centre
  return other.concat(arm.slice(1)).map(([x, y]) => [100 + x, 100 + y] as Vec);
}

function widthAt(p: number, breath: number): number {
  const e = Math.min(p, 1 - p) / 0.1;
  const taper = e >= 1 ? 1 : Math.sin((Math.PI / 2) * e) ** 0.8;
  const peak = 8.5 * (1 + 0.25 * breath);
  return Math.max(0.35, (2.6 + peak * Math.exp(-(((p - 0.5) / 0.2) ** 2))) * taper);
}

export type TwoPathsMark = {
  pts: Vec[];
  colours: string[];
  /** The same colours as [r, g, b], for building translucent variants. */
  rgb: [number, number, number][];
  sparkles: Sparkle[];
  /** Point on the stroke's centreline at p (0 = red tip, 0.5 = heart, 1 = white tip), box units. */
  pointAt: (p: number) => Vec;
};

export function createMark({ light = false, samples = 200 } = {}): TwoPathsMark {
  const stops = light ? [...STOPS.slice(0, 7), LILAC] : STOPS;
  const pts = centerline(samples);
  const n = pts.length - 1;
  const colours = Array.from({ length: n }, (_, s) => colourAt((s + 0.5) / n, stops));
  const pointAt = (p: number): Vec => {
    const x = Math.min(1, Math.max(0, p)) * n;
    const i = Math.min(n - 1, Math.floor(x));
    const f = x - i;
    const [ax, ay] = pts[i];
    const [bx, by] = pts[i + 1];
    return [ax + (bx - ax) * f, ay + (by - ay) * f];
  };
  const rgb = colours.map((c) => c.slice(4, -1).split(",").map(Number) as [number, number, number]);
  // Seeded, so the glints sit in the same places on every visit.
  let seed = 11;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const sparkles = Array.from({ length: 40 }, () => ({
    p: 0.04 + rand() * 0.92,
    offset: (rand() * 2 - 1) * 0.9,
    phase: rand() * Math.PI * 2,
    speed: 0.7 + rand() * 1.6,
    size: 0.6 + rand() * 1.1,
  }));
  return { pts, colours, rgb, sparkles, pointAt };
}

type Sparkle = { p: number; offset: number; phase: number; speed: number; size: number };

export type DrawOptions = {
  /** Centre of the mark on the canvas, in CSS pixels. */
  cx: number;
  cy: number;
  /** Outer radius of the mark, in CSS pixels. */
  radius: number;
  /** Milliseconds, for the shimmer and twinkle. */
  time: number;
  /** 0..1 extra swell at the S (the spec's breathing animation). */
  breath?: number;
  /** Opacity of the whole mark when nothing is happening (a faint ghost). */
  rest?: number;
  /**
   * 0..1 how much of the stroke exists at all (1 = the whole mark), drawn in
   * from both tips toward the heart. For winding the mark into place.
   */
  reveal?: number;
  /** Radians to turn the mark about its centre (0 = upright, its true form). */
  rotation?: number;
  /**
   * 0..1 how "awake" the mark is. At 0 only the ghost shows; as it rises the
   * stroke draws itself out from the heart toward both tips at full brightness.
   */
  wake?: number;
  /** Comet-like lights riding the stroke (e.g. with moving cards). */
  glows?: { at: number; strength: number }[];
  /** No shimmer or twinkle (reduced motion). */
  still?: boolean;
};

const BRISTLES = 14;
const CHUNK = 3;

// Per-bristle character, seeded so the brush looks the same on every visit:
// where it runs dry, how much paint it carries, and a few lighter strands.
const BRUSH = (() => {
  let seed = 29;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  return Array.from({ length: BRISTLES }, () => ({
    f1: 30 + rand() * 50,
    f2: 9 + rand() * 20,
    f3: 90 + rand() * 80,
    phase: rand() * Math.PI * 2,
    load: 0.55 + rand() * 0.45,
    sheen: rand() < 0.25 ? 0.35 + rand() * 0.3 : 0,
  }));
})();

const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

export function drawMark(ctx: CanvasRenderingContext2D, mark: TwoPathsMark, opts: DrawOptions) {
  const {
    cx,
    cy,
    radius,
    time,
    breath = 0,
    rest = 0.12,
    wake = 0,
    reveal = 1,
    rotation = 0,
    glows = [],
    still = false,
  } = opts;
  const { pts, rgb, sparkles } = mark;
  const n = pts.length - 1;
  const k = radius / MARK_RADIUS;
  const tt = still ? 0 : time / 1000;

  // Centreline normals and half-widths.
  const N: Vec[] = [];
  const W: number[] = [];
  pts.forEach((_, i) => {
    const [ax, ay] = pts[Math.max(i - 1, 0)];
    const [bx, by] = pts[Math.min(i + 1, n)];
    const d = Math.hypot(bx - ax, by - ay) || 1;
    N.push([-(by - ay) / d, (bx - ax) / d]);
    W.push(widthAt(i / n, breath) / 2);
  });

  // How visible each point is: the ghost everywhere, plus the awake stroke,
  // revealed outward from the heart (|p - 0.5| < reach) with a soft front.
  const reach = 0.5 * smooth(wake * 1.35) + 0.02;
  const alphaAt = (p: number) => {
    const front = smooth((reach - Math.abs(p - 0.5)) / 0.06);
    const exists = reveal >= 1 ? 1 : smooth((Math.abs(p - 0.5) - 0.5 * (1 - reveal) + 0.02) / 0.04);
    return exists * (rest + (1 - rest) * wake * front);
  };

  ctx.save();
  ctx.translate(cx, cy);
  if (rotation) ctx.rotate(rotation);
  ctx.scale(k, k);
  ctx.translate(-100, -100);
  // Square ends, so neighbouring segments meet without overlapping (overlaps
  // would add up as bright beads under the additive blend).
  ctx.lineCap = "butt";
  ctx.lineJoin = "round";
  ctx.globalCompositeOperation = "lighter";

  // Bristles: fine parallel strands across the stroke's width. Each strand
  // runs dry in places (gaps along its length) and drifts very slightly over
  // time, so the paint looks freshly laid and alive.
  for (let j = 0; j < BRISTLES; j++) {
    const br = BRUSH[j];
    const lane = j / (BRISTLES - 1) - 0.5; // -0.5 .. 0.5 across the width
    const edge = 1 - Math.abs(lane) * 1.4; // outer bristles carry less paint
    for (let s = 0; s < n; s += CHUNK) {
      const e = Math.min(n, s + CHUNK);
      const p = (s + e) / 2 / n;
      // Dry-brush: paint comes and goes along each bristle, more so at the edges.
      const dry =
        0.5 +
        0.3 * Math.sin(p * br.f1 + br.phase) +
        0.2 * Math.sin(p * br.f2 - br.phase * 2 + tt * 0.3) +
        0.12 * Math.sin(p * br.f3 + br.phase * 3);
      const paint = smooth((dry - 0.38 + Math.abs(lane) * 0.5) / 0.35);
      const a = alphaAt(p) * paint * br.load * (0.35 + 0.65 * Math.max(0, edge));
      if (a < 0.01) continue;
      let [r, g, b] = rgb[Math.min(n - 1, Math.round((s + e) / 2))];
      if (br.sheen) {
        r += (255 - r) * br.sheen;
        g += (255 - g) * br.sheen;
        b += (255 - b) * br.sheen;
      }
      ctx.strokeStyle = `rgba(${r | 0},${g | 0},${b | 0},${(a * 0.85).toFixed(3)})`;
      ctx.lineWidth = Math.max(0.25, ((W[s] * 2) / BRISTLES) * 1.45);
      ctx.beginPath();
      for (let i = s; i <= e; i++) {
        const wobble = Math.sin((i / n) * 40 + br.phase + tt * 0.6) * 0.05;
        const o = (lane * 0.95 + wobble) * W[i] * 2;
        const x = pts[i][0] + N[i][0] * o;
        const y = pts[i][1] + N[i][1] * o;
        if (i === s) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  // Glints twinkling along the stroke: brief, sharp flashes of light.
  if (!still) {
    for (const sp of sparkles) {
      const a = alphaAt(sp.p);
      const flash = Math.max(0, Math.sin(tt * sp.speed + sp.phase)) ** 10;
      const v = flash * (0.15 + 0.4 * wake) * Math.min(1, a * 3);
      if (v < 0.02) continue;
      const i = Math.min(n, Math.round(sp.p * n));
      const x = pts[i][0] + N[i][0] * sp.offset * W[i];
      const y = pts[i][1] + N[i][1] * sp.offset * W[i];
      const [r, g, b] = rgb[Math.min(n - 1, i)];
      const size = sp.size * 0.75 * (1 + 0.25 * wake);
      const dot = ctx.createRadialGradient(x, y, 0, x, y, size * 1.6);
      dot.addColorStop(0, `rgba(255,255,255,${v.toFixed(3)})`);
      dot.addColorStop(0.35, `rgba(${r},${g},${b},${(v * 0.6).toFixed(3)})`);
      dot.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = dot;
      ctx.fillRect(x - size * 1.6, y - size * 1.6, size * 3.2, size * 3.2);
      // Four-point star rays.
      ctx.strokeStyle = `rgba(255,255,255,${(v * 0.45).toFixed(3)})`;
      ctx.lineWidth = 0.15;
      ctx.beginPath();
      ctx.moveTo(x - size * 1.6, y);
      ctx.lineTo(x + size * 1.6, y);
      ctx.moveTo(x, y - size * 1.6);
      ctx.lineTo(x, y + size * 1.6);
      ctx.stroke();
    }
  }

  // Comet lights riding the stroke.
  for (const g of glows) {
    if (g.strength < 0.01) continue;
    const [x, y] = mark.pointAt(g.at);
    const r = 14;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, `rgba(255,255,255,${(0.55 * g.strength).toFixed(3)})`);
    glow.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  ctx.restore();
}

/**
 * Soft glow around everything already drawn on `canvas`: shrink a copy twice
 * (which blurs it), then add both copies back enlarged. Smooth, cheap, and
 * free of the seams a per-segment halo would show.
 */
export function bloom(canvas: HTMLCanvasElement, strength = 1) {
  const ctx = canvas.getContext("2d");
  if (!ctx || strength <= 0.01) return;
  const make = () => document.createElement("canvas");
  const a = (bloom as unknown as { a?: HTMLCanvasElement }).a ?? make();
  const b = (bloom as unknown as { b?: HTMLCanvasElement }).b ?? make();
  Object.assign(bloom, { a, b });
  a.width = Math.max(1, Math.round(canvas.width / 4));
  a.height = Math.max(1, Math.round(canvas.height / 4));
  b.width = Math.max(1, Math.round(canvas.width / 12));
  b.height = Math.max(1, Math.round(canvas.height / 12));
  const actx = a.getContext("2d");
  const bctx = b.getContext("2d");
  if (!actx || !bctx) return;
  actx.drawImage(canvas, 0, 0, a.width, a.height);
  bctx.drawImage(a, 0, 0, b.width, b.height);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "lighter";
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.globalAlpha = 0.45 * strength;
  ctx.drawImage(a, 0, 0, canvas.width, canvas.height);
  ctx.globalAlpha = 0.6 * strength;
  ctx.drawImage(b, 0, 0, canvas.width, canvas.height);
  ctx.restore();
}
