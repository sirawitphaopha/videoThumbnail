/* ทางคุยของแท็กบนเวลาของหนัง ท่า การกระทำ หมุดฉากเสร็จ และแผนที่ภาพ (src-tauri/src/filmtag · BUGS ข้อ 1229)
   แผน docs/PLAN-2026-12-26-ลงมือแท็กฉาก.md · เก็บเรื่องละไฟล์ แยกจาก scenes.json ซึ่งเป็นฉากที่พี่กันจำเอง */
import { call } from "./core";

/** ค่าตั้ง ช่อง filmTag ใน settings.json · cell แผนที่ภาพตอนเปิดเรื่องช่องละกี่วินาที size ขนาดช่อง
    art ภาพของท่า video รูปจากวิดีโอ drawing ภาพวาดที่ใส่เอง */
export type TagSet = { cell: 5 | 10 | 20 | 60; size: "s" | "m" | "l"; art: "video" | "drawing" };
export const TAG_SET_DEFAULT: TagSet = { cell: 20, size: "m", art: "video" };

/** pose ท่า ในเรื่องเดียวกันไม่ซ้อนกัน · act การกระทำ ซ้อนท่าได้ */
export type SpanKind = "pose" | "act";
/** ช่วงหนึ่งช่วง · เวลาแบบเดียวกับ SavedScene วินาทีในไฟล์ to คือเวลาเริ่มของเฟรมถัดจากเฟรมสุดท้าย frames รวมปลาย */
export type TagSpan = {
  id: string;
  kind: SpanKind;
  /** ท่าเขียนแบบ poseOf ของ lib/scene/adultTags.ts เช่น Cowgirl/Leaning Cowgirl/Anal · การกระทำเป็นชื่อแท็ก */
  name: string;
  from: number;
  to: number;
  frames: [number, number];
  liked: boolean;
  /** ชื่อนักแสดงในช่วงนี้ ว่างคือยังไม่ได้เลือก */
  cast: string[];
};
/** ใครเสร็จหรือกลืนน้ำ */
export type PinWho = "male" | "female" | "swallow";
/** ผู้ชายเสร็จที่ไหน */
export type PinHow = "inside" | "face" | "mouth" | "body" | "many";
/** หมุดฉากเสร็จ เวลาเดียว · end จุดจบที่พี่กันตั้งเอง ยังไม่ตั้งเป็น null */
export type TagPin = {
  id: string;
  who: PinWho;
  how: PinHow | null;
  at: number;
  frame: number;
  end: number | null;
  liked: boolean;
};
export type TagFilmFile = { path: string; size: number; duration: number };
/** ทุกอย่างที่ติดไว้ของเรื่องหนึ่ง · rev เพิ่มทุกครั้งที่บันทึก ส่งกลับมาด้วยตอนบันทึกครั้งถัดไป */
export type FilmTags = {
  key: string;
  movie: string | null;
  adult: boolean;
  title: string;
  file: TagFilmFile;
  spans: TagSpan[];
  pins: TagPin[];
  /** เส้นแบ่งซีนที่พี่กันแก้เอง วินาที · null คือใช้ที่โปรแกรมแบ่งให้ */
  cuts: number[] | null;
  /** ติดครบทั้งเรื่องแล้ว */
  done: boolean;
  rev: number;
};
export type TagBody = Pick<FilmTags, "spans" | "pins" | "cuts" | "done">;
/** broken อ่านไฟล์ของเรื่องนี้ไม่ได้เพราะอะไร แก้ไม่ได้จนกว่าจะอ่านได้ */
export type TagsOpen = {
  tags: FilmTags;
  broken: string | null;
  /** ใช้ฉบับสำรองที่เก่ากว่าหนึ่งครั้งอยู่ พร้อมบอกว่าไฟล์เดิมอยู่ไหน */
  aged?: string | null;
};
/** ทุกเรื่อง · lost ไฟล์แท็กที่อ่านไม่ได้ จำนวนที่นับจึงไม่ครบ */
export type TagsAll = { films: TaggedFilm[]; lost: string | null };
/** เรื่องหนึ่งในรายการรวม · here หาไฟล์หนังเจอ */
export type TaggedFilm = FilmTags & { here: boolean };

/** ภาพแผ่นหนึ่งมีหลายช่อง ช่องที่ i อยู่คอลัมน์ i % cols แถว i / cols ปัดลง */
export type MapSheet = { path: string; times: number[] };
/** เส้นแบ่งซีนที่โปรแกรมแบ่งให้ · sure false แค่น่าจะเปลี่ยนซีน ให้ผู้ใช้กดรับ */
export type MapCut = { at: number; sure: boolean };
/** แผนที่ภาพหยาบจากคีย์เฟรมทั้งเรื่อง · times เวลาจริงของภาพในช่องนั้น วินาทีในไฟล์
    done false ยังทำไม่จบ ได้เหตุการณ์ film-map (payload คือที่อยู่หนัง) แล้วถามใหม่ */
export type FilmMap = {
  cols: number;
  rows: number;
  tile: [number, number];
  sheets: MapSheet[];
  cuts: MapCut[];
  done: boolean;
};

export const filmTagApi = {
  /** เปิดเรื่อง ยังไม่เคยติดได้รายการว่าง ไม่เขียนไฟล์ */
  open: (path: string, movie: string | null) => call<TagsOpen>("filmtag_open", { path, movie }),
  /** บันทึกทั้งเรื่อง · rev ไม่ตรงกับในไฟล์ (แก้จากหน้าอื่นไปแล้ว) โยนข้อผิดพลาด stale ให้เปิดใหม่ */
  save: (path: string, movie: string | null, rev: number, body: TagBody) =>
    call<FilmTags>("filmtag_save", { path, movie, rev, body }),
  /** ทุกเรื่องที่ติดไว้แล้ว เปลี่ยนเมื่อไหร่ได้เหตุการณ์ filmtags */
  all: () => call<TagsAll>("filmtag_all"),
  /** เริ่มทำแผนที่ภาพถ้ายังไม่มี แล้วคืนเท่าที่ทำได้ตอนนี้ */
  map: (path: string) => call<FilmMap>("filmtag_map", { path }),
  /** เลิกทำแผนที่ภาพของเรื่องนี้ ออกจากหน้าหรือเปลี่ยนเรื่อง ที่ทำไปแล้วเก็บไว้ทำต่อ */
  mapStop: (path: string) => call<void>("filmtag_map_stop", { path }),
};
