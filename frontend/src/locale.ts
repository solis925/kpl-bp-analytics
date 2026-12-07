/** 全站繁體／簡體中文即時切換（默認繁體中文 zh-Hant）。
 * 雙向支援：zh-Hant 時自動將後端動態簡體詞彙／英雄名安全轉為正體中文（保留多對一正確用字如「后羿」）；
 * zh-Hans 時無損切換為簡體中文。
 */

export type Lang = "zh-Hant" | "zh-Hans";
const STORAGE_KEY = "kpl_lang";

const TRAD = "並乾亂亞佈佔併來係俠個備傳傷傾僅價儀優儲兇內兩冊別刪則剋剛劉動務勝勢勵區協參吒問啟單嚴圍圖團執報場塊壓夠夢奪孫學實寫寬將專尋對導層屬巔帳帶幫幾庫廈廣張強彈後徑從復徵愛態慣慶憶應懲戰戶掛採換損搖搶擁擇擊據擬擴擺敗敵數斷於時暫暱曉會東條楊業極構標樣機橫檔檢檻欄權歷歸殘殺決沒況洩淺減測湊準溫滾滿漢濟瀾為無熱營狀獎獨獻現瑤環產畫異當疊發盡盤確碼礎稱積穩競筆節範篩簡簽籤紀紅紋納純級細終組結絕絡給統綁經綜綠維網線緣編緩練縮縱總績續罰習聯聲職臨與舊莊萊萬葉蒼蓋薦藍蘇蘭處虛號術補裝裡製複見規視親覺覽觸計訊訓記設許診註評詢試話該詳認語誠誤說調請論諸謀證識議讀變讓豬貝負貢貼資賦賴賽贏趙趨軍軟軸較載輔輪輯輸轉這連進運過達遠適選還邊邏釋針銷錄錢錯鍵鍾鎖鎧鏈鏡鐘長門閉開間關陣隊階際隨隱隻雙雜離難雲電靜響頁頂項順須預頓領頭頻題額類顧顯風餘馬駐驅驗體魯麼黃點齊龍";
const SIMP = "并干乱亚布占并来系侠个备传伤倾仅价仪优储凶内两册别删则克刚刘动务胜势励区协参咤问启单严围图团执报场块压够梦夺孙学实写宽将专寻对导层属巅帐带帮几库厦广张强弹后径从复征爱态惯庆忆应惩战户挂采换损摇抢拥择击据拟扩摆败敌数断于时暂昵晓会东条杨业极构标样机横档检槛栏权历归残杀决没况泄浅减测凑准温滚满汉济澜为无热营状奖独献现瑶环产画异当叠发尽盘确码础称积稳竞笔节范筛简签签纪红纹纳纯级细终组结绝络给统绑经综绿维网线缘编缓练缩纵总绩续罚习联声职临与旧庄莱万叶苍盖荐蓝苏兰处虚号术补装里制复见规视亲觉览触计讯训记设许诊注评询试话该详认语诚误说调请论诸谋证识议读变让猪贝负贡贴资赋赖赛赢赵趋军软轴较载辅轮辑输转这连进运过达远适选还边逻释针销录钱错键钟锁铠链镜钟长门闭开间关阵队阶际随隐只双杂离难云电静响页顶项顺须预顿领头频题额类顾显风余马驻驱验体鲁么黄点齐龙";

// 多對一繁簡消歧字（避免轉繁錯字如 后/後、发/發髮、干/乾幹、只/隻、面/麵、台/臺、么/麼）
const AMBIGUOUS_SIMP = new Set(["后", "发", "干", "只", "面", "台", "么", "系", "划", "复", "里", "征", "钟", "余", "斗", "松", "历", "冲", "准", "尽", "云", "板"]);

