"use client";

import { ICONS, type IconName } from "@/components/dashboard/situational/shared";

/** Pictogramme en trait, désigné par son nom dans la table du panneau. Toujours décoratif. */
export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}
