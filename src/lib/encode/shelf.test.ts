/* เทสตรรกะของชั้นไฟล์ที่แปลง ค้น กรอง เรียง ยอดประหยัด เหตุที่ไฟล์ไม่อยู่ และช่องปก (BUGS ข้อ 1105) */
import { describe, expect, it } from "vitest";
import type { EncodedItem } from "../api";
import { ADULT_COVER, ADULT_WIDE, encodedSlot } from "../coverRatio";
import { awayOf, awayWhy, digest, filmOf, savedBytes, sortEncoded, type EncodedSort } from "./shelf";

const GB = 1e9;
const made = (id: string, rest: Partial<EncodedItem> = {}): EncodedItem => ({
  id,
  at: 0,
  title: id,
  adult: false,
  src: `D:\\หนัง\\${id}.mkv`,
  srcSize: 4 * GB,
  srcHere: true,
  srcAway: "",
  movie: null,
  movieHere: false,
  path: `E:\\encode\\${id}.mkv`,
  size: 1 * GB,
  here: true,
  away: "",
  cover: null,
  coverAspect: null,
  times: 1,
  onShelf: false,
  preset: "",
  presetName: "",
  line: "",
  duration: 60,
  took: 60,
  fps: 24,
  damaged: false,
  cut: false,
  trashed: false,
  ...rest,
});
const ids = (list: EncodedItem[]) => list.map((x) => x.id).join(" ");

describe("ไฟล์ไม่อยู่เพราะอะไร", () => {
  it("ไดรฟ์ไม่ได้ต่ออยู่ห้ามบอกว่าไฟล์หาย", () => {
    const why = awayWhy("drive", "G:\\ไฟล์\\ก.mkv") ?? "";
    expect(why.replace(/\u00a0/g, " ")).toBe("ไดรฟ์ G ไม่ได้ต่ออยู่");
    expect(why).not.toMatch(/หาไฟล์ไม่เจอ|หาย/);
    expect(awayWhy("slow", "G:\\ก.mkv")).toMatch(/ยังไม่ตอบ/);
  });
  it("ต้นฉบับหายบอกว่าต้นฉบับ", () => {
    expect(awayWhy("gone", "D:\\ก.mkv", "ต้นฉบับ")).toBe("หาต้นฉบับไม่เจอ อาจถูกย้ายหรือลบไปแล้ว");
  });
  it("ที่อยู่ในเครือข่ายไม่มีชื่อไดรฟ์", () => {
    expect(awayWhy("drive", "\\\\nas\\หนัง\\ก.mkv")).toBe("ที่เก็บในเครือข่าย ไม่ได้ต่ออยู่");
  });
  it("ไฟล์อยู่ไม่สนเหตุ ไฟล์ไม่อยู่แต่ไม่บอกเหตุคือหาไม่เจอ", () => {
    expect(awayOf(true, "gone")).toBe("");
    expect(awayOf(false, undefined)).toBe("gone");
    expect(awayOf(false, "slow")).toBe("slow");
  });
});

describe("เรียง", () => {
  const list = [
    made("ข", { at: 1, size: 3 * GB }),
    made("ก", { at: 3, size: 5 * GB }),
    made("ค", { at: 2, size: 1 * GB, srcSize: 2 * GB }),
  ];
  const order = (sort: EncodedSort) => ids(sortEncoded(list, sort));
  it("ทุกแบบทั้งสองทาง", () => {
    expect(order("date-desc")).toBe("ก ค ข");
    expect(order("date-asc")).toBe("ข ค ก");
    expect(order("name-asc")).toBe("ก ข ค");
    expect(order("name-desc")).toBe("ค ข ก");
    expect(order("size-desc")).toBe("ก ข ค");
    expect(order("size-asc")).toBe("ค ข ก");
  });
  it("เล็กลงมากสุดคิดเป็นสัดส่วน ใหญ่ขึ้นอยู่ท้าย", () => {
    expect(order("saved-desc")).toBe("ค ข ก");
    expect(order("saved-asc")).toBe("ก ข ค");
  });
  it("ค่าเท่ากันเอาที่แปลงหลังสุดขึ้นก่อน ทั้งสองทาง", () => {
    const same = [made("เก่า", { at: 1 }), made("ใหม่", { at: 9 })];
    expect(ids(sortEncoded(same, "size-asc"))).toBe("ใหม่ เก่า");
    expect(ids(sortEncoded(same, "size-desc"))).toBe("ใหม่ เก่า");
  });
  it("เลขในชื่อเรียงตามค่า ไม่ใช่ตามตัวอักษร", () => {
    expect(ids(sortEncoded([made("ตอน 10"), made("ตอน 9")], "name-asc"))).toBe("ตอน 9 ตอน 10");
  });
  it("ไม่แก้รายการเดิม", () => {
    order("name-asc");
    expect(ids(list)).toBe("ข ก ค");
  });
});

