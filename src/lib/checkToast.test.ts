import { expect, test } from "vitest";
import type { CheckFinished } from "./api";
import { finishToast } from "./checkToast";

const r = (o: Partial<CheckFinished> = {}): CheckFinished => ({
  mode: "quick",
  total: 29,
  done: 29,
  ok: 0,
  bad: 0,
  changed: 0,
  partial: 0,
  failed: 0,
  cancelled: false,
  seconds: 1,
  at: 0,
  ...o,
});

test("ตรวจเสร็จแล้วมีเรื่องตรวจไม่ได้ แถบเหลืองหายเอง ไม่ค้าง (BUGS ข้อ 868)", () => {
  const t = finishToast(r({ ok: 18, partial: 9, failed: 2 }));
  expect(t).toMatchObject({ kind: "warn", ms: 5000, detail: "สมบูรณ์ 18, ตรวจได้บางส่วน 9, ตรวจไม่ได้ 2" });
});

test("มีแต่ตรวจได้บางส่วน หายเองเหมือนกัน", () => {
  expect(finishToast(r({ ok: 20, partial: 9 }))).toMatchObject({ kind: "warn", ms: 5000 });
});

test("มีไฟล์เสียหายจริง แถบอยู่จนกดปิด", () => {
  const t = finishToast(r({ ok: 27, bad: 1, failed: 1 }));
  expect(t.kind).toBe("bad");
  expect(t.ms).toBeUndefined();
});

test("สมบูรณ์ทุกเรื่องกับหยุดตรวจ", () => {
  expect(finishToast(r({ ok: 29 })).kind).toBe("ok");
  expect(finishToast(r({ cancelled: true, done: 3 })).title).toBe("หยุดตรวจแล้ว ตรวจไป 3 จาก 29 เรื่อง");
});
