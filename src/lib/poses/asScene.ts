/* ช่วงท่า การกระทำ และหมุดฉากเสร็จ ในรูปเดียวกับฉากที่จำไว้ (BUGS ข้อ 1232 · แผนขั้น 8) · ฟังก์ชันล้วน
   คลังภาพ เล่นต่อกันข้ามเรื่อง และเส้นเวลาของหน้าดูหนังใช้ของเดิมต่อได้โดยไม่ต้องรู้จักแท็กบนเวลา
   🔴 เป็นของอ่านอย่างเดียว ไม่มีอยู่ใน scenes.json แก้หรือลบด้วยคำสั่งของฉากไม่ได้ ดูจาก isTagged ก่อนเสมอ */
import type { SavedScene, TaggedFilm, TagPin, TagSpan } from "../api";
import { poseWords } from "../scene/adultTags";
import { pinName, pinRange } from "../tagging/pins";

const HEAD = "tag|";
/** แท็กของหมุดทุกแบบ เลือกคำเดียวได้ฉากเสร็จทั้งหมด */
export const FINISH = "ฉากเสร็จ";

export const isTagged = (s: Pick<SavedScene, "id">) => s.id.startsWith(HEAD);
/** ของเรื่องไหน ช่วงหรือหมุดไหน */
export function tagIdOf(s: Pick<SavedScene, "id">): { key: string; id: string } | null {
  const [head, key, id] = s.id.split("|");
  return `${head}|` === HEAD && key && id ? { key, id } : null;
}

const base = (film: TaggedFilm, id: string): Omit<SavedScene, "from" | "to" | "frames"> => ({
  id: `${HEAD}${film.key}|${id}`,
  made: 0,
  movie: film.movie,
  adult: film.adult,
  title: film.title,
  file: film.file,
  here: film.here,
  name: "",
  note: "",
  tags: [],
  poses: [],
  liked: false,
  cover: null,
});

export const spanScene = (film: TaggedFilm, s: TagSpan): SavedScene => ({
  ...base(film, s.id),
  from: s.from,
  to: s.to,
  frames: s.frames,
  liked: s.liked,
  name: s.kind === "pose" ? poseWords(s.name) : s.name,
  ...(s.kind === "pose" ? { poses: [s.name] } : { tags: [s.name] }),
});

/** เริ่มก่อนหมุดหนึ่งนาที จบตรงที่ตั้งไว้ */
export function pinScene(film: TaggedFilm, p: TagPin): SavedScene {
  const { from, to } = pinRange(p, film.file.duration),
    // หมุดรู้แค่เฟรมของตัวเอง ปลายสองข้างคิดจากอัตราเฟรมของหมุด
    rate = p.at > 0 ? p.frame / p.at : 24,
    name = pinName(p);
  const scene: SavedScene = {
    ...base(film, p.id),
    from,
    to,
    frames: [Math.round(from * rate), Math.max(0, Math.round(to * rate) - 1)],
    liked: p.liked,
    name,
    tags: [FINISH, name],
  };
  pinAt.set(scene, p.at);
  return scene;
}

/** เวลาของหมุด จำคู่กับฉากที่แปลงมา */
const pinAt = new WeakMap<SavedScene, number>();
/** เฟรมที่เห็นชัดว่าเป็นอะไร กลางช่วงท่า หรือตรงหมุดพอดี · ฉากที่จำเองมีหน้าปกของตัวเอง ได้ null */
export const faceAt = (s: SavedScene): number | null => (isTagged(s) ? (pinAt.get(s) ?? (s.from + s.to) / 2) : null);
/** ช่วงท่าหรือการกระทำทั่วไป ในคลังภาพขึ้นเมื่อเลือกท่านั้นเท่านั้น (แผนใหญ่ข้อ 1.89) */
export const isQuiet = (s: SavedScene) => isTagged(s) && !s.liked && !s.tags.includes(FINISH);

/** แปลงแล้วจำไว้ เรื่องที่ไม่เปลี่ยนได้ชิ้นเดิม ช่องบนจอไม่ต้องวาดใหม่ */
const kept = new WeakMap<TaggedFilm, SavedScene[]>();
export function scenesOfFilm(film: TaggedFilm): SavedScene[] {
  let list = kept.get(film);
  if (!list) {
    list = [...film.spans.map((s) => spanScene(film, s)), ...film.pins.map((p) => pinScene(film, p))].sort(
      (a, b) => a.from - b.from,
    );
    kept.set(film, list);
  }
  return list;
}
