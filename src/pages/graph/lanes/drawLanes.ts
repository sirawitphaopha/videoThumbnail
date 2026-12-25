/* วาดแถบความถี่ของช่อง กับรวมทุกช่องเป็นรูปเดียว (แยกจาก zoom.tsx BUGS ข้อ 1194) */
import type { GOverview, GWindow } from "../../../lib/api";
import { dec } from "../common";
import { drawMatrix, drawRuler } from "../draw";
import { exportCanvas, HiCanvas, hiCopy, screenK } from "../canvas";

/** ความถี่ของช่องหนึ่งในแถบ · แกนตั้งแบบล็อก 20 Hz ถึงครึ่งอัตราสุ่ม */
export function drawSpecLane(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  ch: number,
  win: GWindow | null,
  ov: GOverview,
  t0: number,
  t1: number,
  rate: number,
  colors: Uint8ClampedArray,
  z = 1,
  b = 0,
  held: GWindow | null = null,
) {
  g.fillStyle = "#000";
  g.fillRect(0, 0, w, h);
  if (win) {
    const d = dec(win.spec[ch]);
    const cols = Math.round(d.length / win.bins);
    const r0 = Math.min(win.bins - 1, Math.floor(b * win.bins)),
      nr = Math.max(2, Math.min(win.bins - r0, Math.ceil(win.bins / z)));
    drawMatrix(g, 0, 0, w, h, cols, nr, colors, (row, col) => d[col * win.bins + r0 + row]);
    return;
  }
  // ระหว่างรอช่วงที่ซูม ใช้ความถี่ของภาพรวม (เส้นตรง) แปลงเป็นแกนล็อก
  const d = dec(ov.spec[ch]),
    B = ov.specBins,
    nyq = rate / 2,
    rows = 96;
  const c0 = Math.floor((t0 / ov.duration) * ov.specCols),
    c1 = Math.max(c0 + 1, Math.ceil((t1 / ov.duration) * ov.specCols));
  const binOf = (row: number) =>
    Math.min(B - 1, Math.floor(((20 * Math.pow(nyq / 20, b + (row + 0.5) / rows / z)) / nyq) * B));
  drawMatrix(g, 0, 0, w, h, c1 - c0, rows, colors, (row, col) => d[(c0 + col) * B + binOf(row)]);
  // ระหว่างลาก ส่วนที่เคยอ่านคมแล้ววาดทับตรงตำแหน่งใหม่
  if (held) {
    const hd = dec(held.spec[ch]),
      hc = Math.round(hd.length / held.bins),
      r0 = Math.min(held.bins - 1, Math.floor(b * held.bins)),
      nr = Math.max(2, Math.min(held.bins - r0, Math.ceil(held.bins / z))),
      k = w / (t1 - t0 || 1);
    drawMatrix(
      g,
      (held.t0 - t0) * k,
      0,
      (held.t1 - held.t0) * k,
      h,
      hc,
      nr,
      colors,
      (row, col) => hd[col * held.bins + r0 + row],
    );
  }
}

/** รูปกราฟทุกแถบรวมเป็นรูปเดียว ไว้บันทึก */
export function composeLanes(box: HTMLDivElement | null, outW: number): HTMLCanvasElement | null {
  if (!box) return null;
  const lanes = [...box.querySelectorAll<HTMLDivElement>("[data-lane]")];
  if (!lanes.length) return null;
  const ruler = box.closest("[data-plot]")?.querySelector(".ruler"),
    axis = ruler ? 24 : 0;
  const W = box.clientWidth,
    H = lanes.reduce((sum, l) => sum + l.clientHeight + 6, 8) + axis,
    k = outW ? outW / W : screenK();
  // ผ้าใบในแรม ไม่ต้องดึงภาพจากการ์ดจอกลับตอนแปลงเป็น PNG (BUGS ข้อ 174.12)
  const out = exportCanvas(Math.round(W * k), Math.round(H * k));
  const g = out.getContext("2d");
  if (!g) return null;
  g.scale(k, k);
  g.fillStyle = "#fff";
  g.fillRect(0, 0, W, H);
  let y = 4,
    cvX = 0,
    cvW = W;
  for (const l of lanes) {
    const mid = y + l.clientHeight / 2,
      sub = l.querySelector(".lab span")?.textContent ?? "";
    g.textBaseline = "middle";
    g.fillStyle = "#4a2b38";
    g.font = "700 13px Sarabun, sans-serif";
    g.fillText(l.dataset.lane ?? "", 6, sub ? mid - 8 : mid);
    if (sub) {
      g.fillStyle = "#6b4a58";
      g.font = "12px Sarabun, sans-serif";
      g.fillText(sub, 6, mid + 8);
    }
    // รูปคลื่นกับไม้บรรทัดตัวเลข (แบบ Audacity) วางตามตำแหน่งจริงบนจอ
    for (const cv of l.querySelectorAll<HiCanvas>("canvas.vrul, canvas.cv")) {
      g.drawImage(hiCopy(cv, k), cv.offsetLeft, y, cv.clientWidth, cv.clientHeight);
      if (cv.classList.contains("cv")) {
        cvX = cv.offsetLeft;
        cvW = cv.clientWidth;
      }
    }
    if (l.dataset.off !== undefined) {
      g.fillStyle = "#8a6474";
      g.font = "600 13px Sarabun, sans-serif";
      g.textAlign = "center";
      g.fillText("ปิดลำโพง", W / 2, mid);
      g.textAlign = "left";
    }
    y += l.clientHeight + 6;
  }
  drawRuler(g, ruler, cvX, cvW, y + 10);
  return out;
}
