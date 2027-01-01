/** 全站簡體／繁體中文即時切換（默認簡體中文 zh-Hans）。
 * 雙向支援：zh-Hans 時無損切換為純正簡體中文；
 * zh-Hant 時自動將後端動態簡體詞彙安全轉為正體中文（保留專有名詞如「后羿」）。
 */

export type Lang = "zh-Hans" | "zh-Hant";
const STORAGE_KEY = "kpl_lang_v2";

const TRAD = "並乾亂亞佈佔併來係俠個備傳傷傾僅價儀優儲兇內兩冊別刪則剋剛劉動務勝勢勵區協參問啟單嚴圍圖團執報場塊壓夠夢奪孫學實寫寬將專尋對導層屬巔帳帶幫幾庫廈廣張強彈後徑從復徵愛態慣慶憶應懲戰戶掛採換損搖搶擁擇擊據擬擴擺敗敵數斷於時暫暱曉會東條楊業極構標樣機橫檔檢檻欄權歷歸殘殺決沒況洩淺減測湊準溫滾滿漢濟瀾為無熱營狀獎獨獻現瑤環產畫異當疊發盡盤確碼礎稱積穩競筆節範篩簡簽籤紀紅紋納純級細終組結絕絡給統綁經綜綠維網線緣編緩練縮縱總績續罰習聯聲職臨與舊莊萊萬葉蒼蓋薦藍蘇蘭處虛號術補裝裡製複見規視親覺覽觸計訊訓記設許診註評詢試話該詳認語誠誤說調請論諸謀證識議讀變讓豬貝負貢貼資賦賴賽贏趙趨軍軟軸較載輔輪輯輸轉這連進運過達遠適選還邊邏釋針銷錄錢錯鍵鍾鎖鎧鏈鏡鐘長門閉開間關陣隊階際隨隱隻雙雜離難雲電靜響頁頂項順須預頓領頭頻題額類顧顯風餘馬駐驅驗體魯麼黃點齊龍";
const SIMP = "并干乱亚布占并来系侠个备传伤倾仅价仪优储凶内两册别删则克刚刘动务胜势励区协参问启单严围图团执报场块压够梦夺孙学实写宽将专寻对导层属巅账带帮几库厦广张强弹后径从复征爱态惯庆忆应惩战户挂采换损摇抢拥择击据拟扩摆败敌数断于时暂昵晓会东条杨业极构标样机横档检槛栏权历归残杀决没况泄浅减测凑准温滚满汉济澜为无热营状奖独献现瑶环产画异当叠发尽盘确码础称积稳竞笔节范筛简签签纪红纹纳纯级细终组结绝络给统绑经综绿维网线缘编缓练缩纵总绩续罚习联声职临与旧庄莱万叶苍盖荐蓝苏兰处虚号术补装里制复见规视亲觉览触计讯训记设许诊注评询试话该详认语诚误说调请论诸谋证识议读变让猪贝负贡贴资赋赖赛赢赵趋军软轴较载辅轮辑输转这连进运过达远适选还边逻释针销录钱错键钟锁铠链镜钟长门闭开间关阵队阶际随隐只双杂离难云电静响页顶项顺须预顿领头频题额类顾显风余马驻驱验体鲁么黄点齐龙";

// 多對一繁簡消歧字（避免轉繁錯字如 后/後、发/發髮、干/乾幹、只/隻、面/麵、台/臺、么/麼）
const AMBIGUOUS_SIMP = new Set(["后", "发", "干", "只", "面", "台", "么", "系", "划", "复", "里", "征", "钟", "余", "斗", "松", "历", "冲", "准", "尽", "云", "板"]);

