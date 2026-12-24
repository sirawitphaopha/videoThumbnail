/* ค่าของคิวอัตโนมัติ อ่านครั้งแรกตอนเปิดหน้าต่าง แล้วตามเหตุการณ์ venc-auto (แผน encode ชั้น 5.4) */
import { listen } from "@tauri-apps/api/event";
import { useCallback, useEffect, useState } from "react";
import { inApp } from "../../../lib/api";
import { autoApi, type AfterCommand, type EncodeAuto, type WatchFolder } from "../../../lib/api/auto";
import { problemOf } from "../../../lib/encode/problem";
import type { EncodePg } from "../useEncodePage";

export function useAuto(pg: EncodePg) {
  const [auto, setAuto] = useState<EncodeAuto | null>(null),
    [failed, setFailed] = useState<string | null>(null),
    [busy, setBusy] = useState(false);
  const read = useCallback(
    () =>
      autoApi.get().then(
        (a) => setAuto(a ?? null),
        (e: unknown) => setFailed(problemOf(e, "อ่านค่าของคิวอัตโนมัติไม่ได้").detail.join(" ") || String(e)),
      ),
    [],
  );
  useEffect(() => {
    void read();
    if (!inApp) return;
    const off = listen<EncodeAuto>("venc-auto", (e) => setAuto(e.payload));
    return () => void off.then((f) => f());
  }, [read]);
  /** คืน false เมื่อทำไม่สำเร็จ */
  const run = async (title: string, job: () => Promise<unknown>) => {
    if (busy) return false;
    setBusy(true);
    try {
      await job();
      await read();
      return true;
    } catch (e) {
      pg.acts.bad(e, title);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return {
    auto,
    failed,
    busy,
    saveFolder: (f: WatchFolder, old = false) => run("บันทึกโฟลเดอร์ที่เฝ้าไม่ได้", () => autoApi.folder(f, old)),
    removeFolder: (id: string) => run("เลิกเฝ้าโฟลเดอร์ไม่ได้", () => autoApi.removeFolder(id)),
    saveCommand: (c: AfterCommand, seen?: string) => run("บันทึกคำสั่งไม่ได้", () => autoApi.command(c, seen)),
  };
}
export type AutoTools = ReturnType<typeof useAuto>;
