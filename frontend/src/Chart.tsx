import React, { useEffect, useRef, useState } from "react";
import { toSimplified, toTraditionalUi } from "./locale";

declare global {
  interface Window { echarts: any }
}

function isLightTheme(): boolean {
  return document.documentElement.getAttribute("data-theme") === "light";
}

function isSimplifiedLang(): boolean {
  return document.documentElement.getAttribute("lang") === "zh-Hans";
}

function localizeOption(obj: any, lang: "zh-Hans" | "zh-Hant"): any {
  const conv = lang === "zh-Hans" ? toSimplified : toTraditionalUi;
  if (typeof obj === "string") return conv(obj);
  if (Array.isArray(obj)) return obj.map(item => localizeOption(item, lang));
  if (obj && typeof obj === "object") {
    const out: any = {};
    for (const [k, v] of Object.entries(obj)) {
      // 保留 function (如 formatter) 與顏色/樣式鍵不做轉換
      if (typeof v === "function" || k === "color" || k === "backgroundColor" || k === "borderColor" || k === "type") {
        out[k] = v;
      } else {
        out[k] = localizeOption(v, lang);
      }
    }
    return out;
  }
  return obj;
}

function adaptTheme(option: any, light: boolean): any {
  if (!light || !option) return option;
  const fixAxis = (ax: any) => {
    if (!ax) return ax;
    if (Array.isArray(ax)) return ax.map(fixAxis);
    return {
      ...ax,
      axisLine: { ...(ax.axisLine || {}), lineStyle: { color: "#cbd5e1" } },
      axisLabel: { ...(ax.axisLabel || {}), color: "#475569" },
      nameTextStyle: { ...(ax.nameTextStyle || {}), color: "#475569" },
      splitLine: ax.splitLine?.show === false ? ax.splitLine : { lineStyle: { color: "rgba(148,163,184,.35)" } },
    };
  };
  return {
    ...option,
    xAxis: fixAxis(option.xAxis),
    yAxis: fixAxis(option.yAxis),
    tooltip: option.tooltip
      ? { ...option.tooltip, backgroundColor: "#ffffff", borderColor: "#cbd5e1", textStyle: { color: "#16202e", fontSize: 12 } }
      : option.tooltip,
    legend: option.legend
      ? { ...option.legend, textStyle: { ...(option.legend.textStyle || {}), color: "#475569" } }
      : option.legend,
    radar: option.radar
      ? {
          ...option.radar,
          axisName: { ...(option.radar.axisName || {}), color: "#475569" },
          splitLine: { lineStyle: { color: "rgba(148,163,184,.45)" } },
          axisLine: { lineStyle: { color: "rgba(148,163,184,.45)" } },
        }
      : option.radar,
  };
}

/** ECharts 包裝元件（本地 vendor 檔，自動跟隨深淺色主題）。 */
export default function Chart({
  option, height = 320, onClick, className,
}: {
  option: any;
  height?: number;
  onClick?: (params: any) => void;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const inst = useRef<any>(null);
  const [light, setLight] = useState(isLightTheme);
  const [simp, setSimp] = useState(isSimplifiedLang);

  useEffect(() => {
    const obs = new MutationObserver(() => {
      setLight(isLightTheme());
      setSimp(isSimplifiedLang());
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "lang"] });
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!ref.current) return;
    const ec = (window as any).echarts;
    if (!ec) return;
    if (!inst.current) {
      inst.current = ec.init(ref.current, null, { renderer: "canvas" });
    }
    const themed = adaptTheme(option, light);
    inst.current.setOption(localizeOption(themed, simp ? "zh-Hans" : "zh-Hant"), true);
    requestAnimationFrame(() => inst.current?.resize());
    if (onClick) {
      inst.current.off("click");
      inst.current.on("click", onClick);
    }
  }, [option, onClick, light, simp]);

  useEffect(() => {
    const onResize = () => inst.current?.resize();
    window.addEventListener("resize", onResize);
    let ro: ResizeObserver | null = null;
    if (ref.current && typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => inst.current?.resize());
      ro.observe(ref.current);
    }
    return () => {
      window.removeEventListener("resize", onResize);
      ro?.disconnect();
      inst.current?.dispose();
      inst.current = null;
    };
  }, []);

  return <div ref={ref} className={className} style={{ width: "100%", height }} />;
}

export const darkAxis = {
  axisLine: { lineStyle: { color: "rgba(226,232,240,.14)" } },
  axisLabel: { color: "#8694a8", fontSize: 11 },
  nameTextStyle: { color: "#8694a8", fontSize: 11, padding: [0, 0, 4, 0] },
  splitLine: { lineStyle: { color: "rgba(226,232,240,.08)", type: "dashed" } },
};

export const tooltipStyle = {
  backgroundColor: "rgba(15, 19, 27, 0.96)",
  borderColor: "rgba(226,232,240,.16)",
  borderWidth: 1,
  padding: [10, 14],
  textStyle: { color: "#edf1f7", fontSize: 12 },
};