// 介面常見後端簡體詞彙精準轉繁（不強行改動資料庫原生英雄/戰隊名，避免連結與測試名分裂）
const UI_PHRASE_S2T: [RegExp, string][] = [
  [/真实KPL判决/g, "真實KPL判決"],
  [/总决赛/g, "總決賽"],
  [/季后赛/g, "季後賽"],
  [/常规赛/g, "常規賽"],
  [/卡位赛/g, "卡位賽"],
  [/突围赛/g, "突圍賽"],
  [/淘汰赛/g, "淘汰賽"],
  [/挑战者杯/g, "挑戰者盃"],
  [/周年庆/g, "週年慶"],
  [/胜者组/g, "勝者組"],
  [/败者组/g, "敗者組"],
  [/发育路/g, "發育路"],
  [/对抗路/g, "對抗路"],
  [/双方/g, "雙方"],
  [/均势/g, "均勢"],
  [/略占优/g, "略佔優"],
  [/占优/g, "佔優"],
  [/优势/g, "優勢"],
  [/劣势/g, "劣勢"],
  [/接近/g, "接近"],
  [/胜/g, "勝"],
];

const EXTRA_S2T: Record<string, string> = {
  "艳": "豔", "约": "約", "诺": "諾", "亚": "亞", "满": "滿", "奥": "奧",
  "怀": "懷", "蝉": "蟬", "缨": "纓", "吕": "呂", "飞": "飛", "决": "決",
  "赛": "賽", "实": "實", "胜": "勝", "负": "負", "战": "戰", "队": "隊",
  "对": "對", "判": "判", "优": "優", "势": "勢", "竞": "競", "会": "會",
  "隐": "隱", "鲁": "魯", "张": "張", "刘": "劉", "马": "馬", "孙": "孫",
  "关": "關", "诸": "諸", "达": "達", "瑶": "瑤", "兰": "蘭", "苍": "蒼",
  "缘": "緣", "苏": "蘇", "东": "東", "杨": "楊", "铠": "鎧", "镜": "鏡",
  "梦": "夢", "广": "廣", "济": "濟", "汉": "漢", "长": "長", "电": "電",
  "游": "遊", "无": "無",
};

const EXTRA_T2S: Record<string, string> = {
  "兒": "儿", "盧": "卢", "發": "发", "臺": "台", "奧": "奥", "奼": "姹",
  "婭": "娅", "師": "师", "權": "权", "傑": "杰", "禪": "禅", "羅": "罗",
  "臏": "膑", "鐵": "铁", "韓": "韩", "頗": "颇", "裏": "里", "總": "总",
  "鍾": "钟", "鐘": "钟", "飛": "飞", "諸": "诸", "諾": "诺", "豔": "艳",
  "約": "约", "滿": "满", "懷": "怀", "蟬": "蝉", "纓": "缨", "呂": "吕",
  "亞": "亚", "凱": "凯", "雲": "云", "宮": "宫", "莊": "庄",
};

const T2S = new Map<string, string>();
const S2T = new Map<string, string>();
for (let i = 0; i < TRAD.length; i++) {
  T2S.set(TRAD[i], SIMP[i]);
  if (!AMBIGUOUS_SIMP.has(SIMP[i]) && !S2T.has(SIMP[i])) {
    S2T.set(SIMP[i], TRAD[i]);
  }
}
for (const [s, t] of Object.entries(EXTRA_S2T)) {
  S2T.set(s, t);
  if (!T2S.has(t)) T2S.set(t, s);
}
for (const [t, s] of Object.entries(EXTRA_T2S)) {
  T2S.set(t, s);
}

export function toSimplified(input: string): string {
  if (!input) return input;
  let out = "";
  let changed = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const rep = T2S.get(ch);
    if (rep) {
      out += rep;
      changed = true;
    } else {
      out += ch;
    }
  }
  return changed ? out : input;
}

/** 供搜尋欄做繁簡雙向關鍵字匹配。 */
export function toTraditional(input: string): string {
  if (!input) return input;
  let s = input;
  for (const [re, rep] of UI_PHRASE_S2T) {
    s = s.replace(re, rep);
  }
  let out = "";
  let changed = s !== input;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    const rep = S2T.get(ch);
    if (rep) {
      out += rep;
      if (rep !== ch) changed = true;
    } else {
      out += ch;
    }
  }
  return changed ? out : input;
}

