/* เทสตัวคิดของคลังภาพสองคลัง (BUGS ข้อ 1113) · แยกคลัง ชนิด แท็ก แถว และไฟล์ภาพเคลื่อนไหวที่รวมเอง */
import { describe, expect, it } from "vitest";
import { scopeRules } from "../../lib/adultScope";
import type { Movie, SavedOut, SavedScene } from "../../lib/api";
import { groupsOf, itemsOf, linesOf, pickItems, sizeText, type GalItem, type Picks } from "./galleryCalc";
import { scenesAt, sceneScope, shelfOf } from "./galleryHome";
import { reelPlan } from "./galleryReel";
import { webpReel } from "./webpReel";

const movie = (id: string, path: string, more: Partial<Movie> = {}) =>
  ({ id, path, root: path.slice(0, path.lastIndexOf("\\")), name: id, missing: false, ...more }) as Movie;
const file = (n: number, more: Partial<SavedOut> = {}): SavedOut => ({
  n,
  path: `D:\\ภาพ\\${n}.png`,
  tag: "",
  exists: true,
  recorded: true,
  ...more,
});
const scene = (id: string, more: Partial<SavedScene> = {}): SavedScene => ({
  id,
  made: 1000,
  movie: null,
  adult: false,
  title: id,
  file: { path: `D:\\หนัง\\${id}.mkv`, size: 1, duration: 100 },
  here: true,
  from: 10,
  to: 20,
  frames: [240, 479],
  name: "",
  note: "",
  tags: [],
  poses: [],
  liked: false,
  cover: null,
  ...more,
});
const rules = scopeRules({ folders: ["D:\\หนัง"], adultFolders: ["D:\\หนัง\\ลับ"], javScopeOverride: { a3: "adult" } });
const ALL: Picks = { filter: "all", kind: "all", tags: [], q: "" };

describe("คลังไหน", () => {
  const films = [movie("a1", "D:\\หนัง\\a1.mkv"), movie("a2", "D:\\หนัง\\ลับ\\a2.mkv"), movie("a3", "D:\\หนัง\\a3.mkv")],
    shelf = shelfOf(films);
  it("สองคลังรวมกันเท่าของเดิม ไม่มีฉากไหนอยู่สองที่หรือหาย", () => {
    const scenes = [
      scene("s1", { movie: "a1" }),
      scene("s2", { movie: "a2" }),
      scene("s3", { movie: "a3" }),
      scene("s4"),
      scene("s5", { adult: true }),
    ];
    const ids = (home: "adult" | "regular") => scenesAt(home, scenes, shelf, rules).map((x) => x.scene.id);
    expect(ids("regular")).toEqual(["s1", "s4"]);
    expect(ids("adult")).toEqual(["s2", "s3", "s5"]);
  });
  it("เรื่องออกจากชั้นแล้ว จดไว้ว่าผู้ใหญ่ หรืออยู่ในโฟลเดอร์ผู้ใหญ่ ไม่หลุดไปคลังปกติ", () => {
    const away = { path: "D:\\หนัง\\ลับ\\x.mkv", size: 1, duration: 1 };
    expect(sceneScope(scene("x", { file: away }), undefined, rules)).toBe("adult");
    expect(sceneScope(scene("x", { adult: true }), undefined, rules)).toBe("adult");
  });
  it("ย้ายเรื่องไปอีกคลังแล้ว ฉากตามเรื่อง ไม่ตามที่จดไว้ตอนจำ", () => {
    expect(sceneScope(scene("s", { movie: "a1", adult: true }), films[0], rules)).toBe("regular");
  });
  it("ฉากกับเรื่องไม่เปลี่ยน ได้ชิ้นเดิม", () => {
    const s = [scene("s1", { movie: "a1" })];
    expect(scenesAt("regular", s, shelf, rules)[0]).toBe(scenesAt("regular", s, shelf, rules)[0]);
  });
});

