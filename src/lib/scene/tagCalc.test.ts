import { describe, expect, it } from "vitest";
import type { SavedScene } from "../api";
import { filmsIn, inOrder, mixed, reorder, tagGroups } from "./tagCalc";

const scene = (id: string, title: string, from: number, rest: Partial<SavedScene> = {}) =>
  ({
    id,
    title,
    from,
    file: { path: `D:\\${title}.mkv` },
    tags: [],
    poses: [],
    liked: false,
    ...rest,
  }) as unknown as SavedScene;
const ids = (list: SavedScene[]) => list.map((s) => s.id).join(" ");

describe("tagGroups", () => {
  const { heart, tags, poses } = tagGroups([
    scene("a", "หนึ่ง", 1, { tags: ["ทะเล", "กลางคืน"], poses: ["Cowgirl/Anal", "Cowgirl"], liked: true }),
    scene("b", "สอง", 1, { tags: ["ทะเล"], poses: ["Missionary"] }),
    scene("c", "สอง", 9, { tags: ["เช้า"] }),
  ]);
  it("ใช้บ่อยขึ้นก่อน เท่ากันเรียงตามชื่อ", () => {
    expect(tags.map((g) => `${g.name} ${ids(g.scenes)}`)).toEqual(["ทะเล a b", "กลางคืน a", "เช้า c"]);
  });
  it("แบบย่อยของท่าเดียวกันในฉากเดียวนับครั้งเดียว", () => {
    expect(poses.map((g) => `${g.name} ${ids(g.scenes)}`)).toEqual(["Cowgirl a", "Missionary b"]);
  });
  it("หัวใจ", () => expect(ids(heart.scenes)).toBe("a"));
});

describe("ลำดับที่เล่น", () => {
  const list = [scene("s9", "สอง", 9), scene("n3", "หนึ่ง", 3), scene("s1", "สอง", 1), scene("n1", "หนึ่ง", 1)];
  it("ทีละเรื่อง ในเรื่องเรียงตามเวลา ของที่ส่งมาไม่ถูกแก้", () => {
    expect(ids(inOrder(list))).toBe("s1 s9 n1 n3");
    expect(ids(list)).toBe("s9 n3 s1 n1");
    expect(filmsIn(list)).toBe(2);
  });
  it("สุ่มแล้วครบทุกตัว", () => {
    const many = Array.from({ length: 50 }, (_, i) => i);
    expect([...mixed(many)].sort((a, b) => a - b)).toEqual(many);
  });
  it("จัดใหม่กลางทาง ที่เล่นไปแล้วอยู่ที่เดิม", () => {
    const now = inOrder(list);
    for (let i = 0; i < 30; i++) {
      const next = reorder(now, "s9", true);
      expect(ids(next.slice(0, 2))).toBe("s1 s9");
      expect(ids(inOrder(next))).toBe(ids(now));
    }
    expect(ids(reorder([list[0]!, list[1]!, list[3]!, list[2]!], "s9", false))).toBe("s9 s1 n1 n3");
  });
});
