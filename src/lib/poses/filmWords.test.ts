import { expect, it } from "vitest";
import type { SavedScene, TaggedFilm } from "../api";
import { FINISH } from "./asScene";
import { filmWords, passWords, wordCounts, wordsOf } from "./filmWords";

const film = (key: string, spans: [kind: "pose" | "act", name: string][], pin = false) =>
  ({
    key,
    movie: `m-${key}`,
    adult: true,
    title: key,
    file: { path: `D:\\${key}.mkv`, size: 1, duration: 100 },
    spans: spans.map(([kind, name], i) => ({
      id: `${key}${i}`,
      kind,
      name,
      from: i,
      to: i + 1,
      frames: [i, i],
      liked: false,
      cast: [],
    })),
    pins: pin ? [{ id: "p", who: "male", how: "face", at: 50, frame: 1200, end: null, liked: false }] : [],
    here: true,
  }) as unknown as TaggedFilm;
const scene = (movie: string | null, path: string, poses: string[], tags: string[]) =>
  ({ id: "s", movie, adult: true, file: { path }, poses, tags }) as unknown as SavedScene;

const all = filmWords(
    [
      film(
        "a",
        [
          ["pose", "Cowgirl/Leaning Cowgirl/Anal"],
          ["act", "Kiss"],
        ],
        true,
      ),
      film("b", [["pose", "Lotus"]]),
    ],
    [scene("m-b", "D:\\b.mkv", [], ["Kiss"]), scene(null, "D:\\C.mkv", ["Lotus"], [])],
  ),
  movies = ["a", "b", "c", "d"].map((k) => ({ id: `m-${k}`, path: `D:\\${k}.mkv` })),
  pass = (words: string[], every: boolean) =>
    movies.filter((m) => passWords(wordsOf(all, m), { words, all: every })).map((m) => m.id);

it("กรองสักคำ กรองครบทุกคำ และไม่กรอง", () => {
  expect(pass([], true)).toHaveLength(4);
  expect(pass(["Cowgirl", "Lotus"], false)).toEqual(["m-a", "m-b", "m-c"]);
  expect(pass(["Lotus", "Kiss"], true)).toEqual(["m-b"]);
  expect(pass([FINISH], true)).toEqual(["m-a"]);
});
it("นับเป็นเรื่อง ไม่ใช่ช่วง", () => {
  const { poses, tags } = wordCounts(all, movies);
  expect(poses.map((x) => [x.word, x.films])).toEqual([
    ["Lotus", 2],
    ["Cowgirl", 1],
  ]);
  expect(tags[0]).toEqual({ word: "Kiss", kind: "tag", films: 2 });
});
