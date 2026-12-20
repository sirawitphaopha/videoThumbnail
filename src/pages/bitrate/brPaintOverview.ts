/* วาดแถบภาพรวมทั้งไฟล์เหนือกราฟบิตเรต
   แยกจาก useBrDraw.ts ตอนแบ่งไฟล์ (BUGS ข้อ 844) เนื้อโค้ดเดิม */
import type { C2 } from "./brCtx";
import { BV, alpha, cssv, kbps } from "./common";

export function paintOverview(cv: HTMLCanvasElement, c2: C2, ovH: number) {
  const { L, R, S, box, ceil, custom, pal, total } = c2;
  const w = cv.clientWidth || box.w,
    dpr = window.devicePixelRatio || 1;
  cv.width = Math.round(w * dpr);
  cv.height = Math.round(ovH * dpr);
  const g = cv.getContext("2d");
  if (!g) return;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, ovH);
  // ภาพรวมใช้ชุดสีเดียวกับกราฟหลัก (ข้อ 37)
  const accent = pal === "bv" ? BV.line : pal === "custom" ? custom : cssv("--accent", "#c8406f"),
    bad = pal === "bv" ? BV.over : cssv("--bad", "#ec8f8f");
  const ow = w - L - R,
    n = Math.max(1, Math.floor(ow / 2));
  const sum = new Float64Array(n),
    sec = new Float64Array(n);
  for (let i = 0; i < S.n; i++) {
    const j = Math.min(n - 1, Math.floor(((S.t0[i] + S.t1[i]) / 2 / total) * n));
    sum[j] += S.b[i];
    sec[j] += S.t1[i] - S.t0[i];
  }
  // ค่าต่อช่อง เฉพาะช่องที่มีข้อมูล แล้วเกลี่ยเบา ๆ สามช่อง เส้นจะได้ไม่หยัก
  const raw0 = Array.from(sum, (b, j) => [j, sec[j] ? kbps(b, sec[j]) : -1] as const).filter(([, v]) => v >= 0);
  if (!raw0.length) return;
  const pts = raw0.map(([j], i) => {
    let t = 0,
      k = 0;
    for (let d = -1; d <= 1; d++) {
      const p = raw0[i + d];
      if (p) {
        t += p[1];
        k++;
      }
    }
    return [j, t / k] as const;
  });
  const mx = Math.max(1, ceil * 1.1, ...pts.map(([, v]) => v));
  const xj = (j: number) => L + ((j + 0.5) / n) * ow,
    yj = (v: number) => ovH - 2 - (v / mx) * (ovH - 8);
  // เส้นโค้งผ่านจุดกึ่งกลางของแต่ละคู่
  const curve = (start: boolean) => {
    pts.forEach(([j, v], i) => {
      const x = xj(j),
        y = yj(v);
      if (i === 0) {
        if (start) g.moveTo(x, y);
        else g.lineTo(x, y);
        return;
      }
      const [pj, pv] = pts[i - 1];
      const mxp = (xj(pj) + x) / 2,
        myp = (yj(pv) + y) / 2;
      g.quadraticCurveTo(xj(pj), yj(pv), mxp, myp);
      if (i === pts.length - 1) g.lineTo(x, y);
    });
  };
  const x0 = xj(pts[0][0]),
    x1 = xj(pts[pts.length - 1][0]),
    base = ovH - 1;
  const area = () => {
    g.beginPath();
    g.moveTo(x0, base);
    curve(false);
    g.lineTo(x1, base);
    g.closePath();
  };
  // พื้นไล่สีจากเข้มด้านบนถึงจางที่ฐาน
  const grd = g.createLinearGradient(0, 4, 0, base);
  grd.addColorStop(0, alpha(accent, 0.42));
  grd.addColorStop(1, alpha(accent, 0.06));
  area();
  g.fillStyle = grd;
  g.fill();
  // ส่วนที่เกินเพดาน พื้นสีแดงต่อกัน
  const yc = yj(ceil);
  g.save();
  g.beginPath();
  g.rect(L, 0, ow, yc);
  g.clip();
  area();
  g.fillStyle = alpha(bad, 0.75);
  g.fill();
  g.restore();
  // เส้นเพดานจาง ๆ
  g.setLineDash([3, 3]);
  g.strokeStyle = alpha(cssv("--bad-ink", "#b04545"), 0.45);
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(L, Math.round(yc) + 0.5);
  g.lineTo(L + ow, Math.round(yc) + 0.5);
  g.stroke();
  g.setLineDash([]);
  // เส้นขอบบน
  g.beginPath();
  curve(true);
  g.strokeStyle = alpha(accent, 0.9);
  g.lineWidth = 1.4;
  g.lineJoin = "round";
  g.stroke();
}
