/* กล่องของ Windows เปิดได้ทีละกล่อง (BUGS ข้อ 1447) */
import { expect, it } from "vitest";
import { oneAtATime } from "./dialogs";

it("กดซ้ำตอนกล่องยังเปิดอยู่ ได้ผลเหมือนยกเลิก ปิดแล้วเปิดใหม่ได้", async () => {
  let close: (path: string) => void = () => {},
    opened = 0;
  const ask = () => {
    opened++;
    return new Promise<string>((ok) => (close = ok));
  };
  const first = oneAtATime(ask);
  expect(await oneAtATime(ask)).toBeNull();
  close("D:/หนัง");
  expect(await first).toBe("D:/หนัง");
  const again = oneAtATime(ask);
  close("D:/อื่น");
  expect(await again).toBe("D:/อื่น");
  expect(opened).toBe(2);
});

it("กล่องเปิดไม่สำเร็จ ครั้งต่อไปยังเปิดได้", async () => {
  await expect(oneAtATime(() => Promise.reject(new Error("พัง")))).rejects.toThrow("พัง");
  expect(await oneAtATime(() => Promise.resolve(1))).toBe(1);
});
