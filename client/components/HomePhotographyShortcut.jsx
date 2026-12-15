"use client";

import { useState } from "react";
import Link from "next/link";
import { Camera, ChevronDown } from "lucide-react";

export default function HomePhotographyShortcut() {
  const [expanded, setExpanded] = useState(false);

  return (
    <section className="photography-shortcut-wrap" aria-label="Photography Services">
      <div className={`photography-shortcut ${expanded ? "is-expanded" : ""}`}>
        <button
          type="button"
          className="photography-shortcut-trigger"
          aria-expanded={expanded}
          aria-controls="photography-shortcut-options"
          onClick={() => setExpanded((open) => !open)}
        >
          <span className="photography-shortcut-icon"><Camera aria-hidden="true" /></span>
          <span>Photography</span>
          <ChevronDown className="photography-shortcut-chevron" aria-hidden="true" />
        </button>
        {expanded && (
          <nav id="photography-shortcut-options" className="photography-shortcut-options" aria-label="Photography services">
            <Link href="/photography?audience=tourist">Travellers</Link>
            <Link href="/photography?audience=host">Property hosts</Link>
          </nav>
        )}
      </div>
    </section>
  );
}