// 介面常見後端簡體詞彙精準轉繁（不強行改動資料庫原生英雄/戰隊名，避免連結與測試名分裂）
const UI_PHRASE_S2T: [RegExp, string][] = [
  [/真实KPL模型/g, "真實KPL模型"],
  [/真实KPL判决/g, "真實KPL判決"],
  [/总决赛/g, "總決賽"],
  [/季后赛/g, "季後賽"],
  [/常规赛/g, "常規賽"],
  [/卡位赛/g, "卡位賽"],
  [/突围赛/g, "突圍賽"],
  [/淘汰赛/g, "淘汰賽"],
  [/挑战者杯/g, "挑戰者盃"],
  [/擂台赛/g, "擂臺賽"],
  [/附加赛阶段/g, "附加賽階段"],
  [/附加赛/g, "附加賽"],
  [/单败淘汰赛/g, "單敗淘汰賽"],
  [/双败淘汰赛/g, "雙敗淘汰賽"],
  [/单败/g, "單敗"],
  [/双败/g, "雙敗"],
  [/决赛/g, "決賽"],
  [/第一轮/g, "第一輪"],
  [/第二轮/g, "第二輪"],
  [/第三轮/g, "第三輪"],
  [/春季赛/g, "春季賽"],
  [/夏季赛/g, "夏季賽"],
  [/秋季赛/g, "秋季賽"],
  [/冬季赛/g, "冬季賽"],
  [/赛季/g, "賽季"],
  [/阶段/g, "階段"],
  [/周年庆/g, "週年慶"],
  [/胜者组/g, "勝者組"],
  [/败者组/g, "敗者組"],
  [/发育路/g, "發育路"],
  [/对抗路/g, "對抗路"],
  [/游走/g, "遊走"],
  [/蓝方/g, "藍方"],
  [/红方/g, "紅方"],
  [/双方/g, "雙方"],
  [/阵容/g, "陣容"],
  [/预测/g, "預測"],
  [/对战/g, "對戰"],
  [/对抗/g, "對抗"],
  [/回放/g, "回放"],
  [/败方/g, "敗方"],
  [/选边/g, "選邊"],
  [/统计/g, "統計"],
  [/胜率/g, "勝率"],
  [/出场/g, "出場"],
  [/禁用/g, "禁用"],
  [/热度/g, "熱度"],
  [/加载中/g, "載入中"],
  [/数据加载中/g, "資料載入中"],
  [/语音/g, "語音"],
  [/对齐五路/g, "對齊五路"],
  [/对阵海报/g, "對陣海報"],
  [/仅可用/g, "僅可用"],
  [/均势/g, "均勢"],
  [/略占优/g, "略佔優"],
  [/占优/g, "佔優"],
  [/优势/g, "優勢"],
  [/劣势/g, "劣勢"],
  [/低／零样本/g, "低／零樣本"],
  [/接近/g, "接近"],
  [/巅峰对决已解禁全局/g, "巔峰對決已解禁全局"],
  [/所有英雄可自由盲选/g, "所有英雄可自由盲選"],
  [/巅峰对决开牌中/g, "巔峰對決開牌中"],
  [/巅峰对决/g, "巔峰對決"],
  [/系列赛/g, "系列賽"],
  [/我方已选/g, "我方已選"],
  [/对方已选/g, "對方已選"],
  [/双方已选/g, "雙方已選"],
  [/蓝方已选/g, "藍方已選"],
  [/红方已选/g, "紅方已選"],
  [/敌用/g, "敵用"],
  [/双用/g, "雙用"],
  [/蓝用/g, "藍用"],
  [/红用/g, "紅用"],
  [/我用/g, "我用"],
  [/参谋计算中/g, "參謀計算中"],
  [/计算中/g, "計算中"],
  [/处理中/g, "處理中"],
  [/锁定操作中/g, "鎖定操作中"],
  [/建立对局中/g, "建立對局中"],
  [/结算中/g, "結算中"],
  [/场/g, "場"],
  [/胜/g, "勝"],
];

