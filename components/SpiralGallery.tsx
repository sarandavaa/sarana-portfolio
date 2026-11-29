"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import "./SpiralGallery.css";

/**
 * Selected Work as a "spiral orbit": project cards ride the Two Paths logo's
 * spiral. Scrolling the pinned section turns the spiral, so the next project
 * swings out of the spiral's core to the front while the current one sweeps
 * past and fades.
 *
 * The spiral is logarithmic, so moving one step along it is the same as
 * rotating plus scaling. Every card's position and size come from one number,
 * `s` (its distance from the front slot in project steps), and the motion
 * reads as a continuous zoom through the spiral rather than a slideshow.
 */

export type GalleryCover =
  | { kind: "image"; src: string; width: number; height: number; alt: string }
  | { kind: "network" };

export type GalleryProject = {
  title: string;
  type: string;
  company: string;
  description: string;
  href: string;
  accent: string;
  cover: GalleryCover;
};

// Logo palette. Arm A (the arm cards ride) runs heart → root, arm B runs
// heart → white light, both from the centre outward, like the logo itself.
const ARM_A = ["#2BC48A", "#FFC93C", "#FF7A1A", "#F0383A"];
const ARM_B = ["#2BC48A", "#1FA9E8", "#5B4BF0", "#A66BFF", "#FFFFFF"];

/** Scroll distance (in viewport heights) spent on each project. */
const STEP_VH = 95;
/** Extra dwell before the first and after the last project, in steps. */
const EDGE = 0.35;
/** Each step inward along the spiral scales by this factor. */
const Q = 0.4;
/** Angle turned per step. */
const D_PHI = Math.PI * 0.95;

type RGB = [number, number, number];

