import { expect, test } from "vitest";
import type { Songs, VidTable } from "../../lib/api";
import { inFile, justBegan, onLine, songAt, songRows, songWhy } from "./songCalc";

const table = { start: 0.5, base: 520, times: [] } as unknown as VidTable;
const songs: Songs = {
  op: { span: [60.52, 150.52], by: "sound" },
  ed: { span: null, by: "sound" },
  state: "ready",
  why: "",
};

test("เวลาในไฟล์กับเวลาบนเส้นแปลงไปกลับได้ค่าเดิม แม้ไฟล์ไม่ได้เริ่มที่ศูนย์", () => {
  const [op, ...rest] = onLine(songs, table);
  expect(rest).toEqual([]);
  expect(op!.from).toBeCloseTo(60_000, 6);
  expect(inFile(table, op!.from)).toBeCloseTo(60.52, 6);
  expect(onLine(songs, null)[0]!.to).toBeCloseTo(150_520, 6);
  expect(onLine(null, table)).toEqual([]);
});

test("ปุ่มขึ้นตั้งแต่เฟรมแรกของเพลง หายก่อนเพลงจบ", () => {
  const all = onLine(songs, table);
  expect(songAt(all, 59_990)).toBeNull();
  expect(songAt(all, 60_000)?.which).toBe("op");
  expect(songAt(all, 148_000)?.which).toBe("op");
  expect(songAt(all, 149_000)).toBeNull();
});

test("ข้ามให้เองเฉพาะตอนหนังเล่นมาถึงต้นเพลง ไม่ใช่ตอนผู้ใช้เลื่อนมากลางเพลง", () => {
  const [op] = onLine(songs, table);
  expect(justBegan(op!, 60_100)).toBe(true);
  expect(justBegan(op!, 75_000)).toBe(false);
});

test("เมนูบอกว่าแต่ละเพลงอยู่ตรงไหน หรือทำไมยังไม่มี", () => {
  const lines = onLine(songs, table);
  expect(songRows(songs, lines, true)).toEqual({ op: "1:00 ถึง 2:30", ed: "ไม่มี", editWhy: null, againWhy: null });
  const none = (state: Songs["state"]): Songs => ({ op: null, ed: null, state, why: "" });
  expect(songRows(none("working"), [], true)).toMatchObject({ op: "กำลังหา", againWhy: expect.stringContaining("รอ") });
  expect(songRows(none("alone"), [], true).againWhy).toContain("ไม่มีตอนอื่น");
  expect(songRows(none("failed"), [], true)).toMatchObject({ op: "หาไม่ได้", againWhy: null });
  expect(songRows(null, [], false).editWhy).toContain("ยังไม่พร้อม");
});

test("ช่วงที่บันทึกไม่ได้บอกเหตุผล", () => {
  expect(songWhy(null, 5)).toContain("จุดเริ่ม");
  expect(songWhy(5, null)).toContain("จุดจบ");
  expect(songWhy(9000, 9500)).toContain("หนึ่งวินาที");
  expect(songWhy(9000, 5000)).toContain("หนึ่งวินาที");
  expect(songWhy(0, 90_000)).toBeNull();
});
