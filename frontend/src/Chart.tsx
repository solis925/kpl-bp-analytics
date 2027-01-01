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
      if (k === "formatter" && typeof v === "function") {
        out[k] = (...args: any[]) => {
          const res = (v as any)(...args);
          return typeof res === "string" ? conv(res) : res;
        };
      } else if (typeof v === "function" || k === "color" || k === "backgroundColor" || k === "borderColor" || k === "type" || k === "fontFamily" || k === "borderType" || k === "position") {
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
  if (!option) return option;
  if (!light) return option;
  const fixAxis = (ax: any) => {
    if (!ax) return ax;
    if (Array.isArray(ax)) return ax.map(fixAxis);
    return {
      ...ax,
      axisLine: { ...(ax.axisLine || {}), lineStyle: { color: "#cbd3de" } },
      axisLabel: { ...(ax.axisLabel || {}), color: "#56657a" },
      nameTextStyle: { ...(ax.nameTextStyle || {}), color: "#56657a" },
      splitLine: ax.splitLine?.show === false
        ? ax.splitLine
        : { lineStyle: { color: "rgba(100,116,139,.22)", type: "dashed" } },
    };
  };
  const fixSeries = (ser: any) => {
    if (!Array.isArray(ser)) return ser;
    return ser.map((s: any) => {
      if (!s || typeof s !== "object") return s;
      const next: any = { ...s };
      if (s.label?.color) {
        next.label = { ...s.label, color: "#435063" };
      }
      if (s.type === "heatmap" && s.emphasis?.itemStyle?.borderColor === "#fff") {
        next.emphasis = { ...s.emphasis, itemStyle: { ...s.emphasis.itemStyle, borderColor: "#121821" } };
      }
      return next;
    });
  };
  const fixVisualMap = (vm: any) => {
    if (!vm) return vm;
    return {
      ...vm,
      textStyle: { ...(vm.textStyle || {}), color: "#435063" },
      inRange: vm.inRange?.color
        ? {
            ...vm.inRange,
            color: vm.inRange.color.map((c: string) =>
              c === "#3a4353" || c === "#1a212c" ? "#e2e6ec" : c
            ),
          }
        : vm.inRange,
    };
  };
  return {
    ...option,
    xAxis: fixAxis(option.xAxis),
    yAxis: fixAxis(option.yAxis),
    series: fixSeries(option.series),
    visualMap: fixVisualMap(option.visualMap),
    tooltip: option.tooltip
      ? {
          ...option.tooltip,
          backgroundColor: "#ffffff",
          borderColor: "#cbd3de",
          textStyle: { color: "#121821", fontSize: 12 },
        }
      : option.tooltip,
    legend: option.legend
      ? { ...option.legend, textStyle: { ...(option.legend.textStyle || {}), color: "#435063" } }
      : option.legend,
    radar: option.radar
      ? {
          ...option.radar,
          axisName: { ...(option.radar.axisName || {}), color: "#435063" },
          splitLine: { lineStyle: { color: "rgba(100,116,139,.32)" } },
          axisLine: { lineStyle: { color: "rgba(100,116,139,.32)" } },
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
  const [ecReady, setEcReady] = useState(() => typeof window !== "undefined" && Boolean((window as any).echarts));

  useEffect(() => {
    if (ecReady) return;
    const onReady = () => setEcReady(true);
    window.addEventListener("kpl-echarts-ready", onReady, { once: true });
    if ((window as any).echarts) setEcReady(true);
    return () => window.removeEventListener("kpl-echarts-ready", onReady);
  }, [ecReady]);

  useEffect(() => {
    const obs = new MutationObserver(() => {
      setLight(isLightTheme());
      setSimp(isSimplifiedLang());
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "lang"] });
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!ref.current || !ecReady) return;
    const ec = (window as any).echarts;
    if (!ec) return;
    if (!inst.current) {
      inst.current = ec.init(ref.current, null, { renderer: "canvas" });
    }
    const themed = adaptTheme(option, light);
    inst.current.setOption(localizeOption(themed, simp ? "zh-Hans" : "zh-Hant"), true);
    const raf = requestAnimationFrame(() => inst.current?.resize());
    inst.current.off("click");
    if (onClick) {
      inst.current.on("click", onClick);
    }
    return () => cancelAnimationFrame(raf);
  }, [option, onClick, light, simp, ecReady]);

  useEffect(() => {
    let rafId = 0;
    const scheduleResize = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        inst.current?.resize();
      });
    };
    window.addEventListener("resize", scheduleResize);
    let ro: ResizeObserver | null = null;
    if (ref.current && typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(scheduleResize);
      ro.observe(ref.current);
    }
    return () => {
      window.removeEventListener("resize", scheduleResize);
      ro?.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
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