/** 僅轉換後端回傳的賽段／分路／判決等簡體 UI 詞彙為繁體，保留英雄與戰隊原生名稱一致。 */
export function toTraditionalUi(input: string): string {
  if (!input) return input;
  let s = input;
  for (const [re, rep] of UI_PHRASE_S2T) {
    s = s.replace(re, rep);
  }
  return s;
}

const origText = new WeakMap<Text, string>();
const origAttr = new WeakMap<Element, Record<string, string>>();
let currentLang: Lang = (localStorage.getItem(STORAGE_KEY) === "zh-Hans" ? "zh-Hans" : "zh-Hant");
let observer: MutationObserver | null = null;
let origDocTitle: string | null = null;
let updating = false;

export function getLang(): Lang {
  return currentLang;
}

function convertByLang(str: string, lang: Lang): string {
  return lang === "zh-Hans" ? toSimplified(str) : toTraditionalUi(str);
}

function applyTextNode(node: Text, lang: Lang) {
  const val = node.nodeValue;
  if (!val) return;
  const prevOrig = origText.get(node);
  if (prevOrig === undefined) {
    origText.set(node, val);
  } else if (convertByLang(prevOrig, lang) !== val && toSimplified(prevOrig) !== val && toTraditionalUi(prevOrig) !== val) {
    origText.set(node, val);
  }
  const base = origText.get(node) ?? val;
  const target = convertByLang(base, lang);
  if (target !== val) {
    node.nodeValue = target;
  }
}

function applyElementAttrs(el: Element, lang: Lang) {
  if (el.hasAttribute("data-no-i18n")) return;
  for (const attr of ["placeholder", "title"]) {
    const v = el.getAttribute(attr);
    if (!v) continue;
    let rec = origAttr.get(el);
    if (!rec) { rec = {}; origAttr.set(el, rec); }
    if (rec[attr] === undefined || (toSimplified(rec[attr]) !== v && toTraditionalUi(rec[attr]) !== v)) {
      rec[attr] = v;
    }
    const conv = convertByLang(rec[attr], lang);
    if (conv !== v) el.setAttribute(attr, conv);
  }
}

function walk(root: Node, lang: Lang) {
  if (root.nodeType === Node.TEXT_NODE) {
    const p = root.parentElement;
    if (p && (p.tagName === "SCRIPT" || p.tagName === "STYLE" || p.closest("[data-no-i18n]"))) return;
    applyTextNode(root as Text, lang);
    return;
  }
  if (root.nodeType === Node.ELEMENT_NODE) {
    const el = root as Element;
    if (el.tagName === "SCRIPT" || el.tagName === "STYLE" || el.hasAttribute("data-no-i18n")) return;
    applyElementAttrs(el, lang);
  }
  const children = root.childNodes;
  for (let i = 0; i < children.length; i++) {
    walk(children[i], lang);
  }
}

export function applyLang(lang: Lang) {
  currentLang = lang;
  localStorage.setItem(STORAGE_KEY, lang);
  document.documentElement.setAttribute("lang", lang);

  if (origDocTitle === null) origDocTitle = document.title;
  document.title = convertByLang(origDocTitle, lang);

  updating = true;
  try {
    const root = document.getElementById("root") || document.body;
    if (root) walk(root, lang);
  } finally {
    updating = false;
  }

  if (!observer) {
    observer = new MutationObserver((muts) => {
      if (updating) return;
      updating = true;
      try {
        for (const m of muts) {
          if (m.type === "characterData" && m.target.nodeType === Node.TEXT_NODE) {
            walk(m.target, currentLang);
          } else if (m.type === "childList") {
            m.addedNodes.forEach((n) => walk(n, currentLang));
          }
        }
      } finally {
        updating = false;
      }
    });
    const root = document.getElementById("root") || document.body;
    if (root) {
      observer.observe(root, { childList: true, subtree: true, characterData: true });
    }
  }
}
