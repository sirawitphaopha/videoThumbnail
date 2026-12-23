/* หมวดของหน้าต่างปรับภาพ เปิด ปิด คำสั้น และเลขคี่ (BUGS ข้อ 1074) */
import { expect, it } from "vitest";
import type { PictureFilters } from "../api";
import { ENCODE_PRESETS } from "./data";
import { adjusted, draftOf, oddSides, PIC_TABS, pictureOf, tabOff, tabOn, tidy, type PicDraft } from "./filters";
import { FILTERS_OFF } from "./filtersOff";
import { nearestRate, outFps, rateText } from "./fps";
import { sameSpec } from "./same";

const OFF = draftOf({ short: 0, aspect: "", aspectFit: "" });
const tuned = (f: Partial<PictureFilters>, o: Partial<PicDraft> = {}): PicDraft => ({
  ...OFF,
  ...o,
  filters: { ...FILTERS_OFF, ...f },
});
const onTabs = (d: PicDraft) => PIC_TABS.filter((t) => tabOn(d, t));

it("ชุดที่ไม่มีช่องตัวกรองเท่ากับชุดที่ปิดทุกตัว", () => {
  for (const { spec } of ENCODE_PRESETS) {
    const filled = { ...spec, picture: pictureOf(draftOf(spec.picture)) };
    expect(sameSpec(spec, filled)).toBe(true);
  }
});

it("เปิดอะไรไว้ จุดสีขึ้นหมวดนั้นหมวดเดียว ปิดหมวดแล้วหาย", () => {
  const cases: [PicDraft, string][] = [
    [tuned({}, { crop: { top: 2, bottom: 0, left: 0, right: 0 } }), "crop"],
    [tuned({ rotate: 90 }), "size"],
    [tuned({}, { short: 720 }), "size"],
    [tuned({ scan: "ivtc" }), "scan"],
    [tuned({ fadeOut: 2 }), "fps"],
    [tuned({ deflicker: true }), "clean"],
    [tuned({ chroma: 1 }), "sharp"],
    [tuned({ color: { ...FILTERS_OFF.color, mids: [0, 5, 0] } }), "color"],
    [tuned({}, { burn: { kind: "track", stream: 3 } }), "text"],
  ];
  expect(onTabs(OFF)).toEqual([]);
  for (const [d, tab] of cases) {
    expect(onTabs(d)).toEqual([tab]);
    expect(sameSpec(tabOff(d, tab as (typeof PIC_TABS)[number]), OFF)).toBe(true);
  }
});

it("ปิดช่องแม่แล้วช่องลูกกลับเป็นค่าตั้งต้น", () => {
  const d = tidy(tuned({ noise: { kind: "", level: 5 }, double: true, fps: { mode: "", value: "25" }, aspectX: 0.2 }));
  expect(sameSpec(d, OFF)).toBe(true);
  expect(tidy(tuned({}, { crop: { top: 0, bottom: 0, left: 0, right: 0 } })).crop).toBeNull();
  expect(tidy(tuned({ aspectX: 0.2 }, { aspect: "9:16", aspectFit: "crop" })).filters.aspectX).toBe(0.2);
});

it("คำสั้นบอกตามลำดับที่ทำจริง", () => {
  expect(adjusted(OFF)).toEqual([]);
  const d = tuned(
    { scan: "ivtc", noise: { kind: "bm3d", level: 2 }, fps: { mode: "cfr", value: "24000/1001" } },
    { crop: { top: 2, bottom: 2, left: 0, right: 0 }, burn: { kind: "file", path: "ก.ass" } },
  );
  expect(adjusted(d)).toEqual(["คืนฟิล์ม", "ตัดขอบ", "ลดนอยส์", "ฝังซับ", "23.976 fps"]);
});

it("เลขคี่ห้ามเฉพาะด้านที่สีเก็บครึ่งเดียว", () => {
  const crop = { top: 1, bottom: 2, left: 3, right: 4 };
  expect(oddSides(crop, "420")).toEqual(["top", "left"]);
  expect(oddSides(crop, "422")).toEqual(["left"]);
  expect(oddSides(crop, "444")).toEqual([]);
});

it("เฟรมเรตของไฟล์ใหม่", () => {
  const at = (f: Partial<PictureFilters>, fps = 30000 / 1001) => +outFps({ ...FILTERS_OFF, ...f }, { fps }).toFixed(3);
  expect(at({})).toBe(29.97);
  expect(at({ scan: "ivtc" })).toBe(23.976);
  expect(at({ scan: "deint", double: true })).toBe(59.94);
  expect(at({ fps: { mode: "cap", value: "60" } })).toBe(29.97);
  expect(at({ fps: { mode: "smooth", value: "60000/1001" } }, 24)).toBe(59.94);
  expect(nearestRate(23.976)).toBe("24000/1001");
  expect(rateText("30000/1001")).toBe("29.97 fps");
});
