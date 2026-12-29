import { describe, expect, it } from "vitest";
import { ratio } from "../../../lib/tones/color";
import { TONES } from "../../../lib/tones/list";
import { LOOKS, lookOf, shelfTone, toneOf } from "./shelfLooks";

describe("หน้าตาชั้น", () => {
  it("ชื่อบนป้ายอ่านออกทุกแบบทุกโทน ต่างจากพื้นอย่างน้อย 4.5 เท่า", () => {
    for (const t of TONES)
      for (const l of LOOKS) {
        const s = shelfTone(l.id, t, "x");
        expect(ratio(s.paper, s.ink), `${l.id} ${t.id}`).toBeGreaterThanOrEqual(4.5);
      }
  });
  it("ชั้นเรียบเปลี่ยนสีตามโทน ไม้กับเหล็กคงเดิม", () => {
    const boards = (look: "wood" | "plain" | "steel") => new Set(TONES.map((t) => shelfTone(look, t, "x").board)).size;
    expect(boards("plain")).toBeGreaterThan(3);
    expect([boards("wood"), boards("steel")]).toEqual([1, 1]);
  });
  it("ค่าที่ไม่รู้จักเป็นไม้ร้านเช่ากับโทนแรก", () => {
    expect(lookOf("แก้ว")).toBe("wood");
    expect(lookOf(undefined)).toBe("wood");
    expect(toneOf("ไม่มี")).toBe(TONES[0]);
  });
});
