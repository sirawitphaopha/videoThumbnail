/* ซูม เลื่อน และสลับแท็บของหน้าเทียบ (แยกจาก useCmpData.ts BUGS ข้อ 1194) */
import { useRef, useState } from "react";
import type { D1 } from "./useCmpRead";
import { EMPTY } from "../compareParts";
import { useVRange } from "../lanes/vrange";
import { HZ_MIN } from "../zoom";
import { useSettings } from "../../../lib/settings";
import { View } from "../common";

/** ช่องกับความยาวของทุกไฟล์ ซูม เลื่อน และสลับแท็บ */
export function useCmpZoom(pg: D1) {
  const { files, sides, trOf, hidden, zoom, center, tab, setCenter, setZoom, setTab } = pg;

  const S = files.map((p) => sides[p] ?? EMPTY);
  const T = S.map((s, i) => s.info?.tracks[trOf(files[i])] ?? s.info?.tracks[0]);
  const NM = T.map((t) => t?.names ?? []);
  const union = [...new Set(NM.flat())];
  const vis = union.filter((c) => !hidden.includes(c));
  const lens = S.map((s) => s.ov?.duration ?? s.info?.duration ?? 0);
  const dur = Math.max(0, ...lens);
  const span = zoom === "all" ? dur : Math.min(dur, zoom);
  const t0 = Math.max(0, Math.min(dur - span, center - span / 2)),
    t1 = t0 + span;
  // ระบบซูมครบทุกกราฟแบบหน้ากราฟหลัก (พี่กันสั่ง 9 พ.ย. 2569 "กราฟเทียบทุกตัว ต้องมีระบบซูม")
  const [resetN, setResetN] = useState(0);
  const [vz, setVz] = useState(1);
  const vrSpec = useVRange(resetN),
    vrLoud = useVRange(resetN),
    vrCmp = useVRange(resetN),
    vrSpek = useVRange(resetN),
    vrPsd = useVRange(resetN),
    hrPsd = useVRange(resetN);
  const vrNow =
    tab === "spec"
      ? vrSpec
      : tab === "loud"
        ? vrLoud
        : tab === "cmp"
          ? vrCmp
          : tab === "spek"
            ? vrSpek
            : tab === "psd"
              ? vrPsd
              : null;
  const panT = (c: number) => setCenter(Math.max(span / 2, Math.min(dur - span / 2, c)));
  const setSpan = (ns: number) => {
    if (!dur) return;
    if (ns >= dur * 0.999) {
      setZoom("all");
      setCenter(dur / 2);
      return;
    }
    const k = Math.max(HZ_MIN, ns),
      mid = zoom === "all" ? dur / 2 : (t0 + t1) / 2;
    setZoom(k);
    setCenter(Math.max(k / 2, Math.min(dur - k / 2, mid)));
  };
  const zoomReset = () => {
    setZoom("all");
    setCenter(dur / 2);
    setVz(1);
    setResetN((v) => v + 1);
  };
  // ซูมแยกแต่ละกราฟเหมือนหน้าหลัก · ติ๊กซูมเหมือนกันทุกกราฟในตัวเลือกกราฟแล้วใช้ช่วงเดียวกัน
  const { settings } = useSettings();
  const zoomOf = useRef<Partial<Record<View, { zoom: number | "all"; center: number }>>>({});
  const switchTab = (k: View) => {
    if (k === tab) return;
    if (!(settings?.graphZoomAll ?? false)) {
      zoomOf.current[tab] = { zoom, center };
      const was = zoomOf.current[k];
      setZoom(was?.zoom ?? "all");
      setCenter(was?.center ?? dur / 2);
    }
    setTab(k);
  };
  return {
    S,
    T,
    NM,
    union,
    vis,
    lens,
    dur,
    span,
    t0,
    t1,
    resetN,
    setResetN,
    vz,
    setVz,
    vrSpec,
    vrLoud,
    vrCmp,
    vrSpek,
    vrPsd,
    hrPsd,
    vrNow,
    panT,
    setSpan,
    zoomReset,
    settings,
    zoomOf,
    switchTab,
  };
}
export type D2 = D1 & ReturnType<typeof useCmpZoom>;
