/* ป้ายชื่อค่ายที่ขอบชั้นกล่องดีวีดี (BUGS ข้อ 1382 · 1385) */
import * as THREE from "three";
import type { Sign } from "./dvdLayout";

/** สีที่ชั้นแบบเรียบกับป้ายค่ายใช้ */
export type ShelfTone = { board: string; divider: string; paper: string; ink: string; font: string };

/** ชื่อสองบรรทัด แบ่งตรงเว้นวรรคหรือจุดคั่นแบบญี่ปุ่นที่ใกล้กลางที่สุด · แบ่งไม่ได้คืนชื่อเดิม */
export function twoLines(name: string): string[] {
  let best = [name],
    size = Infinity;
  for (const { index } of name.matchAll(/ |(?<=[・/])./gu)) {
    const pair = [name.slice(0, index), name.slice(index).trimStart()],
      long = Math.max(...pair.map((t) => t.length));
    if (long < size) [best, size] = [pair, long];
  }
  return best;
}

/** ผสมสองสี t 0 ได้ a 1 ได้ b */
const mix = (a: string, b: string, t: number) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;

/** ป้ายชื่อค่ายที่ขอบชั้น มุมมน ขอบบาง แถบสีของแผ่นคั่นทางซ้าย จำนวนเรื่องอยู่ในวงแบบตัวเลขบนแถบกรอง (BUGS ข้อ 1414)
    ไม่โดนแสงเงา อ่านชัดเท่ากันทุกแบบ · dots จุดบนจอต่อเซนติเมตร วาดสองเท่าของที่เห็นพอดี ย่อแล้วตัวหนังสือคม
    ที่แคบ เอาจำนวนออก ชื่อเป็นตัวเล็กสองบรรทัด แล้วบีบให้พอดี ชื่อครบเสมอและไม่ทับป้ายถัดไป */
export function signFace(s: Sign, tone: ShelfTone, dots: number): THREE.Mesh {
  const H = 1.72,
    K = Math.max(24, Math.round(dots * 2)),
    BAR = K * 0.16,
    PAD = K * 0.42,
    GAP = K * 0.34,
    cv = document.createElement("canvas"),
    c = cv.getContext("2d");
  if (!c) throw new Error("เปิดผืนวาดป้ายค่ายไม่ได้");
  const bold = (size: number) => `600 ${K * size}px ${tone.font}`,
    // เส้นบางกว่านี้ ตัวที่มีเส้นนอนเส้นเดียวอย่าง ー หายตอนย่อลงบนชั้น (BUGS ข้อ 1391.3)
    small = `600 ${K * 0.78}px ${tone.font}`,
    digits = `600 ${K * 0.74}px ${tone.font}`,
    room = (s.width - 0.15) * K - BAR - PAD * 2,
    wide = (font: string, text: string) => ((c.font = font), c.measureText(text).width);
  const count = String(s.count),
    pill = wide(digits, count) + K * 0.56,
    long = wide(bold(0.98), s.label),
    sub = s.sub ? wide(small, s.sub) + GAP : 0,
    // ที่พอถึงบอกชื่ออีกภาษาด้วย ไม่พอเหลือแค่จำนวน
    both = sub > 0 && long + sub + GAP + pill <= room,
    extra = (both ? sub : 0) + GAP + pill,
    full = long + extra <= room,
    // ชื่อเต็มขนาดพออยู่ได้ (บีบไม่เกินหนึ่งในสิบ) ไม่ต้องลดเป็นสองบรรทัด
    lines = full || long * 0.9 <= room ? [s.label] : twoLines(s.label),
    font = bold(lines.length > 1 ? 0.72 : 0.98),
    need = full ? long + extra : Math.max(...lines.map((l) => wide(font, l))),
    fit = Math.min(1, room / need);
  cv.width = Math.round(Math.min(room, need) + BAR + PAD * 2);
  cv.height = Math.round(H * K);
  const { width: w, height: h } = cv,
    mid = h / 2,
    line = Math.max(1, K * 0.05);
  // ตัวป้าย แถบสีซ้ายถูกมุมมนของป้ายตัดให้พอดี
  c.beginPath();
  c.roundRect(line / 2, line / 2, w - line, h - line, K * 0.26);
  c.save();
  c.clip();
  c.fillStyle = tone.paper;
  c.fillRect(0, 0, w, h);
  c.fillStyle = tone.divider;
  c.fillRect(0, 0, BAR + line, h);
  c.restore();
  c.lineWidth = line;
  c.strokeStyle = mix(tone.paper, tone.ink, 0.3);
  c.stroke();
  c.textBaseline = "middle";
  c.fillStyle = tone.ink;
  c.font = font;
  c.setTransform(fit, 0, 0, 1, BAR + PAD, mid + K * 0.05);
  lines.forEach((l, i) => c.fillText(l, 0, (i - (lines.length - 1) / 2) * K * 0.78));
  if (full) {
    if (both) {
      c.fillStyle = mix(tone.ink, tone.paper, 0.28);
      c.font = small;
      c.fillText(s.sub ?? "", long + GAP, K * 0.04);
    }
    const x = w - PAD - pill,
      tall = K * 1.06;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.beginPath();
    c.roundRect(x, mid - tall / 2, pill, tall, tall / 2);
    c.fillStyle = mix(tone.paper, tone.divider, 0.2);
    c.fill();
    c.fillStyle = tone.ink;
    c.font = digits;
    c.textAlign = "center";
    c.fillText(count, x + pill / 2, mid + K * 0.04);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  // ย่อลงครึ่งเดียวพอดี ไม่ต้องใช้ชุดรูปย่อ ซึ่งทำให้ตัวหนังสือเบลอ
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w / K, H),
    new THREE.MeshBasicMaterial({ map: t, toneMapped: false, transparent: true }),
  );
  m.position.x = w / K / 2;
  return m;
}
