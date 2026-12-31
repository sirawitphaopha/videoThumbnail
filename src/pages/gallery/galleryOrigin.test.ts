/* เทสว่าภาพมาจากไฟล์ไหน และภาพไหนเป็นเฟรมเดียวกัน (BUGS ข้อ 1150) */
import { describe, expect, it } from "vitest";
import type { EncodedItem, Movie, SavedScene, VidTable } from "../../lib/api";
import { byMovie, itemsOf, pickItems, type GalShot, type Picks } from "./galleryCalc";
import { familiesOf, madeOf, oneEach, tablesFor, withMarks } from "./galleryOrigin";

const DIR = "D:\\หนัง\\";
/** ลำดับเฟรมที่กดหัวใจในไฟล์ที่เฟรมเรตนี้ */
const movie = (id: string, frames: number[], fps = 24) =>
  ({
    id,
    path: `${DIR}${id}.mkv`,
    root: DIR,
    name: id,
    missing: false,
    likes: frames.map((n) => ({ n, ms: (n * 1000) / fps })),
  }) as Movie;
const encoded = (id: string, src: string, at: number, more: Partial<EncodedItem> = {}) =>
  ({ id, src: `${DIR}${src}.mkv`, path: `${DIR}${id}.mkv`, at, cut: false, ...more }) as EncodedItem;
const cutFrom = (src: string, files: Record<string, number>) =>
  ({
    file: { path: `${DIR}${src}.mkv` },
    files: Object.entries(files).map(([id, from], i) => ({ path: `${DIR}${id}.mkv`, from, at: i })),
  }) as SavedScene;
const table = (fps: number, frames = 2000, more: Partial<VidTable> = {}) =>
  ({ times: Array.from({ length: frames }, (_, i) => (i * 1000) / fps), base: 0, start: 0, fps, ...more }) as VidTable;

type Shelf = {
  films: Movie[];
  mine?: Movie[];
  encoded?: EncodedItem[];
  scenes?: SavedScene[];
  cuts?: [string, number][];
};
function marks(
  { films, mine = films, encoded = [], scenes = [], cuts = [] }: Shelf,
  tables: [string, VidTable][] = [],
) {
  const families = familiesOf(
      films,
      mine,
      madeOf(encoded, scenes, (id) => new Map(cuts).get(id) ?? null),
    ),
    shots = new Map(films.map((m) => [m, itemsOf(m, [])])),
    items = withMarks(films, (m) => shots.get(m)!, families, new Map(tables.map(([id, t]) => [`${DIR}${id}.mkv`, t])));
  return { items, families, shots, one: (m: Movie, n: number) => items.find((x) => x.m === m && x.n === n)! };
}
const names = (items: { m: { name: string } }[]) => items.map((x) => x.m.name);
const seen = (it: GalShot) => [it.mark?.side, it.mark?.same?.films.length];