describe("ชนิดกับตัวกรอง", () => {
  const m = movie("a1", "D:\\หนัง\\a1.mkv", { likes: [{ n: 10, ms: 400 }] }),
    shots = itemsOf(m, [
      file(10),
      file(20),
      file(10, { path: "D:\\ภาพ\\10.gif", kind: "gif", seconds: 2, frames: 24 }),
    ]),
    scenes = scenesAt(
      "regular",
      [scene("s1", { tags: ["ทะเล", "แรก"], liked: true }), scene("s2", { tags: ["ทะเล"], poses: ["ยืน"] })],
      shelfOf([]),
      rules,
    ),
    items: GalItem[] = [...shots, ...scenes];
  it("ภาพเคลื่อนไหวที่เริ่มเฟรมเดียวกับภาพนิ่ง เป็นคนละชิ้น รหัสไม่ซ้ำ", () => {
    expect(shots.map((x) => x.kind)).toEqual(["still", "still", "anim"]);
    expect(new Set(shots.map((x) => x.key)).size).toBe(3);
  });
  it("จำนวนทุกชนิดรวมกันเท่าทั้งหมด และกดปุ่มไหนได้เท่าที่ปุ่มบอก", () => {
    for (const filter of ["all", "like", "saved"] as const) {
      const { counts } = pickItems(items, { ...ALL, filter }, "new").count(null);
      expect(counts.still + counts.anim + counts.scene + counts.pin).toBe(counts.all);
      for (const kind of ["all", "still", "anim", "scene"] as const)
        expect(pickItems(items, { ...ALL, filter, kind }, "new").shown).toHaveLength(counts[kind]);
    }
  });
  it("หลายแท็กเหลือฉากที่มีครบ ท่านับเป็นแท็ก และจำนวนข้างแท็กบอกว่ากดแล้วเหลือเท่าไหร่", () => {
    const { shown, count } = pickItems(items, { ...ALL, kind: "scene", tags: ["ทะเล", "แรก"] }, "new"),
      { words } = count(null);
    expect(shown.map((x) => x.key)).toEqual(["scene|s1"]);
    expect(words).toEqual([
      { tag: "ทะเล", n: 1 },
      { tag: "ยืน", n: 0 },
      { tag: "แรก", n: 1 },
    ]);
  });
  it("เลือกเรื่องเดียวอยู่ ตัวเลขบนปุ่มนับเฉพาะเรื่องนั้น (BUGS ข้อ 1481)", () => {
    const { count } = pickItems(items, ALL, "new"),
      mine = count(m.path);
    expect(count(null).counts).toMatchObject({ all: 5, still: 2, anim: 1, scene: 2 });
    expect(mine.counts).toMatchObject({ all: 3, still: 2, anim: 1, scene: 0 });
    expect(mine.words).toEqual([]);
  });
  it("หมุดฉากเสร็จแยกจากฉาก (BUGS ข้อ 1479)", () => {
    const pin: GalItem = { ...scenes[0]!, key: "หมุด", pin: { at: 50, end: null } },
      { count, shown } = pickItems([...items, pin], { ...ALL, kind: "pin" }, "new");
    expect(shown.map((x) => x.key)).toEqual(["หมุด"]);
    expect(count(null).counts).toMatchObject({ scene: 2, pin: 1 });
    expect(sizeText([...scenes, pin])).toBe("2 ฉาก 1 หมุด");
  });
  it("เรื่องที่เลือกหลุดจากผลค้น ใช้ทุกเรื่อง", () => {
    const { shown, movies } = pickItems(items, ALL, "new");
    expect(groupsOf(shown, movies, "side", "new", "ไม่มีเรื่องนี้").pick).toBeNull();
    expect(groupsOf(shown, movies, "side", "new", null).pick).toBe(movies[0]);
    expect(groupsOf(shown, movies, "side", "new", "").groups).toBe(movies);
  });
  it("แถวครบทุกชิ้น แถวที่มีป้ายสองบรรทัดบอกว่าสูง", () => {
    const lines = linesOf(items, 2);
    expect(lines.flatMap((l) => l.items)).toEqual(items);
    expect(lines.map((l) => l.tall)).toEqual([false, true, true]);
  });
});

describe("ภาพเคลื่อนไหวของฉาก", () => {
  it("เวลาอยู่ในฉากและตรงจุดเริ่มเฟรม ฉากสั้นกว่าสิบเฟรมไม่ขอซ้ำ", () => {
    const { times } = reelPlan({ from: 10, to: 20, frames: [240, 479] });
    expect(times).toHaveLength(10);
    expect(times[0]).toBe(10);
    for (const t of times) expect(Math.abs(t * 24 - Math.round(t * 24))).toBeLessThan(1e-6);
    expect(Math.max(...times)).toBeLessThan(20);
    expect(reelPlan({ from: 1, to: 1.125, frames: [24, 26] }).times).toHaveLength(3);
  });
  it("รวมไฟล์ WebP ได้ขนาดไฟล์ จำนวนเฟรม และเวลาตรงตามแบบไฟล์", () => {
    const put = (s: string) => [...s].map((c) => c.charCodeAt(0));
    /** ภาพนิ่งปลอม มีก้อนโปรไฟล์สีให้ทิ้ง เนื้อภาพยาวเป็นเลขคี่ */
    const still = (v: number) =>
      new Uint8Array([
        ...put("RIFF"),
        0,
        0,
        0,
        0,
        ...put("WEBP"),
        ...put("ICCP"),
        2,
        0,
        0,
        0,
        9,
        9,
        ...put("VP8 "),
        3,
        0,
        0,
        0,
        v,
        v,
        v,
        0,
      ]);
    const out = webpReel([still(1), still(2)], 384, 216, 250),
      view = new DataView(out.buffer),
      seen: [string, number][] = [];
    for (let at = 12; at < out.length;) {
      const size = view.getUint32(at + 4, true);
      seen.push([String.fromCharCode(...out.subarray(at, at + 4)), size]);
      at += 8 + size + (size & 1);
    }
    expect(view.getUint32(4, true)).toBe(out.length - 8);
    expect(seen).toEqual([
      ["VP8X", 10],
      ["ANIM", 6],
      ["ANMF", 28],
      ["ANMF", 28],
    ]);
    // กว้างกับสูงเก็บลบหนึ่ง เวลาอยู่ไบต์ที่ 12 ของก้อนเฟรม
    const frame = 12 + 18 + 14 + 8;
    expect([view.getUint16(frame + 6, true) + 1, view.getUint16(frame + 9, true) + 1]).toEqual([384, 216]);
    expect(view.getUint16(frame + 12, true)).toBe(250);
  });
});