describe("ยอดประหยัด", () => {
  it("นับเฉพาะไฟล์ที่ยังอยู่ และลบเรื่องที่ใหญ่ขึ้นออก", () => {
    const list = [
      made("ปกติ"),
      made("หาย", { here: false, away: "gone" }),
      made("ใหญ่ขึ้น", { srcSize: 1 * GB, size: 1.5 * GB }),
    ];
    expect(savedBytes(list)).toBe(2.5 * GB);
  });
});

describe("ค้นกับกรอง", () => {
  const all = [
    made("Harbor Lights", { onShelf: true }),
    made("Glass Harbor"),
    made("ดาวเหนือ", { here: false, away: "drive" }),
  ];
  const count = (r: ReturnType<typeof digest>) => r.counts.map((c) => c.count);
  it("จำนวนในตัวกรองนับจากที่ค้นเจอ ยอดทั้งหน้าไม่เปลี่ยน", () => {
    expect(count(digest(all, "", "all", "name-asc"))).toEqual([3, 1, 2, 1]);
    const r = digest(all, "harbor", "on", "name-asc");
    expect(count(r)).toEqual([2, 1, 1, 0]);
    expect([ids(r.list), r.found, r.total]).toEqual(["Harbor Lights", 2, 3]);
  });
  it("ลืมสลับแป้นยังเจอ และบอกคำที่ใช้ค้นจริง", () => {
    const r = digest(all, "้ฟพินพ", "all", "name-asc");
    expect([r.list.length, r.used, r.swapped]).toEqual([2, "harbor", true]);
  });
  it("หาไฟล์ไม่เจอรวมไดรฟ์ที่ไม่ได้ต่ออยู่", () => {
    expect(ids(digest(all, "", "lost", "name-asc").list)).toBe("ดาวเหนือ");
  });
});

describe("ปก", () => {
  it("ช่องปกตามคลัง", () => {
    expect(encodedSlot(true, "tall")).toBe(ADULT_COVER);
    expect(encodedSlot(true, "wide")).toBe(ADULT_WIDE);
    expect(encodedSlot(false, "tall")).toBeCloseTo(2 / 3);
    expect(encodedSlot(false, "wide")).toBeCloseTo(16 / 9);
  });
  it("ส่งให้การ์ดของชั้นวางได้ นามสกุลเป็นตัวเล็ก ใช้ปกที่เลือกให้", () => {
    const film = filmOf(made("ก", { path: "E:\\ก.MP4" }), { cover: "ปก.jpg", coverAspect: 1.5 });
    expect([film.ext, film.thumb, film.coverAspect]).toEqual(["mp4", "ปก.jpg", 1.5]);
  });
  it("ไฟล์ที่ไม่อยู่ไม่บอกว่าสมบูรณ์", () => {
    const status = (rest: Partial<EncodedItem>) => filmOf(made("ก", rest), { cover: null, coverAspect: null }).status;
    expect(status({})).toBe("ok");
    expect(status({ damaged: true })).toBe("bad");
    expect(status({ here: false, away: "drive" })).toBe("unchecked");
  });
});

describe("ไฟล์ที่ตัดมาช่วงเดียว", () => {
  const whole = made("ทั้งเรื่อง", { srcSize: 10 * GB, size: 4 * GB }),
    part = made("ช่วงเดียว", { srcSize: 10 * GB, size: 0.1 * GB, cut: true });
  it("ไม่นับว่าประหยัดได้เกือบทั้งเรื่อง", () => expect(savedBytes([whole, part])).toBe(6 * GB));
  it("ไม่ขึ้นหัวแถวตอนเรียงเล็กลงมากสุด", () => expect(ids(sortEncoded([part, whole], "saved-desc"))).toBe("ทั้งเรื่อง ช่วงเดียว"));
});

it("หนังที่แปลงจากสคริปต์ไม่มีขนาดต้นฉบับ ไม่นับว่าประหยัดหรือเปลือง และไม่แย่งหัวแถว", () => {
  const script = made("สคริปต์", { srcSize: 0, size: 3 * GB }),
    whole = made("ทั้งเรื่อง", { srcSize: 10 * GB, size: 4 * GB });
  expect(savedBytes([script, whole])).toBe(6 * GB);
  for (const way of ["saved-desc", "saved-asc"] as const) {
    const names = sortEncoded([script, whole], way).map((i) => i.title);
    expect(names).toEqual(way === "saved-desc" ? ["ทั้งเรื่อง", "สคริปต์"] : ["สคริปต์", "ทั้งเรื่อง"]);
  }
});
