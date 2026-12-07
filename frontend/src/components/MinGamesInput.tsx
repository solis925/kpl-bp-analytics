import React, { useEffect, useId, useState } from "react";

export interface MinGamesInputProps {
  value: number;
  onChange: (nextVal: number) => void;
  presets?: number[];
  min?: number;
  max?: number;
  label?: string;
  unit?: string;
  zeroLabel?: string;
}

/** 可自由手動輸入任意「≥ N 場」的精巧控制項，並附帶常用預設快選。 */
export default function MinGamesInput({
  value,
  onChange,
  presets = [3, 5, 10, 20],
  min = 0,
  max = 9999,
  label = "≥",
  unit = "場",
  zeroLabel = "不限",
}: MinGamesInputProps) {
  const listId = useId();
  const [text, setText] = useState(String(value));

  useEffect(() => {
    setText(String(value));
  }, [value]);

  const commit = (raw: string) => {
    const trimmed = raw.trim();
    if (trimmed === "") {
      onChange(min);
      setText(String(min));
      return;
    }
    const n = Math.floor(Number(trimmed));
    if (Number.isNaN(n)) return;
    const clamped = Math.max(min, Math.min(max, n));
    if (clamped !== value) onChange(clamped);
    setText(String(clamped));
  };

  useEffect(() => {
    const trimmed = text.trim();
    if (trimmed === "" || Number(trimmed) === value) return;
    const n = Math.floor(Number(trimmed));
    if (Number.isNaN(n)) return;
    const clamped = Math.max(min, Math.min(max, n));
    const t = setTimeout(() => {
      if (clamped !== value) onChange(clamped);
    }, 280);
    return () => clearTimeout(t);
  }, [text, value, min, max, onChange]);

  return (
    <div
      className="row"
      style={{
        gap: 4,
        background: "var(--bg-soft)",
        border: "1px solid var(--bd-strong)",
        borderRadius: 10,
        padding: "2px 6px",
        alignItems: "center",
      }}
      title="可直接手動輸入任意最低場次，或點擊右側預設值快速切換"
    >
      <span className="small mute2" style={{ fontWeight: 700 }}>{label}</span>
      <input
        type="number"
        list={listId}
        min={min}
        max={max}
        value={text}
        onChange={e => setText(e.target.value)}
        onBlur={() => commit(text)}
        onKeyDown={e => { if (e.key === "Enter") commit(text); }}
        aria-label="最低場次輸入"
        style={{
          width: 56,
          padding: "3px 5px",
          border: "none",
          background: "transparent",
          fontSize: 13,
          fontWeight: 700,
          textAlign: "center",
          boxShadow: "none",
        }}
      />
      <datalist id={listId}>
        {presets.map(p => <option key={p} value={p}>{p === 0 ? zeroLabel : `≥${p}${unit}`}</option>)}
      </datalist>
      <span className="small mute2">{unit}</span>
      <div className="row" style={{ gap: 3, marginLeft: 2 }}>
        {presets.map(p => (
          <span
            key={p}
            className={`chip sm ${value === p ? "sel" : ""}`}
            style={{ padding: "1.5px 6px", fontSize: 11 }}
            onClick={() => onChange(p)}
          >
            {p === 0 ? zeroLabel : p}
          </span>
        ))}
      </div>
    </div>
  );
}
