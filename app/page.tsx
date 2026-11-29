"use client";

import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import FlowField from "@/components/FlowField";
import { useFadeIn } from "@/components/FadeIn";
import SpiralGallery, { type GalleryProject } from "@/components/SpiralGallery";
import { MetalHover, MetalPrimary } from "@/components/Metal";
import "./home.css";

// Accents come from the Two Paths logo's chakra palette.
// Set `hidden: true` to take a project out of the gallery without losing it.
const allProjects: (GalleryProject & { hidden?: boolean })[] = [
  {
    type: "Product Design & Engineering",
    title: "CommonShips",
    company: "SF Dharma Collective & Berkeley Alembic",
    description:
      "A volunteer coordination platform for community organizations — replacing spreadsheets, email threads, and text chains with one system coordinators can rely on.",
    href: "/work/commonships",
    accent: "#2BC48A",
    cover: { kind: "network" },
  },
  {
    type: "Interaction Design",
    title: "Sites Page Redesign",
    company: "Verkada",
    description:
      "Turned an unscalable, spreadsheet-like site manager page into a scalable, mobile-ready workflow.",
    href: "/work/sites-redesign",
    accent: "#1FA9E8",
    cover: {
      kind: "image",
      src: "/images/sites-redesign-homepage.gif",
      width: 1760,
      height: 1100,
      alt: "Redesigned Verkada Sites page with a site tree and detail panel",
    },
  },
  {
    type: "Interaction Design · Mobile",
    title: "Security Alert Mobile Design",
    company: "Verkada",
    description:
      "Unified a dozen product-specific alert layouts into one mobile-first system that tells you what, when, where, and who at a glance.",
    href: "/work/archive/alert",
    hidden: true,
    accent: "#FF7A1A",
    cover: {
      kind: "image",
      src: "/images/Alert-Final.png",
      width: 1444,
      height: 924,
      alt: "Unified Verkada Alerts page design",
    },
  },
];

const projects: GalleryProject[] = allProjects.filter((p) => !p.hidden);

export default function Home() {
  const hero = useFadeIn<HTMLDivElement>();

  return (
    <>
      <FlowField paper="#000000" ink="#f3f1e9" />
      <div className="ambient-wrap">
        <Nav current="home" />
        <div className="home-page">
          <main className="home">
            <div className="home-hero">
              <div ref={hero.ref} style={hero.style} className="home-hero__content">
                <p className="home-hero__eyebrow">San Francisco, Bay Area</p>
                <h1 className="home-hero__headline">Product designer</h1>
                <h1 className="home-hero__headline">who also builds.</h1>
                <p className="home-hero__body">
                  Design backed by fast, real feedback loops — talking to users, testing, adjusting —
                  plus the range to prototype it myself.
                </p>
                <div className="home-hero__actions">
                  <MetalPrimary>
                    <a href="#contact" className="button button--primary glass glass--prominent">
                      Contact <span className="button__arrow" aria-hidden="true">→</span>
                    </a>
                  </MetalPrimary>
                  <MetalHover>
                    <a href="#work" className="button glass">
                      View work
                    </a>
                  </MetalHover>
                </div>
              </div>
            </div>

            <SpiralGallery projects={projects} />

            <section className="home-contact" id="contact">
              <div className="home-contact__inner">
                <h2 className="home-contact__label">Contact</h2>
                <p className="home-contact__sub">Based in San Francisco, CA</p>
                <div className="home-contact__links">
                  <MetalPrimary>
                    <a
                      href="https://www.linkedin.com/in/saranadavaa"
                      target="_blank"
                      rel="noreferrer"
                      className="button button--primary glass glass--prominent"
                    >
                      LinkedIn <span className="button__arrow" aria-hidden="true">→</span>
                    </a>
                  </MetalPrimary>
                  <MetalHover>
                    <a
                      href="https://claude.ai/artifact/FMvoMiTD9wcwjcC1XHNvEQ"
                      target="_blank"
                      rel="noreferrer"
                      className="button glass"
                    >
                      View resume
                    </a>
                  </MetalHover>
                </div>
              </div>
            </section>
          </main>
          <Footer />
        </div>
      </div>
    </>
  );
}
