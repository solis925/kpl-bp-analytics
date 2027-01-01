import React, { useEffect, useState } from "react";

let manifestSet: Set<number> | null = null;
let manifestPromise: Promise<Set<number>> | null = null;
const manifestWaiters = new Set<() => void>();

function baseUrl(): string {
  return (import.meta as any).env?.BASE_URL || "/";
}

function loadManifest() {
  if (manifestSet || manifestPromise) return;
  manifestPromise = fetch(`${baseUrl()}hero_splash/manifest.json`)
    .then(r => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
    .then((ids: number[]) => {
      manifestSet = new Set((ids || []).map(Number));
      return manifestSet;
    })
    .catch(() => {
      // 失敗時允許後續重試，不永久鎖死空集合
      manifestPromise = null;
      return new Set<number>();
    })
    .finally(() => {
      manifestWaiters.forEach(fn => fn());
      manifestWaiters.clear();
    });
}

export function HeroSplash({
  id,
  name,
  className = "",
  variant = "portrait",
}: {
  id?: number | string | null;
  name?: string | null;
  className?: string;
  variant?: "portrait" | "banner";
}) {
  const [, setTick] = useState(0);
  const [broken, setBroken] = useState(false);
  const numericId = id != null && id !== "" ? Number(id) : undefined;

  useEffect(() => {
    setBroken(false);
    if (manifestSet) return;
    const fn = () => setTick(t => t + 1);
    manifestWaiters.add(fn);
    loadManifest();
    return () => { manifestWaiters.delete(fn); };
  }, [numericId]);

  const hasSplash = Boolean(numericId && !Number.isNaN(numericId) && manifestSet?.has(numericId) && !broken);
  const label = (name || (numericId ? String(numericId) : "")).trim();
  const base = baseUrl();

  if (hasSplash && numericId) {
    return (
      <img
        src={`${base}hero_splash/${numericId}.webp`}
        alt={label}
        decoding={variant === "banner" ? "sync" : "async"}
        loading={variant === "banner" ? "eager" : "lazy"}
        onError={() => setBroken(true)}
        className={`hero-splash-img ${variant} ${className}`}
      />
    );
  }

  if (numericId && !Number.isNaN(numericId)) {
    return (
      <div className={`hero-splash-fallback ${variant} ${className}`} aria-label={label}>
        <img src={`${base}heroimg/${numericId}.jpg`} alt="" aria-hidden className="hero-splash-blur" />
        <img src={`${base}heroimg/${numericId}.jpg`} alt={label} className="hero-splash-center-icon" />
      </div>
    );
  }

  return <div className={`hero-splash-fallback empty ${variant} ${className}`} aria-hidden />;
}
