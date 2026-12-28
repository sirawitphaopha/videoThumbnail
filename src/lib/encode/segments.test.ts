/* แบ่งท่อน คำที่ขึ้นบนจอกับแถบหลายช่อง (แผน encode ชั้น 5.1) */
import { describe, expect, it } from "vitest";
import type { EncodeItem } from "../api";
import type { SegmentMode, SegmentPlan, SegmentsKept } from "../api/segments";
import { cellTitle, cellsFit, goesOn, heldBytes, keptOf, keptText, segmentView, type Tell } from "./segments";

const item = (id: string, segments?: SegmentMode, more: Partial<EncodeItem> = {}) =>
  ({ id, state: "wait", job: { segments }, ...more }) as EncodeItem;
const plan = (p: Partial<SegmentPlan>): SegmentPlan => ({ can: true, on: false, why: "", together: 1, ...p });
const WHY = "ใช้การ์ดจอเข้ารหัส จึงแบ่งท่อนไม่ได้";
const tellOf =
  (plans: Record<string, SegmentPlan | null>): Tell =>
  (it) => {
    const got = plans[it.id];
    return got === undefined ? undefined : { mode: it.job.segments ?? "auto", plan: got };
  };
const texts = (items: EncodeItem[], plans: Record<string, SegmentPlan | null>) =>
  segmentView(items, tellOf(plans)).lines?.map((l) => `${l.kind} ${l.text}`);

describe("เรื่องเดียว", () => {
  it("ไฟล์คิวเก่าที่ไม่มีช่องนี้คืออัตโนมัติ", () => expect(segmentView([item("a")], tellOf({})).mode).toBe("auto"));
  it("ยังไม่ได้คำตอบไม่เดาให้", () => expect(texts([item("a")], {})).toBeUndefined());
  it("จะแบ่ง บอกว่าทำพร้อมกันกี่ท่อน และไฟล์อาจใหญ่ขึ้น", () => {
    const v = segmentView([item("a", "on")], tellOf({ a: plan({ on: true, together: 3 }) }));
    expect(v.lines?.[0]?.text).toBe("เรื่องนี้จะแบ่งท่อน ทำพร้อมกัน 3 ท่อน หยุดแล้วทำต่อได้");
    expect(v.grows).toBe(true);
  });
  it("ทำทีละท่อนไม่เขียนว่าพร้อมกัน", () =>
    expect(texts([item("a", "on")], { a: plan({ on: true }) })?.[0]).toContain("ทำทีละท่อน"));
  it("แบ่งไม่ได้ บอกเหตุและเปิดไม่ได้", () => {
    const v = segmentView([item("a")], tellOf({ a: plan({ can: false, why: WHY }) }));
    expect([v.block, v.lines, v.grows]).toEqual([WHY, [{ kind: "cannot", text: WHY }], false]);
  });
  it("อัตโนมัติที่ไม่แบ่ง ใช้เหตุของ Rust", () =>
    expect(texts([item("a")], { a: plan({ why: "คาดว่าไม่ถึงหนึ่งชั่วโมง" }) })).toEqual(["off คาดว่าไม่ถึงหนึ่งชั่วโมง"]));
  it("ถามไม่สำเร็จไม่บอกว่าแบ่งไม่ได้", () => {
    const v = segmentView([item("a")], tellOf({ a: null }));
    expect([v.block, v.lines?.[0]?.kind]).toEqual([null, "unknown"]);
  });
});

describe("หลายเรื่อง", () => {
  const items = [item("a", "on"), item("b", "on"), item("c", "on")];
  it("นับเรื่องที่จะแบ่ง เหตุเดียวกันรวมบรรทัดเดียว", () =>
    expect(
      texts(items, { a: plan({ on: true }), b: plan({ can: false, why: WHY }), c: plan({ can: false, why: WHY }) }),
    ).toEqual(["on จะแบ่งท่อน 1 จาก 3 เรื่อง", `cannot 2 เรื่อง ${WHY}`]));
  it("ได้คำตอบไม่ครบยังไม่สรุป", () => expect(texts(items, { a: plan({ on: true }) })).toBeUndefined());
  it("ตั้งไว้คนละแบบ ไม่มีปุ่มไหนกดอยู่", () =>
    expect(segmentView([item("a", "on"), item("b", "off")], tellOf({})).mode).toBeNull());
  it("แบ่งไม่ได้ทุกเรื่อง เปิดไม่ได้", () => {
    const no = plan({ can: false, why: WHY });
    expect(segmentView(items, tellOf({ a: no, b: no, c: no })).block).toBeTruthy();
  });
});

describe("ท่อนที่เก็บไว้", () => {
  const kept = (k: Partial<SegmentsKept>): SegmentsKept => ({ done: 3, total: 12, bytes: 9, ...k });
  it("รู้ว่าท่อนไหนยังไม่เสร็จ บอกเลขท่อน", () =>
    expect(keptText(kept({ next: 2 }))).toBe("เสร็จแล้ว 3 จาก 12 ท่อน ทำต่อจากท่อนที่ 2"));
  it("ไม่รู้ ไม่เดาเลขท่อน", () => expect(keptText(kept({}))).toBe("เสร็จแล้ว 3 จาก 12 ท่อน ทำต่ออีก 9 ท่อน"));
  it("ครบทุกท่อนแล้วเหลือรวมไฟล์", () => expect(keptText(kept({ done: 12 }))).toContain("เหลือรวม"));
  it("ทำต่อไม่ได้ บอกเหตุ ไม่บอกว่าทำต่อจากท่อนไหน ท่อนยังนับที่ที่ใช้อยู่ (AUDIT encode ข้อ 106)", () => {
    const old = kept({ next: 2, stale: "แก้ค่าของภาพหลังทำค้างไว้", old: 5 });
    expect(keptText(old)).toBe("ทำต่อไม่ได้ เพราะแก้ค่าของภาพหลังทำค้างไว้");
    expect(heldBytes(old)).toBe(14);
    const it = item("a", "on", { state: "stop", segments: old });
    expect([!!keptOf(it), goesOn(it), goesOn({ ...it, segments: kept({}) })]).toEqual([true, false, true]);
  });
  it("มีเฉพาะเรื่องที่ยังไม่เสร็จและไม่ได้ทำอยู่", () => {
    const has = (state: EncodeItem["state"], segments?: SegmentsKept) => !!keptOf(item("a", "on", { state, segments }));
    expect(["wait", "stop", "fail", "work", "done"].map((s) => has(s as EncodeItem["state"], kept({})))).toEqual([
      true,
      true,
      true,
      false,
      false,
    ]);
    expect(has("stop")).toBe(false);
  });
});

describe("แถบหลายช่อง", () => {
  it("60 ท่อนบนจอ 1280 ยังเห็นเป็นช่อง 200 ท่อนรวมเป็นแถบเดียว", () =>
    expect([cellsFit(400, 60), cellsFit(400, 200)]).toEqual([true, false]));
  it("ท่อนที่ยังไม่รู้จำนวนเฟรมไม่หารด้วยศูนย์", () =>
    expect(cellTitle({ state: "run", frames: 0, at: 0 }, 3)).toBe("ท่อนที่ 4 กำลังทำ 0%"));
});
