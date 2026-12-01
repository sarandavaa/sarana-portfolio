"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import "./SpiralGallery.css";
import { MetalHover, MetalPrimary } from "./Metal";
import { DistortionWave, type DistortionWaveHandle, type Palette } from "distortion-waves";
import { bloom, createMark, drawMark } from "./twoPaths";

/**
 * Selected Work on the Two Paths mark.
 *
 * The mark is drawn to its spec (components/twoPaths.ts): upright, still and
 * breathing at rest, with the front project resting at the heart. Turning to
 * the next project follows the logo's meaning: the incoming project travels
 * in along the red arm (receiving) to the heart, the current one travels out
 * along the white arm and dissolves into the white light (giving), and light
 * flows along the stroke with them. While the cards are small, mid-turn, the
 * S and heart green show through and glow, then settle.
 *
 * A distortion wave (distortion-waves) opens from the heart across a
 * project's image in the logo's colours, bending the picture as it passes:
 * just before the front project leaves, and again as the next one settles at
 * the front. The wave is tied to the scroll, so scrolling back runs it
 * backwards.
 *
 * Every card's position comes from `s`, its distance from the front in
 * project steps: s = 1 is the red tip, 0 the heart, -1 the white tip.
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

/** Scroll distance (in viewport heights) spent on each project. Longer on
 * phones, so a flick of the thumb doesn't rush past the motion. Keep in step
 * with --sg-step in SpiralGallery.css. */
const STEP_VH = 95;
const STEP_VH_MOBILE = 125;
const MOBILE_MAX = 899;
/** How long the arrow, pills and arrow keys take to turn one project. */
const TURN_MS = 3000;
/** Extra dwell before the first and after the last project, in steps. */
const EDGE = 0.35;
/** Holds still around each whole project, then eases to the next. */
function plateau(u: number) {
  const i = Math.floor(u);
  const f = u - i;
  const x = Math.min(1, Math.max(0, (f - 0.22) / 0.56));
  return i + x * x * (3 - 2 * x);
}

type Geometry = {
  /** Centre of the mark (and of the resting front card). */
  cx: number;
  cy: number;
  /** Outer radius of the mark. */
  R: number;
  cardW: number;
  cardH: number;
  mobile: boolean;
};

/**
 * `contentMid` is the vertical centre of the area below the "Selected Work"
 * heading, where the project's title and description are centred. On desktop
 * the card (and the mark around it) is centred on the same line, so each
 * image sits level with its own text.
 */
function geometry(w: number, h: number, contentMid = h * 0.5): Geometry {
  const mobile = w < 900;
  if (mobile) {
    // The card is kept well inside the mark so its arms show around it and
    // the travel along the spiral reads; the next arrow sits in the right
    // margin beside it (16px gutter + 48px button + 10px gap each side).
    const R = Math.min(w * 0.47, h * 0.28);
    const cardW = Math.min(w - 2 * 74, R * 1.36);
    return { cx: w * 0.5, cy: h * 0.37, R, cardW, cardH: cardW * 0.625, mobile };
  }
  const container = Math.min(w, 1280);
  const left = (w - container) / 2;
  // The mark is centred in the space right of the text column, leaving room
  // for the next arrow (44px gap + 56px button) on the right.
  const textEdge = left + 40 + 420;
  const right = left + container - 40 - 116;
  const cx = (textEdge + 60 + right) / 2;
  const cy = contentMid;
  // Keep the whole mark on screen now that it can sit below the middle.
  const R = Math.min(h * 0.46, cx - textEdge + 120, (h - cy) * 0.98, cy * 0.98);
  const cardW = Math.min(640, R * 1.44, right - textEdge - 60);
  return { cx, cy, R, cardW, cardH: cardW * 0.625, mobile };
}

const smooth = (x: number) => x * x * (3 - 2 * x);

/** The wave in the logo's colours: the chakra stops, lilac light ahead of the
 * front and heart green behind it. */
const LOGO_WAVE: Palette = {
  colors: [
    [240, 56, 58],
    [255, 122, 26],
    [255, 201, 60],
    [43, 196, 138],
    [31, 169, 232],
    [91, 75, 240],
    [166, 107, 255],
  ],
  ahead: [216, 200, 255],
  behind: [43, 196, 138],
};
// 17 = the card's 18px corners inside its 1px border.
const WAVE = {
  type: "center" as const,
  palette: LOGO_WAVE,
  cornerRadius: 17,
  // Bolder than the "center" defaults: a deeper, wider lens with colour
  // fringing, a stronger rim, a glow gathering at the heart before it opens,
  // and a shorter fade so the scroll is spent on the visible part.
  waveStyle: {
    amplitude: 34,
    lensWidth: 130,
    swell: 22,
    strength: 0.95,
    aberration: 1.4,
    blur: 14,
    rimWidth: 24,
    rimStrength: 1,
    gatherGlow: 0.8,
    particleCount: 140,
    particleSize: 2.4,
    rimFade: 1.2,
  },
};
/** Where the waves run, in project steps either side of the moment a project
 * is at the front, mirrored so arrival and departure look the same. Each
 * fills the still part of the scroll between the project resting and a card
 * moving (moves start and end 0.22 steps from rest): departure from just
 * after rest until the card sets off; arrival from when it lands until just
 * before rest. */
