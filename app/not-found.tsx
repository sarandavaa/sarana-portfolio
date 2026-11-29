import type { Metadata } from "next";
import Link from "next/link";
import "./not-found.css";
import { MetalPrimary } from "@/components/Metal";

export const metadata: Metadata = {
  title: "Not Found — Sarana Davaa",
  description: "Not Found",
};

export default function NotFound() {
  return (
    <div className="not-found-page">
      <div className="not-found-panel">
        <div className="not-found-content">
          <div className="not-found-title">Page Not Found</div>
          <div className="not-found-message not-found-message-accent">
            The page you are looking for doesn&rsquo;t exist or has been moved.
          </div>
        </div>
        <MetalPrimary>
          <Link href="/" className="button button--primary glass glass--prominent">
            Go back home <span className="button__arrow" aria-hidden="true">→</span>
          </Link>
        </MetalPrimary>
      </div>
    </div>
  );
}
