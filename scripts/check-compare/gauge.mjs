// ตัววัดของหน้าเทียบเฟรม อ่านจากจุดภาพที่ถ่ายจริง ไม่ใช่จากสไตล์ (แผน encode ชั้น 4.1) · ภาพต้องวาดด้วย sim-draw.mjs
// หาเป้าในภาพถ่าย จับเข้าตาราง 7 × 5 แล้วบอกว่าจุดกลางภาพอยู่ตรงไหนของจอ ขยายกี่เท่า เป้าแต่ละอันเป็นของไฟล์ไหน และเลขเฟรมที่อยู่ในภาพ
import { MARK as M } from "./sim-draw.mjs";

const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)),
  COLORS = M.colors.map(rgbOf),
  median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];

/** จุดสีบานเย็นติดกันเป็นก้อน พร้อมจุดกลางถ่วงน้ำหนักละเอียดกว่าหนึ่งจุด · ก้อนที่ชนขอบช่องหรือโดนของทับไม่นับ */
function blobs({ w, n, data }, r) {
  const [W, H] = [r.right - r.left, r.bottom - r.top],
    seen = new Uint8Array(W * H),
    at = (x, y) => ((y + r.top) * w + x + r.left) * n,
    hot = (x, y) => {
      const i = at(x, y);
      return data[i] > 190 && data[i + 1] < 100 && data[i + 2] > 190;
    },
    out = [];
  for (let y0 = 0; y0 < H; y0++)
    for (let x0 = 0; x0 < W; x0++) {
      if (seen[y0 * W + x0] || !hot(x0, y0)) continue;
      const stack = [[x0, y0]],
        b = { l: x0, r: x0, t: y0, b: y0 };
      seen[y0 * W + x0] = 1;
      while (stack.length) {
        const [x, y] = stack.pop();
        b.l = Math.min(b.l, x);
        b.r = Math.max(b.r, x);
        b.t = Math.min(b.t, y);
        b.b = Math.max(b.b, y);
        for (const [X, Y] of [
          [x + 1, y],
          [x - 1, y],
          [x, y + 1],
          [x, y - 1],
        ])
          if (X >= 0 && Y >= 0 && X < W && Y < H && !seen[Y * W + X] && hot(X, Y)) {
            seen[Y * W + X] = 1;
            stack.push([X, Y]);
          }
      }
      const pad = 2;
      if (b.l < pad || b.t < pad || b.r >= W - pad || b.b >= H - pad || b.r - b.l < 2) continue;
      let [sum, sx, sy] = [0, 0, 0];
      for (let y = b.t - pad; y <= b.b + pad; y++)
        for (let x = b.l - pad; x <= b.r + pad; x++) {
          // ขาว ดำ และเทาได้ศูนย์ จุดดำของรหัสที่อยู่ชิดกันตอนภาพย่อมากจึงไม่ปนเข้ามา
          const i = at(x, y),
            v = Math.max(0, Math.min(data[i], data[i + 2]) - data[i + 1]);
          sum += v;
          sx += v * (x + 0.5);
          sy += v * (y + 0.5);
        }
      out.push({
        x: r.left + sx / sum,
        y: r.top + sy / sum,
        size: Math.sqrt(sum / 255),
        wide: b.r - b.l,
        tall: b.b - b.t,
      });
    }
  const usual = median(out.map((b) => b.size));
  return out.filter((b) => Math.abs(b.size / usual - 1) < 0.12 && Math.abs(b.wide - b.tall) <= 2);
}

/** เส้นตรงที่พอดีที่สุดของ จุดบนจอ = o + s × ที่ในภาพ รวมสองแกน ขยายเท่ากัน */
function fit(marks) {
  const mean = (f) => marks.reduce((a, m) => a + f(m), 0) / marks.length,
    [mx, my, mu, mv] = [mean((m) => m.x), mean((m) => m.y), mean((m) => m.u), mean((m) => m.v)];
  let [top, under] = [0, 0];
  for (const m of marks) {
    top += (m.x - mx) * (m.u - mu) + (m.y - my) * (m.v - mv);
    under += (m.u - mu) ** 2 + (m.v - mv) ** 2;
  }
  const s = under ? top / under : median(marks.map((m) => m.size)) / (2 * M.core);
  return { s, x: mx - s * mu, y: my - s * mv };
}

