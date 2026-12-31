import { describe, expect, it } from "vitest";
import { askQueue } from "./askQueue";

/** งานที่จบเมื่อสั่ง จะได้คุมลำดับเอง */
function slow() {
  const started: string[] = [];
  const end = new Map<string, () => void>();
  const work = (k: string) => {
    started.push(k);
    return new Promise<string>((ok) => end.set(k, () => ok("ภาพ " + k)));
  };
  const finish = async (k: string) => {
    end.get(k)!();
    await new Promise((r) => setTimeout(r));
  };
  return { started, work, finish };
}

describe("askQueue คิวที่ถอนได้ (BUGS ข้อ 1507)", () => {
  it("เลื่อนผ่านร้อยเรื่องแล้วถอน เหลือทำเฉพาะที่ยังอยู่บนจอ", async () => {
    const s = slow();
    const ask = askQueue(2, s.work);
    const drop = Array.from({ length: 100 }, (_, i) => ask("ผ่าน" + i, "ผ่าน" + i, () => {}));
    const got: string[] = [];
    ask("บนจอ", "บนจอ", (r) => got.push(r));
    drop.forEach((f) => f());
    await s.finish("ผ่าน0");
    expect(s.started).toEqual(["ผ่าน0", "ผ่าน1", "บนจอ"]);
    await s.finish("บนจอ");
    expect(got).toEqual(["ภาพ บนจอ"]);
    await s.finish("ผ่าน1");
    expect(s.started).toHaveLength(3);
  });

  it("ของที่เพิ่งขึ้นจอได้ทำก่อน", async () => {
    const s = slow();
    const ask = askQueue(1, s.work);
    for (const k of ["ก", "ข", "ค"]) ask(k, k, () => {});
    await s.finish("ก");
    expect(s.started).toEqual(["ก", "ค"]);
  });

  it("สองช่องขอเรื่องเดียวกัน ทำครั้งเดียว ช่องหนึ่งถอนอีกช่องยังได้", async () => {
    const s = slow();
    const ask = askQueue(1, s.work);
    const got: string[] = [];
    ask("อื่น", "อื่น", () => {});
    const off = ask("ก", "ก", () => got.push("ซ้าย"));
    ask("ก", "ก", () => got.push("ขวา"));
    off();
    await s.finish("อื่น");
    await s.finish("ก");
    expect(got).toEqual(["ขวา"]);
    expect(s.started).toEqual(["อื่น", "ก"]);
  });
});