function hex(h: string): RGB {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const ARM_A_RGB = ARM_A.map(hex);
const ARM_B_RGB = ARM_B.map(hex);

function ramp(stops: RGB[], t: number): RGB {
  const x = Math.min(1, Math.max(0, t)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  const f = x - i;
  const a = stops[i];
  const b = stops[i + 1];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

/** Holds still around each whole project, then eases to the next. */
function plateau(u: number) {
  const i = Math.floor(u);
  const f = u - i;
  const x = Math.min(1, Math.max(0, (f - 0.22) / 0.56));
  return i + x * x * (3 - 2 * x);
}

type Geometry = {
  /** Spiral strokes fade out before this x so they never cross the text. */
  textEdge: number;
  cx: number;
  cy: number;
  R: number;
  cardW: number;
  cardH: number;
  front: number;
  mobile: boolean;
};

function geometry(w: number, h: number): Geometry {
  const mobile = w < 900;
  if (mobile) {
    const cardW = Math.min(w * 0.86, 460);
    return {
      textEdge: -Infinity,
      cx: w * 0.5,
      cy: h * 0.36,
      R: cardW * 0.05,
      cardW,
      cardH: cardW * 0.625,
      front: Math.PI * 0.5,
      mobile,
    };
  }
  const container = Math.min(w, 1280);
  const left = (w - container) / 2;
  // The front card rests dead centre on the spiral, centred in the space
  // to the right of the text column, so the arms wrap evenly around it.
  const textEdge = left + 40 + 420;
  // Leave room for the next arrow (44px gap + 56px button) right of the card.
  const right = left + container - 40 - 116;
  const cardW = Math.min(680, (right - textEdge - 60) * 0.95, h * 1.05);
  return {
    textEdge,
    cx: (textEdge + 60 + right) / 2,
    cy: h * 0.5,
    R: cardW * 0.05,
    cardW,
    cardH: cardW * 0.625,
    front: Math.PI * 0.1,
    mobile,
  };
}

function place(g: Geometry, s: number) {
  const phi = g.front - s * D_PHI;
  const k = Math.pow(Q, s);
  const r = g.R * k;
  return { x: g.cx + r * Math.cos(phi), y: g.cy + r * Math.sin(phi), k, r, phi };
}

export default function SpiralGallery({ projects }: { projects: GalleryProject[] }) {
  const n = projects.length;
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cardRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const hintRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const [active, setActive] = useState(0);
  const activeRef = useRef(0);

  const stepPx = useCallback(() => (window.innerHeight * STEP_VH) / 100, []);

  // Where an in-flight arrow/pill scroll is heading, so pressing "next" twice
  // quickly moves two projects instead of re-targeting the same one.
  const pendingRef = useRef<{ index: number; at: number } | null>(null);

  const goTo = useCallback(
    (index: number) => {
      const el = sectionRef.current;
      if (!el) return;
      const i = Math.min(n - 1, Math.max(0, index));
      pendingRef.current = { index: i, at: performance.now() };
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const top = el.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({ top: top + (i + EDGE) * stepPx(), behavior: reduce ? "auto" : "smooth" });
    },
    [n, stepPx]
  );

  const base = () => {
    const pending = pendingRef.current;
    return pending && performance.now() - pending.at < 1500 ? pending.index : activeRef.current;
  };

  useEffect(() => {
    const section = sectionRef.current;
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!section || !stage || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduceMq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduce = reduceMq.matches;

    let g = geometry(stage.clientWidth, stage.clientHeight);
    let dpr = 1;
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      g = geometry(w, h);
      const btn = nextRef.current;
      if (btn) {
        const size = g.mobile ? 48 : 56;
        // Measured from where the front card actually rests (slightly off the
        // spiral's centre), not from the centre itself.
        const front = place(g, 0);
        const cardRight = front.x + g.cardW / 2;
        // Desktop: a clear gap to the right of the card. Mobile: straddling its edge.
        const x = g.mobile ? cardRight - size * 0.6 : cardRight + 44;
        btn.style.transform = `translate3d(${x}px, ${front.y - size / 2}px, 0)`;
      }
      for (const card of cardRefs.current) {
        if (!card) continue;
        card.style.width = `${g.cardW}px`;
        card.style.height = `${g.cardH}px`;
      }
      dirty = true;
    };

    const target = () => {
      const rect = section.getBoundingClientRect();
      const u = -rect.top / stepPx() - EDGE;
      const clamped = Math.min(n - 1, Math.max(0, u));
      return reduce ? Math.round(clamped) : plateau(clamped);
    };

    let p = target();
    let dirty = true;
    let visible = false;
    let raf = 0;
    let last = performance.now();

    // Motes drifting inward along both arms, in step units.
    const motes = Array.from({ length: 70 }, (_, i) => ({
      s: -2 + ((i * 0.6180339887) % 1) * (n + 5),
      arm: i % 2,
      speed: 0.05 + ((i * 0.37) % 1) * 0.08,
      size: 0.6 + ((i * 0.71) % 1) * 1.2,
    }));

    const draw = (time: number) => {
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Colour by on-screen radius (outer = root/white, centre = heart), so
      // turning the spiral reads as travelling through the colour bands.
      const rMax = Math.hypot(w, h) * 0.6;
      const rMin = 2;
      const colorAt = (stops: RGB[], r: number) =>
        ramp(stops, Math.log(Math.max(r, rMin) / rMin) / Math.log(rMax / rMin));

      const sFrom = p - 3.2;
      const sTo = p + n + 6;
      const steps = 520;
      ctx.lineCap = "round";
      for (let arm = 0; arm < 2; arm++) {
        const stops = arm === 0 ? ARM_A_RGB : ARM_B_RGB;
        let prev = place(g, sFrom);
        let px = prev.x;
        let py = prev.y;
        if (arm === 1) {
          px = 2 * g.cx - prev.x;
          py = 2 * g.cy - prev.y;
        }
        for (let k = 1; k <= steps; k++) {
          const s = sFrom + ((sTo - sFrom) * k) / steps;
          const pt = place(g, s);
          const x = arm === 0 ? pt.x : 2 * g.cx - pt.x;
          const y = arm === 0 ? pt.y : 2 * g.cy - pt.y;
          if (pt.r > rMax * 1.4) {
            px = x;
            py = y;
            prev = pt;
            continue;
          }
          const c = colorAt(stops, pt.r);
          const fade = Math.min(1, Math.max(0, (x - g.textEdge) / 220));
          if (fade <= 0) {
            px = x;
            py = y;
            prev = pt;
            continue;
          }
          const alpha = (arm === 0 ? 0.85 : 0.5) * fade * fade;
          ctx.strokeStyle = `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${alpha})`;
          ctx.lineWidth = Math.max(0.6, pt.r * (arm === 0 ? 0.016 : 0.009));
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(x, y);
          ctx.stroke();
          px = x;
          py = y;
          prev = pt;
        }
      }

      if (!reduce) {
        for (const m of motes) {
          const s = p + m.s;
          const pt = place(g, s);
          if (pt.r > rMax || pt.r < 1) continue;
          const x = m.arm === 0 ? pt.x : 2 * g.cx - pt.x;
          const y = m.arm === 0 ? pt.y : 2 * g.cy - pt.y;
          const c = colorAt(m.arm === 0 ? ARM_A_RGB : ARM_B_RGB, pt.r);
          const twinkle = 0.55 + 0.45 * Math.sin(time / 600 + m.s * 7);
          const fade = Math.min(1, Math.max(0, (x - g.textEdge) / 220));
          if (fade <= 0) continue;
          ctx.fillStyle = `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${0.7 * twinkle * fade})`;
          ctx.beginPath();
          ctx.arc(x, y, Math.max(0.5, m.size * Math.min(2.2, pt.r * 0.012)), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Cards.
      cardRefs.current.forEach((card, i) => {
        if (!card) return;
        const s = i - p;
        const pt = place(g, s);
        const opacity = s < 0 ? Math.max(0, 1 + s * 2.6) : Math.max(0, 1 - s * 0.32);
        const tilt = -s * 14;
        const blur = s > 0.05 ? Math.min(6, s * 3) : 0;
        card.style.transform = `translate3d(${pt.x - g.cardW / 2}px, ${pt.y - g.cardH / 2}px, 0) rotate(${tilt}deg) scale(${pt.k})`;
        card.style.opacity = opacity.toFixed(3);
        card.style.filter = blur ? `blur(${blur.toFixed(2)}px) saturate(${(1 - Math.min(0.6, s * 0.3)).toFixed(2)})` : "none";
        card.style.zIndex = String(s < 0 ? 5 : 20 - Math.round(s * 4));
        card.style.pointerEvents = opacity > 0.25 ? "auto" : "none";
        card.dataset.front = Math.abs(s) < 0.5 ? "true" : "false";
      });

      if (hintRef.current) {
        hintRef.current.style.opacity = String(Math.max(0, 1 - p * 4));
      }
    };

    const tick = (time: number) => {
      const dt = Math.min(64, time - last);
      last = time;
      const t = target();
      const before = p;
      p = reduce ? t : p + (t - p) * (1 - Math.pow(0.0009, dt / 1000));
      if (Math.abs(t - p) < 0.0005) p = t;
      if (!reduce) for (const m of motes) {
        m.s -= m.speed * (dt / 1000);
        if (m.s < -3) m.s += n + 8;
      }
      const moving = !reduce || before !== p || dirty;
      if (moving) {
        draw(time);
        dirty = false;
      }
      const idx = Math.round(p);
      if (idx !== activeRef.current) {
        activeRef.current = idx;
        setActive(idx);
      }
      if (visible) raf = requestAnimationFrame(tick);
    };

    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        cancelAnimationFrame(raf);
        if (visible) {
          last = performance.now();
          raf = requestAnimationFrame(tick);
        }
      },
      { rootMargin: "200px 0px" }
    );

    const onReduce = () => {
      reduce = reduceMq.matches;
      dirty = true;
    };

    resize();
    draw(performance.now());
    io.observe(section);
    window.addEventListener("resize", resize);
    reduceMq.addEventListener("change", onReduce);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener("resize", resize);
      reduceMq.removeEventListener("change", onReduce);
    };
  }, [n, stepPx]);

  const project = projects[active];

  // Left/Right (and Home/End) inside the pager turn the spiral, like a tab list.
  const onPagerKey = (e: React.KeyboardEvent) => {
    const from = base();
    const to =
      e.key === "ArrowRight" ? from + 1
      : e.key === "ArrowLeft" ? from - 1
      : e.key === "Home" ? 0
      : e.key === "End" ? n - 1
      : null;
    if (to === null || to < 0 || to > n - 1) return;
    e.preventDefault();
    goTo(to);
  };

  return (
    <section
      ref={sectionRef}
      className="sg"
      id="work"
      aria-labelledby="sg-heading"
      style={{ height: `calc(100vh + ${(n - 1 + EDGE * 2) * STEP_VH}vh)` }}
    >
      <div ref={stageRef} className="sg__sticky">
        <canvas ref={canvasRef} className="sg__canvas" aria-hidden="true" />

        <div className="sg__panel">
          <div className="sg__head">
            <h2 id="sg-heading" className="sg__heading">
              Selected Work
            </h2>

            <nav className="sg__pager" aria-label="Selected work projects" onKeyDown={onPagerKey}>
              <ol className="sg__index">
                {projects.map((p, i) => (
                  <li key={p.href}>
                    <button
                      type="button"
                      className={i === active ? "glass sg__index-item is-active" : "glass sg__index-item"}
                      style={{ ["--accent" as string]: p.accent }}
                      aria-current={i === active ? "true" : undefined}
                      aria-label={`Project ${i + 1} of ${n}: ${p.title}`}
                      onClick={() => goTo(i)}
                    >
                      <span className="sg__index-num" aria-hidden="true">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span className="sg__index-name" aria-hidden="true">
                        {p.title}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>

            </nav>
          </div>

          <div className="sg__detail" key={active} style={{ ["--accent" as string]: project.accent }}>
            <div className="sg__type">
              <span className="sg__dot" aria-hidden="true" />
              {project.type}
            </div>
            <h3 className="sg__title">{project.title}</h3>
            <div className="sg__company">{project.company}</div>
            <p className="sg__desc">{project.description}</p>
            <Link href={project.href} className="glass glass--prominent sg__cta">
              View project <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>

        <button
          ref={nextRef}
          type="button"
          className={active === n - 1 ? "glass glass--prominent sg__next is-restart" : "glass glass--prominent sg__next"}
          style={{ ["--accent" as string]: projects[active === n - 1 ? 0 : active + 1].accent }}
          onClick={() => {
            const from = base();
            goTo(from >= n - 1 ? 0 : from + 1);
          }}
          aria-label={
            active === n - 1
              ? `Back to first project: ${projects[0].title}`
              : `Next project: ${projects[active + 1].title}`
          }
        >
          {active === n - 1 ? <RestartIcon /> : <ArrowIcon dir="right" />}
        </button>

        {/* Announces the project change for screen readers when the arrows,
            pills or arrow keys turn the spiral. */}
        <p className="sg__sr" aria-live="polite" aria-atomic="true">
          Project {active + 1} of {n}: {project.title}
        </p>

        <div className="sg__cards">
          {projects.map((p, i) => (
            <Link
              key={p.href}
              href={p.href}
              ref={(el) => {
                cardRefs.current[i] = el;
              }}
              className="sg-card"
              style={{ ["--accent" as string]: p.accent }}
              aria-label={`${p.title}, ${p.company} — view project`}
              onFocus={() => {
                if (activeRef.current !== i) goTo(i);
              }}
              onClick={(e) => {
                if (activeRef.current !== i) {
                  e.preventDefault();
                  goTo(i);
                }
              }}
            >
              <div className="sg-card__media">
                {p.cover.kind === "image" ? (
                  <Image
                    src={p.cover.src}
                    alt={p.cover.alt}
                    fill
                    sizes="(max-width: 900px) 80vw, 600px"
                    unoptimized={p.cover.src.endsWith(".gif")}
                    priority={i === 0}
                  />
                ) : (
                  <NetworkCover accent={p.accent} title={p.title} />
                )}
              </div>
              <div className="glass sg-card__tag">
                <span>{String(i + 1).padStart(2, "0")}</span>
                {p.title}
              </div>
            </Link>
          ))}
        </div>

        <div ref={hintRef} className="sg__hint" aria-hidden="true">
          Scroll to turn the spiral <span>↓</span>
        </div>
      </div>
    </section>
  );
}

function ArrowIcon({ dir }: { dir: "left" | "right" }) {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <path
        d={dir === "right" ? "M3 9h11M10 4.5 14.5 9 10 13.5" : "M15 9H4M8 4.5 3.5 9 8 13.5"}
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function RestartIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M4.5 8.5A6 6 0 1 1 4 12M4.5 3.5v5h5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/* Generative cover for projects without a screenshot: a volunteer network,
   nodes clustering around a few coordinator hubs. Seeded, so it renders
   the same on the server and the client. */
function NetworkCover({ accent, title }: { accent: string; title: string }) {
  let seed = 7;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const hubs = [
    { x: 1120, y: 480 },
    { x: 1360, y: 720 },
    { x: 860, y: 760 },
  ];
  const nodes = Array.from({ length: 46 }, () => {
    const hub = hubs[Math.floor(rand() * hubs.length)];
    const a = rand() * Math.PI * 2;
    const d = 70 + rand() * 230;
    return { x: hub.x + Math.cos(a) * d, y: hub.y + Math.sin(a) * d * 0.8, hub, r: 4 + rand() * 7 };
  });

  return (
    <svg className="sg-cover" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="sg-cover-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0b2620" />
          <stop offset="1" stopColor="#0a1630" />
        </linearGradient>
        <radialGradient id="sg-cover-glow" cx="0.68" cy="0.48" r="0.5">
          <stop offset="0" stopColor={accent} stopOpacity="0.35" />
          <stop offset="1" stopColor={accent} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1600" height="1000" fill="url(#sg-cover-bg)" />
      <rect width="1600" height="1000" fill="url(#sg-cover-glow)" />
      <g stroke={accent} strokeOpacity="0.35" strokeWidth="1.5">
        {nodes.map((nd, i) => (
          <line key={i} x1={nd.x} y1={nd.y} x2={nd.hub.x} y2={nd.hub.y} />
        ))}
        <line x1={hubs[0].x} y1={hubs[0].y} x2={hubs[1].x} y2={hubs[1].y} strokeOpacity="0.7" strokeWidth="2.5" />
        <line x1={hubs[1].x} y1={hubs[1].y} x2={hubs[2].x} y2={hubs[2].y} strokeOpacity="0.7" strokeWidth="2.5" />
        <line x1={hubs[2].x} y1={hubs[2].y} x2={hubs[0].x} y2={hubs[0].y} strokeOpacity="0.7" strokeWidth="2.5" />
      </g>
      {nodes.map((nd, i) => (
        <circle key={i} cx={nd.x} cy={nd.y} r={nd.r} fill="#e9fff6" fillOpacity={0.55 + (i % 3) * 0.15} />
      ))}
      {hubs.map((h, i) => (
        <g key={i}>
          <circle cx={h.x} cy={h.y} r="34" fill={accent} fillOpacity="0.18" />
          <circle cx={h.x} cy={h.y} r="16" fill={accent} />
        </g>
      ))}
      <text x="96" y="190" className="sg-cover__title">
        {title}
      </text>
      <text x="100" y="260" className="sg-cover__sub">
        volunteer coordination
      </text>
    </svg>
  );
}
