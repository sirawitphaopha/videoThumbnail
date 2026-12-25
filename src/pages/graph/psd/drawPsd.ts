/* วาดกราฟความถี่เฉลี่ยลงผ้าใบ (แยกจาก usePsdDraw.tsx BUGS ข้อ 1194) */
import type { P0 } from "../psdCtx";
import { PSM } from "../psdShared";
import { minus } from "../common";

export const INK = "#4a2b38";
/** เส้นตารางหนึ่งเส้น x1 y1 x2 y2 และเป็นเส้นหลักไหม */
type GridLine = [number, number, number, number, boolean];
/** กรอบของกราฟบนผ้าใบขนาด w × h กับแถวของค่า dB */
export const psdBox = ({ Yof }: P0, w: number, h: number) => {
  const { L, R, T, B } = PSM;
  return { L, R, T, PW: w - L - R, PH: h - T - B, Y: (d: number) => Yof(d, h) };
};
/** ตารางกับตัวเลขแกน คืนเส้นตารางทุกเส้นไว้วาดซ้ำทับพื้นสี */
export function drawPsdGrid(c: P0, g: CanvasRenderingContext2D, w: number, h: number) {
  const { X, grids, hr, lo, nyq, psdLog, top } = c,
    { L, R, T, PW, PH, Y } = psdBox(c, w, h);
  const ink = INK,
    minor = "#efdde5",
    major = "#dcc0cc";
  // เส้นตารางแนวนอนทุก 6 dB (ถี่เกินไปเป็นทุก 12) · ตัวเลขทุกเส้น
  const step = [1, 2, 3, 6].find((k) => (PH * k) / (top - lo) >= 16) ?? 12;
  /** เส้นตารางทุกเส้น จดไว้วาดซ้ำทับพื้นสีด้วยสีขาวโปร่ง แบบ Audacity ที่เส้นตารางอยู่หน้าสุด
        (พี่กัน *"ของ audacity เส้นตารางมันจะอยู่หน้าสุดนะ … เอาเส้นตารางที่พาดผ่านสีจะอ่อนกว่าเส้นตารางพื้นหลังที่อยู่ฉากขาว"*) */
  const gl: GridLine[] = [];
  g.font = "600 11px Sarabun, sans-serif";
  g.textAlign = "right";
  g.textBaseline = "middle";
  for (let d = Math.floor(top / step) * step; d >= lo - 0.01; d -= step) {
    const y = Math.round(Y(d)) + 0.5;
    if (grids) {
      gl.push([L, y, L + PW, y, true]);
      g.strokeStyle = major;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(L, y);
      g.lineTo(L + PW, y);
      g.stroke();
    }
    g.fillStyle = ink;
    g.fillText(minus(String(d)) + " dB", L - 6, y);
  }
  // เส้นตารางแนวตั้ง · แบบล็อก ทุก 1–9 × 10ⁿ (หลักเข้ม ตัวคั่นจาง) · แบบเส้นตรง ทุก 1 kHz
  g.textAlign = "center";
  g.textBaseline = "top";
  g.font = "600 11px Sarabun, sans-serif";
  const vline = (fr: number, strong: boolean) => {
    if (!grids) return;
    const x = Math.round(X(fr, w)) + 0.5;
    if (x < L || x > L + PW) return;
    gl.push([x, T, x, T + PH, strong]);
    g.strokeStyle = strong ? major : minor;
    g.beginPath();
    g.moveTo(x, T);
    g.lineTo(x, T + PH);
    g.stroke();
  };
  const hz = (fr: number) => (fr >= 1000 ? `${fr / 1000} kHz` : `${fr} Hz`);
  if (psdLog) {
    for (let dec = 10; dec <= nyq; dec *= 10)
      for (let m = 1; m <= 9; m++) {
        const fr = m * dec;
        if (fr >= 20 && fr <= nyq) vline(fr, m === 1);
      }
    let lastX = -99;
    // ซูมแล้วป้ายเดิมอยู่ห่างกันเกินไป เพิ่มป้ายถี่ขึ้นตามช่วงที่เห็น
    const marks =
      hr.z < 2
        ? [1, 2, 5]
        : hr.z < 6
          ? [1, 2, 3, 4, 5, 6, 7, 8, 9]
          : [1, 1.2, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7, 8, 9];
    const labels: number[] = [20];
    for (let dec = 10; dec <= nyq; dec *= 10)
      for (const m of marks) {
        const fr = Math.round(m * dec);
        if (fr > 20 && fr <= nyq) labels.push(fr);
      }
    for (const fr of labels) {
      const x = X(fr, w);
      const tw = g.measureText(hz(fr)).width;
      if (x < L - 1 || x > L + PW + 1 || x - tw / 2 < lastX + 8 || x + tw / 2 > L + PW + R) continue;
      g.fillStyle = ink;
      g.fillText(hz(fr), x, T + PH + 6);
      lastX = x + tw / 2;
    }
  } else {
    const seen = nyq / hr.z,
      gridStep = seen < 6000 ? 100 : 1000;
    for (let fr = gridStep; fr < nyq; fr += gridStep) vline(fr, fr % (gridStep * 5) === 0);
    const every =
      hr.z === 1
        ? nyq > 30000
          ? 8000
          : 4000
        : ([100, 200, 500, 1000, 2000, 4000, 8000].find((k) => (PW * k) / seen >= 80) ?? 8000);
    for (let fr = 0; fr <= nyq; fr += every) {
      const x = X(Math.max(fr, 1), w);
      if (x < L - 1 || x > L + PW + 1) continue;
      g.fillStyle = ink;
      g.fillText(hz(fr), x, T + PH + 6);
    }
  }
  return gl;
}
/** เส้นความถี่ของแต่ละช่อง ซ้อนทุกช่อง ช่องเดียว หรือซ้ายขวา */
export function drawPsdLines(c: P0, g: CanvasRenderingContext2D, w: number, h: number, stp: number, gl: GridLine[]) {
  const { fAt, fill, grids, psd, psdCh, series, shown, th, valRange } = c,
    { L, T, PW, PH, Y } = psdBox(c, w, h);
  if (!psd) {
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "#b28a9a";
    g.font = "13px Sarabun, sans-serif";
    g.fillText("กำลังคิดความถี่เฉลี่ยของช่วงที่เลือก", L + PW / 2, T + PH / 2);
  } else if (psdCh === "all") {
    // ซ้อนทุกช่อง แบบ SpectrumAnalyzer (พี่กัน 7 พ.ย. 2569 *"เราอยากให้มันซ้อนกันแบบนี้ได้ของ spectrum ที่ดูได้ทุกความถี่ เเละมีสีที่ต่างกัน"*)
    // ระบายสีโปร่งของทุกเส้นก่อน แล้ววาดเส้นทึบทับทีหลัง เส้นจึงไม่จมใต้พื้นสีของเส้นอื่น · ส่วนที่ซ้อนกันเห็นสีผสม
    const drawn = shown.map((s) => {
      const area = new Path2D(),
        line = new Path2D();
      area.moveTo(L, T + PH);
      for (let x = 0; x < PW; x += stp) {
        const y = Y(valRange(s.d, fAt(x, PW), fAt(x + stp, PW)));
        area.lineTo(L + x + 0.5, y);
        if (x) line.lineTo(L + x + 0.5, y);
        else line.moveTo(L + 0.5, y);
      }
      area.lineTo(L + PW, T + PH);
      area.closePath();
      return { s, area, line };
    });
    // ความทึบพื้นสีต่อเส้นลดตามจำนวนเส้น ส่วนที่ทุกเส้นซ้อนกันทึบรวมราว 45% (เดิม 20% ทุกเส้น 4 เส้นซ้อนกันเป็นสีหม่นขุ่น เจอตอนตรวจภาพ)
    if (fill) {
      g.globalAlpha = 1 - Math.pow(0.55, 1 / Math.max(1, drawn.length));
      for (const { s, area } of drawn) {
        g.fillStyle = s.color;
        g.fill(area);
      }
    }
    g.globalAlpha = 1;
    g.lineWidth = 1.5;
    g.lineJoin = "round";
    for (const { s, line } of drawn) {
      g.strokeStyle = s.color;
      g.stroke(line);
    }
  } else if (series.length === 1) {
    // ระบายทึบสีเดียวจากเส้นลงถึงพื้นกราฟ แบบ Audacity · สีกลางของชุดสี (ชุดม่วงใกล้สีของ Audacity)
    // ค่าทีละจุดภาพ (valRange) ไม่ใช่ทีละช่องความถี่
    const s = series[0],
      area = new Path2D();
    area.moveTo(L, T + PH);
    for (let x = 0; x < PW; x += stp) area.lineTo(L + x + 0.5, Y(valRange(s.d, fAt(x, PW), fAt(x + stp, PW))));
    area.lineTo(L + PW, T + PH);
    area.closePath();
    if (fill) {
      g.fillStyle = th.ramp[4];
      g.fill(area);
    } else {
      const ln = new Path2D();
      for (let x = 0; x < PW; x += stp) {
        const y = Y(valRange(s.d, fAt(x, PW), fAt(x + stp, PW)));
        if (x) ln.lineTo(L + x + 0.5, y);
        else ln.moveTo(L + 0.5, y);
      }
      g.strokeStyle = th.ramp[5] ?? th.rms;
      g.lineWidth = 1.5;
      g.lineJoin = "round";
      g.stroke(ln);
    }
    // เส้นตารางเส้นเดิมวาดซ้ำเฉพาะในพื้นสี ขาวโปร่ง อ่อนกว่าเส้นบนพื้นขาว
    if (grids && fill) {
      g.save();
      g.clip(area);
      g.lineWidth = 1;
      for (const [x1, y1, x2, y2, strong] of gl) {
        g.strokeStyle = strong ? "rgba(255,255,255,.34)" : "rgba(255,255,255,.18)";
        g.beginPath();
        g.moveTo(x1, y1);
        g.lineTo(x2, y2);
        g.stroke();
      }
      g.restore();
    }
  } else {
    // เทียบซ้ายขวา (ของเราเพิ่มเอง Audacity ไม่มี) เป็นเส้นสองสีตามช่อง
    if (fill)
      for (const s of shown) {
        const area = new Path2D();
        area.moveTo(L, T + PH);
        for (let x = 0; x < PW; x += stp) area.lineTo(L + x + 0.5, Y(valRange(s.d, fAt(x, PW), fAt(x + stp, PW))));
        area.lineTo(L + PW, T + PH);
        area.closePath();
        g.globalAlpha = 1 - Math.pow(0.55, 1 / Math.max(1, shown.length));
        g.fillStyle = s.color;
        g.fill(area);
        g.globalAlpha = 1;
      }
    for (const s of shown) {
      g.strokeStyle = s.color;
      g.lineWidth = 2;
      g.lineJoin = "round";
      g.beginPath();
      for (let x = 0; x < PW; x += stp) {
        const y = Y(valRange(s.d, fAt(x, PW), fAt(x + stp, PW)));
        if (x) g.lineTo(L + x + 0.5, y);
        else g.moveTo(L + 0.5, y);
      }
      g.stroke();
    }
  }
}