/** rect ช่องบนจอ หน่วยจุดจริงของจอ { left, top, right, bottom } · over ของที่วางทับช่อง เป้าที่โดนทับไม่นับ · หาเป้าไม่เจอคืน null
 * คืน { s จุดจอต่อหนึ่งจุดของภาพกว้าง 1920, x y กลางภาพบนจอ, bend คลาดจากตารางมากสุดกี่จุด, marks, files, frame } */
export function locate(img, rect, over = []) {
  const r = Object.fromEntries(Object.entries(rect).map(([k, v]) => [k, Math.round(v)])),
    all = blobs(img, r);
  if (!all.length) return null;
  const s = median(all.map((b) => b.size)) / (2 * M.core),
    free = (left, top, right, bottom) =>
      !over.some((o) => o.right > left - 1 && o.left < right + 1 && o.bottom > top - 1 && o.top < bottom + 1),
    far = M.frame * s,
    found = all.filter((b) => free(b.x - far, b.y - far, b.x + far, b.y + (M.check.y + M.check.h) * s));
  if (!found.length) return null;
  const pixel = (x, y) => {
      const i = (Math.floor(y) * img.w + Math.floor(x)) * img.n;
      return [img.data[i], img.data[i + 1], img.data[i + 2]];
    },
    inside = (x, y) => x >= r.left && y >= r.top && x < r.right && y < r.bottom,
    first = found[0];
  const marks = found.map((b) => ({
    ...b,
    k: Math.round((b.x - first.x) / (M.stepX * s)),
    r: Math.round((b.y - first.y) / (M.stepY * s)),
    dots: [-22, 22].flatMap((dy) => [-22, 0, 22].map((dx) => 1 - pixel(b.x + dx * s, b.y + dy * s)[1] / 255)),
  }));
  // เป้าแต่ละอันมีรหัสของตัวเอง ลองวางทั้งกลุ่มลงตารางทุกที่ แล้วเลือกที่รหัสตรงที่สุด
  let best = { miss: Infinity };
  for (let dk = -M.cols * 2; dk <= M.cols * 2; dk++)
    for (let dr = -M.rows * 2; dr <= M.rows * 2; dr++) {
      const placed = marks.map((m) => [m.k + dk, m.r + dr]);
      if (placed.some(([k, y]) => Math.abs(k) > M.cols || Math.abs(y) > M.rows)) continue;
      const miss = placed.reduce((sum, [k, y], i) => {
        const code = (y + M.rows) * (2 * M.cols + 1) + k + M.cols;
        return sum + marks[i].dots.reduce((a, v, bit) => a + Math.abs(v - ((code >> bit) & 1)), 0);
      }, 0);
      if (miss < best.miss) best = { miss, dk, dr };
    }
  if (best.miss === Infinity) return null;
  for (const m of marks) {
    m.k += best.dk;
    m.r += best.dr;
    m.key = `${m.k},${m.r}`;
    m.u = m.k * M.stepX;
    m.v = m.r * M.stepY;
    const ring = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ].flatMap(([dx, dy]) => {
      const out = ((M.white + M.frame) / 2) * s,
        [x, y] = [m.x + dx * out, m.y + dy * out];
      return inside(x, y) ? [pixel(x, y)] : [];
    });
    m.file = median(
      ring.map((c) => {
        const off = COLORS.map((want) => want.reduce((a, v, i) => a + (v - c[i]) ** 2, 0));
        return off.indexOf(Math.min(...off));
      }),
    );
  }
  const place = fit(marks),
    bend = Math.max(...marks.map((m) => Math.hypot(place.x + place.s * m.u - m.x, place.y + place.s * m.v - m.y))),
    files = [...new Set(marks.map((m) => m.file))].sort((a, b) => a - b);
  return { ...place, bend, miss: best.miss / marks.length, marks, files, frame: frameIn(place, pixel, inside, free) };
}

