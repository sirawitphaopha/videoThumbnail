/* คำสั่งทุกปุ่มของหน้า encode ส่งหา Rust แล้วบอกผล (BUGS ข้อ 1069)
   ค่าที่เพิ่งแก้ต้องถึง Rust ก่อนคำสั่งอื่นเสมอ (flushEdits) · ทำไม่สำเร็จขึ้นแถบแดงที่ไม่หายเอง */
import { useState } from "react";
import { useToast } from "../../components/Toasts";
import {
  api,
  checkApi,
  inApp,
  vencQueueApi,
  type EncodeAfter,
  type EncodeItem,
  type QueueProblem,
} from "../../lib/api";
import { segmentApi } from "../../lib/api/segments";
import { refreshExes } from "../../lib/encode/exes";
import { flushEdits } from "../../lib/encode/queue";
import { heldBytes } from "../../lib/encode/segments";
import { encodeDrives } from "../../lib/encode/shared";
import { fmtSize } from "../../lib/format";
import type { EncodeFile } from "../../lib/encodeBus";
import type { Chosen } from "../../lib/encode/presets";
import { problemOf } from "./problem";

export function useEncodeActs({ dir, forNew }: { dir: string; forNew: () => Chosen }) {
  const toast = useToast();
  /** ปุ่มที่กดแล้วรอ Rust ตอบ กดซ้ำไม่ได้ */
  const [busy, setBusy] = useState<string | null>(null);
  /** Rust ไม่ให้เริ่มเพราะอะไร · open คือหน้าต่างยังเปิด ปิดแล้วเหตุผลยังติดอยู่ข้างปุ่มเริ่ม */
  const [refused, setRefused] = useState<{ problem: QueueProblem; open: boolean } | null>(null);

  const bad = (e: unknown, title: string) => {
    const p = problemOf(e, title);
    toast({ kind: "bad", title: p.title, detail: p.detail.join("  ") });
  };
  /** คืน false เมื่อทำไม่สำเร็จ */
  const run = async (name: string, title: string, job: () => Promise<unknown>) => {
    if (busy) return false;
    setBusy(name);
    try {
      await flushEdits();
      await job();
      return true;
    } catch (e) {
      bad(e, title);
      return false;
    } finally {
      setBusy(null);
    }
  };

  /** คืน false เมื่อใส่ไม่สำเร็จ */
  const add = async (files: EncodeFile[]) => {
    if (!files.length) return false;
    return run("add", "เพิ่มไฟล์เข้าคิวไม่สำเร็จ", async () => {
      const { spec, preset, presetName } = forNew(),
        ids = (await vencQueueApi.add({ files, spec, preset, presetName })) ?? [];
      if (inApp && !ids.length)
        toast({
          kind: "warn",
          key: "encode-add",
          ms: 6000,
          title: "ไม่ได้เพิ่มไฟล์",
          detail: "ไฟล์ที่เลือกรออยู่ในคิวแล้ว หรือไม่มีไฟล์วิดีโอในโฟลเดอร์นั้น",
        });
    });
  };

  const start = async (ids?: string[]) => {
    if (busy) return false;
    setBusy("start");
    setRefused(null);
    try {
      await flushEdits();
      await vencQueueApi.start(ids);
      return true;
    } catch (e) {
      const problem = problemOf(e, "เริ่มคิวไม่ได้");
      // กดหยุดเองระหว่างเตรียม ไม่ใช่ข้อผิดพลาด
      if (problem.kind !== "cancelled") setRefused({ problem, open: true });
      // เหตุที่เริ่มไม่ได้อาจเป็นที่ว่าง หรือไฟล์ของตัวเข้ารหัสที่หายไประหว่างเปิดคิวค้างไว้
      void encodeDrives.refresh();
      void refreshExes();
      return false;
    } finally {
      setBusy(null);
    }
  };

  const trash = (it: EncodeItem) =>
    run("trash", "ส่งต้นฉบับลงถังขยะไม่ได้", async () => {
      await vencQueueApi.trashSource(it.id);
      toast({
        kind: "ok",
        ms: 3000,
        title: "ส่งต้นฉบับลงถังขยะแล้ว",
        detail: it.result ? `ได้ที่คืน ${fmtSize(it.result.srcSize)} เมื่อล้างถังขยะ` : undefined,
      });
    });

  const dropSegments = (it: EncodeItem) =>
    run("segments", "ลบท่อนที่เก็บไว้ไม่ได้", async () => {
      await segmentApi.drop(it.id);
      toast({
        kind: "ok",
        ms: 3000,
        title: "ลบท่อนที่เก็บไว้แล้ว",
        detail: it.segments ? `ได้ที่คืน ${fmtSize(heldBytes(it.segments))}` : undefined,
      });
    });

  return {
    busy,
    refused,
    clearRefused: () => setRefused(null),
    closeRefused: () => setRefused((r) => r && { ...r, open: false }),
    dir,
    add,
    start,
    trash,
    dropSegments,
    bad,
    toast,
    /** ไฟล์คิวเสีย อ่านอีกครั้ง หรือเก็บไฟล์เดิมไว้แล้วเริ่มคิวใหม่ */
    reopen: (fresh: boolean) => run("reopen", "เปิดคิวไม่ได้", () => vencQueueApi.reopen(fresh)),
    remove: (ids: string[]) => run("remove", "เอาออกจากคิวไม่ได้", () => vencQueueApi.remove(ids)),
    retry: (ids: string[]) => run("retry", "ลองใหม่ไม่ได้", () => vencQueueApi.retry(ids)),
    move: (id: string, to: number) => run("move", "สลับลำดับไม่ได้", () => vencQueueApi.move(id, to)),
    clearDone: () => run("clear", "เอาเรื่องที่เสร็จออกไม่ได้", vencQueueApi.clearDone),
    pause: (on: boolean) => run("pause", on ? "พักคิวไม่ได้" : "ทำต่อไม่ได้", () => vencQueueApi.pause(on)),
    /** หยุดระหว่างเตรียมเริ่ม Rust อาจกำลังลองคาดขนาดอยู่เป็นนาที */
    cancelStart: () => vencQueueApi.stop().catch((e: unknown) => bad(e, "หยุดไม่ได้")),
    stop: (id?: string) => run("stop", "หยุดไม่ได้", () => vencQueueApi.stop(id)),
    after: (kind: EncodeAfter) => run("after", "ตั้งสิ่งที่ทำหลังเสร็จไม่ได้", () => vencQueueApi.after(kind)),
    /** null คือยกเลิกเวลาที่ตั้งไว้ */
    startAt: (at: number | null) =>
      run("at", at === null ? "ยกเลิกเวลาเริ่มไม่ได้" : "ตั้งเวลาเริ่มไม่ได้", () => vencQueueApi.at(at)),
    halt: (id: string, on: boolean) => run("halt", "ตั้งจุดพักไม่ได้", () => vencQueueApi.halt(id, on)),
    forgetMissed: () => run("missed", "ปิดข้อความนี้ไม่ได้", vencQueueApi.missedSeen),
    writeAgain: () => run("write", "ยังจดลงไฟล์คิวไม่ได้", vencQueueApi.writeAgain),
    langs: async (items: EncodeItem[], audio: string[], subs: string[]) => {
      let kept: string[] = [];
      const ok = await run("langs", "ใช้กฎภาษาไม่ได้", async () => {
        kept =
          (await vencQueueApi.langs(
            items.map((x) => x.id),
            audio,
            subs,
          )) ?? [];
      });
      return ok ? kept : null;
    },
    open: (path: string) => checkApi.playAt(path, 0).catch((e: unknown) => bad(e, "เปิดไฟล์ไม่ได้")),
    folder: (path: string) => api.revealMovie(path).catch((e: unknown) => bad(e, "เปิดโฟลเดอร์ไม่ได้")),
  };
}
export type EncodeActs = ReturnType<typeof useEncodeActs>;
