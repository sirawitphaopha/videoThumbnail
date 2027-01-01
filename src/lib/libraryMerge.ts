/* รวมหนังที่ทยอยอ่านเสร็จเข้ารายการทีเดียวหลายเรื่อง (BUGS ข้อ 1424.2)
   เดิมหนึ่งเรื่องไล่หาในรายการทั้งคลัง คัดลอกรายการ แล้ววาดใหม่ทุกหน้า อ่านเข้าคลังวินาทีละสิบเรื่องจนกดเมนูไม่ติด */
import type { Movie } from "./api";

/** เรื่องที่เลขไฟล์หรือที่อยู่ตรงกันแทนที่เดิม เรื่องใหม่ต่อท้าย */
export function mergeMovies(movies: Movie[], batch: Iterable<Movie>): Movie[] {
  const next = movies.slice(),
    byId = new Map(next.map((m, i) => [m.id, i])),
    byPath = new Map(next.map((m, i) => [m.path, i]));
  for (const m of batch) {
    const i = byId.get(m.id) ?? byPath.get(m.path) ?? next.length;
    next[i] = m;
    byId.set(m.id, i);
    byPath.set(m.path, i);
  }
  return next;
}

/** เรื่องที่ห่อใหม่หรือเปลี่ยนชื่อ เลขไฟล์เปลี่ยน แทนใบเดิม ไม่ขึ้นเป็นสองใบระหว่างรออ่านโฟลเดอร์ (BUGS ข้อ 1518) */
export function moveMovies(movies: Movie[], moved: { was: string; movie: Movie }[]): Movie[] {
  const to = new Map(moved.map((m) => [m.was, m.movie]));
  return movies.map((m) => to.get(m.id) ?? m);
}

/** รายการทั้งคลังที่ส่งมาตอนอ่านจบ เรื่องที่ไม่เปลี่ยนใช้ก้อนเดิม หน้าจอไม่ต้องคิดใหม่ทั้งคลัง */
export function keepSame(was: Movie[], now: Movie[]): Movie[] {
  const old = new Map(was.map((m) => [m.id, m])),
    next = now.map((m) => {
      const had = old.get(m.id);
      return had && JSON.stringify(had) === JSON.stringify(m) ? had : m;
    });
  return next.length === was.length && next.every((m, i) => m === was[i]) ? was : next;
}
