import React, { useEffect, useState } from "react";
import { get } from "./api";

// 本地 public/heroimg/{id}.jpg 暫無圖檔的英雄 ID（106/106 已全覆蓋，保留集合供未來新英雄擴充）
const MISSING_ICON_IDS = new Set<number>();

const nameToId = new Map<string, number>();
let metaPromise: Promise<void> | null = null;
const listeners = new Set<() => void>();

export function registerHeroMap(heroes: { hero_id: number; hero_name: string }[] | undefined) {
  if (!heroes?.length) return;
  let changed = false;
  for (const h of heroes) {
    if (h.hero_name && h.hero_id && !nameToId.has(h.hero_name)) {
      nameToId.set(h.hero_name, Number(h.hero_id));
      changed = true;
    }
  }
  if (changed) listeners.forEach(fn => fn());
}

function ensureHeroMap() {
  if (nameToId.size > 0 || metaPromise) return;
  metaPromise = get("/api/meta")
    .then((m: any) => registerHeroMap(m?.heroes))
    .catch(() => {});
}

function hueFromText(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 360;
  return h;
}

export function HeroIcon({
  id,
  name,
  size = 24,
  shape = "rounded",
  ban = false,
  className = "",
}: {
  id?: number | string | null;
  name?: string | null;
  size?: number;
  shape?: "rounded" | "circle";
  ban?: boolean;
  className?: string;
}) {
  const [, setTick] = useState(0);
  const [broken, setBroken] = useState(false);

  const numericId = id != null && id !== "" ? Number(id) : (name ? nameToId.get(name) : undefined);

  useEffect(() => {
    if (numericId != null) return;
    if (!name) return;
    ensureHeroMap();
    const fn = () => setTick(t => t + 1);
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  }, [numericId, name]);

  useEffect(() => { setBroken(false); }, [numericId]);

  const radius = shape === "circle" ? "50%" : Math.max(5, Math.round(size * 0.24));
  const label = (name || (numericId ? String(numericId) : "?")).trim();

  if (numericId && !Number.isNaN(numericId) && !MISSING_ICON_IDS.has(numericId) && !broken) {
    return (
      <img
        src={`${(import.meta as any).env?.BASE_URL || "/"}heroimg/${numericId}.jpg`}
        alt={label}
        width={size}
        height={size}
        decoding="async"
        onError={() => setBroken(true)}
        className={`hero-icon${ban ? " ban" : ""}${className ? ` ${className}` : ""}`}
        style={{ width: size, height: size, borderRadius: radius }}
      />
    );
  }

  const hue = hueFromText(label);
  return (
    <span
      className={`hero-icon-fallback${ban ? " ban" : ""}${className ? ` ${className}` : ""}`}
      title={label}
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        fontSize: Math.max(10, Math.round(size * 0.46)),
        background: `linear-gradient(135deg, hsl(${hue} 65% 45%), hsl(${(hue + 38) % 360} 65% 32%))`,
      }}
    >
      {label.slice(0, 1)}
    </span>
  );
}

export function HeroLabel({
  id,
  name,
  size = 22,
  shape = "rounded",
  ban = false,
}: {
  id?: number | string | null;
  name: string;
  size?: number;
  shape?: "rounded" | "circle";
  ban?: boolean;
}) {
  return (
    <span className="hero-inline">
      <HeroIcon id={id} name={name} size={size} shape={shape} ban={ban} />
      <span>{name}</span>
    </span>
  );
}
