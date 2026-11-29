"use client";

import { useEffect, useState, type ReactNode } from "react";
import { MetalFx } from "metal-fx";

/**
 * Liquid-metal rings from metal-fx (https://libraries.dev/metal): a real-time
 * WebGL chrome ring with iridescent flecks and a wandering halo. All instances
 * share one WebGL context; without WebGL2 the plain child renders.
 *
 * - <MetalPrimary>: always on. Marks the primary button on a screen.
 * - <MetalHover>: appears on hover / keyboard focus. Secondary buttons, icon
 *   buttons, the pager and the nav. Paused while idle, so resting buttons
 *   cost nothing.
 *
 * Both render the plain child until mounted: metal-fx renders its fallback on
 * the server but the effect on the client's first render, which React flags
 * as a hydration mismatch. Both pause for visitors who prefer reduced motion.
 */

function useClientMotion() {
  const [mounted, setMounted] = useState(false);
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    setMounted(true);
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduce(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return { mounted, reduce };
}

export function MetalPrimary({ children }: { children: ReactNode }) {
  const { mounted, reduce } = useClientMotion();
  if (!mounted) return <span className="metal">{children}</span>;
  return (
    <MetalFx preset="chromatic" variant="button" theme="dark" strength={1} paused={reduce} className="metal">
      {children}
    </MetalFx>
  );
}

export function MetalHover({
  children,
  variant = "button",
  className = "",
}: {
  children: ReactNode;
  variant?: "button" | "circle";
  className?: string;
}) {
  const { mounted, reduce } = useClientMotion();
  const [on, setOn] = useState(false);
  const classes = `metal metal--hover ${className}`.trim();
  if (!mounted) return <span className={classes}>{children}</span>;
  return (
    <MetalFx
      preset="chromatic"
      variant={variant}
      theme="dark"
      strength={1}
      // Keep the child's own glass look at rest; the ring joins it on hover.
      normalizeHostStyles={false}
      paused={!on || reduce}
      className={classes}
      data-on={on ? "" : undefined}
      onPointerEnter={() => setOn(true)}
      onPointerLeave={() => setOn(false)}
      onFocus={() => setOn(true)}
      onBlur={() => setOn(false)}
    >
      {children}
    </MetalFx>
  );
}
