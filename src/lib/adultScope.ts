/* แยกว่าเรื่องไหนอยู่ชั้นวางหนังปกติ เรื่องไหนอยู่คลังหนังผู้ใหญ่ (BUGS ข้อ 365.1 365.5)
   ① ป้ายที่ติดเองจากเมนูคลิกขวา (ค่าตั้ง javScopeOverride ตามรหัสเรื่อง) ชนะทุกอย่าง · ไม่ย้ายไฟล์ พี่กันเลือก "ติดป้าย ไม่ย้ายไฟล์"
   ② ไฟล์ที่แปลงเองอยู่คลังเดียวกับต้นฉบับ (Movie.encode) เพราะไฟล์อยู่นอกโฟลเดอร์ของคลัง (BUGS ข้อ 1105)
   ③ ไม่มีทั้งสองอย่าง ดูโฟลเดอร์ที่ครอบที่อยู่ไฟล์ โฟลเดอร์ที่ยาวที่สุดชนะ
   เดิมดูแค่ root (โฟลเดอร์ที่ตัวอ่านเจอไฟล์ก่อน) ตั้งโฟลเดอร์หนังผู้ใหญ่ไว้ข้างในโฟลเดอร์หนังปกติ ไฟล์ถูกอ่านเจอจากโฟลเดอร์ปกติก่อน
   หนังผู้ใหญ่ไปขึ้นชั้นวางปกติ ลองแล้ว SSIS-001 ใน หนังปกติ\ผู้ใหญ่ ขึ้นชั้นวางปกติ (รายงาน REVIEW-2026-12-12-คลังหนังผู้ใหญ่ ข้อ 1) */
import type { Movie, Settings } from "./api";

export type Scope = "adult" | "regular";

const norm = (p: string) => p.replace(/\//g, "\\").replace(/\\+$/, "").toLowerCase();

/** ชุดข้อมูลที่ใช้แยก สร้างครั้งเดียวต่อค่าตั้ง แล้วเรียก scopeOf ทีละเรื่อง */
export function scopeRules(
  s:
    | (Pick<Settings, "folders"> & { adultFolders?: string[]; javScopeOverride?: Record<string, string> })
    | null
    | undefined,
) {
  const roots: { p: string; scope: Scope }[] = [
    ...(s?.folders ?? []).map((p) => ({ p: norm(p), scope: "regular" as Scope })),
    ...(s?.adultFolders ?? []).map((p) => ({ p: norm(p), scope: "adult" as Scope })),
    // โฟลเดอร์เดียวกันตั้งไว้ทั้งสองคลัง ถือเป็นคลังผู้ใหญ่ เดิมคลังปกติชนะ หนังผู้ใหญ่ทั้งโฟลเดอร์ค้างอยู่ชั้นวางปกติ (BUGS ข้อ 698)
  ].sort((a, b) => b.p.length - a.p.length || (a.scope === b.scope ? 0 : a.scope === "adult" ? -1 : 1));
  return {
    roots,
    /** เรื่องที่รู้แล้วว่าอยู่คลังไหน ถามซ้ำทุกครั้งที่คลังเปลี่ยน ไม่ต้องไล่โฟลเดอร์ใหม่ (BUGS ข้อ 1424.2) */
    known: new WeakMap<object, Scope>(),
    override: s?.javScopeOverride ?? {},
    hasAdult: (s?.adultFolders?.length ?? 0) > 0 || Object.values(s?.javScopeOverride ?? {}).includes("adult"),
  };
}
export type ScopeRules = ReturnType<typeof scopeRules>;

/** เรื่องนี้อยู่คลังไหน · ไม่อยู่ใต้โฟลเดอร์ไหนเลย (โฟลเดอร์ถูกลบจากค่าตั้งแล้ว) ใช้ root เดิมเทียบ ไม่เจอถือเป็นชั้นวางปกติ */
type Placed = Pick<Movie, "id" | "path" | "root" | "encode">;
export function scopeOf(m: Placed, r: ScopeRules): Scope {
  const had = r.known.get(m);
  if (had) return had;
  const is = findScope(m, r);
  r.known.set(m, is);
  return is;
}
function findScope(m: Placed, r: ScopeRules): Scope {
  const o = r.override[m.id];
  if (o === "adult" || o === "regular") return o;
  if (m.encode) return m.encode.adult ? "adult" : "regular";
  const p = norm(m.path);
  for (const x of r.roots) if (p.startsWith(x.p + "\\")) return x.scope;
  const root = norm(m.root);
  return r.roots.find((x) => x.p === root)?.scope ?? "regular";
}

/** ค่าตั้งใหม่หลังย้ายเรื่องไปอีกคลัง · ย้ายกลับไปคลังที่โฟลเดอร์ตรงอยู่แล้วลบป้ายทิ้ง ไม่เก็บป้ายที่ไม่จำเป็น */
export function moveScope(m: Placed, to: Scope, s: Parameters<typeof scopeRules>[0]): Record<string, string> {
  const next = { ...s?.javScopeOverride };
  delete next[m.id];
  if (
    scopeOf(m, scopeRules({ folders: s?.folders ?? [], adultFolders: s?.adultFolders, javScopeOverride: next })) !== to
  )
    next[m.id] = to;
  return next;
}
