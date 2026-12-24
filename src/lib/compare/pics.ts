/* ที่เก็บภาพของหน้าเทียบเฟรม จำตามไฟล์กับเวลา (แผน encode ชั้น 4.1)
   คำตอบเก็บใต้กุญแจของคำขอนั้นเสมอ คำตอบเก่าที่มาทีหลังจึงทับภาพของเฟรมใหม่ไม่ได้
   ภาพนับว่าพร้อมเมื่อถอดเสร็จแล้ว สลับขึ้นจอได้โดยไม่เห็นช่องว่าง */

export type Pic<T> = { state: "wait" } | { state: "ready"; url: string; got: T } | { state: "bad"; why: string };
export type Made<T> = { url: string; got: T };
export type PicStore<T> = ReturnType<typeof picStore<T>>;

/** จำไว้กี่ภาพ พอสำหรับสี่ไฟล์สามสิบเฟรม · จำแค่ที่อยู่ ตัวภาพเบราว์เซอร์จัดการเอง */
const KEEP = 120;

/** Rust ยกเลิกคำขอนี้เพราะมีคำขอใหม่ของไฟล์เดียวกัน */
const cancelled = (e: unknown) => !!e && typeof e === "object" && (e as { kind?: string }).kind === "cancelled";
const whyOf = (e: unknown) =>
  e && typeof e === "object" && "title" in e
    ? String((e as { title: unknown }).title)
    : e instanceof Error
      ? e.message
      : String(e);

async function decoded(url: string) {
  const im = new Image();
  im.src = url;
  // ข้อความของเบราว์เซอร์เป็นภาษาอังกฤษ และบอกแค่ว่าถอดไม่ได้
  await im.decode().catch(() => {
    throw new Error("เปิดภาพที่ทำไว้ไม่ได้ ไฟล์ภาพชั่วคราวอาจถูกลบ");
  });
}

export function picStore<T>(ready: (url: string) => Promise<void> = decoded) {
  const pics = new Map<string, Pic<T>>(),
    subs = new Set<() => void>();
  /** กุญแจที่จอต้องการตอนนี้ */
  let wanted = new Set<string>(),
    version = 0;
  const tell = () => {
    version++;
    subs.forEach((f) => f());
  };
  const put = (key: string, pic: Pic<T>) => {
    pics.delete(key);
    pics.set(key, pic);
    for (const old of pics.keys()) {
      if (pics.size <= KEEP) break;
      if (!wanted.has(old)) pics.delete(old);
    }
    tell();
  };
  const run = async (key: string, make: () => Promise<Made<T>>) => {
    put(key, { state: "wait" });
    try {
      const { url, got } = await make();
      await ready(url);
      put(key, { state: "ready", url, got });
    } catch (e) {
      if (!cancelled(e)) return put(key, { state: "bad", why: whyOf(e) });
      // กดไปเฟรมอื่นแล้วกดกลับก่อนคำขอแรกจบ จอยังต้องการภาพนี้อยู่
      if (wanted.has(key)) return run(key, make);
      pics.delete(key);
    }
  };
  return {
    /** ทั้งชุดที่จอต้องการตอนนี้ ขอเฉพาะที่ยังไม่มี · เรียงตามความสำคัญ */
    want(needs: { key: string; make: () => Promise<Made<T>> }[]) {
      wanted = new Set(needs.map((n) => n.key));
      for (const { key, make } of needs) if (!pics.has(key)) void run(key, make);
    },
    at: (key: string): Pic<T> | null => pics.get(key) ?? null,
    /** ลืมภาพนี้แล้วให้ขอใหม่ ไฟล์ภาพในโฟลเดอร์ชั่วคราวถูกลบไปแล้ว หรือผู้ใช้กดลองใหม่ */
    forget(key: string) {
      if (pics.delete(key)) tell();
    },
    version: () => version,
    subscribe(f: () => void) {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
  };
}