const WAVE_FROM = 0.02;
const WAVE_SPAN = 0.2;

export default function SpiralGallery({ projects }: { projects: GalleryProject[] }) {
  const n = projects.length;
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cardRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const waveRefs = useRef<(DistortionWaveHandle | null)[]>([]);
  const hintRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const activeRef = useRef(0);

  const stepPx = useCallback(
    () =>
      (window.innerHeight * (window.innerWidth <= MOBILE_MAX ? STEP_VH_MOBILE : STEP_VH)) / 100,
    []
  );

  // Where an in-flight arrow/pill turn is heading, so pressing "next" twice
  // quickly moves two projects instead of re-targeting the same one.
  const pendingRef = useRef<{ index: number; until: number } | null>(null);
  const turnRef = useRef<{ raf: number; stop: () => void } | null>(null);

  // Turns the spiral by scrolling the page ourselves, slowly enough for the
  // whole motion to show: the departure wave, the travel along the spiral and
  // the arrival wave each get about a third of the turn. (The browser's own
  // smooth scroll covers a project in well under a second.) A wheel or touch
  // from the visitor hands control straight back to them.
  const goTo = useCallback(
    (index: number) => {
      const el = sectionRef.current;
      if (!el) return;
      const i = Math.min(n - 1, Math.max(0, index));
      const top = el.getBoundingClientRect().top + window.scrollY;
      const to = top + (i + EDGE) * stepPx();
      const from = window.scrollY;
      turnRef.current?.stop();
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduce || Math.abs(to - from) < 2) {
        pendingRef.current = null;
        window.scrollTo({ top: to, behavior: "instant" });
        return;
      }
      // About TURN_MS for one project; further jumps add a little each.
      const steps = Math.abs(to - from) / stepPx();
      const duration = TURN_MS * Math.min(1, steps) + 900 * Math.max(0, steps - 1);
      const start = performance.now();
      pendingRef.current = { index: i, until: start + duration };
      const ease = (x: number) => (1 - Math.cos(Math.PI * x)) / 2;
      const stop = () => {
        if (!turnRef.current) return;
        cancelAnimationFrame(turnRef.current.raf);
        window.removeEventListener("wheel", stop);
        window.removeEventListener("touchstart", stop);
        turnRef.current = null;
        pendingRef.current = null;
      };
      const frame = (now: number) => {
        const x = Math.min(1, (now - start) / duration);
        window.scrollTo({ top: from + (to - from) * ease(x), behavior: "instant" });
        if (x < 1 && turnRef.current) turnRef.current.raf = requestAnimationFrame(frame);
        else stop();
      };
      turnRef.current = { raf: requestAnimationFrame(frame), stop };
      window.addEventListener("wheel", stop, { passive: true });
      window.addEventListener("touchstart", stop, { passive: true });
    },
    [n, stepPx]
  );

  useEffect(() => () => turnRef.current?.stop(), []);

  const base = () => {
    const pending = pendingRef.current;
    return pending && performance.now() < pending.until ? pending.index : activeRef.current;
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
    // Canvas offset within the stage (it only covers the mark).
    let ox = 0;
    let oy = 0;
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      // Centre of the space below the heading + pager, inside the panel's
      // padding: the same space the project text is centred in.
      let contentMid = h * 0.5;
      const head = headRef.current;
      const panel = panelRef.current;
      if (head && panel) {
        const top = head.getBoundingClientRect().bottom - stage.getBoundingClientRect().top;
        const bottom = h - parseFloat(getComputedStyle(panel).paddingBottom || "0");
        contentMid = (top + bottom) / 2;
      }
      g = geometry(w, h, contentMid);
      // The canvas only covers the mark (plus room for its glow), not the
      // whole stage: far fewer pixels to paint and bloom every frame.
      const half = Math.ceil(g.R * 1.35);
      ox = Math.round(g.cx - half);
      oy = Math.round(g.cy - half);
      canvas.width = Math.round(half * 2 * dpr);
      canvas.height = Math.round(half * 2 * dpr);
      canvas.style.width = `${half * 2}px`;
      canvas.style.height = `${half * 2}px`;
      canvas.style.transform = `translate(${ox}px, ${oy}px)`;
      const btn = nextRef.current;
      if (btn) {
        const size = g.mobile ? 48 : 56;
        const cardRight = g.cx + g.cardW / 2;
        // A clear gap to the right of the card; on phones, in the right margin.
        const x = g.mobile ? w - 16 - size : cardRight + 44;
        btn.style.transform = `translate3d(${x}px, ${g.cy - size / 2}px, 0)`;
      }
      for (const card of cardRefs.current) {
        if (!card) continue;
        card.style.width = `${g.cardW}px`;
        card.style.height = `${g.cardH}px`;
      }
      dirty = true;
    };

    /** Scroll position in project steps (0 = first project at the front). */
    const raw = () => {
      const rect = section.getBoundingClientRect();
      return Math.min(n - 1, Math.max(0, -rect.top / stepPx() - EDGE));
    };
    const target = () => (reduce ? Math.round(raw()) : plateau(raw()));

    // How far the mark has scrolled up into view: 0 while it is still below
    // the screen, 1 as the section pins. Drives the entrance.
    const enterTarget = () => {
      if (reduce) return 1;
      const top = section.getBoundingClientRect().top;
      const start = window.innerHeight * 0.6;
      return Math.min(1, Math.max(0, (start - top) / start));
    };

    let p = target();
    // The scroll position itself, eased like p but without the plateaus:
    // drives each card's departure wave.
    let u = raw();
    // The scrub last sent to each card's wave; NaN while it rests.
    const sent: number[] = [];
    // Cards whose picture has been taken ahead of their wave this approach.
    const ready: boolean[] = [];

    const waves = () => {
      waveRefs.current.forEach((handle, i) => {
        const ctrl = handle?.controller;
        if (!ctrl) return;
        // Both run forwards (glow, ring, clear) in the direction of travel.
        const run =
          u >= i
            ? (u - i - WAVE_FROM) / WAVE_SPAN // departing: 0 → 1 as it leaves
            : (WAVE_FROM + WAVE_SPAN - (i - u)) / WAVE_SPAN; // arriving: 0 → 1 as it settles
        const x = reduce ? 0 : Math.min(1, Math.max(0, run));
        // The ring does most of its travelling early in its run; ease in so
        // it spreads over the scroll instead of flashing past.
        const w = x ** 1.8;
        // Picture the card while it is still on its way in, so the lens is
        // there from the first moment of the arrival wave.
        const near = Math.abs(u - i) < 0.6;
        if (near && !ready[i] && !reduce) {
          ready[i] = true;
          void handle.prepare();
        } else if (!near) ready[i] = false;
        const last = sent[i] ?? NaN;
        if (w > 0 && w < 1) {
          if (Number.isNaN(last) || Math.abs(w - last) > 0.0005) {
            ctrl.update({ ...WAVE, scrub: w });
            sent[i] = w;
          }
        } else if (!Number.isNaN(last)) {
          // Past either end: put the wave away (no wave, live image showing,
          // so an animated GIF and the hover zoom work again), ready to run
          // cleanly from the start next time in either direction.
          ctrl.update({ ...WAVE, scrub: 0 });
          handle.reset();
          sent[i] = NaN;
        }
      });
    };
    let enter = enterTarget();
    let dirty = true;
    let visible = false;
    let raf = 0;
    let last = performance.now();

    const mark = createMark();

    const draw = (time: number) => {
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      // Draw in stage coordinates; the canvas sits at (ox, oy) in the stage.
      ctx.translate(-ox, -oy);

      // How far through the current turn we are: 0 at rest, peaking mid-turn.
      const f = p - Math.floor(p);
      const turning = Math.sin(Math.PI * f);

      // Entrance: the mark winds upward into place, drawing itself in from
      // both tips toward the heart while turning to upright, lit as it forms;
      // then it settles to the quiet ghost. Scrolling back up reverses it.
      const e = smooth(enter);
      const entering = e < 1 ? Math.min(1, 1.6 * Math.sin(Math.PI * e)) : 0;
      const wake = Math.max(turning, entering);
      const scale = g.R / 84;
      const toPx = ([x, y]: [number, number]) => [g.cx + (x - 100) * scale, g.cy + (y - 100) * scale];

      // Radiance: the heart glows while it is uncovered mid-turn.
      if (turning > 0.01) {
        const bloom = ctx.createRadialGradient(g.cx, g.cy, 0, g.cx, g.cy, g.R * 0.55);
        bloom.addColorStop(0, `rgba(43,196,138,${0.2 * turning})`);
        bloom.addColorStop(1, "rgba(43,196,138,0)");
        ctx.fillStyle = bloom;
        ctx.fillRect(g.cx - g.R, g.cy - g.R, g.R * 2, g.R * 2);
      }

      // Breath: the swell at the S grows and relaxes on a ~10 s cycle.
      const breath = reduce ? 0 : (Math.sin((time / 1000) * (Math.PI / 5)) + 1) / 2;

      // Two-way flow: light rides the stroke with each moving card.
      const glows: { at: number; strength: number }[] = [];

      cardRefs.current.forEach((card, i) => {
        if (!card) return;
        const s = i - p;
        const d = Math.min(1, Math.abs(s));
        // s = 1 → red tip (p 0), s = 0 → heart (p 0.5), s = -1 → white tip (p 1).
        const at = 0.5 - 0.5 * Math.max(-1, Math.min(1, s));
        const [x, y] = toPx(mark.pointAt(at));
        const k = 1 - 0.86 * smooth(d);
        // Incoming cards fade up as they arrive; outgoing ones brighten into
        // the white light as they leave.
        const opacity = Math.abs(s) >= 1 ? 0 : 1 - smooth(d) ** 1.4;
        const light = s < 0 ? 1 + 0.9 * smooth(d) : 1;
        card.style.transform = `translate3d(${x - g.cardW / 2}px, ${y - g.cardH / 2}px, 0) scale(${k})`;
        card.style.opacity = opacity.toFixed(3);
        card.style.filter = light > 1.001 ? `brightness(${light.toFixed(3)}) saturate(${(2 - light).toFixed(3)})` : "none";
        card.style.zIndex = String(20 - Math.round(d * 4));
        card.style.pointerEvents = opacity > 0.25 ? "auto" : "none";
        card.dataset.front = d < 0.5 ? "true" : "false";
        if (d > 0.02 && d < 0.98) glows.push({ at, strength: turning });
      });

      // Quiet at rest (a faint ghost), awake while moving between projects.
      drawMark(ctx, mark, {
        cx: g.cx,
        cy: g.cy + (1 - e) * g.R * 0.3,
        radius: g.R,
        time,
        breath,
        rest: 0.13,
        wake,
        reveal: e,
        rotation: -(1 - e) * Math.PI * 0.9,
        glows,
        still: reduce,
      });
      // Soft glow around the stroke: gentle at rest, stronger while it moves.
      bloom(canvas, 0.3 + 0.45 * wake);

      if (hintRef.current) {
        hintRef.current.style.opacity = String(Math.max(0, 1 - p * 4));
      }
    };

    const tick = (time: number) => {
      const dt = Math.min(64, time - last);
      last = time;
      const t = target();
      const et = enterTarget();
      enter = reduce ? et : enter + (et - enter) * (1 - Math.pow(0.0009, dt / 1000));
      if (Math.abs(et - enter) < 0.0005) enter = et;
      const before = p;
      p = reduce ? t : p + (t - p) * (1 - Math.pow(0.0009, dt / 1000));
      if (Math.abs(t - p) < 0.0005) p = t;
      const ut = raw();
      u = reduce ? ut : u + (ut - u) * (1 - Math.pow(0.0009, dt / 1000));
      if (Math.abs(ut - u) < 0.0005) u = ut;
      waves();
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
    // The heading's height can change after web fonts load; re-measure then.
    const headObserver = new ResizeObserver(() => resize());
    if (headRef.current) headObserver.observe(headRef.current);
    reduceMq.addEventListener("change", onReduce);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener("resize", resize);
      headObserver.disconnect();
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
      style={{ ["--sg-steps" as string]: n - 1 + EDGE * 2 }}
    >
      <div ref={stageRef} className="sg__sticky">
        <canvas ref={canvasRef} className="sg__canvas" aria-hidden="true" />

        <div ref={panelRef} className="sg__panel">
          <div ref={headRef} className="sg__head">
            <h2 id="sg-heading" className="sg__heading">
              Selected Work
            </h2>

            <nav className="sg__pager" aria-label="Selected work projects" onKeyDown={onPagerKey}>
              <ol className="sg__index">
                {projects.map((p, i) => (
                  <li key={p.href}>
                    <MetalHover>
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
                    </MetalHover>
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
            <MetalPrimary>
              <Link href={project.href} className="button button--primary glass glass--prominent">
                View project <span className="button__arrow" aria-hidden="true">→</span>
              </Link>
            </MetalPrimary>
          </div>
        </div>

        {/* Positioned from JS (inline transform) beside the front card. */}
        <div ref={nextRef} className="sg__next">
        <MetalHover variant="circle">
        <button
          type="button"
          className={active === n - 1 ? "button button--icon glass is-restart" : "button button--icon glass"}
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
        </MetalHover>
        </div>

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
              <DistortionWave
                ref={(h) => {
                  waveRefs.current[i] = h;
                }}
                {...WAVE}
                className="sg-card__media"
              >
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
              </DistortionWave>
              <div className="glass sg-card__tag">
                <span>{String(i + 1).padStart(2, "0")}</span>
                {p.title}
              </div>
            </Link>
          ))}
        </div>

        <div ref={hintRef} className="sg__hint" aria-hidden="true">
          Scroll to follow the path <span>↓</span>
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
