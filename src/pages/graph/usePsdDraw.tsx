/* วาดกราฟความถี่เฉลี่ยลงแคนวาส ตัวชี้ ค่าใต้กราฟ แถบซูมแกนความถี่
   แยกจาก PsdView.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 7) เนื้อโค้ดยกมาทั้งก้อน */
import type { P0 } from "./psdCtx";
import { usePsdCanvas } from "./psd/usePsdCanvas";
import { PSD_HZ_MAX } from "./psdShared";
import { PSD_HZ_UNIT } from "./zoom";
import { graphApi, pickSave } from "../../lib/api";
import { beside } from "./saveImg";
import { psdZoomBtns } from "./psd/psdZoomBtns";
import { label } from "./common";

export function usePsdDraw(c: P0) {
  const { X, allPeaks, fOf, fileName, filePath, hr, names, nyq, psd, psdLog, series, toast, valRange } = c;
  const d1 = { ...c, ...usePsdCanvas(c) };
  const { ref, box, setBox, cur } = d1;
  const hrSpan = PSD_HZ_MAX * PSD_HZ_UNIT;
  const setHz = (k: number) => hr.setZ(Math.max(1, Math.min(PSD_HZ_MAX, k)));
  const W = box?.clientWidth ?? 0,
    H = box?.clientHeight ?? 0,
    cx = W ? X(cur, W) : 0;
  // ยอดใกล้ตำแหน่งชี้ที่สุด วัดระยะแบบล็อก (บนแกนล็อกตรงกับที่ตาเห็นกว่าวัดเป็น Hz แบบ Audacity)
  const nearest = (fr: number) =>
    allPeaks.slice().sort((a, b) => Math.abs(Math.log(a[0] / fr)) - Math.abs(Math.log(b[0] / fr)))[0];
  const valAt = (d: number[], fr: number) => valRange(d, fr * 0.999, fr * 1.001);
  const hzTxt = (fr: number) => `${Math.round(fr).toLocaleString("en-US")} Hz`;
  const pk = psd ? nearest(cur) : undefined;
  const exportCsv = async () => {
    if (!psd) return;
    const where = await pickSave(
      beside(filePath, fileName.replace(/\.[^.]+$/, "") + " ความถี่เฉลี่ย.csv"),
      "csv",
      "ตาราง CSV",
    );
    if (!where) return;
    const head = "Hz," + series.map((s) => s.name + " dB").join(",");
    const rows = psd.db[0].map((_, i) => [fOf(i).toFixed(2), ...psd.db.map((d) => d[i].toFixed(1))].join(","));
    try {
      const saved = await graphApi.save(where, null, [head, ...rows].join("\r\n"), true);
      toast({ kind: "ok", title: "ส่งออกตารางแล้ว", detail: saved });
    } catch (e) {
      toast({ kind: "bad", title: "ส่งออกไม่ได้", detail: String(e) });
    }
  };
  // ช่วงความถี่ที่ซูมอยู่ บอกข้างแถบซูม (BUGS ข้อ 16 ซูมแล้วงงว่าซูมอะไร แกนนอนหน้านี้คือความถี่ ไม่ใช่เวลา)
  const fL = psdLog ? 20 * Math.pow(nyq / 20, hr.b) : hr.b * nyq,
    fR = psdLog ? 20 * Math.pow(nyq / 20, hr.b + 1 / hr.z) : (hr.b + 1 / hr.z) * nyq;
  const khz = (x: number) => (x >= 1000 ? `${+(x / 1000).toFixed(x >= 10000 ? 0 : 1)}k` : `${Math.round(x)}`);
  const d3 = { ...d1, ...psdZoomBtns({ ...d1, hrSpan, setHz, fL, fR, khz }) };
  const { hzoomBox, resetBtn } = d3;
  const opts: [string, string][] =
    names.length === 1
      ? [["mix", label(names, names[0]).code]]
      : [
          ["mix", "รวมทุกช่อง"],
          ...(names.includes("FR")
            ? ([
                ["FL", label(names, "FL").code],
                ["FR", label(names, "FR").code],
                ["lr", "เทียบซ้ายขวา"],
              ] as [string, string][])
            : []),
          ["all", "ซ้อนทุกช่อง"],
        ];
  return {
    ref,
    box,
    setBox,
    cur,
    hrSpan,
    setHz,
    W,
    H,
    cx,
    nearest,
    valAt,
    hzTxt,
    pk,
    exportCsv,
    fL,
    fR,
    khz,
    hzoomBox,
    resetBtn,
    opts,
  };
}
