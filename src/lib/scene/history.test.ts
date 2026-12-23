/* เลิกทำหลายขั้นของหน้าฉาก (BUGS ข้อ 1112) */
import { beforeEach, expect, it } from "vitest";
import { forget, remember, undoLast } from "./history";

beforeEach(forget);

it("ย้อนจากขั้นล่าสุดไปขั้นแรก หมดแล้วได้ null", async () => {
  const done: string[] = [];
  for (const label of ["หนึ่ง", "สอง"]) remember({ label, back: async () => done.push(label) });
  expect((await undoLast())?.label).toBe("สอง");
  expect((await undoLast())?.label).toBe("หนึ่ง");
  expect(await undoLast()).toBeNull();
  expect(done).toEqual(["สอง", "หนึ่ง"]);
});

it("ย้อนไม่สำเร็จ ขั้นนั้นยังอยู่ให้ลองใหม่", async () => {
  let ok = false;
  remember({
    label: "ลบ",
    back: async () => {
      if (!ok) throw new Error("ไฟล์ถูกใช้อยู่");
    },
  });
  await expect(undoLast()).rejects.toThrow("ไฟล์ถูกใช้อยู่");
  ok = true;
  expect((await undoLast())?.label).toBe("ลบ");
});

it("กดรัวระหว่างย้อนอยู่ ไม่ย้อนซ้ำขั้นเดิม", async () => {
  let times = 0;
  remember({ label: "เลื่อน", back: () => new Promise((go) => setTimeout(() => go(times++), 5)) });
  const both = await Promise.all([undoLast(), undoLast()]);
  expect(both.map((s) => s?.label ?? null)).toEqual(["เลื่อน", null]);
  expect(times).toBe(1);
});

it("เปลี่ยนเรื่องแล้วไม่มีอะไรให้ย้อน", async () => {
  remember({ label: "ของเรื่องก่อน", back: async () => {} });
  forget();
  expect(await undoLast()).toBeNull();
});
