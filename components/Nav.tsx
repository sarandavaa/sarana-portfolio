"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import "./Nav.css";
import { MetalHover } from "./Metal";

const WORK_ITEMS = [
  { href: "/work/sites-redesign", label: "Sites Page Redesign" },
  { href: "/work/commonships", label: "CommonShips" },
];

export default function Nav({
  current = "home",
  variant = "legacy",
}: {
  current?: "home" | "sub";
  variant?: "light" | "legacy";
}) {
  const [open, setOpen] = useState(false);
  const [workOpen, setWorkOpen] = useState(false);
  const workRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!workOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (workRef.current && !workRef.current.contains(e.target as Node)) {
        setWorkOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [workOpen]);

  return (
    <div role="banner" className={variant === "light" ? "navbar navbar-light" : "navbar"}>
      <div className="nav-inner">
        <div className="nav-logo-wrap">
          <Link
            href="/"
            aria-current={current === "home" ? "page" : undefined}
            className={current === "home" ? "name-logo is-current" : "name-logo"}
          >
            <Image
              src="/sarana-logo/svg/mark-color-small-for-dark-bg.svg"
              alt=""
              width={40}
              height={40}
              unoptimized
              priority
              className="name-logo-icon"
            />
            Sarana Davaa
          </Link>
        </div>
        <nav
          role="navigation"
          className="nav-menu glass"
          {...(open ? { "data-nav-menu-open": "" } : {})}
        >
          <div ref={workRef} className="nav-dropdown">
            <MetalHover className="nav-metal">
            <button
              type="button"
              aria-expanded={workOpen}
              aria-haspopup="true"
              onClick={() => setWorkOpen((v) => !v)}
              className={
                workOpen
                  ? "nav-link nav-dropdown-toggle is-open"
                  : "nav-link nav-dropdown-toggle"
              }
            >
              Work
              <svg
                className="nav-dropdown-chevron"
                width="10"
                height="6"
                viewBox="0 0 10 6"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M1 1L5 5L9 1"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            </MetalHover>
            {workOpen && (
              <div className="nav-dropdown-menu glass">
                {WORK_ITEMS.map((item) => (
                  <MetalHover key={item.href} className="nav-metal nav-metal--menu">
                  <Link
                    href={item.href}
                    className="nav-dropdown-link"
                    onClick={() => {
                      setWorkOpen(false);
                      setOpen(false);
                    }}
                  >
                    {item.label}
                  </Link>
                  </MetalHover>
                ))}
              </div>
            )}
          </div>
          <MetalHover className="nav-metal">
            <a
              href="https://claude.ai/artifact/FMvoMiTD9wcwjcC1XHNvEQ"
              target="_blank"
              rel="noreferrer"
              className="nav-link"
            >
              Resume
            </a>
          </MetalHover>
          <MetalHover className="nav-metal">
            <a
              href="https://www.linkedin.com/in/saranadavaa"
              target="_blank"
              rel="noreferrer"
              className="nav-link"
            >
              Linkedin
            </a>
          </MetalHover>
        </nav>
      </div>
      <button
        type="button"
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={open ? "nav-toggle glass is-open" : "nav-toggle glass"}
      >
        <div className="nav-menu-icon" />
      </button>
    </div>
  );
}
