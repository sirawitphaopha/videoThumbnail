/* ของที่ไม่เปลี่ยนต้องได้ก้อนเดิม ไม่งั้นการ์ดทั้งชั้นสร้างใหม่ทุกครั้งที่คลังเปลี่ยน จอตอบช้าระหว่างอ่านโฟลเดอร์ (BUGS ข้อ 1447) */
import { expect, it } from "vitest";
import type { Movie } from "../../lib/api";
import { setTagConfig, shownTags } from "../../lib/tagGroups";
import { withCover } from "./ShelfGrid";

it("เรื่องเดิม ปกแบบเดิม ได้ก้อนเดิม · สลับปกตั้งปกนอนได้คนละก้อน", () => {
  const m = { id: "a", thumb: "1", thumb2: "2", coverAspect: 0.7, cover2Aspect: 1.5 } as Movie;
  expect(withCover(m, "tall")).toBe(withCover(m, "tall"));
  expect(withCover(m, "tall").thumb).toBe("1");
  expect(withCover(m, "wide").thumb).toBe("2");
  expect(withCover({ ...m, thumb: "3" }, "tall").thumb).toBe("3");
});

it("แท็กของเรื่องเดิมไม่คิดซ้ำ แก้ค่าตั้งแท็กแล้วคิดใหม่", () => {
  const tags = ["drama", "hd"];
  setTagConfig({ groups: [] });
  expect(shownTags(tags, "A-1")).toBe(shownTags(tags, "A-1"));
  expect(shownTags(tags, "A-1")).toEqual(["drama", "hd"]);
  setTagConfig({ groups: [{ name: "HD", meaning: "", words: ["hd"], hidden: true }] });
  expect(shownTags(tags, "A-1")).toEqual(["drama"]);
  setTagConfig({ groups: [], hiddenFor: { "A-1": ["drama"] } });
  expect(shownTags(tags, "A-1")).toEqual(["hd"]);
  expect(shownTags(tags, "B-2")).toEqual(["drama", "hd"]);
  setTagConfig(undefined);
});
