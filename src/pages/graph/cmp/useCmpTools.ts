/* จับลาก ความถี่เฉลี่ย บันทึกรูป และเปิดเล่น ของหน้าเทียบ (แยกจาก useCmpView.tsx BUGS ข้อ 1194) */
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { K0 } from "../cmpCtx";
import { useGrab } from "../lanes/vrange";
import { PSD_HZ_MAX, PSM } from "../psdShared";
import { checkApi, type GPsd, graphApi, GRAPH_IMG_DEFAULT, type GWindow } from "../../../lib/api";
import { CMP_VIEWS, memPut, tfmt } from "../common";
import { imgName, imgTarget, saveGraphImage, waitPaint } from "../saveImg";
import { screenK } from "../canvas";
import { composeAll, FILE_C } from "../compareParts";
import { LABELS } from "../cmpLabels";
import { fmtSize } from "../../../lib/format";

/** จับลากกราฟ กับ Ctrl หมุนล้อซูม */
export function useCmpGrab(pg: K0) {
  const { tab, hrPsd, span, dur, vrNow, t0, t1, panT, plotRef, setSpan } = pg;
  const isPsd = tab === "psd",
    isLanes = tab === "wave" || tab === "spec";
  const cmpGrab = useGrab({
    canX: isPsd ? hrPsd.z > 1 : span < dur - 0.01,
    canY: !!vrNow && vrNow.z > 1,
    span: isPsd ? 1 / hrPsd.z : span,
    center: isPsd ? hrPsd.b + 0.5 / hrPsd.z : (t0 + t1) / 2,
    z: vrNow?.z ?? 1,
    b: vrNow?.b ?? 0,
    left: isLanes ? 96 : tab === "spek" ? 62 : isPsd ? PSM.L : 44,
    right: isLanes ? 0 : tab === "spek" ? 86 : isPsd ? PSM.R : 4,
    top: tab === "spek" ? 46 : isPsd ? PSM.T : isLanes ? 0 : 12,
    bottom: tab === "spek" ? 28 : isPsd ? PSM.B : isLanes ? 0 : 12,
    onX: isPsd ? (c) => hrPsd.setB(hrPsd.clampB(c - 0.5 / hrPsd.z, hrPsd.z)) : panT,
    onY: (y) => {
      if (vrNow) vrNow.setB(vrNow.clampB(y, vrNow.z));
    },
  });
  // Ctrl หมุนล้อ ซูมเข้าออกตามแกนนอน
  useEffect(() => {
    const el = plotRef.current;
    if (!el) return;
    const fn = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      if (isPsd) hrPsd.setZ(Math.max(1, Math.min(PSD_HZ_MAX, hrPsd.z * (e.deltaY < 0 ? 1.5 : 1 / 1.5))));
      else setSpan(span * (e.deltaY < 0 ? 0.5 : 2));
    };
    el.addEventListener("wheel", fn, { passive: false });
    return () => el.removeEventListener("wheel", fn);
  });
  return { cmpGrab };
}
export type K1 = K0 & ReturnType<typeof useCmpGrab>;

