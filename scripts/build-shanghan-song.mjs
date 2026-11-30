/**
 * Build public/samples/shanghan-song.json from guji 宋版伤寒论 markdown.
 *
 * Scope: chapters from 辨太阳病脉证并治上 onward.
 * Skips formula ingredient lists, 右X味 prep, 臣亿 notes, and 汤方 titles.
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
  const text = buf.join("").replace(/\u3000/g, "").replace(/\s+/g, "").trim();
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

function shouldSkip(text) {
  const t = text.replace(/^\s*/, "").trim();
  if (!t || t.length < 4) return true;
  if (t.startsWith("右")) return true;
  if (t.startsWith("臣亿")) return true;
  if (t.startsWith("本云")) return true;
  if (/^方[一二三四五六七八九十百零〇0-9]+。?$/.test(t)) return true;
  if (/^用前/.test(t) && t.length < 30) return true;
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
for (const ch of chapters.slice(startIdx)) {
  for (const para of ch.paras) {
    if (shouldSkip(para)) continue;
    const text = para.replace(//g, "").trim();
    if (!text) continue;
    no += 1;
    items.push({
      id: `sh-${no}`,
      no: String(no),
      chapter: ch.chapter,
      text,
    });
  }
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
console.log(`wrote ${items.length} items -> ${OUT}`);
