/* เวลาและช่วงที่ตั้งคุณภาพแยก (BUGS ข้อ 1075) */
import { describe, expect, it } from "vitest";
import { clockText, draftZones, nextZone, readClock, zonesOf, zoneWrong, type ZoneDraft } from "./zones";

const zone = (from: string, to: string, value = "0.5", mode: ZoneDraft["mode"] = "bitrate"): ZoneDraft => ({
  id: 0,
  from,
  to,
  mode,
  value,
});

describe("เวลา", () => {
  it.each([
    ["01:30.500", 90.5],
    ["125:00", 7500],
    ["2:05:00", 7500],
    ["0:07", 7],
  ])("%s", (text, seconds) => expect(readClock(text)).toBe(seconds));
  it.each(["", "90", "1:60", "1:75:00", "a:10", "-1:00"])("ไม่รับ “%s”", (text) => expect(readClock(text)).toBeNull());
  it("ไปกลับได้ค่าเดิม", () => {
    for (const s of [0, 0.001, 59.999, 60, 3599.5, 7500.25]) expect(readClock(clockText(s))).toBe(s);
    const zones = [{ from: 1.5, to: 60, mode: "qp" as const, value: 28 }];
    expect(zonesOf(draftZones(zones))).toEqual(zones);
  });
});

describe("ช่วง", () => {
  it("ช่วงแรกเป็นท้ายเรื่อง ช่วงต่อไปไม่ทับ เต็มแล้วเพิ่มไม่ได้", () => {
    const a = nextZone([], 100)!,
      b = nextZone([a], 100)!;
    expect([a.from, a.to]).toEqual(["01:30.000", "01:40.000"]);
    expect([b.from, b.to]).toEqual(["00:00.000", "01:30.000"]);
    expect([a, b].map((_, i) => zoneWrong([a, b], i, 100))).toEqual([null, null]);
    expect(nextZone([a, b], 100)).toBeNull();
  });
  it("บอกช่องที่ผิดกับเหตุผล", () => {
    const wrong = (z: ZoneDraft) => zoneWrong([z], 0, 60);
    expect(wrong(zone("x", "00:10"))?.part).toBe("from");
    expect(wrong(zone("00:10", "00:10"))).toEqual({ part: "to", text: "เวลาจบต้องอยู่หลังเวลาเริ่ม" });
    expect(wrong(zone("00:00", "02:00"))?.text).toBe("เรื่องนี้จบที่ 01:00.000");
    expect(wrong(zone("00:00", "00:10", "99", "qp"))?.text).toBe("รับตั้งแต่ 0 ถึง 51");
    expect(wrong(zone("00:00", "00:10", "18.5", "qp"))?.text).toBe("ใส่ได้เฉพาะเลขจำนวนเต็ม");
    expect(wrong(zone("00:00", "00:10", "0.5", "bitrate"))).toBeNull();
    expect(zoneWrong([zone("00:00", "00:10"), zone("00:05", "00:20")], 1, 60)?.text).toBe("ทับกับช่วงที่ 1");
  });
});