/** ความถี่เฉลี่ยของทุกไฟล์ */
export function useCmpPsd(pg: K1) {
  const { psdSpan, dur, t0, t1, filesKey, psdCh, tab, ready, T, n, S, files, trOf, NM, setPsd, toast } = pg;
  const psdMem = useRef(new Map<string, GPsd>());
  // ความถี่เฉลี่ย ทีละไฟล์ (คำขอใหม่หยุดคำขอเก่าที่ฝั่ง Rust) · จำผลแยกไฟล์ เพิ่มไฟล์แล้วคิดเฉพาะไฟล์ใหม่
  const psdT =
    psdSpan === "all"
      ? [0, dur]
      : [Math.max(0, (t0 + t1) / 2 - psdSpan / 2), Math.min(dur, (t0 + t1) / 2 + psdSpan / 2)];
  const psdKey = `${filesKey}|${psdCh}|${psdT[0].toFixed(2)}|${psdT[1].toFixed(2)}`;
  useEffect(() => {
    if (tab !== "psd" || !ready) return;
    let live = true;
    const series = (names: string[]) => {
      if (psdCh !== "mix" && names.includes(psdCh)) return [[names.indexOf(psdCh)]];
      const base = names.map((_, i) => i).filter((i) => names[i] !== "LFE");
      return [base.length ? base : [0]];
    };
    (async () => {
      try {
        // ช่องความถี่กว้างเท่ากันทุกไฟล์ · เดิมใช้ 4096 ทุกไฟล์ ไฟล์ 96 kHz ช่องกว้าง 23.4 Hz ไฟล์ 48 kHz กว้าง 11.7 Hz
        // ค่าต่อช่องของเสียงรบกวนต่างกัน 3 dB ทั้งเส้น และยอดเสียงแหลมคมไม่เท่ากัน เส้นหลังแปลงต่ำกว่าต้นฉบับทั้งที่เสียงเดียวกัน (เจอตอนตรวจภาพ)
        const top = Math.max(...T.map((t) => t!.rate)),
          sz = (r: number) => Math.max(1024, 2 ** Math.round(Math.log2((4096 * r) / top)));
        const list: GPsd[] = [];
        for (let i = 0; i < n; i++) {
          const end = Math.min(psdT[1], S[i].ov!.duration),
            size = sz(T[i]!.rate),
            mem = `${files[i]}|${psdCh}|${psdT[0].toFixed(2)}|${end.toFixed(2)}|${size}`;
          let p = psdMem.current.get(mem) ?? null;
          if (!p) {
            p = await graphApi.psd(files[i], trOf(files[i]), psdT[0], end, series(NM[i]), size, null);
            if (!live || !p) return;
            memPut(psdMem.current, mem, p, 24);
          }
          list.push(p);
        }
        if (live) setPsd({ key: psdKey, list });
      } catch (e) {
        if (live) toast({ kind: "bad", title: "คิดความถี่เฉลี่ยไม่ได้", detail: String(e) });
      }
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, ready, psdKey]);
  return { psdT, psdKey };
}
export type K2 = K1 & ReturnType<typeof useCmpPsd>;

/** บันทึกรูป กับเปิดเล่น */
export function useCmpSave(pg: K2) {
  const { settings, nameOf, tab, files, n, plotRef, t1, S, t0, trOf, toast } = pg;

  // อ่านเสียงช่วงที่ดูของทุกไฟล์ที่ความละเอียดของรูปก่อนวาด (แบบเดียวกับหน้าหลัก)
  const [saving, setSaving] = useState(false);
  const [hiC, setHiC] = useState<Record<string, GWindow>>({});
  const saveImage = async () => {
    if (saving) return;
    const o = settings?.graphImg ?? GRAPH_IMG_DEFAULT;
    const base = (p: string) => nameOf(p).replace(/\.[^.]+$/, ""),
      vName = CMP_VIEWS.find(([k]) => k === tab)?.[1] ?? "กราฟเสียง";
    const where = await imgTarget(
      files[0],
      imgName(
        files[0] ?? "",
        files.slice(0, 2).map(base),
        vName,
        o,
        ([a, b]) => a + " เทียบ " + b + (n > 2 ? " และอีก " + (n - 2) + " ไฟล์" : ""),
      ),
      o,
    );
    if (!where) return;
    setSaving(true);
    try {
      await waitPaint();
      if (tab !== "loud" && tab !== "psd") {
        const got: Record<string, GWindow> = {},
          cols = Math.min(8192, o.width || Math.round((plotRef.current?.clientWidth ?? 1000) * screenK()));
        for (let i = 0; i < n; i++) {
          const end = Math.min(t1, S[i].ov?.duration ?? t1);
          if (end <= t0) continue;
          // รูปคลื่นไม่ใช้ภาพความถี่ แบบเดียวกับหน้าหลัก (BUGS ข้อ 1507)
          const w = await graphApi.window(files[i], trOf(files[i]), t0, end, cols, 512, false, true, tab === "wave");
          if (!w) throw new Error("การอ่านถูกยกเลิก");
          got[files[i]] = w;
        }
        flushSync(() => setHiC(got));
      }
      const cv = composeAll(plotRef.current, o.width);
      if (!cv) throw new Error("ยังไม่มีกราฟให้บันทึก");
      await waitPaint();
      // หัวรูปส่งแยก ฝั่ง Rust ต่อไว้บนสุด พื้นโปร่งใสคิดฝั่ง Rust (BUGS ข้อ 174.12)
      const head = o.title
        ? {
            title: vName + " เทียบ " + n + " ไฟล์",
            sub: files.map((p, i) => LABELS[i] + " " + nameOf(p)).join("   "),
            legend: files.map((_, i) => [LABELS[i], FILE_C[i]] as [string, string]),
          }
        : null;
      const saved = await saveGraphImage(where, cv, head, o);
      toast({
        kind: "ok",
        title:
          "บันทึกรูปแล้ว " +
          saved.width.toLocaleString("en-US") +
          " × " +
          saved.height.toLocaleString("en-US") +
          " ขนาด " +
          fmtSize(saved.size),
        detail: saved.path,
      });
    } catch (e) {
      toast({ kind: "bad", title: "บันทึกรูปไม่ได้", detail: e instanceof Error ? e.message : String(e) });
    } finally {
      setHiC({});
      setSaving(false);
    }
  };
  // เปิดเล่นจากต้นช่วงที่ดู ทั้งไฟล์คือ 0:00 ซูมอยู่คือขอบซ้ายของกราฟ (พี่กันสั่ง 9 พ.ย. 2569 "แก้ไป ใครบ้าจะกดฟังกลางเพลง")
  const playFrom = t0;
  const play = async (p: string) => {
    try {
      const r = await checkApi.playAt(p, playFrom);
      toast({
        kind: r.seeked ? "ok" : "warn",
        title: r.seeked ? `เปิดด้วย ${r.player} ที่ ${tfmt(playFrom)}` : "เปิดแล้ว แต่เปิดตรงนาทีไม่ได้",
        detail: r.seeked ? undefined : `เลื่อนไปที่ ${tfmt(playFrom)} เอง`,
      });
    } catch (e) {
      toast({ kind: "bad", title: "เปิดเล่นไม่ได้", detail: String(e) });
    }
  };
  return { saving, hiC, saveImage, playFrom, play };
}
export type K3 = K2 & ReturnType<typeof useCmpSave>;
