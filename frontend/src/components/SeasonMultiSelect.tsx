import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Minus, X } from "lucide-react";

export interface SeasonOption {
  season_id: string;
  season_name?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  games: number;
}

interface SeasonMultiSelectProps {
  seasons?: SeasonOption[];
  value: string; // "" = 全部賽季；逗號分隔 = 多選 season_id
  onChange: (nextVal: string) => void;
  className?: string;
}

/** 倒序排列＋支援多選合併統計的賽季選擇器（支援一鍵全選／再點取消全部、逐項勾選與反選）。 */
export function SeasonMultiSelect({
  seasons = [],
  value,
  onChange,
  className = "",
}: SeasonMultiSelectProps) {
  const [open, setOpen] = useState(false);
  const [alignRight, setAlignRight] = useState(false);
  const [draftEmpty, setDraftEmpty] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const sorted = useMemo(
    () => [...seasons].sort((a, b) => String(b.season_id).localeCompare(String(a.season_id))),
    [seasons]
  );

  const allIds = useMemo(() => sorted.map(s => s.season_id), [sorted]);

  const selected = useMemo(
    () => (value ? value.split(",").map(s => s.trim()).filter(Boolean) : []),
    [value]
  );
  const selectedSet = useMemo(() => new Set(selected), [selected]);

  useEffect(() => {
    if (value) setDraftEmpty(false);
  }, [value]);

  const isAllChecked = !draftEmpty && sorted.length > 0 && (selected.length === 0 || selected.length >= sorted.length);
  const isPartial = !draftEmpty && !isAllChecked && selected.length > 0;

  const effectiveSet = useMemo(() => {
    if (draftEmpty) return new Set<string>();
    if (selected.length === 0) return new Set(allIds);
    return selectedSet;
  }, [draftEmpty, selected.length, allIds, selectedSet]);

  const closePopover = useCallback(() => {
    setOpen(false);
    if (draftEmpty) {
      setDraftEmpty(false);
      if (value !== "") onChange("");
    }
  }, [draftEmpty, value, onChange]);

  useEffect(() => {
    if (!open) return;
    const calcAlign = () => {
      const rect = wrapRef.current?.getBoundingClientRect();
      if (!rect) return;
      setAlignRight(rect.left + 296 > window.innerWidth - 12 && rect.right - 296 >= 12);
    };
    calcAlign();
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) closePopover();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closePopover(); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", calcAlign);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", calcAlign);
    };
  }, [open, closePopover]);

  const toggleAll = () => {
    if (isAllChecked) {
      setDraftEmpty(true);
    } else {
      setDraftEmpty(false);
      if (value !== "") onChange("");
    }
  };

  const toggle = (sid: string) => {
    const next = new Set(effectiveSet);
    if (next.has(sid)) next.delete(sid);
    else next.add(sid);
    if (next.size === 0) {
      setDraftEmpty(true);
      return;
    }
    setDraftEmpty(false);
    if (sorted.length > 0 && next.size >= sorted.length) {
      onChange("");
    } else {
      const ordered = allIds.filter(id => next.has(id));
      onChange(ordered.join(","));
    }
  };

  const totalSelectedGames = useMemo(
    () => sorted.filter(s => effectiveSet.has(s.season_id)).reduce((acc, s) => acc + (s.games || 0), 0),
    [sorted, effectiveSet]
  );

  const summary = (() => {
    if (open && draftEmpty) return "未選擇賽季";
    if (selected.length === 0 || (sorted.length > 0 && selected.length >= sorted.length)) return "全部賽季";
    if (selected.length === 1) {
      const one = sorted.find(s => s.season_id === selected[0]);
      return one ? `${one.season_name || one.season_id}（${one.games} 局）` : selected[0];
    }
    return `已選 ${selected.length} 個賽季（${totalSelectedGames} 局）`;
  })();

  return (
    <div ref={wrapRef} className={`season-ms-wrap ${className}`}>
      <div className={`season-ms-control${selected.length > 0 ? " has-val" : ""}${open ? " open" : ""}`}>
        <button
          type="button"
          className="season-ms-btn"
          aria-expanded={open}
          aria-haspopup="listbox"
          onClick={() => (open ? closePopover() : setOpen(true))}
        >
          <span className="season-ms-label">{summary}</span>
          <ChevronDown size={13} className="season-ms-caret" />
        </button>
        {selected.length > 0 && (
          <button
            type="button"
            className="season-ms-clear"
            aria-label="重置為全部賽季"
            title="重置為全部賽季"
            onClick={() => { setDraftEmpty(false); onChange(""); }}
          >
            <X size={11} />
          </button>
        )}
      </div>
      {open && (
        <div className={`season-ms-pop${alignRight ? " align-right" : ""}`} role="listbox" aria-multiselectable="true" aria-label="選擇賽季（可多選）">
          <div className="season-ms-head">
            <button
              type="button"
              className={`season-ms-all${isAllChecked ? " on" : ""}`}
              aria-pressed={isAllChecked}
              title={isAllChecked ? "再點一次取消全部" : "勾選全部賽季"}
              onClick={toggleAll}
            >
              <span className={`season-ms-box${isAllChecked ? " on" : isPartial ? " partial" : ""}`}>
                {isAllChecked ? <Check size={11} strokeWidth={2.8} /> : isPartial ? <Minus size={11} strokeWidth={2.8} /> : null}
              </span>
              <span>{isAllChecked ? "取消全選" : "全選賽季"}</span>
            </button>
            <span className="season-ms-stat">
              {draftEmpty
                ? "未選（請勾選）"
                : isAllChecked
                  ? `全選 ${sorted.length} 個 · ${totalSelectedGames} 局`
                  : `已選 ${effectiveSet.size}/${sorted.length} · ${totalSelectedGames} 局`}
            </span>
          </div>
          <div className="season-ms-list">
            {sorted.map(s => {
              const checked = effectiveSet.has(s.season_id);
              return (
                <button
                  key={s.season_id}
                  type="button"
                  role="option"
                  aria-selected={checked}
                  className={`season-ms-row${checked ? " on" : ""}`}
                  onClick={() => toggle(s.season_id)}
                >
                  <span className={`season-ms-box${checked ? " on" : ""}`}>
                    {checked && <Check size={11} strokeWidth={2.8} />}
                  </span>
                  <span className="season-ms-info">
                    <span className="season-ms-name">{s.season_name || s.season_id}</span>
                    <span className="season-ms-meta">
                      {s.games} 局{s.start_date ? ` · ${s.start_date}~${s.end_date || ""}` : ""}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
