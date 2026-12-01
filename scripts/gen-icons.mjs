import sharp from "sharp";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "public", "icons");
const srcJpg = path.join(outDir, "logo-source.jpg");
const fontPath = path.join(root, "fonts", "LXGWSeal-Regular.ttf");

const RED = { r: 201, g: 55, b: 44 };

/** 用霞鹜篆书渲染繁体「書」（小篆）到 logo-source */
function renderSealShu() {
  const py = `
from PIL import Image, ImageDraw, ImageFont
size = 1024
red = (201, 55, 44, 255)
ivory = (243, 235, 224, 255)
font_path = r"${fontPath.replace(/\\/g, "/")}"
out_png = r"${path.join(outDir, "logo-source.png").replace(/\\/g, "/")}"
out_jpg = r"${srcJpg.replace(/\\/g, "/")}"
img = Image.new("RGBA", (size, size), red)
draw = ImageDraw.Draw(img)
text = "書"
margin = int(size * 0.16)
target = size - margin * 2
lo, hi, best = 100, 1200, 400
for _ in range(24):
    mid = (lo + hi) // 2
    font = ImageFont.truetype(font_path, mid)
    bbox = draw.textbbox((0, 0), text, font=font)
    w, h = bbox[2] - bbox[0], bbox[3] - bbox[1]
    if w <= target and h <= target:
        best = mid
        lo = mid + 1
    else:
        hi = mid - 1
font = ImageFont.truetype(font_path, best)
bbox = draw.textbbox((0, 0), text, font=font)
w, h = bbox[2] - bbox[0], bbox[3] - bbox[1]
x = (size - w) / 2 - bbox[0]
y = (size - h) / 2 - bbox[1]
draw.text((x, y), text, font=font, fill=ivory)
img.save(out_png)
img.convert("RGB").save(out_jpg, quality=95)
print("rendered seal 書 size", best)
`;
  const result = spawnSync("python", ["-c", py], { encoding: "utf8" });
  if (result.status !== 0) {
    console.error(result.stderr || result.stdout);
    throw new Error("failed to render seal 書 with Pillow");
  }
  console.log((result.stdout || "").trim());
}

/** 圆角遮罩：圆角外透明 */
function roundMask(size, radiusRatio = 0.22) {
  const r = Math.round(size * radiusRatio);
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
      <rect width="${size}" height="${size}" rx="${r}" ry="${r}" fill="#fff"/>
    </svg>`,
  );
}

async function writeRoundedIcon(size, filePath) {
  const mask = roundMask(size);
  await sharp(srcJpg)
    .resize(size, size, { fit: "cover" })
    .ensureAlpha()
    .composite([{ input: mask, blend: "dest-in" }])
    .png()
    .toFile(filePath);
  console.log("wrote", path.basename(filePath));
}

renderSealShu();

const sizes = [
  [16, "icon-16.png"],
  [32, "icon-32.png"],
  [180, "apple-touch-icon.png"],
  [192, "icon-192.png"],
  [512, "icon-512.png"],
];

for (const [size, name] of sizes) {
  await writeRoundedIcon(size, path.join(outDir, name));
}

const padded = 512;
const inner = Math.round(padded * 0.8);
const offset = Math.round((padded - inner) / 2);
const icon = await sharp(srcJpg)
  .resize(inner, inner, { fit: "cover" })
  .png()
  .toBuffer();
await sharp({
  create: {
    width: padded,
    height: padded,
    channels: 3,
    background: RED,
  },
})
  .composite([{ input: icon, left: offset, top: offset }])
  .png()
  .toFile(path.join(outDir, "icon-512-maskable.png"));
console.log("wrote icon-512-maskable.png");

await writeRoundedIcon(32, path.join(root, "public", "favicon.png"));
await writeRoundedIcon(1024, path.join(outDir, "logo-source.png"));

console.log("done");
