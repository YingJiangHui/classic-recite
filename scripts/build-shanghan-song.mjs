/**
 * Build public/samples/shanghan-song.json from guji 宋版伤寒论 markdown.
 *
 * Scope: chapters from 辨太阳病脉证并治上 onward.
 * Clause paras → recite items; formula blocks (药味 / 汤方题 / 右X味) attach to
 * the preceding clause as `formulas` (read-only expand, not scored).
 * Skips noise: 臣亿-only shorts, bare 方N, 用前方, etc.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC =
  process.argv[2] ||
  path.resolve(__dirname, "../../guji/content/医/张仲景/伤寒论宋版.md");
const OUT =
  process.argv[3] ||
  path.resolve(__dirname, "../public/samples/shanghan-song.json");

const CLAUSE_CHAPTER_START = "辨太阳病脉证并治上";
const raw = fs.readFileSync(SRC, "utf8");
const lines = raw.split(/\r?\n/);

const chapters = [];
let current = null;
let buf = [];

function flushPara() {
  if (!current) return;
  // 去掉全角缩进；保留药味之间的普通空格，便于展开阅读
  const text = buf
    .join("")
    .replace(/\u3000/g, "")
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/\s*\n\s*/g, "")
    .trim();
  buf = [];
  if (text) current.paras.push(text);
}

for (const line of lines) {
  const h = line.match(/^##\s+(.+)\s*$/);
  if (h) {
    flushPara();
    current = { chapter: h[1].trim(), paras: [] };
    chapters.push(current);
    continue;
  }
  if (!current) continue;
  if (!line.trim()) {
    flushPara();
    continue;
  }
  buf.push(line.trim());
}
flushPara();

function normalizePara(text) {
  return text.replace(/^\s*/, "").replace(//g, "").trim();
}

/** 噪声：不进条文、也不挂方剂 */
function isNoise(text) {
  const t = normalizePara(text);
  if (!t || t.length < 4) return true;
  if (t.startsWith("臣亿") && !t.startsWith("右")) return true;
  if (t.startsWith("本云") && t.length < 40) return true;
  if (/^方[一二三四五六七八九十百零〇0-9]+。?$/.test(t)) return true;
  if (/^用前/.test(t) && t.length < 30) return true;
  return false;
}

/** 方剂块：挂到上一条辩 */
function isFormulaPara(text) {
  const t = normalizePara(text);
  if (!t) return false;
  if (t.startsWith("右")) return true;
  if (/汤方[:：]?$/.test(t) && t.length <= 20) return true;
  if (/^[^\d]{1,12}汤方/.test(t) && t.length <= 18) return true;
  const doseHits = (t.match(/两|钱|分|铢|升|合|枚|个/g) || []).length;
  const clinical =
    /主之|宜|不可|问曰|答曰|师曰|伤寒|太阳|阳明|少阳|太阴|少阴|厥阴|中风|脉|发热|恶寒|汗出|证|者，|也。|死|愈|解/.test(
      t,
    );
  if (
    doseHits >= 2 &&
    /去皮|去节|炙|切|擘|炮|汤浸|碎|生用/.test(t) &&
    !clinical
  ) {
    return true;
  }
  if (doseHits >= 3 && !clinical && t.length < 120) return true;
  if (/^[十百]?[一二三四五六七八九十]+枚/.test(t) && /擘|碎/.test(t)) {
    return true;
  }
  return false;
}

const startIdx = chapters.findIndex((c) => c.chapter === CLAUSE_CHAPTER_START);
if (startIdx < 0) throw new Error(`chapter not found: ${CLAUSE_CHAPTER_START}`);

const items = [];
let no = 0;
let withFormula = 0;

for (const ch of chapters.slice(startIdx)) {
  for (const para of ch.paras) {
    const text = normalizePara(para);
    if (!text) continue;
    if (isNoise(text)) continue;
    if (isFormulaPara(text)) {
      const last = items[items.length - 1];
      if (!last) continue;
      if (!last.formulas) last.formulas = [];
      last.formulas.push(text);
      continue;
    }
    no += 1;
    const item = {
      id: `sh-${no}`,
      no: String(no),
      chapter: ch.chapter,
      text,
    };
    items.push(item);
  }
}

/** 异文：方N。整段可删；第18条 佳↔仁 */
function applyVariantMarkers(text) {
  let next = text.replace(
    /(方[一二三四五六七八九十百零〇0-9]+。)/g,
    (fang) => `${fang}#{${[...fang].length}-}`,
  );
  next = next.replace(/杏子佳。六。/, "杏子佳#{1>仁}。六。");
  return next;
}

for (const item of items) {
  item.text = applyVariantMarkers(item.text);
  if (item.formulas?.length) withFormula += 1;
}

const corpus = {
  schemaVersion: "1.0",
  id: "shanghan-song",
  title: "宋本伤寒论",
  practice: {
    unit: "clause",
    unitLabel: "条",
    dailyCountOptions: [1, 3, 5, 10],
    dailyCountDefault: 3,
    allowCustomDailyCount: true,
  },
  items,
};

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, `${JSON.stringify(corpus, null, 2)}\n`, "utf8");
console.log(
  `wrote ${items.length} items (${withFormula} with formulas) -> ${OUT}`,
);
