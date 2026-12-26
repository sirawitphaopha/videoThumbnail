/* เมนูท่าที่ผู้ใช้แต่งเอง ใช้ก้อนเดียวกันทุกหน้า (BUGS ข้อ 1232) · อ่านครั้งเดียว แก้แล้วทุกหน้าได้ชุดใหม่
   ป้ายที่ตั้งเองเป็นแค่ที่เห็นบนจอ ค้น กรอง และนับใช้ชื่อเดิมเสมอ */
import { useMemo, useSyncExternalStore } from "react";
import { poseBookApi, type PoseBook, type PoseEdit } from "../api";
import { mainPose, POSES, poseWords, type Pose } from "../scene/adultTags";

const EMPTY: PoseBook = { names: {}, extra: [], art: {} };
type View = { book: PoseBook; failed: unknown };
let view: View = { book: EMPTY, failed: null },
  asked = false;
const subs = new Set<() => void>();
const put = (next: View) => {
  view = next;
  subs.forEach((f) => f());
};
async function load() {
  try {
    put({ book: (await poseBookApi.read()) ?? EMPTY, failed: null });
  } catch (e) {
    put({ ...view, failed: e });
  }
}
const sub = (f: () => void) => {
  subs.add(f);
  if (!asked) {
    asked = true;
    void load();
  }
  return () => {
    subs.delete(f);
  };
};

const BUILTIN = POSES.map((p) => p.name);
/** แก้หนึ่งอย่าง ลงไฟล์แล้วจึงเห็นบนจอ · ล้มแล้วโยนเหตุผล */
export async function editPoses(edit: PoseEdit) {
  put({ book: await poseBookApi.edit(edit, BUILTIN), failed: null });
}

export type PoseCard = Pose & { mine: boolean };
/** ท่าทั้งหมดที่รู้จัก ในโปรแกรมก่อนแล้วตามด้วยที่เพิ่มเอง */
export function usePoseBook() {
  const { book, failed } = useSyncExternalStore(sub, () => view);
  return useMemo(() => {
    const list: PoseCard[] = [
      ...POSES.map((p) => ({ ...p, mine: false })),
      ...book.extra.map((p) => ({ ...p, mine: true })),
    ];
    const label = (pose: string) => poseWords(pose, book.names[mainPose(pose)]);
    return { list, label, art: book.art, names: book.names, failed, reload: load };
  }, [book, failed]);
}
