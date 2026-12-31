/* ระบบจับคู่รูปปก เก็บสถานะระดับโปรแกรม ไม่ผูกกับหน้า (แบบ lib/posterJob.ts)
   คู่ที่รอยืนยันอยู่ฝั่ง Rust (pending.json) ที่นี่เป็นสำเนาบนจอ · เมนูซ้าย ชั้นวาง และหน้าต่างกันปิดใช้ตัวเลขชุดเดียวกัน
   ภาพเล็กทำเบื้องหลังแล้วแจ้งทีละรูป (link-thumb) · ความคืบหน้าตอนยืนยันฟังที่นี่ที่เดียว เปลี่ยนหน้าแล้วยังรับต่อ */
import { useSyncExternalStore } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  inApp,
  linkApi,
  type ConfirmResult,
  type LinkImage,
  type LinkPick,
  type LinkProgress,
  type LinkReplyData,
} from "./api";

export type LinkRun =
  | { state: "idle" }
  | { state: "working"; progress: LinkProgress | null }
  | { state: "done"; result: ConfirmResult }
  | { state: "failed"; error: string };

export type LinkView = "start" | "table" | "board";

export type LinkJob = {
  reply: LinkReplyData;
  images: LinkImage[];
  /** ภาพเล็กที่เพิ่งทำเสร็จ ตามที่อยู่รูป · แถวในตารางใช้ตัวนี้ก่อนของที่จำไว้ */
  thumbs: Record<string, string>;
  run: LinkRun;
  view: LinkView;
  /** แถวที่พาไปจากปุ่มบนชั้นวาง */
  focus: string | null;
  /** พาไปแล้วเปิดหน้าครอปของแถวนั้นเลย (ปุ่มครอปใหม่) */
  focusCrop: boolean;
  /** ลากไฟล์จาก Explorer เหนือแถวในตาราง · ขึ้นกรอบปล่อยเมาส์พร้อมชื่อรูป ไฟล์ที่ไม่ใช่รูปขึ้นแดง */
  overRow: { id: string; names: string; bad: boolean } | null;
  /** เปิดโปรแกรมมาแล้วมีคู่ค้างจากรอบก่อน ชั้นวางขึ้นแถบทำต่อ · กดทำต่อ ไว้ทีหลัง หรือเข้าหน้าจับคู่ปกแล้วเลิกขึ้น */
  resume: boolean;
  /** กำลังอ่านรูปเพื่อจับคู่อัตโนมัติ · ตารางตรวจผลกับหน้าแรกปิดการแก้และการวางรูประหว่างนี้ (AUDIT 12 พ.ย. 2569 ข้อ 10) */
  reading: boolean;
  /** รูปที่ต้องถอดก่อนถึงรู้ขนาด (HEIC) อ่านไปแล้วกี่รูป · ไม่มีรูปแบบนั้นเป็น null (BUGS ข้อ 1507) */
  readCount: { done: number; total: number } | null;
};

const EMPTY: LinkReplyData = { rows: [], imageFolders: [], loose: [], scope: "nocover", waiting: 0 };
let job: LinkJob = {
  reply: EMPTY,
  images: [],
  thumbs: {},
  run: { state: "idle" },
  view: "start",
  focus: null,
  focusCrop: false,
  overRow: null,
  resume: false,
  reading: false,
  readCount: null,
};
const subs = new Set<() => void>();

export function setLinkJob(patch: Partial<LinkJob>) {
  job = { ...job, ...patch };
  subs.forEach((f) => f());
}
export function getLinkJob() {
  return job;
}
export function useLinkJob() {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => {
        subs.delete(cb);
      };
    },
    () => job,
  );
}
export function setReply(reply: LinkReplyData) {
  setLinkJob({ reply });
}
export function thumbOf(p: LinkPick | LinkImage | null | undefined): string | null {
  if (!p) return null;
  return job.thumbs[p.path] ?? p.thumb;
}
/** อ่านรายการรูปใหม่ · เริ่มทำภาพเล็กของรูปที่ยังไม่มีเอง */
export async function reloadImages() {
  setLinkJob({ images: await linkApi.images() });
}

/** ปุ่มบนชั้นวาง · เปิดแถวของเรื่องนั้นในตารางตรวจผล แก้แล้วยืนยันอีกครั้งถึงเปลี่ยนบนชั้น (พี่กันสั่ง ทุกวิธีมาจบที่ตาราง) */
export async function openLinkRow(id: string, crop = false) {
  const reply = await linkApi.openRow(id);
  setLinkJob({ reply, view: "table", focus: id, focusCrop: crop });
}

/** ยืนยัน · งานอยู่ระดับโปรแกรม เปลี่ยนหน้าแล้วไม่หาย */
export async function runConfirm(which: string): Promise<ConfirmResult | null> {
  setLinkJob({ run: { state: "working", progress: null } });
  try {
    const result = await linkApi.confirm(which);
    setLinkJob({ reply: result.reply, run: { state: "done", result } });
    return result;
  } catch (e) {
    setLinkJob({ run: { state: "failed", error: String(e) } });
    return null;
  }
}

if (inApp) {
  linkApi
    .state()
    .then((reply) => setLinkJob({ reply, resume: reply.waiting > 0 }))
    .catch(() => {});
  // ภาพเล็กที่เสร็จรวมเป็นชุดละ 80 ms แล้วแจ้งหน้าจอครั้งเดียว เดิมแจ้งทีละรูป ตารางกับกระดานวาดใหม่ทั้งหน้าเป็นพันรอบ (AUDIT ข้อ 69)
  let thumbQ = new Map<string, LinkImage>(),
    thumbT = 0;
  const flushThumbs = () => {
    thumbT = 0;
    const q = thumbQ;
    thumbQ = new Map();
    const images = job.images.map((i) => {
      const m = q.get(i.path);
      return m ? { ...i, ...m, used: i.used } : i;
    });
    const thumbs = { ...job.thumbs };
    for (const m of q.values()) if (m.thumb) thumbs[m.path] = m.thumb;
    setLinkJob({ images, thumbs });
  };
  listen<LinkImage>("link-thumb", (e) => {
    thumbQ.set(e.payload.path, e.payload);
    if (!thumbT) thumbT = window.setTimeout(flushThumbs, 80);
  });
  listen<{ done: number; total: number }>("link-reading", (e) => {
    if (job.reading) setLinkJob({ readCount: e.payload });
  });
  listen<LinkProgress>("link-progress", (e) => {
    if (job.run.state === "working") setLinkJob({ run: { state: "working", progress: e.payload } });
  });
}
