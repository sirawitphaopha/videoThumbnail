/* ข้อความ ค่าที่ชี้ และปุ่มเลือกช่อง ที่กราฟเสียงใช้ร่วมกัน (แยกจาก graphPlot.tsx BUGS ข้อ 1194) */
import { flushSync } from "react-dom";
import type { B3 } from "../graphCtx";
import { pkTxt } from "../common";
import Dropdown from "../../../components/Dropdown";
import InfoTip from "../../../components/InfoTip";
import { LOUD_TIP } from "../psdShared";

/** ข้อความและค่าที่ชี้ ของช่องเสียง */
export function plotTools(pg: B3) {
  const { names, setHover, t0, t1 } = pg;
  const ov = pg.ov!;
  const src = pg.src!;
  const path = pg.path!;
  const peakTxt = (c: string) => {
    const i = names.indexOf(c);
    return ov.peaks[i] == null
      ? ""
      : ov.peaks[i] <= -119
        ? "เงียบทั้งไฟล์"
        : ov.peaks[i] < -96
          ? "แทบเงียบทั้งไฟล์ " + pkTxt(ov.peaks[i])
          : "ดังสุด " + pkTxt(ov.peaks[i]);
  };
  const onMove = (left: number, right: number) => (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect(),
      W = r.width - left - right,
      x = e.clientX - r.left - left;
    if (x >= 0 && x <= W) setHover(t0 + (x / W) * (t1 - t0));
  };
  /** ความดังเฉลี่ย (RMS) ของจุดนั้น กล่องค่าตอนชี้เขียนว่าดังเฉลี่ย ป้ายช่องข้างซ้ายเป็นดังสุด (AUDIT ข้อ 100) */
  const valueAt = (ch: number, time: number) => {
    const s = src,
      e = s.env[ch],
      c = Math.max(0, Math.min(s.cols - 1, Math.floor(((time - s.t0) / (s.t1 - s.t0 || 1)) * s.cols)));
    return e[c * 3 + 2];
  };
  return { ov, src, path, peakTxt, onMove, valueAt };
}
export type P1 = B3 & ReturnType<typeof plotTools>;

/** ปุ่มเลือกช่องของหน้าความดัง */
export function loudTools(pg: P1) {
  const { names, loudMode, setLoudMode } = pg;

  const hasLR = names.includes("FL") && names.includes("FR");
  const lrWhy = "ไฟล์นี้ไม่มีช่องซ้ายกับขวาแยกกัน";
  // ช่องที่เลือกไว้ไม่มีในไฟล์นี้ (เช่นเปิดไฟล์ช่องเดียวหลังดู L ไว้) ใช้รวมทุกช่อง ไม่ส่งช่องที่ไม่มีให้กราฟ (AUDIT ข้อ 20 · เดิมกราฟแบนและชี้เมาส์แล้วหน้าพัง)
  const loudLive = loudMode === "mix" || (loudMode === "lr" ? hasLR : names.includes(loudMode)) ? loudMode : "mix";
  const loudOpts: [typeof loudMode, string][] = [
    ["mix", "รวมทุกช่อง"],
    ["FL", "L ซ้าย"],
    ["FR", "R ขวา"],
    ["lr", "เทียบซ้ายขวา"],
  ];
  // สลับช่องแบบค่อย ๆ เปลี่ยนด้วย View Transitions ของเบราว์เซอร์ ภาพเก่าจางออก ภาพใหม่ค่อย ๆ ขึ้น หัวกราฟกับแถบล่างเลื่อนไปที่ใหม่ (ชื่อใน app.css)
  // ตั้งในเครื่องให้ลดการเคลื่อนไหว หรือเบราว์เซอร์ไม่รองรับ สลับทันทีแบบเดิม
  // (พี่กันสั่ง 13 พ.ย. 2569 "หน้า ความดัน ตอนเราเปลี่ยนจากดูรวมทุกช่อง ไปดู L R ภาพมันแบบตัดไปอีกอันเลย เราขอ animation transition ลื่นๆที")
  const switchLoud = (k: typeof loudMode) => {
    if (k === loudMode) return;
    const d = document as Document & { startViewTransition?: (cb: () => void) => unknown };
    if (!d.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setLoudMode(k);
      return;
    }
    d.startViewTransition(() => flushSync(() => setLoudMode(k)));
  };
  // หัวกราฟแคบ ปุ่มเลือกช่องสี่ปุ่มเป็นดรอปดาวน์แบบเดียวกับปุ่มแบบกราฟของหน้ารูปคลื่น สลับด้วย @container ใน app.css
  // (ใส่เส้นแบ่งในแถบซูมแล้วหัวกราฟหน้าความดังต้องการราว 906 จุด แต่ที่หน้าต่าง 1280 มี 800 จุด ปุ่มเลือกช่องไปซ้อนใต้แถบซูม เจอตอนตรวจภาพ 13 พ.ย. 2569)
  const loudBox =
    names.length > 1 ? (
      <span className="loudbox" style={{ display: "inline-flex", alignItems: "center", gap: 6, flex: "none" }}>
        <div className="seg sm loud-seg" data-loudmode>
          {loudOpts.map(([k, l]) => {
            const off = k !== "mix" && !hasLR;
            return (
              <button
                key={k}
                type="button"
                className={loudMode === k ? "on" : ""}
                disabled={off}
                title={
                  off
                    ? lrWhy
                    : k === "mix"
                      ? "ความดังรวมทุกช่อง หน่วย LUFS"
                      : k === "lr"
                        ? "ซ้อนเทียบความดังเฉลี่ยซ้ายกับขวา หน่วย dB"
                        : "ความดังเฉลี่ยของช่องนี้ หน่วย dB"
                }
                onClick={() => switchLoud(k)}
                data-k={k}
              >
                {l}
              </button>
            );
          })}
        </div>
        <span className="loud-dd" title={hasLR ? undefined : lrWhy} data-loudmodedd>
          <Dropdown
            label="ช่องที่ดู"
            value={loudMode}
            onChange={switchLoud}
            options={loudOpts.filter(([k]) => k === "mix" || hasLR).map(([value, label]) => ({ value, label }))}
          />
        </span>
        <InfoTip title="หน่วยของความดัง" tip={LOUD_TIP} />
      </span>
    ) : null;
  return { loudLive, loudBox };
}
export type PlotPg = P1 & ReturnType<typeof loudTools>;
