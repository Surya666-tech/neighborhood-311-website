// Privacy edits, the same rules as the tester's editPhoto: crop to the problem, then pixelate every face, plate and name box
// (padded) so nothing private is attached. Only this edited copy is ever kept.
const sharp = require("sharp");

const okBox = b => Array.isArray(b) && b.length === 4 && b.every(v => typeof v === "number" && isFinite(v)) && b[2] > 0 && b[3] > 0;
function padBox([x, y, w, h], f) {
  const x0 = Math.max(0, x - w * f), y0 = Math.max(0, y - h * f), x1 = Math.min(1, x + w * (1 + f)), y1 = Math.min(1, y + h * (1 + f));
  return [x0, y0, x1 - x0, y1 - y0];
}

// A resident's upload, turned upright and re-encoded without location or camera data, at most 1600 px
async function normalize(buf) {
  return sharp(buf).rotate().resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
}

async function editPhoto(buf, edits = {}) {
  const { data: upright, info } = await sharp(buf).rotate().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  let crop = okBox(edits.problem_box) ? padBox(edits.problem_box, 0.08) : [0, 0, 1, 1];
  // keep at least 40% of the photo each way, so a crew still sees where the problem is
  const grow = (p, len) => { const L = Math.max(len, 0.4), c = p + len / 2; const s = Math.min(Math.max(0, c - L / 2), 1 - L); return [s, L]; };
  const [cx, cw] = grow(crop[0], crop[2]), [cy, ch] = grow(crop[1], crop[3]); crop = [cx, cy, cw, ch];
  const sx = Math.floor(crop[0] * W), sy = Math.floor(crop[1] * H);
  const sw = Math.max(1, Math.min(W - sx, Math.round(crop[2] * W))), sh = Math.max(1, Math.min(H - sy, Math.round(crop[3] * H)));
  const k = Math.min(1, 900 / Math.max(sw, sh)), OW = Math.max(1, Math.round(sw * k)), OH = Math.max(1, Math.round(sh * k));
  const base = await sharp(upright).extract({ left: sx, top: sy, width: sw, height: sh }).resize(OW, OH).png().toBuffer();
  const layers = [];
  for (const p of edits.privacy_boxes || []) {
    if (!p || !okBox(p.box)) continue;
    const b = padBox(p.box, 0.3);
    const rx = Math.max(0, Math.floor((b[0] * W - sx) * k)), ry = Math.max(0, Math.floor((b[1] * H - sy) * k));
    const rw = Math.min(OW, Math.ceil((b[0] * W + b[2] * W - sx) * k)) - rx, rh = Math.min(OH, Math.ceil((b[1] * H + b[3] * H - sy) * k)) - ry;
    if (rw <= 0 || rh <= 0) continue;
    const block = Math.max(8, Math.round(Math.max(rw, rh) / 7));
    const small = await sharp(base).extract({ left: rx, top: ry, width: rw, height: rh })
      .resize(Math.max(1, Math.round(rw / block)), Math.max(1, Math.round(rh / block)), { fit: "fill" }).toBuffer();
    layers.push({ input: await sharp(small).resize(rw, rh, { fit: "fill", kernel: "nearest" }).png().toBuffer(), left: rx, top: ry });
  }
  return sharp(base).composite(layers).jpeg({ quality: 72 }).toBuffer();   // sharp drops location and camera data by default
}

module.exports = { editPhoto, normalize };