/** เลขเฟรมจากแถบบิตบนภาพ · แถบอยู่นอกช่อง โดนทับ หรืออ่านไม่ออกคืน null */
function frameIn({ s, x, y }, pixel, inside, free) {
  const count = M.bits + 1,
    cells = Array.from({ length: count }, (_, i) => [
      x + (i + 0.5 - count / 2) * M.cell * s,
      y + (M.strip + M.cell / 2) * s,
    ]);
  if (!cells.every(([a, b]) => inside(a, b) && free(a, b, a, b))) return null;
  const on = cells.map(([a, b]) => (pixel(a, b)[1] > 127 ? 1 : 0));
  if (on.reduce((a, b) => a + b) % 2 === 0) return null;
  return on.slice(0, M.bits).reduce((sum, bit, i) => sum + bit * 2 ** i, 0);
}

/** เทียบในช่องขาวของเป้าทุกอันที่เห็นทั้งสองภาพ ส่วนนั้นวาดเหมือนกันทุกไฟล์ทุกเฟรม
 * คืน { pairs กี่เป้า, moved เป้าที่ขยับมากสุดขยับกี่จุดจอ, zoom ขยายต่างกันเท่าไหร่, dots จุดจอที่ไม่เหมือนกัน } · shift คือช่องสองช่องอยู่คนละที่บนจอ */
export function compare(a, b, shift = { x: 0, y: 0 }) {
  const out = {
    pairs: 0,
    moved: 0,
    zoom: Math.abs(b.at.s / a.at.s - 1),
    dots: 0,
  };
  const half = Math.floor((M.white - 1) * a.at.s - 1.5);
  for (const m of a.at.marks) {
    const twin = b.at.marks.find((x) => x.key === m.key);
    if (!twin) continue;
    out.pairs++;
    out.moved = Math.max(out.moved, Math.hypot(twin.x - m.x - shift.x, twin.y - m.y - shift.y));
    const [cx, cy] = [Math.round(m.x), Math.round(m.y)];
    for (let y = cy - half; y < cy + half; y++)
      for (let x = cx - half; x < cx + half; x++) {
        const i = (y * a.img.w + x) * a.img.n,
          j = ((y + Math.round(shift.y)) * b.img.w + x + Math.round(shift.x)) * b.img.n;
        if ([0, 1, 2].some((c) => Math.abs(a.img.data[i + c] - b.img.data[j + c]) > 3)) out.dots++;
      }
  }
  return out;
}

/** ภาพบนจอตรงกับไฟล์ภาพทุกจุดไหม ใช้ตอนซูม 100% · ดูรอบเป้าทุกอันรวมลายหมากรุก · คืน { seen, same, worst } จำนวนเป้าที่ตรงทุกจุด
 * file คือภาพที่ถอดจาก PNG ที่ Rust ส่งมา */
export function exact({ img, at, rect }, file) {
  const u = at.s,
    left = Math.round(at.x - file.w / 2),
    top = Math.round(at.y - file.h / 2),
    out = { seen: 0, same: 0, worst: 0 };
  for (const m of at.marks) {
    let off = 0;
    const [cx, cy] = [Math.round(m.x), Math.round(m.y)];
    for (let y = cy - Math.round(M.frame * u); y < cy + Math.round(M.check.y * u) + M.check.h; y++)
      for (let x = cx - Math.round(M.check.w / 2); x < cx + Math.round(M.check.w / 2); x++) {
        const [fx, fy] = [x - left, y - top];
        if (x < rect.left || y < rect.top || x >= rect.right - 1 || y >= rect.bottom - 1) continue;
        if (fx < 0 || fy < 0 || fx >= file.w || fy >= file.h) continue;
        const i = (y * img.w + x) * img.n,
          j = (fy * file.w + fx) * file.n;
        if ([0, 1, 2].some((c) => Math.abs(img.data[i + c] - file.data[j + c]) > 3)) off++;
      }
    out.seen++;
    if (!off) out.same++;
    out.worst = Math.max(out.worst, off);
  }
  return out;
}
