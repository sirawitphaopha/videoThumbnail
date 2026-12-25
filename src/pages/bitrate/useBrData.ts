/* อ่านข้อมูลบิตเรต เปิดไฟล์ หยุด กลับหน้าแรก ไฟล์ล่าสุด และสีตามโทน
   แยกจาก BitratePage.tsx (คอมโพเนนต์ BitrateModern) ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 3) เนื้อโค้ดยกมาทั้งก้อน */
import { useEffect } from "react";
import type { C0 } from "./brCtx";
import { useBrFrame, useBrOpen } from "./useBrOpen";
import { Mode, recentList, store } from "./common";
import { bitrateApi, inApp, pickFile } from "../../lib/api";
import { usePageActiveRef } from "../../lib/pageActive";
import { useLatestRef } from "../../lib/useLatestRef";

export function useBrData(c: C0) {
  const {
    askRef,
    initialPath,
    initialTrack,
    modeSel,
    onConsumed,
    path,
    pin,
    rawRef,
    runRef,
    setAsking,
    setChoose,
    setErr,
    setInfo,
    setModeState,
    setPath,
    setPin,
    setRecent,
    setRunning,
    setTrack,
    setZoom,
    show,
  } = c;
  useBrFrame(c);
  const { open } = useBrOpen(c);
  const setMode = (m: Mode) => {
    setModeState(m);
    store.set("brn-mode", m);
    if (path) void open(path, m);
  };
  const pick = async () => {
    const p = await pickFile("media");
    if (p) void open(p, modeSel);
  };
  const stop = () => {
    void bitrateApi.stop().catch(() => {});
    runRef.current = -1;
    setRunning(false);
  };
  const home = () => {
    stop();
    askRef.current++;
    rawRef.current = undefined;
    show();
    setRecent(recentList());
    setAsking(null);
    setPath(null);
    setInfo(null);
    setChoose(null);
    setTrack("");
    setZoom([]);
    setPin(null);
    setErr("");
  };
  const forget = (p: string) => {
    const l = recentList().filter((x) => x !== p);
    store.set("bv-recent", JSON.stringify(l));
    setRecent(l);
  };

  // คีย์ลัดแบบเดียวกับ Bitrate Viewer · F5 อ่านใหม่ · Esc เอาจุดที่ปักออก
  const pageOn = usePageActiveRef();
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!pageOn.current) return; // หน้านี้ซ่อนอยู่ (ไปเมนูอื่นแล้ว) ไม่รับปุ่มลัด (BUGS ข้อ 9)
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA")) return;
      if (e.key === "F5" && path) {
        e.preventDefault();
        void open(path, modeSel, true);
        return;
      }
      if (e.key === "Escape" && pin != null) {
        setPin(null);
        return;
      }
      if (!e.ctrlKey || e.altKey || e.shiftKey) return;
      const m = ({ s: "sec", g: "gop", x: "gopx", f: "frm" } as Record<string, Mode>)[e.key.toLowerCase()];
      if (m) {
        e.preventDefault();
        setMode(m);
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  });
  // ตัวตรวจเปิดไฟล์ได้ · ส่งแทร็กมาด้วยจะไม่ขึ้นหน้าเลือกแทร็ก
  useEffect(() => {
    (window as unknown as { __brnOpen?: (p: string, t?: string) => void }).__brnOpen = (p, t) =>
      void open(p, modeSel, false, t);
  });
  // ลากไฟล์จาก Explorer มาวาง
  const openRef = useLatestRef(open);
  const modeRef = useLatestRef(modeSel);
  useEffect(() => {
    if (!inApp) return;
    let off: (() => void) | undefined,
      live = true;
    import("@tauri-apps/api/webview")
      .then(({ getCurrentWebview }) =>
        getCurrentWebview().onDragDropEvent((e) => {
          if (!pageOn.current) return; // หน้านี้ซ่อนอยู่ (ไปเมนูอื่นแล้ว) ไม่รับไฟล์ที่ลากมา (BUGS ข้อ 9)
          if (e.payload.type === "drop" && e.payload.paths[0] && document.querySelector("[data-brn]"))
            void openRef.current(e.payload.paths[0], modeRef.current);
        }),
      )
      .then((u) => {
        if (live) off = u;
        else u();
      });
    return () => {
      live = false;
      off?.();
    };
  }, [pageOn, openRef, modeRef]);
  // มาจากปุ่มบิตเรตวิดีโอในแผงขวาของชั้นวาง (พี่กันสั่ง 10 พ.ย. 2569)
  useEffect(() => {
    if (initialPath) {
      void open(initialPath, modeSel, false, initialTrack ?? undefined);
      onConsumed?.();
    }
  }, [initialPath]); // eslint-disable-line react-hooks/exhaustive-deps
  return { open, setMode, pick, stop, home, forget };
}
