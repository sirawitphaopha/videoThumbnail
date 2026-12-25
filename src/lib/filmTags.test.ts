/* ที่เก็บแท็กของเรื่อง บันทึกรัว เลิกทำ และตอนบันทึกไม่ลง (BUGS ข้อ 1229) */
import { expect, it } from "vitest";
import type { FilmTags, TagBody, TagsOpen } from "./api";
import { filmStore } from "./filmTags";

const blank = (): FilmTags => ({
  key: "k",
  movie: null,
  adult: true,
  title: "ตัวอย่าง",
  file: { path: "D:\\ก.mkv", size: 1, duration: 100 },
  spans: [],
  pins: [],
  cuts: null,
  done: false,
  rev: 0,
});
/** ฝั่ง Rust จำลอง · fail โยนครั้งเดียว · hold ค้างไว้จนเรียก */
function rust() {
  const r = {
    file: blank(),
    sent: [] as TagBody[],
    fail: null as string | null,
    hold: null as Promise<void> | null,
    open: async (): Promise<TagsOpen> => ({ tags: structuredClone(r.file), broken: null }),
    save: async (_: string, __: string | null, rev: number, body: TagBody) => {
      r.sent.push(body);
      await r.hold;
      const why = r.fail;
      r.fail = null;
      if (why) throw why;
      if (rev !== r.file.rev) throw "stale แก้จากหน้าอื่นไปแล้ว";
      r.file = { ...r.file, ...structuredClone(body), rev: rev + 1 };
      return structuredClone(r.file);
    },
  };
  return r;
}
const opened = async () => {
  const r = rust(),
    s = filmStore("D:\\ก.mkv", null, r);
  await s.load();
  return { r, s };
};
const cut = (at: number) => (b: TagBody) => ({ ...b, cuts: [...(b.cuts ?? []), at] });

it("แก้แล้วเห็นทันที ลงไฟล์แล้วบอกว่าเสร็จ", async () => {
  const { r, s } = await opened(),
    end = s.edit("ติดครบแล้ว", (b) => ({ ...b, done: true }));
  expect(s.now()).toMatchObject({ saving: true, tags: { done: true, rev: 0 } });
  expect(await end).toEqual({ end: "ok" });
  expect(s.now()).toMatchObject({ saving: false, undo: "ติดครบแล้ว", tags: { done: true, rev: 1 } });
  expect(r.file.done).toBe(true);
});

it("แก้รัวระหว่างบันทึก ส่งรวมครั้งเดียวและไม่มีอันไหนหาย", async () => {
  const { r, s } = await opened();
  let go = () => {};
  r.hold = new Promise((ok) => (go = ok));
  const ends = [1, 2, 3].map((at) => s.edit("แบ่งซีน", cut(at)));
  go();
  expect(await Promise.all(ends)).toEqual([{ end: "ok" }, { end: "ok" }, { end: "ok" }]);
  expect(r.sent.map((b) => b.cuts)).toEqual([[1], [1, 2, 3]]);
  expect(s.now().tags).toEqual(r.file);
});

it("เลิกทำกับทำซ้ำ ลงไฟล์ด้วย", async () => {
  const { r, s } = await opened();
  await s.edit("หนึ่ง", cut(1));
  await s.edit("สอง", cut(2));
  await s.undo();
  expect(r.file.cuts).toEqual([1]);
  expect(s.now()).toMatchObject({ undo: "หนึ่ง", redo: "สอง" });
  await s.redo();
  expect(r.file.cuts).toEqual([1, 2]);
  await s.undo();
  await s.edit("สาม", cut(3));
  expect(s.now()).toMatchObject({ undo: "สาม", redo: null });
  expect(await s.redo()).toEqual({ end: "same" });
});

it("บันทึกไม่ลง คืนค่าที่อยู่ในไฟล์พร้อมเหตุผล และไม่เหลือในรายการเลิกทำ", async () => {
  const { r, s } = await opened();
  await s.edit("หนึ่ง", cut(1));
  r.fail = "ไดรฟ์เต็ม";
  expect(await s.edit("สอง", cut(2))).toEqual({ end: "failed", why: "ไดรฟ์เต็ม" });
  expect(s.now()).toMatchObject({ saving: false, undo: "หนึ่ง", tags: { cuts: [1] } });
  r.fail = "ไดรฟ์เต็ม";
  await s.undo();
  expect(s.now()).toMatchObject({ undo: "หนึ่ง", redo: null, tags: { cuts: [1] } });
});

it("หน้าอื่นแก้ไปก่อน ได้ของใหม่มาแทนและย้อนทับของหน้านั้นไม่ได้", async () => {
  const { r, s } = await opened();
  await s.edit("หนึ่ง", cut(1));
  r.file = { ...r.file, done: true, rev: 9 };
  expect(await s.edit("สอง", cut(2))).toEqual({ end: "stale" });
  expect(s.now()).toMatchObject({ undo: null, redo: null, tags: { rev: 9, done: true, cuts: [1] } });
  expect(await s.edit("สอง", cut(2))).toEqual({ end: "ok" });
});

it("อ่านไฟล์แท็กไม่ได้ แก้ไม่ได้และไม่ส่งไปบันทึก", async () => {
  const r = rust(),
    s = filmStore("D:\\ก.mkv", null, { ...r, open: async () => ({ tags: blank(), broken: "ไฟล์เสีย" }) });
  await s.load();
  expect(await s.edit("หนึ่ง", cut(1))).toEqual({ end: "failed", why: "ไฟล์เสีย" });
  expect(r.sent).toEqual([]);
});

it("คืนก้อนเดิม ไม่บันทึกและไม่นับเป็นขั้น", async () => {
  const { r, s } = await opened();
  expect(await s.edit("เปล่า", (b) => b)).toEqual({ end: "same" });
  expect([r.sent.length, s.now().undo]).toEqual([0, null]);
});
