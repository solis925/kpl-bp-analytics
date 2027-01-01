import React, { useState } from "react";

/** 精雕帝王翡翠玉 × 銀骨 × 藍紅光脈金鑽盃徽（J1 純圖騰 ＋ 正下方獨立鎏金 KPL 字標）。 */
export function BrandLogo({
  size = 44,
  className = "",
  showWordmark = true,
}: {
  size?: number;
  className?: string;
  showWordmark?: boolean;
}) {
  const [broken, setBroken] = useState(false);
  const uid = React.useId().replace(/:/g, "");
  const base = ((import.meta as any).env?.BASE_URL || "/").replace(/\/?$/, "/");

  const imgH = showWordmark ? Math.round(size * (182 / 256)) : size;
  const emblem = !broken ? (
    <img
      src={`${base}brand_logo.webp`}
      width={size}
      height={imgH}
      alt=""
      aria-hidden="true"
      decoding="sync"
      loading="eager"
      style={{
        flex: "0 0 auto",
        display: "block",
        objectFit: "contain",
        filter: "drop-shadow(0 2px 5px rgba(0,0,0,0.34))",
      }}
      onError={() => setBroken(true)}
    />
  ) : (
    <svg
      width={size}
      height={imgH}
      viewBox="0 0 64 52"
      aria-hidden="true"
      style={{ flex: "0 0 auto", display: "block" }}
    >
      <defs>
        <linearGradient id={`bl-bg-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#12302b" />
          <stop offset="100%" stopColor="#0d1118" />
        </linearGradient>
        <linearGradient id={`bl-gold-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f6df9d" />
          <stop offset="100%" stopColor="#9e6d1c" />
        </linearGradient>
      </defs>
      <path d="M32 4L52 12L46 38L32 48L18 38L12 12Z" fill={`url(#bl-bg-${uid})`} stroke={`url(#bl-gold-${uid})`} strokeWidth="2.5" strokeLinejoin="round" />
      <polygon points="32,14 42,26 32,38 22,26" fill={`url(#bl-gold-${uid})`} />
    </svg>
  );

  if (!showWordmark) return emblem;

  return (
    <span className={`brand-lockup ${className}`}>
      {emblem}
      <span
        className="brand-kpl-under"
        style={{ fontSize: Math.max(10, Math.round(size * 0.25)) }}
      >
        KPL
      </span>
    </span>
  );
}
