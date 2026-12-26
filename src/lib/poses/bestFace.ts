/* เลือกฉากที่ใช้เป็นรูปของท่า (BUGS ข้อ 1232) · ฟังก์ชันล้วน */
import type { Face } from "./faces";
import type { PoseSum } from "./poseStats";

/** ฉากหัวใจก่อน แล้วช่วงที่ยาวสุด เรื่องที่หาไฟล์ไม่เจอใช้ไม่ได้ · กลางช่วงเห็นท่าชัดกว่าตอนเพิ่งเริ่ม
    ฉากที่ยังดำเนินท่าเดิมต่อ ได้รูปเดิมเสมอ เปิดหน้าใหม่แล้วรูปไม่สลับไปมา */
export function bestFace(sum: PoseSum | undefined): Face | null {
  const parts = (sum?.runs ?? [])
    .filter((r) => r.film.here)
    .flatMap((r) => r.parts.map((p) => ({ ...p, path: r.film.file.path })))
    .sort(
      (a, b) => Number(b.liked) - Number(a.liked) || b.to - b.from - (a.to - a.from) || a.path.localeCompare(b.path),
    );
  const best = parts[0];
  return best ? { path: best.path, at: (best.from + best.to) / 2 } : null;
}
