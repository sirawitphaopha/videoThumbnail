/* ข้อมูลชุดใหม่ที่ส่งกลับมาทั้งก้อน ส่วนที่ค่าเหมือนเดิมใช้ชิ้นเดิม (BUGS ข้อ 713)
   ฝั่ง Rust ส่งค่าตั้งกลับมาทั้งชุดทุกครั้งที่บันทึก ทุกช่องเป็นชิ้นใหม่ ตัวที่จำผลไว้ตามชิ้นจึงคิดใหม่หมดทั้งที่ค่าไม่เปลี่ยน */

const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** คืนค่าเท่ากับ next เสมอ ต่างแค่ชิ้นไหนเหมือน old ทุกอย่างคืนชิ้นของ old */
export function keepSame<T>(old: unknown, next: T): T {
  if (Object.is(old, next)) return next;
  if (Array.isArray(old) && Array.isArray(next)) {
    const out = next.map((v, i) => keepSame(old[i], v));
    return (out.length === old.length && out.every((v, i) => Object.is(v, old[i])) ? old : out) as T;
  }
  if (plain(old) && plain(next)) {
    const keys = Object.keys(next),
      was = Object.keys(old),
      out: Record<string, unknown> = {};
    for (const k of keys) out[k] = keepSame(old[k], next[k]);
    // ลำดับช่องมีความหมายในบางค่า (กลุ่มแท็ก) สลับลำดับถือว่าเปลี่ยน
    return (
      keys.length === was.length && keys.every((k, i) => k === was[i] && Object.is(out[k], old[k])) ? old : out
    ) as T;
  }
  return next;
}
