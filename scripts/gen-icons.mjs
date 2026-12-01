import sharp from "sharp";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "public", "icons", "logo-source.jpg");
const outDir = path.join(root, "public", "icons");

const sizes = [
  [16, "icon-16.png"],
  [32, "icon-32.png"],
  [180, "apple-touch-icon.png"],
  [192, "icon-192.png"],
  [512, "icon-512.png"],
];

const base = sharp(src).ensureAlpha();

for (const [size, name] of sizes) {
  await base
    .clone()
    .resize(size, size, { fit: "cover" })
    .png()
    .toFile(path.join(outDir, name));
  console.log("wrote", name);
}

const padded = 512;
const inner = Math.round(padded * 0.8);
const offset = Math.round((padded - inner) / 2);
const icon = await sharp(src).resize(inner, inner).png().toBuffer();
await sharp({
  create: {
    width: padded,
    height: padded,
    channels: 3,
    background: { r: 201, g: 55, b: 44 },
  },
})
  .composite([{ input: icon, left: offset, top: offset }])
  .png()
  .toFile(path.join(outDir, "icon-512-maskable.png"));
console.log("wrote icon-512-maskable.png");

await sharp(src)
  .resize(32, 32)
  .png()
  .toFile(path.join(root, "public", "favicon.png"));
console.log("done");
