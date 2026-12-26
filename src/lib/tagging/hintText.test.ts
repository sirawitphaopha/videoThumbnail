import { expect, it } from "vitest";
import { HINT_MODES, type HintJob } from "../api";
import { jobText, setText } from "./hintText";

const job = (p: Partial<HintJob>) => ({ state: "wait", step: null, share: 0, left: null, why: null, ...p }) as HintJob;

it("บอกว่าแบบนี้ทำอะไรบ้าง", () => {
  expect(setText(HINT_MODES.fast)).toBe("ดูภาพทุก 10 วินาที");
  expect(setText(HINT_MODES.fine)).toBe("ดูภาพทุก 5 วินาที ฟังคำพูดด้วยสองโมเดล แยกชนิดเสียง");
  expect(setText({ look: null, hear: null, sounds: false })).toBe("ยังไม่ได้เลือกว่าให้ทำอะไร");
});
it("สถานะของแต่ละเรื่องในคิว", () => {
  expect(jobText(job({}), 2, true)).toBe("รอคิวที่ 2");
  expect(jobText(job({ share: 0.4 }), 2, false)).toBe("ค้างไว้ที่ 40%");
  expect(jobText(job({ state: "work", step: "look", share: 0.42, left: 350 }), 1, true)).toBe(
    "กำลังดูภาพ 42% เหลือราว 6 นาที",
  );
  expect(jobText(job({ state: "work", share: 0 }), 1, true)).toBe("กำลังเตรียมไฟล์ 0%");
  expect(jobText(job({ state: "work", step: "hear", share: 0.5 }), 1, false)).toBe("พักไว้ที่ 50%");
  expect(jobText(job({ state: "failed", why: "เปิดไฟล์หนังไม่ได้" }), 1, true)).toBe("เปิดไฟล์หนังไม่ได้");
});
