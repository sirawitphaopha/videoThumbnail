/* ค้นหาช่องในหน้าตั้งค่าละเอียด (BUGS ข้อ 1075 · รายงานข้อ 15.2.1) ชื่อค่าอังกฤษหรือความหมายไทย ลืมสลับแป้นก็เจอ
   ชื่อตรงมาก่อน ต้นชื่อ กลางชื่อ ความหมาย แล้วคำแนะนำ · ไม่สนขีดในชื่อ aqmode จึงเจอ aq-mode */
import { englishToThai, norm, thaiToEnglish } from "../thaiSearch";
import type { AdvField } from "./advFields";

const flat = (s: string) => norm(s).replace(/[-_.\s]/g, "");

function rank(f: AdvField, query: string): number {
  const q = flat(query),
    names = [f.name, f.label ?? "", f.same ?? ""].map(flat).filter(Boolean);
  if (!q) return -1;
  if (names.includes(q)) return 0;
  if (names.some((n) => n.startsWith(q))) return 1;
  if (names.some((n) => n.includes(q))) return 2;
  const near = [
    f.what,
    f.group,
    ...(f.choices ?? []).map((c) => c.label),
    ...(f.parts ?? []).map((p) => `${p.name} ${p.what}`),
  ];
  if (near.some((t) => flat(t).includes(q))) return 3;
  const all = flat([f.name, f.label, ...near, f.tip, f.range, f.why].join(" "));
  return norm(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => all.includes(flat(w)))
    ? 4
    : -1;
}

/** used คำที่ใช้ค้นจริง ต่างจากที่พิมพ์เมื่อลืมสลับแป้น */
export function findFields(fields: AdvField[], query: string): { hits: AdvField[]; used: string } {
  const run = (q: string) =>
    fields
      .map((f) => ({ f, at: rank(f, q) }))
      .filter((x) => x.at >= 0)
      // sort ของ JavaScript คงลำดับเดิมเมื่อเท่ากัน จึงเรียงตามแท็บให้เอง
      .sort((a, b) => a.at - b.at)
      .map((x) => x.f);
  const q = query.trim();
  if (!q) return { hits: [], used: "" };
  const hits = run(q);
  if (hits.length) return { hits, used: q };
  for (const other of [thaiToEnglish(q), englishToThai(q)]) {
    const found = other === q ? [] : run(other);
    if (found.length) return { hits: found, used: other };
  }
  return { hits: [], used: q };
}
