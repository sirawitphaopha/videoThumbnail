import { describe, expect, it } from "vitest";
import type { SavedScene, TaggedFilm } from "../api";
import { posesByActress, poseStats, runsOf } from "./poseStats";

type Row = [name: string, from: number, to: number, cast?: string[]];
const film = (key: string, rows: Row[], more: Partial<TaggedFilm> = {}): TaggedFilm => ({
  key,
  movie: `m-${key}`,
  adult: true,
  title: key,
  file: { path: `D:\\${key}.mkv`, size: 1, duration: 7200 },
  spans: rows.map(([name, from, to, cast = []], i) => ({
    id: `${key}${i}`,
    kind: "pose",
    name,
    from,
    to,
    frames: [from * 24, to * 24 - 1],
    liked: i === 0,
    cast,
  })),
  pins: [],
  cuts: null,
  done: true,
  rev: 1,
  here: true,
  ...more,
});
const scene = (movie: string, poses: string[], from: number, to: number) =>
  ({ movie, adult: true, poses, from, to, liked: false, file: { path: "" } }) as unknown as SavedScene;

/** ตัวอย่างของพี่กัน คาว สควอต คาว เอน ชั้นหลักหนึ่งครั้ง ชั้นย่อยสี่ครั้ง */
const FOUR: Row[] = [
  ["Cowgirl", 0, 100],
  ["Cowgirl/Squatting Cowgirl", 100, 200],
  ["Cowgirl", 210, 300],
  ["Cowgirl/Leaning Cowgirl", 300, 400],
];

describe("นับสองชั้น", () => {
  it("ท่าเดียวกันที่ติดกันเป็นหนึ่งครั้ง แบบย่อยนับแยก", () => {
    const s = poseStats([film("a", FOUR)]).poses[0]!;
    expect([s.main, s.times, s.seconds, s.films, s.liked]).toEqual(["Cowgirl", 1, 390, 1, 1]);
    expect(s.forms).toEqual([
      { name: "Cowgirl", times: 2 },
      { name: "Cowgirl/Squatting Cowgirl", times: 1 },
      { name: "Cowgirl/Leaning Cowgirl", times: 1 },
    ]);
  });
  it("ห่างเกินหนึ่งนาทีหรือมีท่าอื่นคั่น เป็นคนละครั้ง", () => {
    const at = (rows: Row[]) => runsOf(film("a", rows)).map((r) => r.main);
    expect(
      at([
        ["Lotus", 0, 10],
        ["Lotus", 70, 80],
      ]),
    ).toEqual(["Lotus"]);
    expect(
      at([
        ["Lotus", 0, 10],
        ["Lotus", 71, 80],
      ]),
    ).toEqual(["Lotus", "Lotus"]);
    expect(
      at([
        ["Lotus", 0, 10],
        ["Spooning", 10, 12],
        ["Lotus", 12, 20],
      ]),
    ).toHaveLength(3);
  });
});

describe("เปิดเรื่อง ปิดเรื่อง และค่าเฉลี่ย", () => {
  const films = [
    film("a", [
      ["Missionary", 0, 50],
      ["Doggy Style", 60, 90],
      ["Missionary", 100, 130],
    ]),
    film("b", [["Doggy Style", 0, 50]]),
    film(
      "c",
      [
        ["Lotus", 0, 50],
        ["Doggy Style", 60, 70],
      ],
      { done: false },
    ),
  ];
  const s = poseStats(films),
    of = (main: string) => s.poses.find((p) => p.main === main)!;
  it("คิดเฉพาะเรื่องที่ติดครบ แต่จำนวนครั้งนับทุกเรื่อง", () => {
    expect([s.tagged, s.done, s.times, s.perFilm]).toEqual([3, 2, 6, 2]);
    expect([of("Lotus").times, of("Lotus").opens]).toEqual([1, 0]);
    expect([of("Doggy Style").films, of("Doggy Style").opens, of("Doggy Style").closes]).toEqual([3, 1, 1]);
    expect(of("Missionary").closes).toBe(1);
  });
  it("ท่าไหนตามหลังท่าไหน", () => {
    expect(s.next).toContainEqual({ from: "Missionary", to: "Doggy Style", times: 1 });
    expect(s.next.reduce((n, x) => n + x.times, 0)).toBe(3);
  });
  it("ยังไม่มีเรื่องที่ติดครบ ไม่มีค่าเฉลี่ย", () => {
    expect(poseStats([films[2]!]).perFilm).toBeNull();
    expect(poseStats([]).poses).toEqual([]);
  });
});

it("ฉากที่จำเองนับรวม ท่าเดียวกันที่ซ้อนกันนับครั้งเดียว เรื่องที่ยังไม่เคยติดแท็กก็นับ", () => {
  const a = film("a", [["Lotus", 100, 200]]);
  const s = poseStats(
    [a],
    [scene("m-a", ["Lotus/Anal"], 150, 260), scene("m-a", ["Spooning"], 150, 160), scene("m-อื่น", ["Lotus"], 0, 10)],
  );
  expect(s.poses.map((p) => [p.main, p.times, p.films]).sort()).toEqual([
    ["Lotus", 2, 2],
    ["Spooning", 1, 1],
  ]);
  expect([s.tagged, s.done]).toEqual([2, 1]);
});

it("ท่าของนักแสดง เรื่องหลายคนต้องเลือกชื่อเอง ชื่อเก่ากับชื่อใหม่เป็นคนเดียว", () => {
  const solo = film("solo", [["Lotus", 0, 10]]),
    old = film("old", [
      ["Lotus", 0, 10],
      ["Spooning", 10, 20],
    ]),
    group = film("group", [
      ["Lotus", 0, 10, ["ข"]],
      ["Spooning", 10, 20],
    ]);
  const cast: Record<string, string[]> = { solo: ["ก"], old: ["ก เดิม"], group: ["ก", "ข"] },
    who = posesByActress(
      poseStats([solo, old, group]),
      (f) => cast[f.key]!,
      (n) => n.replace(" เดิม", ""),
    );
  expect(who.get("ก")).toEqual({
    name: "ก",
    times: 3,
    poses: [
      { main: "Lotus", times: 2 },
      { main: "Spooning", times: 1 },
    ],
  });
  expect(who.get("ข")?.poses).toEqual([{ main: "Lotus", times: 1 }]);
});
