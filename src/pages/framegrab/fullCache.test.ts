// ตัวโหลดภาพเต็มของภาพขยาย (BUGS ข้อ 1196) โหลดรอบเฟรมที่ดู ลบที่หลุดช่วง จำเฟรมที่ถอดไม่ได้ และไม่รับผลของเรื่องเก่า
import { beforeEach, expect, test, vi } from "vitest";
import type { VidTable } from "../../lib/api";

type Msg = { dir?: string; done?: number };
type Job = {
  run: string;
  job: number;
  n0: number;
  count: number;
  on: (m: Msg) => void;
  ok: () => void;
  bad: (e: string) => void;
};
const jobs: Job[] = [];
const stopped: number[] = [];
const cleaned: (readonly [string, [number, number] | null])[] = [];
vi.mock("../../lib/api", () => {
  let id = 0;
  return {
    inApp: false,
    nextGrabJob: () => ++id,
    grabApi: {
      full: (_m: string, run: string, job: number, _ss: number, n0: number, count: number, on: Job["on"]) =>
        new Promise<number>((ok, bad) => jobs.push({ run, job, n0, count, on, ok: () => ok(count), bad })),
      fullStop: (job: number) => Promise.resolve(void stopped.push(job)),
      clean: (run: string, keep: [number, number] | null) => Promise.resolve(void cleaned.push([run, keep])),
    },
  };
});
const { FullCache } = await import("./fullCache");

const W = 24;
const table = {
  times: Array.from({ length: 1000 }, (_, i) => (i * 1000) / W),
  keys: [0, 240, 480],
} as unknown as VidTable;
const at = (cur: number, movie = "a.mkv") => ({ movie, table, cur, w: W });
const settle = () => new Promise((r) => setTimeout(r, 0));
/** งานที่ค้างทั้งหมดเขียนไฟล์ครบแล้วจบ */
const finish = async () => {
  for (const j of jobs.splice(0)) {
    j.on({ dir: "D:\\c", done: j.count });
    j.ok();
  }
  await settle();
};
beforeEach(() => {
  jobs.length = stopped.length = cleaned.length = 0;
});

test("เปิดเฟรมแล้วโหลดครบข้างละหนึ่งวินาที เฟรมที่ดูอยู่ขึ้นว่ากำลังโหลดจนไฟล์มา", async () => {
  const c = new FullCache();
  c.show(at(300));
  expect(c.get().loading.has(300)).toBe(true);
  await finish();
  const got = Object.keys(c.get().files).map(Number);
  expect([Math.min(...got), Math.max(...got), got.length]).toEqual([276, 324, 49]);
  expect(c.get().files[300]).toBe("D:\\c\\300.png");
  expect(c.get().loading.size).toBe(0);
});

test("เดินไปไกล งานเดิมถูกหยุด ภาพที่หลุดช่วงถูกลบ", async () => {
  const c = new FullCache();
  c.show(at(300));
  await finish();
  c.show(at(316));
  const before = jobs.map((j) => j.job);
  c.show(at(700));
  expect(before.length).toBeGreaterThan(0);
  expect(stopped).toEqual(expect.arrayContaining(before));
  expect(Object.keys(c.get().files)).toEqual([]);
  expect(cleaned.at(-1)?.[1]).toEqual([676, 724]);
});

test("ถอดไม่ได้ จำเหตุผลของเฟรมที่ไม่มีไฟล์ ขอใหม่แล้วล้างเหตุผลออก", async () => {
  const c = new FullCache();
  c.show(at(300));
  for (const j of jobs.splice(0)) j.bad("ไฟล์เสีย");
  await settle();
  expect(c.get().failed[300]).toBe("ไฟล์เสีย");
  expect(c.get().loading.size).toBe(0);
  c.show(at(300));
  expect(c.get().failed[300]).toBeUndefined();
});

test("เปลี่ยนเรื่องแล้วผลของเรื่องเก่าที่มาช้าไม่ถูกรับ", async () => {
  const c = new FullCache();
  c.show(at(300));
  const old = jobs.splice(0);
  c.reset();
  c.show(at(300, "b.mkv"));
  for (const j of old) {
    j.on({ dir: "D:\\old", done: j.count });
    j.bad("หยุด");
  }
  await settle();
  expect(Object.keys(c.get().files)).toEqual([]);
  expect(c.get().failed).toEqual({});
  expect(c.get().loading.has(300)).toBe(true);
});

test("สรุปที่หน้าจอถืออยู่ไม่ถูกแก้ทีหลัง", async () => {
  const c = new FullCache();
  c.show(at(300));
  const was = c.get();
  await finish();
  expect(was.loading.has(300)).toBe(true);
  expect(Object.keys(was.files)).toEqual([]);
});