const EXTRA_T2S_AUDIT: Record<string, string> = {
  "匯": "汇", "盃": "杯", "韻": "韵", "盤": "盘", "齊": "齐",
  "側": "侧", "們": "们", "瀏": "浏", "覽": "览", "訂": "订", "謝": "谢",
  "費": "费", "遊": "游", "饋": "馈", "驟": "骤", "榮": "荣", "樂": "乐",
  "歡": "欢", "桿": "杆", "觀": "观", "緋": "绯", "繼": "继", "約": "约",
  "蒼": "苍", "蘇": "苏", "蟬": "蝉", "隱": "隐", "簡": "简", "競": "竞",
  "長": "长", "隊": "队", "馬": "马", "漢": "汉", "廣": "广", "慶": "庆",
  "莊": "庄", "鄉": "乡", "俠": "侠", "復": "复", "係": "系", "準": "准",
  "盡": "尽", "沖": "冲", "鬆": "松", "曆": "历", "歷": "历", "後": "后",
  "雲": "云", "繪": "绘", "鎖": "锁", "載": "载", "疊": "叠",
  "靜": "静", "濾": "滤", "儀": "仪", "響": "响", "鍵": "键", "訊": "讯",
  "顯": "显", "組": "组", "樣": "样", "條": "条", "還": "还", "對": "对",
  "檢": "检", "視": "视", "個": "个", "導": "导", "橫": "横",
  "兩": "两", "暫": "暂", "單": "单", "雙": "双", "邊": "边", "線": "线",
  "圖": "图", "標": "标", "戰": "战", "術": "术", "擊": "击", "敗": "败",
  "勢": "势", "優": "优", "穩": "稳", "實": "实", "練": "练", "擬": "拟",
  "範": "范", "圍": "围", "動": "动", "態": "态", "調": "调", "連": "连",
  "請": "请", "試": "试", "記": "记", "憶": "忆", "刪": "删", "製": "制",
  "權": "权", "協": "协", "議": "议", "聯": "联", "絡": "络", "帳": "账",
  "號": "号", "註": "注", "冊": "册", "報": "报", "錯": "错", "篩": "筛",
  "選": "选", "熱": "热", "尋": "寻", "結": "结", "頁": "页", "資": "资",
  "場": "场", "階": "阶", "規": "规", "巔": "巅", "鏡": "镜", "搖": "摇",
  "擺": "摆", "換": "换", "參": "参", "謀": "谋", "薦": "荐", "診": "诊",
  "斷": "断", "驗": "验", "趨": "趋", "達": "达", "稱": "称", "勝": "胜",
  "賽": "赛", "數": "数", "據": "据", "層": "层", "級": "级", "統": "统",
  "計": "计", "開": "开", "關": "关", "閉": "闭", "門": "门", "問": "问",
  "題": "题", "評": "评", "論": "论", "體": "体", "檔": "档", "網": "网",
  "認": "认", "確": "确", "詳": "详", "錄": "录", "總": "总", "壓": "压",
  "點": "点", "無": "无", "為": "为", "與": "与",
  "詩": "诗", "國": "国", "銅": "铜", "緊": "紧", "鬥": "斗",
  "內": "内",
};

const EXTRA_S2T: Record<string, string> = {
  "艳": "豔", "约": "約", "诺": "諾", "亚": "亞", "满": "滿", "奥": "奧",
  "怀": "懷", "蝉": "蟬", "缨": "纓", "吕": "呂", "飞": "飛", "决": "決",
  "赛": "賽", "实": "實", "胜": "勝", "负": "負", "战": "戰", "队": "隊",
  "对": "對", "优": "優", "势": "勢", "竞": "競", "会": "會",
  "隐": "隱", "鲁": "魯", "张": "張", "刘": "劉", "马": "馬", "孙": "孫",
  "关": "關", "诸": "諸", "达": "達", "瑶": "瑤", "兰": "蘭", "苍": "蒼",
  "缘": "緣", "苏": "蘇", "东": "東", "杨": "楊", "铠": "鎧", "镜": "鏡",
  "梦": "夢", "广": "廣", "济": "濟", "汉": "漢", "长": "長", "电": "電",
  "游": "遊", "无": "無",
};

const EXTRA_T2S: Record<string, string> = {
  "兒": "儿", "盧": "卢", "發": "发", "臺": "台", "奧": "奥",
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
for (const [t, s] of Object.entries(EXTRA_T2S_AUDIT)) {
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
let currentLang: Lang = (localStorage.getItem(STORAGE_KEY) === "zh-Hant" ? "zh-Hant" : "zh-Hans");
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
  for (const attr of ["placeholder", "title", "aria-label"]) {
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
          } else if (m.type === "attributes" && m.target.nodeType === Node.ELEMENT_NODE) {
            applyElementAttrs(m.target as Element, currentLang);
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
      observer.observe(root, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ["placeholder", "title", "aria-label"],
      });
    }
  }
}
