import { fmtPct, fmtNum } from "../api";

export interface BpPhaseSummary {
  total: number;
  b1: number; // hands 1-4
  p1: number; // hands 5-10
  b2: number; // hands 11-16
  p2: number; // hands 17-20
  banTotal: number;
  pickTotal: number;
  dominantTag: string;
  dominantDetail: string;
}

export function summarizeBpPhases(bpPositions: any[] | null | undefined): BpPhaseSummary {
  let b1 = 0, p1 = 0, b2 = 0, p2 = 0;
  (bpPositions || []).forEach((x: any) => {
    const h = Number(x?.hand || 0);
    const c = Number(x?.c || 0);
    if (h >= 1 && h <= 4) b1 += c;
    else if (h >= 5 && h <= 10) p1 += c;
    else if (h >= 11 && h <= 16) b2 += c;
    else if (h >= 17 && h <= 20) p2 += c;
  });
  const total = b1 + p1 + b2 + p2;
  const banTotal = b1 + b2;
  const pickTotal = p1 + p2;

  if (total === 0) {
    return { total, b1, p1, b2, p2, banTotal, pickTotal, dominantTag: "無時序樣本", dominantDetail: "目前尚無具完整 20 手時序的對局統計" };
  }
  const pct = (v: number) => `${((v / total) * 100).toFixed(0)}%`;
  const ranked: [string, number, string][] = [
    ["一輪高優 Ban 位", b1, `一輪 Ban（#1–#4）佔 ${pct(b1)}（${b1}/${total}）`],
    ["一輪核心首搶", p1, `一輪 Pick（#5–#10）佔 ${pct(p1)}（${p1}/${total}）`],
    ["二輪針對 Ban 位", b2, `二輪 Ban（#11–#16）佔 ${pct(b2)}（${b2}/${total}）`],
    ["二輪後手 Counter 位", p2, `二輪 Pick（#17–#20）佔 ${pct(p2)}（${p2}/${total}）`],
  ];
  ranked.sort((a, b) => b[1] - a[1]);

  return {
    total, b1, p1, b2, p2, banTotal, pickTotal,
    dominantTag: ranked[0][0],
    dominantDetail: ranked[0][2],
  };
}

export async function copyTextSafely(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function downloadMarkdownFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".md") ? filename : `${filename}.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildHeroBrief(d: any): string {
  const wr = d.winrate || {};
  const ph = summarizeBpPhases(d.bp_positions);
  const syn = (d.synergy || []).filter((s: any) => (s.n || 0) >= 5).slice(0, 3);
  const synFallback = syn.length ? syn : (d.synergy || []).slice(0, 3);
  const worst = (d.counters?.worst || []).slice(0, 3);
  const bestTeams = (d.teams || []).filter((t: any) => (t.n || 0) >= 3).slice(0, 3);

  const lines: string[] = [
    `# KPL 英雄賽訓備戰手冊｜${d.hero_name}${d.lane ? `（${d.lane}）` : ""}`,
    `- 實戰勝率：${fmtPct(wr.rate)}（95% CI ${fmtPct(wr.ci_low)}–${fmtPct(wr.ci_high)}，收縮勝率 ${fmtPct(wr.shrunk)}）`,
    `- 選禁熱度：出場 ${d.pick} 局（${fmtPct(d.pick_rate)}）｜被 Ban ${d.ban} 局（${fmtPct(d.ban_rate)}）｜首 Ban ${d.first_ban} 次｜首搶 ${d.first_pick} 次`,
    `- 藍紅邊表現：藍方 ${fmtPct(d.blue?.winrate?.rate)}（n=${d.blue?.pick ?? 0}）vs 紅方 ${fmtPct(d.red?.winrate?.rate)}（n=${d.red?.pick ?? 0}）`,
  ];
  if (d.model) {
    lines.push(`- 梯隊強度：${d.model_tier?.tier || "—"}（強度 ${fmtNum(d.model.strength, 1)}，聯盟平均 = 50）`);
  }
  lines.push(`- BP 輪次定位：${ph.dominantTag}（${ph.dominantDetail}）`);
  if (synFallback.length) {
    lines.push("## 推薦搭配搭檔");
    synFallback.forEach((s: any) => {
      const partner = s.hero_a === d.hero_id ? s.hero_b_name : s.hero_a_name;
      lines.push(`- ${partner}：同隊 ${s.n} 場，勝率 ${fmtPct(s.rate)}（95% CI ${fmtPct(s.ci_low)}–${fmtPct(s.ci_high)}）`);
    });
  }
  if (worst.length) {
    lines.push("## 反制對策（較難打的對手）");
    worst.forEach((c: any) => {
      lines.push(`- 對手 ${c.vs_name}：交手 ${c.n} 場，我方勝率 ${fmtPct(c.rate)}`);
    });
  }
  if (bestTeams.length) {
    lines.push("## 絕活戰隊參考");
    bestTeams.forEach((t: any) => {
      lines.push(`- ${t.team}：${t.w} 勝 ${t.n - t.w} 負（${t.n} 場，勝率 ${fmtPct(t.winrate?.rate)}）`);
    });
  }
  return lines.join("\n");
}

export function buildPrematchBrief(ta: string, tb: string, blueSide: "A" | "B", reportRes: any): string {
  const blueTeam = blueSide === "A" ? ta : tb;
  const redTeam = blueSide === "A" ? tb : ta;
  const lines: string[] = [
    `# KPL 賽前分析報告｜${blueTeam}（藍方）vs ${redTeam}（紅方）`,
    "",
  ];
  (reportRes?.sections || []).forEach((s: any) => {
    lines.push(`## ${s.title}`);
    (s.lines || []).forEach((ln: string) => lines.push(`- ${ln}`));
    lines.push("");
  });
  return lines.join("\n").trim();
}

export function buildReviewBrief(gameMeta: any, reviewRes: any): string {
  const title = gameMeta
    ? `${gameMeta.date} 第 ${(gameMeta.idx ?? 0) + 1} 局｜${gameMeta.blue_team} vs ${gameMeta.red_team}`
    : "KPL 對局賽後復盤";
  const lines: string[] = [`# ${title}`, ""];
  if (reviewRes?.summary?.length) {
    lines.push("## 復盤摘要");
    reviewRes.summary.forEach((s: string) => lines.push(`- ${s}`));
    lines.push("");
  }
  if (reviewRes?.key_swings?.length) {
    lines.push("## 關鍵轉折手");
    reviewRes.key_swings.forEach((s: any) => {
      const sign = (s.delta ?? 0) > 0 ? "+" : "";
      lines.push(`- 第 ${s.hand} 手 ${s.hero}（${s.side === "B" ? "藍方" : "紅方"}）：${sign}${((s.delta ?? 0) * 100).toFixed(1)}pp`);
    });
  }
  return lines.join("\n").trim();
}
