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

/** ป้ายชื่อค่ายที่ขอบชั้น ชื่อกับจำนวนเรื่อง ไม่โดนแสงเงา อ่านชัดเท่ากันทุกแบบ
    ที่แคบ เอาจำนวนออก ชื่อเป็นตัวเล็กสองบรรทัด แล้วบีบให้พอดี ชื่อครบเสมอและไม่ทับป้ายถัดไป */
export function signFace(s: Sign, tone: ShelfTone): THREE.Mesh {
  const H = 1.9,
    K = 48,
    PAD = K * 0.32,
    cv = document.createElement("canvas"),
    c = cv.getContext("2d");
  if (!c) throw new Error("เปิดผืนวาดป้ายค่ายไม่ได้");
  const bold = (size: number) => `600 ${K * size}px ${tone.font}`,
    // เส้นบางกว่านี้ ตัวที่มีเส้นนอนเส้นเดียวอย่าง ー หายตอนย่อลงบนชั้น (BUGS ข้อ 1391.3)
    small = `600 ${K * 0.92}px ${tone.font}`,
    room = (s.width - 0.15) * K - PAD * 2,
    wide = (font: string, text: string) => ((c.font = font), c.measureText(text).width);
  const long = wide(bold(1.12), s.label),
    both = `  ${s.sub}  ${s.count}`,
    // ที่พอถึงบอกชื่ออีกภาษาด้วย ไม่พอเหลือแค่จำนวน
    count = s.sub && long + wide(small, both) <= room ? both : `  ${s.count}`,
    extra = wide(small, count),
    full = long + extra <= room,
    // ชื่อเต็มขนาดพออยู่ได้ (บีบไม่เกินหนึ่งในสิบ) ไม่ต้องลดเป็นสองบรรทัด
    lines = full || long * 0.9 <= room ? [s.label] : twoLines(s.label),
    font = bold(lines.length > 1 ? 0.8 : 1.12),
    need = full ? long + extra : Math.max(...lines.map((l) => wide(font, l))),
    fit = Math.min(1, room / need);
  cv.width = Math.round(Math.min(room, need) + PAD * 2);
  cv.height = Math.round(H * K);
  c.fillStyle = tone.paper;
  c.fillRect(0, 0, cv.width, cv.height);
  c.textBaseline = "middle";
  c.fillStyle = tone.ink;
  c.font = font;
  c.setTransform(fit, 0, 0, 1, PAD, cv.height / 2 + 2);
  lines.forEach((l, i) => c.fillText(l, 0, (i - (lines.length - 1) / 2) * K * 0.86));
  if (full) {
    c.globalAlpha = 0.7;
    c.font = small;
    c.fillText(count, long, 0);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const w = cv.width / K,
    m = new THREE.Mesh(new THREE.PlaneGeometry(w, H), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }));
  m.position.x = w / 2;
  return m;
}
