import { describe, expect, it, vi } from "vitest";
import type { OcrRow } from "./state";

const { works, removed, workSave } = vi.hoisted(() => ({
  works: { now: [] as unknown[] },
  removed: vi.fn(),
  workSave: vi.fn(async (..._work: unknown[]) => {}),
}));
const noFile = async () => Promise.reject(new Error("เปิดไม่ได้"));
vi.mock("../api", () => ({
  ocrApi: { workLoad: async () => works.now, removeItems: removed, workSave, source: noFile },
}));
const { pack, unpack, takeKept, startOcrKeep } = await import("./keep");
const { openSource } = await import("./rows");
const { set } = await import("./state");

const row = (n: number, text = "", start = n * 4): OcrRow =>
  ({
    item: { n, start, w: 100, h: 40 },
    state: text ? "done" : "wait",
    text,
    line: null,
    edited: false,
    names: [],
    ok: false,
    error: null,
  }) as unknown as OcrRow;
const texts = (rows: OcrRow[]) => rows.map((r) => `${r.item.n}${r.state}${r.text}`);

describe("งาน OCR ที่ทำค้าง (BUGS ข้อ 1509)", () => {
  it("อ่านไปสองภาพแล้วปิด เปิดใหม่ได้สองภาพนั้นคืน ที่เหลือยังรออ่าน", () => {
    const kept = pack({ rows: [row(1, "ก"), row(2, "ข"), row(3)], total: 3 }, 7);
    const back = unpack([row(1), row(2), row(3)], kept);
    expect(texts(back!.rows)).toEqual(["1doneก", "2doneข", "3wait"]);
    expect(back!.gone).toEqual([]);
  });
  it("ภาพที่ลบออกแล้วไม่กลับมา บอกลำดับให้ฝั่ง Rust ลบตาม", () => {
    const kept = pack({ rows: [row(1, "ก"), row(3, "ค")], total: 3 }, 7);
    const back = unpack([row(1), row(2), row(3)], kept);
    expect(texts(back!.rows)).toEqual(["1doneก", "3doneค"]);
    expect(back!.gone).toEqual([1]);
  });
  it("จำนวนภาพไม่ตรงหรือยังไม่ได้อ่าน ไม่ใช้", () => {
    expect(unpack([row(1)], pack({ rows: [row(1, "ก"), row(2)], total: 2 }, 7))).toBeNull();
    expect(pack({ rows: [row(1)], total: 1 }, 7)).toBeNull();
    expect(unpack([row(1)], null)).toBeNull();
  });
  it("จำนวนภาพเท่ากันแต่เวลาไม่ตรง เป็นซับคนละแทร็ก ไม่ใช้", () => {
    const kept = pack({ rows: [row(1, "ก"), row(2)], total: 2 }, 7);
    expect(unpack([row(1), row(2, "", 8.4)], kept)).toBeNull();
    expect(unpack([row(1), row(2, "", 8.001)], kept)).not.toBeNull();
  });
  it("งานที่เก็บไว้ด้วยรุ่น 0.14.9 ยังไม่มีเวลาของภาพ ใช้ต่อได้", () => {
    const kept = pack({ rows: [row(1, "ก"), row(2)], total: 2 }, 7)!;
    for (const r of kept.rows) delete r.start;
    expect(texts(unpack([row(1), row(2)], kept)!.rows)).toEqual(["1doneก", "2wait"]);
  });
  it("มีหลายงานของไฟล์เดียวกัน ข้ามงานที่ไม่ใช่ซับนี้ไปใช้งานที่ใช่ (BUGS ข้อ 1525)", async () => {
    const other = pack({ rows: [row(1, "อื่น", 5), row(2)], total: 2 }, 1);
    works.now = [other, pack({ rows: [row(2, "ใช่")], total: 2 }, 9)];
    const got = await takeKept("หนัง.mkv", 3, [row(1), row(2)]);
    expect([got!.at, texts(got!.rows)]).toEqual([9, ["2doneใช่"]]);
    expect(removed).toHaveBeenCalledWith([0]);
    works.now = [other];
    expect(await takeKept("หนัง.mkv", 3, [row(1), row(2)])).toBeNull();
  });
});

describe("แก้แล้วเปิดซับอื่นทันที (BUGS ข้อ 1526)", () => {
  it("ที่แก้ยังไม่ครบสามวินาทีถูกเก็บลงซับเดิมก่อนเปิดซับใหม่", async () => {
    vi.stubGlobal("window", { addEventListener: () => {} });
    startOcrKeep();
    set({ path: "เดิม.sup", ff: 0, opening: false, total: 1, rows: [row(1, "เพิ่งแก้")] });
    expect(workSave).not.toHaveBeenCalled();
    await openSource("ใหม่.sup").catch(() => {});
    expect(workSave).toHaveBeenCalledTimes(1);
    const [path, , work] = workSave.mock.calls[0] ?? [];
    expect(path).toBe("เดิม.sup");
    expect(work).toMatchObject({ rows: [{ n: 1, text: "เพิ่งแก้" }] });
    vi.unstubAllGlobals();
  });
});
