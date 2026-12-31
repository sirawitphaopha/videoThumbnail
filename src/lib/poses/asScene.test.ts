import { describe, expect, it } from "vitest";
import type { TaggedFilm } from "../api";
import { faceAt, FINISH, isQuiet, isTagged, scenesOfFilm, tagIdOf, withTagged } from "./asScene";

const FILM: TaggedFilm = {
  key: "k1",
  movie: "m1",
  adult: true,
  title: "เรื่องหนึ่ง",
  file: { path: "D:\\a.mkv", size: 1, duration: 1000 },
  spans: [
    { id: "s1", kind: "pose", name: "Lotus/Anal", from: 100, to: 160, frames: [2400, 3839], liked: true, cast: [] },
    { id: "s2", kind: "act", name: "Kiss", from: 90, to: 95, frames: [2160, 2279], liked: false, cast: [] },
  ],
  pins: [{ id: "p1", who: "male", how: "face", at: 990, frame: 23760, end: null, liked: false }],
  cuts: null,
  done: true,
  rev: 1,
  here: true,
};

describe("แท็กบนเวลาในรูปของฉาก", () => {
  const all = scenesOfFilm(FILM);
  it("ท่าอยู่ช่องท่า การกระทำอยู่ช่องแท็ก เรียงตามเวลา", () => {
    expect(all.map((s) => [s.poses, s.tags])).toEqual([
      [[], ["Kiss"]],
      [["Lotus/Anal"], []],
      [[], [FINISH, "ผู้ชายเสร็จหน้า"]],
    ]);
    expect(all[1]).toMatchObject({ from: 100, to: 160, frames: [2400, 3839], liked: true, here: true, movie: "m1" });
  });
  it("หมุดเริ่มก่อนสามสิบวินาที ไม่เลยท้ายเรื่อง เฟรมตรงกับเวลา", () => {
    expect(all[2]).toMatchObject({ from: 960, to: 1000, frames: [23040, 23999] });
  });
  it("หน้าปกของท่าอยู่กลางช่วง ของหมุดอยู่ตรงหมุด", () => {
    expect(all.map(faceAt)).toEqual([92.5, 130, 990]);
  });
  it("แยกจากฉากที่จำเองได้ และย้อนไปหาช่วงเดิมได้", () => {
    expect(all.every(isTagged)).toBe(true);
    expect(isTagged({ id: "1799-abc" })).toBe(false);
    expect(tagIdOf(all[2]!)).toEqual({ key: "k1", id: "p1" });
    expect(tagIdOf({ id: "1799-abc" })).toBeNull();
  });
  it("หัวใจกับฉากเสร็จขึ้นปกติ ที่เหลือขึ้นเมื่อเลือก", () => {
    expect(all.map(isQuiet)).toEqual([true, false, false]);
  });
  it("เรื่องที่ไม่เปลี่ยนได้ชิ้นเดิม", () => {
    expect(scenesOfFilm(FILM)).toBe(all);
  });
});

describe("ฉากที่จำเองรวมกับที่ติดแท็ก (BUGS ข้อ 1478)", () => {
  const range = { from: 100, to: 160, frames: [2400, 3839] as [number, number] },
    pin = { ...FILM.pins[0]!, id: "p2", at: 100, end: 160 },
    film = { ...FILM, spans: FILM.spans.map((s) => ({ ...s, liked: false })), pins: [...FILM.pins, pin] },
    scene = { ...scenesOfFilm(FILM)[0]!, ...range, id: "ฉาก", name: "", tags: ["เดิม"], poses: [], liked: false };
  it("ช่วงเดียวกันเหลือชิ้นเดียว มีท่ากับเสร็จครบ ช่วงอื่นยังขึ้นแยก", () => {
    const all = withTagged([scene], [film]);
    expect(all.map((s) => s.id)).toEqual(["ฉาก", "tag|k1|s2", "tag|k1|p1"]);
    expect(all[0]).toMatchObject({ poses: ["Lotus/Anal"], tags: ["เดิม", FINISH, "ผู้ชายเสร็จหน้า"] });
    expect(all[0]!.name).toContain("ผู้ชายเสร็จหน้า");
    expect(withTagged([scene], [film])[0]).toBe(all[0]);
  });
  it("ชื่อที่ตั้งเองไม่โดนแทน ไม่มีแท็กได้ชิ้นเดิม", () => {
    expect(withTagged([{ ...scene, name: "ชื่อเอง" }], [film])[0]!.name).toBe("ชื่อเอง");
    expect(withTagged([scene], [])).toEqual([scene]);
    expect(withTagged([scene], [])[0]).toBe(scene);
  });
  it("กดหัวใจที่ท่าไว้แต่ไม่ได้กดที่ฉาก ท่ายังขึ้นแยก", () => {
    const loved = { ...film, spans: FILM.spans };
    expect(withTagged([scene], [loved]).map((s) => s.id)).toContain("tag|k1|s1");
    expect(withTagged([{ ...scene, liked: true }], [loved]).map((s) => s.id)).not.toContain("tag|k1|s1");
  });
});
