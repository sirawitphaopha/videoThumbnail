/* ทำตามปุ่มของไฟล์ที่แปลง แล้วบอกผล (BUGS ข้อ 1105) · ทำไม่สำเร็จขึ้นแถบแดงที่ไม่หายเอง
   ของที่ย้อนกลับยาก เอารายการออกกับส่งลงถังขยะ เปิดหน้าต่างถามก่อน (ShelfAsk.tsx) */
import { useState } from "react";
import { useToast } from "../../../components/Toasts";
import type { Page } from "../../../components/Sidebar";
import { api, vencShelfApi, type EncodedItem, type EncodedSkip } from "../../../lib/api";
import { moreOf } from "../../../lib/encode/shelfStore";
import { sendCompare } from "../../../lib/encodeBus";
import { fmtSize } from "../../../lib/format";
import { problemOf } from "../problem";
import { encodeAgain, takeForQueue } from "./reuse";
import type { ActId } from "./shelfActs";

/** ไปหน้าอื่นพร้อมไฟล์นี้ */
export type ShelfNav = {
  onPage: (p: Page) => void;
  onBitrate: (path: string) => void;
  onInfo: (path: string) => void;
};
export type ShelfAsk = { kind: "forget" | "trash"; it: EncodedItem };

export function useShelfRun(nav: ShelfNav, onAsk: (ask: ShelfAsk) => void) {
  const toast = useToast();
  /** ปุ่มที่กดแล้วรอ Rust ตอบ กดซ้ำไม่ได้ */
  const [busy, setBusy] = useState<ActId | null>(null);

  const run = async (id: ActId, title: string, job: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(id);
    try {
      await job();
    } catch (e) {
      const p = problemOf(e, title);
      toast({ kind: "bad", title: p.title, detail: p.detail.join("  ") });
    }
    setBusy(null);
  };
  /** Rust ทำทีละเรื่อง เรื่องที่ไม่ได้ทำบอกเหตุผลมาในคำตอบ · คืนว่าทำแล้วไหม */
  const done = (skipped: EncodedSkip[] | null, title: string) => {
    for (const s of skipped ?? []) toast({ kind: "bad", title, detail: `${s.title}  ${s.why}` });
    return !skipped?.length;
  };

  const put = (it: EncodedItem) =>
    run("shelf", it.onShelf ? "เอาลงจากชั้นไม่ได้" : "ขึ้นชั้นไม่ได้", async () => {
      const on = !it.onShelf;
      if (done(await vencShelfApi.put([it.id], on), on ? "ขึ้นชั้นไม่ได้" : "เอาลงจากชั้นไม่ได้"))
        toast({
          kind: "ok",
          ms: 3000,
          title: on ? "ขึ้นชั้นแล้ว" : "เอาลงจากชั้นแล้ว",
          detail: "ไฟล์ยังอยู่ที่เดิม",
        });
    });
  const reuse = (it: EncodedItem) =>
    run("use", "ใช้ค่าชุดนี้ไม่ได้", async () => {
      const changed = await takeForQueue(await moreOf(it.id));
      nav.onPage("encode");
      toast({
        kind: "ok",
        ms: 5000,
        title: "ตั้งเป็นค่าของคิวแล้ว",
        detail: changed ? `เรื่องที่รออยู่ ${changed} เรื่องเปลี่ยนมาใช้ค่านี้ด้วย` : "ไฟล์ที่เพิ่มเข้าคิวจะใช้ค่านี้",
      });
    });
  const again = (it: EncodedItem) =>
    run("again", "ใส่คิวไม่ได้", async () => {
      const added = await encodeAgain(it, await moreOf(it.id));
      nav.onPage("encode");
      toast(
        added
          ? { kind: "ok", ms: 5000, title: "ใส่คิวแล้ว", detail: "ตรวจค่าแล้วกดเริ่มได้เลย ไฟล์ใหม่ไม่ทับไฟล์เดิม" }
          : { kind: "info", ms: 6000, title: "เรื่องนี้รออยู่ในคิวแล้ว", detail: "จึงไม่ได้เพิ่มซ้ำ" },
      );
    });

  const DO: Record<ActId, (it: EncodedItem) => unknown> = {
    play: (it) => run("play", "เปิดไฟล์ไม่ได้", () => api.playMovie(it.path)),
    folder: (it) => run("folder", "เปิดโฟลเดอร์ไม่ได้", () => api.revealMovie(it.path)),
    bitrate: (it) => nav.onBitrate(it.path),
    compare: (it) => sendCompare({ files: [{ path: it.src }, { path: it.path }] }),
    info: (it) => nav.onInfo(it.path),
    shelf: put,
    use: reuse,
    again,
    forget: (it) => onAsk({ kind: "forget", it }),
    trash: (it) => onAsk({ kind: "trash", it }),
  };

  return {
    busy,
    act: (id: ActId, it: EncodedItem) => void DO[id](it),
    /** กดยืนยันในหน้าต่างถามแล้ว */
    forget: (it: EncodedItem) =>
      run("forget", "เอาออกจากรายการไม่ได้", async () => {
        if (done(await vencShelfApi.forget([it.id]), "เอาออกจากรายการไม่ได้"))
          toast({ kind: "ok", ms: 3000, title: "เอาออกจากรายการแล้ว", detail: "ไฟล์ยังอยู่ที่เดิม" });
      }),
    trash: (it: EncodedItem) =>
      run("trash", "ส่งลงถังขยะไม่ได้", async () => {
        if (done(await vencShelfApi.trash([it.id]), "ส่งลงถังขยะไม่ได้"))
          toast({
            kind: "ok",
            ms: 3000,
            title: "ส่งไฟล์ที่แปลงลงถังขยะแล้ว",
            detail: `ได้ที่คืน ${fmtSize(it.size)} เมื่อล้างถังขยะ`,
          });
      }),
  };
}
export type ShelfRun = ReturnType<typeof useShelfRun>;
