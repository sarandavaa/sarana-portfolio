"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { MARK_SEGMENTS } from "./markSegments";
import "./NavMark.css";

/**
 * The logo in the nav, drawn as an inline SVG so it can animate: on the first
 * page load it draws itself, the heart green appearing first and the stroke
 * growing out to both tips while the whole mark winds open into its upright
 * rest. It replays when the logo link is hovered, and when the
 * visitor scrolls back up to it. Visitors who prefer reduced motion get the still
 * mark.
 *
 * The intro is pure CSS and is in the server HTML, so it starts with the first
 * paint (no flash of the finished mark, no wait for JavaScript). It plays once
 * per visit: moving between pages keeps the mark still.
 */

const N = MARK_SEGMENTS.length;
const PLAY_MS = 1500;
let introPlayed = false;

export default function NavMark({ className = "" }: { className?: string }) {
  const [run, setRun] = useState(introPlayed ? -1 : 0);
  const busy = useRef(!introPlayed);

  useEffect(() => {
    introPlayed = true;
    if (!busy.current) return;
    const t = setTimeout(() => (busy.current = false), PLAY_MS);
    return () => clearTimeout(t);
  }, [run]);

  // Replay (a) when the pointer enters the whole logo link (mark + name), so
  // it also plays while the pointer is over the name, where the custom cursor
  // isn't covering the mark, and (b) when the visitor scrolls back up and the
  // logo, at the top of the hero, comes back into view after leaving it.
  const root = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const mark = root.current;
    if (!mark) return;
    const replay = () => {
      if (busy.current) return;
      busy.current = true;
      setRun((r) => Math.max(1, r + 1));
    };
    const link = mark.closest("a") ?? mark;
    link.addEventListener("pointerenter", replay);

    let left = false;
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) left = true;
      else if (left) {
        left = false;
        replay();
      }
    });
    io.observe(mark);
    return () => {
      link.removeEventListener("pointerenter", replay);
      io.disconnect();
    };
  }, []);

  return (
    <span ref={root} className={`nav-mark ${className}`.trim()} aria-hidden="true">
      <svg viewBox="-6 -6 212 212" width="40" height="40" focusable="false">
        {/* Remounting on each run restarts the CSS animations. */}
        <g key={run} className={run >= 0 ? "nav-mark__art is-playing" : "nav-mark__art"}>
          <circle className="nav-mark__spark" cx="100" cy="100" r="22" fill="url(#nav-mark-spark)" />
          {MARK_SEGMENTS.map(([d, c], i) => (
            <path
              key={i}
              d={d}
              fill={c}
              stroke={c}
              strokeWidth="0.5"
              strokeLinejoin="round"
              // 0 at the heart, 1 at either tip: the stroke grows outward.
              style={{ "--d": (Math.abs(i - (N - 1) / 2) / ((N - 1) / 2)).toFixed(3) } as CSSProperties}
            />
          ))}
        </g>
        <defs>
          <radialGradient id="nav-mark-spark">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.45" />
            <stop offset="0.35" stopColor="#2BC48A" stopOpacity="0.3" />
            <stop offset="1" stopColor="#A66BFF" stopOpacity="0" />
          </radialGradient>
        </defs>
      </svg>
    </span>
  );
}