describe("ภาพมาจากไฟล์ไหน", () => {
  it("ไฟล์ที่แปลงคนละเฟรมเรต จับคู่ด้วยเวลา ไม่ใช่เลขเฟรม", () => {
    const src = movie("ต้นฉบับ", [240, 241, 300]),
      out = movie("แปลง", [300, 100], 30),
      { one } = marks({ films: [src, out], encoded: [encoded("แปลง", "ต้นฉบับ", 5)] });
    expect(seen(one(src, 240))).toEqual(["original", 2]);
    expect(seen(one(out, 300))).toEqual(["encoded", 2]);
    // เลขเฟรมเท่ากันแต่คนละเวลา
    expect(one(src, 300).mark).toBeUndefined();
    expect(one(src, 241).mark).toBeUndefined();
    expect(seen(one(out, 100))).toEqual(["encoded", undefined]);
  });

  it("ฉากที่ตัดเริ่มกลางเรื่อง นับจากเฟรมแรกที่ไม่ก่อนเวลาที่จดไว้", () => {
    const src = movie("ต้นฉบับ", [264, 265]),
      cut = movie("ฉาก", [24]),
      // ภาพของต้นฉบับไม่ได้เริ่มที่ต้นไฟล์
      late = table(24, 2000, { base: 83, start: 0 }),
      shelf = { films: [src, cut], scenes: [cutFrom("ต้นฉบับ", { ฉาก: 10.083 })] };
    expect(seen(marks(shelf, [["ต้นฉบับ", late]]).one(cut, 24))).toEqual(["cut", 2]);
    expect(seen(marks(shelf, [["ต้นฉบับ", late]]).one(src, 264))).toEqual(["original", 2]);
    expect(marks(shelf, [["ต้นฉบับ", late]]).one(src, 265).mark).toBeUndefined();
  });

  it("แปลงมาแค่บางช่วง ใช้ช่วงที่สั่งแปลง · รวมหลายฉากไม่รู้ว่าตรงกับเฟรมไหน ไม่จับคู่", () => {
    const src = movie("ต้นฉบับ", [264]),
      part = movie("บางช่วง", [24]),
      joined = movie("รวม", [24]),
      shelf = {
        films: [src, part, joined],
        encoded: [encoded("บางช่วง", "ต้นฉบับ", 1, { cut: true }), encoded("รวม", "ต้นฉบับ", 2, { cut: true })],
        cuts: [["บางช่วง", 9.99]] as [string, number][],
      },
      { one } = marks(shelf, [["ต้นฉบับ", table(24)]]);
    expect(seen(one(part, 24))).toEqual(["cut", 2]);
    expect(seen(one(joined, 24))).toEqual(["cut", undefined]);
  });

  it("ภาพที่บันทึกโดยไม่ได้กดหัวใจ รู้แค่เลขเฟรม ใช้ตารางเฟรม", () => {
    const src = movie("ต้นฉบับ", [240]),
      out = { ...movie("แปลง", [], 30), framesSaved: [] } as Movie,
      families = familiesOf(
        [src, out],
        [src, out],
        madeOf([encoded("แปลง", "ต้นฉบับ", 1)], [], () => null),
      ),
      saved = itemsOf(out, [{ n: 300, path: "x.png", tag: "", exists: true, recorded: true }]),
      of = (tables: [string, VidTable][]) =>
        withMarks([src, out], (m) => (m === src ? itemsOf(src, []) : saved), families, new Map(tables)).find(
          (x) => x.m === out,
        )!;
    expect(tablesFor(families)).toEqual([src.path, out.path]);
    expect(seen(of([]))).toEqual(["encoded", undefined]);
    expect(seen(of([[out.path, table(30)]]))).toEqual(["encoded", 2]);
  });

  it("ไฟล์ที่แปลงเอาไปแปลงต่อ นับถึงต้นฉบับตัวแรก", () => {
    const src = movie("ต้นฉบับ", [240]),
      two = movie("แปลงซ้ำ", [240]),
      { one, families } = marks({
        films: [src, two],
        encoded: [encoded("แปลงซ้ำ", "แปลง", 2), encoded("แปลง", "ต้นฉบับ", 1)],
      });
    expect(families).toHaveLength(1);
    expect(seen(one(two, 240))).toEqual(["encoded", 2]);
  });

  it("คลังที่ไม่มีไฟล์ที่โปรแกรมทำเอง ได้ชิ้นเดิมทุกชิ้น", () => {
    const films = [movie("หนึ่ง", [1, 2]), movie("สอง", [1])],
      { items, shots } = marks({ films });
    expect(items).toEqual(films.flatMap((m) => shots.get(m)!));
    expect(items.every((x, i) => x === films.flatMap((m) => shots.get(m)!)[i])).toBe(true);
  });

  it("ต้นฉบับอยู่อีกคลัง ไม่เอาชื่อมาขึ้น", () => {
    const out = movie("แปลง", [240]),
      { one } = marks({ films: [out], encoded: [encoded("แปลง", "ลับเฉพาะ", 1)] });
    expect(one(out, 240).mark?.home).toBe(out);
  });
});

