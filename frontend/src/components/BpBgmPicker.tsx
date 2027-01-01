import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, Music, Pause, Play, Trash2, Upload, Volume2, X } from "lucide-react";
import {
  BGM_GROUPS,
  BUILTIN_BGM_TRACKS,
  addCustomBgmFiles,
  findBgmTrack,
  getBgmSnapshot,
  loadCustomTracks,
  removeCustomBgmTrack,
  selectBgmTrack,
  setAutoPeakEnabled,
  setBgmVolume,
  startBgm,
  stopBgm,
  subscribeBgm,
  syncBgmPeakDuel,
} from "../utils/bpBgm";
import type { BgmGroupId } from "../utils/bpBgm";

interface BpBgmPickerProps {
  isPeakDuel?: boolean;
  gameKey?: string;
}

/** BP 轉播台背景音樂控制與選曲面板（5 首精選配樂 ＋ 6 大 KPL 賽季／賽事專屬分組 ＋ 巔峰對決自動切歌）。 */
export function BpBgmPicker({ isPeakDuel = false, gameKey = "" }: BpBgmPickerProps) {
  const [snap, setSnap] = useState(getBgmSnapshot);
  const [open, setOpen] = useState(false);
  const [activeGroup, setActiveGroup] = useState<BgmGroupId>("builtin");
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const unsub = subscribeBgm(setSnap);
    loadCustomTracks().catch(() => {});
    return () => { unsub(); stopBgm(); };
  }, []);

  useEffect(() => {
    syncBgmPeakDuel(isPeakDuel, gameKey);
  }, [isPeakDuel, gameKey, snap.playing, snap.autoPeak]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDoc); document.removeEventListener("keydown", onKey); };
  }, [open]);

  const cur = findBgmTrack(snap.trackId);
  const curGroupDef = BGM_GROUPS.find(g => g.id === activeGroup) || BGM_GROUPS[0];
  const groupCustomTracks = snap.customTracks.filter(t => t.group === activeGroup);
  const togglePlay = () => { if (snap.playing) stopBgm(); else startBgm(); };
  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    const targetGrp: BgmGroupId = activeGroup === "builtin" ? "s27_spring" : activeGroup;
    if (files && files.length) {
      await addCustomBgmFiles(files, targetGrp);
      setActiveGroup(targetGrp);
    }
    e.target.value = "";
  };

  return (
    <div ref={wrapRef} className="bp-bgm-wrap">
      <button
        type="button"
        className={`bp-tb-btn bp-bgm-play ${snap.playing ? "active" : ""}`}
        onClick={togglePlay}
        title={snap.playing ? `暫停：${cur.title}` : `播放：${cur.title}（語音時自動避讓）`}
        aria-label={snap.playing ? "暫停背景音樂" : "播放背景音樂"}
      >
        {snap.playing ? <Pause size={11} /> : <Play size={11} />}
        <Music size={11} />
      </button>
      <button
        type="button"
        className={`bp-tb-btn bp-bgm-sel ${open ? "active" : ""}`}
        onClick={() => setOpen(v => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="選擇 BP 背景音樂或匯入本機 KPL 曲目"
      >
        <span className="bp-bgm-cur">{cur.title}</span>
        <ChevronDown size={11} />
      </button>
      <input ref={inputRef} type="file" accept="audio/*" multiple hidden onChange={onFile} />
      {open && (
        <div className="bp-bgm-pop" role="dialog" aria-label="BP 背景音樂選曲面板">
          <div className="bp-bgm-pop-head">
            <b>BP 背景音樂</b>
            <button type="button" className="bp-bgm-x" onClick={() => setOpen(false)} aria-label="關閉選曲面板"><X size={13} /></button>
          </div>
          <div className="bp-bgm-vol">
            <Volume2 size={12} />
            <input
              type="range"
              min={0.05}
              max={1}
              step={0.01}
              value={snap.volume}
              aria-label="背景音樂音量"
              onChange={e => setBgmVolume(Number(e.target.value))}
            />
            <span>{Math.round(snap.volume * 100)}%</span>
          </div>
          <div className="bp-bgm-meta-row">
            <label className="bp-bgm-auto-chk">
              <input
                type="checkbox"
                checked={snap.autoPeak}
                onChange={e => setAutoPeakEnabled(e.target.checked)}
              />
              <span>巔峰對決自動切歌</span>
            </label>
            <span className="bp-bgm-hint">語音時自動降音</span>
          </div>
          {snap.peakAutoNotice && (
            <div className="bp-bgm-notice">已自動切換為巔峰對決 BGM，點選任意曲目即可手動換回</div>
          )}
          {snap.error && <div className="bp-bgm-err">{snap.error}</div>}
          <div className="bp-bgm-tabs" role="tablist" aria-label="BGM 賽季與賽事分組">
            {BGM_GROUPS.map(g => {
              const cnt = g.isBuiltin ? BUILTIN_BGM_TRACKS.length : snap.customTracks.filter(t => t.group === g.id).length;
              const isAct = activeGroup === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  role="tab"
                  aria-selected={isAct}
                  className={`bp-bgm-tab ${isAct ? "on" : ""} ${g.isPeak ? "peak" : ""}`}
                  onClick={() => setActiveGroup(g.id)}
                >
                  {g.label}
                  {cnt > 0 && <span className="bp-bgm-cnt">{cnt}</span>}
                </button>
              );
            })}
          </div>
          {curGroupDef.isBuiltin ? (
            <div className="bp-bgm-list" role="listbox" aria-label="內建配樂清單">
              {BUILTIN_BGM_TRACKS.map(t => {
                const active = t.id === cur.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    className={`bp-bgm-item ${active ? "on" : ""}`}
                    onClick={() => selectBgmTrack(t.id, true)}
                  >
                    <div className="bp-bgm-item-top">
                      <span className="bp-bgm-item-title" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>{active && snap.playing && <Play size={9} style={{ flexShrink: 0 }} />}{t.title}</span>
                      <span className="bp-bgm-tag">{t.tag}</span>
                    </div>
                    <div className="bp-bgm-sub">{t.subtitle}</div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="bp-bgm-list" role="listbox" aria-label={`${curGroupDef.label} 曲庫`}>
              {groupCustomTracks.length === 0 ? (
                <div className="bp-bgm-empty">
                  {curGroupDef.isPeak
                    ? "尚未匯入專屬曲目；打到 BO7 第 7 局時將自動改播內建「巔峰死鬥」。"
                    : `尚未匯入「${curGroupDef.label}」曲目，可多選本機 MP3/WAV/M4A 永久保存於此分組。`}
                </div>
              ) : groupCustomTracks.map(t => {
                const active = t.id === cur.id;
                return (
                  <div key={t.id} className={`bp-bgm-item custom ${active ? "on" : ""}`}>
                    <button type="button" className="bp-bgm-custom-btn" onClick={() => selectBgmTrack(t.id, true)}>
                      <span className="bp-bgm-item-title" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>{active && snap.playing && <Play size={9} style={{ flexShrink: 0 }} />}{t.title}</span>
                      <span className="bp-bgm-tag">本機</span>
                    </button>
                    <button
                      type="button"
                      className="bp-bgm-del"
                      aria-label={`刪除 ${t.title}`}
                      onClick={() => { removeCustomBgmTrack(t.id).catch(() => {}); }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
          <button type="button" className="bp-bgm-import" onClick={() => inputRef.current?.click()}>
            <Upload size={12} /> {curGroupDef.isBuiltin ? "匯入本機 KPL 音樂（可多選 · 永久保存）" : `匯入至「${curGroupDef.label}」（永久保存）`}
          </button>
          <div className="bp-bgm-credit">內建配樂：Kevin MacLeod (CC-BY 4.0) · 本機匯入僅存於瀏覽器</div>
        </div>
      )}
    </div>
  );
}
