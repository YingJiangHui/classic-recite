/**
 * Build public/samples/suwen.json from guji 素问 markdown.
 * One ## chapter → one corpus item (整篇背诵，非逐段).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC =
  process.argv[2] ||
  path.resolve(__dirname, "../../guji/content/医/黄帝、岐伯/素问.md");
const OUT =
  process.argv[3] || path.resolve(__dirname, "../public/samples/suwen.json");

const raw = fs.readFileSync(SRC, "utf8");
const lines = raw.split(/\r?\n/);

const chapters = [];
let current = null;
let buf = [];

function flushPara() {
  if (!current) return;
  const text = buf
    .join("")
    .replace(/\u3000/g, "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/\s+/g, "")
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
  // skip HTML comments / TOC markers
  if (/^<!--/.test(line.trim()) || line.includes("[[TOC]]")) continue;
  buf.push(line.trim());
}
flushPara();

const items = chapters
  .map((ch, index) => {
    const text = ch.paras.join("\n\n").trim();
    if (!text) return null;
    const no = String(index + 1);
    return {
      id: `suwen-${no}`,
      no,
      chapter: ch.chapter,
      text,
    };
  })
  .filter(Boolean);

const corpus = {
  schemaVersion: "1.0",
  id: "suwen",
  title: "黄帝内经·素问",
  practice: {
    unit: "chapter",
    unitLabel: "篇",
    dailyCountOptions: [1, 3, 5],
    dailyCountDefault: 1,
    allowCustomDailyCount: true,
  },
  items,
};

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, `${JSON.stringify(corpus, null, 2)}\n`, "utf8");
console.log(
  `Wrote ${items.length} chapters → ${OUT} (${fs.statSync(OUT).size} bytes)`,
);