describe("รวมกลุ่มและเหลือเฟรมละภาพเดียว", () => {
  // ตัวอย่างของพี่กัน ต้นฉบับหนึ่ง แปลงสอง ฉากที่ตัดสาม
  const src = movie("ต้นฉบับ", [240, 480]),
    films = [
      movie("ฉาก 1", [0]),
      movie("แปลงเก่า", [240, 720]),
      src,
      movie("ฉาก 2", [0]),
      movie("แปลงใหม่", [240]),
      movie("ฉาก 3", [0]),
    ],
    shelf = {
      films,
      encoded: [encoded("แปลงใหม่", "ต้นฉบับ", 9), encoded("แปลงเก่า", "ต้นฉบับ", 3)],
      scenes: [cutFrom("ต้นฉบับ", { "ฉาก 1": 10, "ฉาก 2": 10, "ฉาก 3": 10 })],
    },
    { items } = marks(shelf, [["ต้นฉบับ", table(24)]]),
    ALL: Picks = { filter: "all", kind: "all", tags: [], q: "" },
    SIX = ["ต้นฉบับ", "แปลงใหม่", "แปลงเก่า", "ฉาก 3", "ฉาก 2", "ฉาก 1"];

  it("หกภาพของเฟรมเดียวกันอยู่ติดกันในกลุ่มของต้นฉบับ เรียงต้นฉบับก่อน", () => {
    const [group, ...rest] = byMovie(items, "time");
    expect(rest).toHaveLength(0);
    expect(group!.title).toBe("ต้นฉบับ");
    expect(names(group!.items)).toEqual([...SIX, "ต้นฉบับ", "แปลงเก่า"]);
  });
  it("เหลือเฟรมละภาพเดียว บอกว่าซ่อนกี่ภาพ เลขบนปุ่มชนิดเท่าที่เห็น", () => {
    const { shown, hidden, count } = pickItems(items, { ...ALL, one: true }, "time"),
      { counts } = count(null);
    expect(names(shown).sort()).toEqual(["ต้นฉบับ", "ต้นฉบับ", "แปลงเก่า"]);
    expect([hidden, counts.still]).toEqual([5, 3]);
    expect(pickItems(items, ALL, "time").hidden).toBe(0);
  });
  it("เฟรมเรตจริงมาทีหลัง ภาพของเฟรมเดียวกันยังเป็นกลุ่มเดียว", () => {
    // ก่อนตารางเฟรมมาคิดที่ 24 พอดี ป้ายของต้นฉบับไม่เปลี่ยน ของไฟล์อื่นเปลี่ยน
    const NTSC = 24000 / 1001,
      films = [movie("แปลง", [240], NTSC), movie("ต้นฉบับ", [240], NTSC)],
      families = familiesOf(
        films,
        films,
        madeOf([encoded("แปลง", "ต้นฉบับ", 1)], [], () => null),
      ),
      shots = new Map(films.map((m) => [m, itemsOf(m, [])])),
      at = (tables: [string, VidTable][]) => withMarks(films, (m) => shots.get(m)!, families, new Map(tables));
    at([]);
    const items = at([[films[1]!.path, table(NTSC)]]);
    expect(names(byMovie(items, "time")[0]!.items)).toEqual(["ต้นฉบับ", "แปลง"]);
    expect(names(oneEach(items))).toEqual(["ต้นฉบับ"]);
  });
  it("ต้นฉบับโดนตัวกรองอื่นซ่อน เหลือไฟล์ที่แปลงล่าสุด", () => {
    expect(names(oneEach(items.filter((x) => x.m !== src)))).toEqual(["แปลงใหม่", "แปลงเก่า"]);
  });
  it("ค้นชื่อต้นฉบับ ได้ภาพจากไฟล์ที่แปลงด้วย", () => {
    expect(pickItems(items, { ...ALL, q: "ต้นฉบับ" }, "time").shown).toHaveLength(items.length);
  });
});
