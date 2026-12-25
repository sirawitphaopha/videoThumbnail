/* เส้นของแต่ละช่อง ยอด และเสียงฮัม (แยกจาก usePsdData.ts BUGS ข้อ 1194) */
import { useMemo, useState } from "react";
import { CommonProps } from "../loud/useLoud";
import type { GOverview, GPsd } from "../../../lib/api";
import { CMP, label, OVER, Theme } from "../common";
import { useToast } from "../../../components/Toasts";
import { useOnChange } from "../../../lib/useOnChange";

export type PsdProps = CommonProps & {
  codec: string;
  filePath: string;
  onReset: () => void;
  resetN: number;
  psd: GPsd | null;
  names: string[];
  psdCh: string;
  setPsdCh: (v: string) => void;
  psdLog: boolean;
  setPsdLog: (b: boolean) => void;
  psdSize: number;
  setPsdSize: (n: number) => void;
  th: Theme;
  ov: GOverview;
  t0: number;
  t1: number;
  zoomBox: React.ReactNode;
  onPick: (t: number) => void;
  f: number | null;
  setF: (f: number | null) => void;
  fileName: string;
  toast: ReturnType<typeof useToast>;
};

export type Series = { d: number[]; key: string; color: string; name: string; long: string };

/** เส้นของแต่ละช่อง ยอด และเสียงฮัม */
export function usePsdSeries(pg: PsdProps) {
  const { psd, psdCh, names, th } = pg;
  const nyq = (psd?.rate ?? 48000) / 2;
  const series = useMemo((): Series[] => {
    if (!psd) return [];
    // ซ้อนทุกช่อง สีตามตำแหน่งช่องในแทร็ก (ซ้ายฟ้า ขวาส้ม กลางเขียวน้ำทะเล ตรงกับแบบซ้อนเทียบ) · แทร็กสองช่องมีเส้นกลางกับเส้นข้างท้าย
    if (psdCh === "all")
      return psd.db.map((d, i) => {
        if (i < names.length) {
          const l = label(names, names[i]);
          return { d, key: names[i], color: OVER[i % OVER.length], name: l.code, long: `${l.code} ${l.th}` };
        }
        return i === names.length
          ? { d, key: "M", color: OVER[2], name: "M", long: "M กลาง ซ้าย+ขวา" }
          : { d, key: "S", color: OVER[3], name: "S", long: "S ข้าง ซ้าย−ขวา" };
      });
    return psd.db.map((d, i) => {
      const name =
        psd.db.length > 1
          ? i === 0
            ? "ซ้าย"
            : "ขวา"
          : psdCh === "mix"
            ? names.length === 1
              ? "เสียงเดียว"
              : "รวมทุกช่อง"
            : label(names, psdCh).th;
      return { d, key: String(i), color: psd.db.length > 1 ? (i === 0 ? CMP.FL : CMP.FR) : th.rms, name, long: name };
    });
  }, [psd, th, psdCh, names]);
  /** เส้นที่กดซ่อนจากป้ายใต้กราฟ · เปลี่ยนแบบแล้วแสดงครบทุกเส้น · ต้องเหลืออย่างน้อยหนึ่งเส้น */
  const [off, setOff] = useState<string[]>([]);
  useOnChange([psdCh], () => setOff([]));
  const shown = series.filter((s) => !off.includes(s.key));
  const fOf = (i: number) => (i * (psd?.rate ?? 48000)) / (psd?.size ?? 4096);
  // ยอดแคบ · ตำแหน่งจริงระหว่างช่องความถี่คิดจากพาราโบลาผ่าน 3 ช่อง (ช่องละ 11.7 Hz ที่ 4096 · 50 Hz ตกที่ช่อง 46.9 Hz ถ้าไม่คิดตรงนี้ เจอตอนเทส 7 พ.ย. 2569)
  // ตรวจเสียงหึ่ง ขอบบน DC จากค่ามากสุดของทุกเส้นในแบบที่เลือก เดิมดูแค่เส้นแรก (FL หรือซ้าย) หึ่งเฉพาะช่องกลางไม่เจอ (AUDIT ข้อ 103)
  const dTop = useMemo(
    () => (!psd ? [] : psd.db.length === 1 ? psd.db[0] : psd.db[0].map((_, i) => Math.max(...psd.db.map((d) => d[i])))),
    [psd],
  );
  const peaks = useMemo(() => {
    if (!psd) return [] as [number, number][];
    const d = dTop,
      out: [number, number][] = [];
    for (let i = 2; i < d.length - 3; i++) {
      // ยอดที่เบากว่า −100 dB เป็นแค่เสียงรบกวนใต้พื้นกราฟ ไม่นับ (กล่องชี้เคยบอกยอดใกล้สุด −124 dB เจอตอนเทส)
      if (!(d[i] > -100 && d[i] > d[i - 1] && d[i] >= d[i + 1] && d[i] - Math.min(d[Math.max(0, i - 3)], d[i + 3]) > 8))
        continue;
      const a = d[i - 1],
        b = d[i],
        c = d[i + 1],
        den = a - 2 * b + c,
        p = den ? (0.5 * (a - c)) / den : 0;
      out.push([fOf(i + Math.max(-0.5, Math.min(0.5, p))), b]);
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [psd]);
  /** เสียงฮัมจากไฟบ้าน 50 Hz ของไทยกับเลขคูณ · 60 Hz ของไฟล์จากต่างประเทศ
      ต้องเจอยอดแคบในตระกูลเดียวกันอย่างน้อย 2 ยอด (เช่น 50 กับ 100) · คลาดได้ 3% หรือ 0.3 ช่องความถี่
      (เดิมยอดเดียวก็เตือน คลาดได้ 0.75 ช่อง เพลงจริง 96 kHz ช่องละ 23 Hz โน้ตเบสใกล้ 60 Hz เลยโดนเตือนว่าเป็นเสียงฮัม เจอตอนตรวจภาพ 7 พ.ย. 2569) */
  const hum = useMemo(() => {
    for (const base of [50, 60]) {
      const fam = [1, 2, 3, 4, 5, 6, 7].map((k) => base * k);
      const hit = peaks.flatMap(([fr, d]) => {
        const h = fam.find((x) => Math.abs(fr - x) < Math.max(x * 0.03, fOf(0.3)));
        return d > -70 && fr < 400 && h ? [[fr, d, h] as const] : [];
      });
      if (new Set(hit.map((x) => x[2])).size >= 2) return hit;
    }
    return [] as (readonly [number, number, number])[];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peaks]);
  const topF = useMemo(() => {
    if (!psd) return 0;
    const d = dTop;
    for (let i = d.length - 1; i > 0; i--) if (d[i] > -90) return fOf(i);
    return 0; /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [psd]);
  return { nyq, series, off, setOff, shown, fOf, dTop, peaks, hum, topF };
}
export type Q1 = PsdProps & ReturnType<typeof usePsdSeries>;
