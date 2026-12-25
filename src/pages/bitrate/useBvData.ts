/* เปิดไฟล์ อ่านข้อมูลบิตเรต หยุด ปิดไฟล์ และช่องทางทดสอบ
   แยกจาก BitrateClassic.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 7) เนื้อโค้ดยกมาทั้งก้อน */
import { useEffect } from "react";
import type { V0 } from "./bvCtx";
import { useBvOpen } from "./useBvOpen";
import { Mode, store } from "./classicParts";
import { bitrateApi, inApp, pickFile } from "../../lib/api";
import { usePageActiveRef } from "../../lib/pageActive";
import { useLatestRef } from "../../lib/useLatestRef";

export function useBvData(c: V0) {
  const {
    askRef,
    audio,
    initialPath,
    initialTrack,
    modeSel,
    onConsumed,
    path,
    rawRef,
    runRef,
    running,
    setAuto,
    setChoose,
    setCur,
    setErr,
    setGrad,
    setGradHead,
    setInfo,
    setMenu,
    setModeState,
    setPath,
    setRunning,
    setSel,
    setStream,
    setZoom,
    show,
  } = c;
  const { open } = useBvOpen(c);

  const setMode = (m: Mode) => {
    if (audio && m !== "sec") return;
    setModeState(m);
    store.set("bv-mode", m);
    setMenu(false);
    if (path) void open(path, m);
  };
  const load = async () => {
    if (running) {
      await bitrateApi.stop().catch(() => {});
      runRef.current = -1;
      setRunning(false);
      return;
    }
    const p = await pickFile("media");
    if (p) void open(p, modeSel);
  };
  const close = () => {
    void bitrateApi.stop().catch(() => {});
    askRef.current++;
    runRef.current = -1;
    rawRef.current = undefined;
    show();
    setPath(null);
    setInfo(null);
    setChoose(null);
    setStream("");
    setRunning(false);
    setErr("");
    setCur(null);
    setZoom([]);
    setSel(null);
  };

  // มาจากปุ่มบิตเรตวิดีโอในแผงขวาของชั้นวาง เปิดไฟล์นั้นเลย
  useEffect(() => {
    if (initialPath) {
      void open(initialPath, modeSel, false, initialTrack ?? undefined);
      onConsumed?.();
    }
  }, [initialPath]); // eslint-disable-line react-hooks/exhaustive-deps

  // ตัวตรวจเปิดไฟล์และสลับวิธีผ่านพอร์ตดีบัก แทนการลากจาก Explorer และคีย์ลัด
  useEffect(() => {
    const w = window as unknown as {
      __bitrateOpen?: (p: string, t?: string) => void;
      __bitrateMode?: (m: Mode) => void;
    };
    w.__bitrateOpen = (p, t) => void open(p, modeSel, false, t);
    w.__bitrateMode = (m) => setMode(m);
  });

  // ลากไฟล์มาวาง
  const openRef = useLatestRef(open);
  const modeRef = useLatestRef(modeSel);
  const pageOn = usePageActiveRef();
  useEffect(() => {
    if (!inApp) return;
    let off: (() => void) | undefined,
      live = true;
    import("@tauri-apps/api/webview")
      .then(({ getCurrentWebview }) =>
        getCurrentWebview().onDragDropEvent((e) => {
          if (!pageOn.current) return; // หน้านี้ซ่อนอยู่ (ไปเมนูอื่นแล้ว) ไม่รับไฟล์ที่ลากมา (BUGS ข้อ 9)
          if (e.payload.type === "drop" && e.payload.paths[0] && document.querySelector("[data-bitrate]"))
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

  // คีย์ลัดแบบตัวจริง
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!pageOn.current) return; // หน้านี้ซ่อนอยู่ (ไปเมนูอื่นแล้ว) ไม่รับปุ่มลัด (BUGS ข้อ 9)
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (e.key === "F5") {
        e.preventDefault();
        if (path) void open(path, modeSel, true);
        return;
      }
      if (!e.ctrlKey || e.altKey || e.shiftKey) return;
      const k = e.key.toLowerCase();
      const m = ({ s: "sec", g: "gop", x: "gopx", f: "frm" } as Record<string, Mode>)[k];
      if (m) {
        e.preventDefault();
        setMode(m);
        return;
      }
      if (k === "a") {
        e.preventDefault();
        setAuto((v) => !v);
      }
      // มีข้อความที่ลากเลือกไว้ ปล่อย Ctrl+C ให้คัดลอกตามปกติของ Windows (AUDIT ข้อ 123)
      else if (k === "c") {
        if (window.getSelection()?.toString()) return;
        e.preventDefault();
        setGrad((v) => !v);
      } else if (k === "d") {
        e.preventDefault();
        setGradHead((v) => !v);
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  });

  // ---------- คิดตัวอย่าง ----------
  return { open, setMode, load, close };
}
