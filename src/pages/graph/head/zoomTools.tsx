/* ปุ่มกลุ่ม แถบซูม แถบเลื่อน และปุ่มสีของกราฟเสียง (แยกจาก graphHead.tsx BUGS ข้อ 1194) */
import { Check as LuCheck, ZoomIn as LuZoomIn, ZoomOut as LuZoomOut } from "lucide-react";
import type { H1 } from "./fileHead";
import { IcRefresh, Swap } from "../../../components/icons";
import { HZ_MIN, HZoom } from "../zoom";
import { TimeScroll } from "../lanes/TimeScroll";
import { Prefs, spanDigits, spekRamp, tfmtD } from "../common";
import Dropdown from "../../../components/Dropdown";
import { spekEdge } from "../spek/spekEdge";
import { Swatch } from "../graphPrefs";

/** ปุ่มกลุ่ม แถบซูม และแถบเลื่อนใต้กราฟ */
export function zoomTools(pg: H1) {
  const {
    setZoom,
    setWin,
    zoomBy,
    zoom,
    dur,
    span,
    setSpan,
    grabBusy,
    setVz,
    setSzRaw,
    setSb,
    setResetN,
    t0,
    t1,
    panTo,
  } = pg;
  const seg = <T extends string | number>(opts: [T, React.ReactNode][], cur: T, set: (v: T) => void, attr: string) => (
    <div className="seg sm">
      {opts.map(([k, l]) => (
        <button
          key={String(k)}
          type="button"
          className={cur === k ? "on" : ""}
          onClick={() => set(k)}
          {...{ [attr]: String(k) }}
        >
          {l}
        </button>
      ))}
    </div>
  );
  // เส้นเลื่อนกับปุ่มนาทีเป็นซูมตัวเดียวกัน คำว่าซูมอยู่หน้าสุดคลุมทั้งสองอย่าง เส้นแบ่งกั้นแค่ปุ่มรีเซ็ต
  // (พี่กันสั่ง 13 พ.ย. 2569 "ขอเส้นแบ่งเหมือนด้านล่าด้วย" แล้วทัก "แบ่งถูกละเหรอ ทำไปเเยำคำว่าซูมออก" · "อันไหนคอือซูมกันเเน่นะ เส้นซูม หรือนาทีที่เห็น" หลังแคลร์วางเส้นแบ่งกั้นระหว่างเส้นเลื่อนกับคำว่าซูม)
  const pickZoom = (v: string) => {
    setZoom(v === "all" ? "all" : Number(v));
    setWin(null);
  };
  const zoomBox = (opts: [number | "all", string][], lbl: string) => (
    <span
      className={"zoombox" + (lbl === "ซูม" ? "" : " zfix")}
      style={{ display: "flex", alignItems: "center", gap: 8 }}
    >
      <span className="lbl">{lbl}</span>
      {lbl === "ซูม" && (
        <span className="zbtns">
          <button
            type="button"
            className="zb"
            onClick={() => zoomBy(2)}
            disabled={zoom === "all"}
            aria-label="ซูมออก"
            title="ซูมออก (Ctrl หมุนล้อเมาส์ลง)"
            data-zoomout
          >
            <Swap
              L={LuZoomOut}
              c={
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  aria-hidden="true"
                >
                  <circle cx="10.5" cy="10.5" r="6.5" />
                  <path d="M20 20l-4.8-4.8M7.5 10.5h6" />
                </svg>
              }
            />
          </button>
          <HZoom dur={dur} span={span} onSpan={setSpan} onBusy={grabBusy} />
          <button
            type="button"
            className="zb"
            onClick={() => zoomBy(0.5)}
            disabled={span <= HZ_MIN * 1.01}
            aria-label="ซูมเข้า"
            title="ซูมเข้า (Ctrl หมุนล้อเมาส์ขึ้น)"
            data-zoomin
          >
            <Swap
              L={LuZoomIn}
              c={
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  aria-hidden="true"
                >
                  <circle cx="10.5" cy="10.5" r="6.5" />
                  <path d="M20 20l-4.8-4.8M7.5 10.5h6M10.5 7.5v6" />
                </svg>
              }
            />
          </button>
        </span>
      )}
      {/* หัวกราฟแคบ ปุ่มช่วงซูมเป็นดรอปดาวน์ สลับด้วย @container ใน app.css (พี่กันสั่ง 13 พ.ย. 2569 "ตัวนี้เปลี่ยนเป็นดรอปดาวด้วย ถ้าจอเล็ก")
          ลากเส้นเลื่อนไปค่าที่ไม่ตรงปุ่มไหน ดรอปดาวน์ขึ้นความยาวช่วงที่ดูแบบเดียวกับเวลาบนหัวกราฟ */}
      <span className="zseg">
        {seg(
          opts.map(([k, l]) => [String(k), l] as [string, string]),
          String(zoom),
          pickZoom,
          "data-zoom",
        )}
      </span>
      <span className="zdd" title={`ช่วงที่ดูยาว ${tfmtD(span, spanDigits(span))}`} data-zoomdd>
        <Dropdown
          label={lbl === "ซูม" ? "ช่วงซูม" : lbl}
          value={String(zoom)}
          onChange={pickZoom}
          keepLeftOf={spekEdge}
          options={opts.map(([k, l]) => ({ value: String(k), label: l }))}
          display={(o) => o?.label ?? tfmtD(span, spanDigits(span))}
        />
      </span>
      {lbl === "ซูม" && (
        <>
          <span className="fsep" aria-hidden="true" />
          <button
            type="button"
            className="zb"
            aria-label="รีเซ็ตซูม"
            title="รีเซ็ต กลับทั้งไฟล์ ซูมแนวตั้ง 1 เท่า"
            data-zoom-reset
            onClick={() => {
              setZoom("all");
              setWin(null);
              setVz(1);
              setSzRaw(1);
              setSb(0);
              setResetN((n) => n + 1);
            }}
          >
            <IcRefresh size={15} />
          </button>
        </>
      )}
    </span>
  );
  /** แถบเลื่อนซ้ายขวาใต้กราฟ แบบ Audacity · ก้อนกว้างตามช่วงที่ซูม ลากเพื่อเลื่อน กดที่แถบเพื่อกระโดด */
  const scroller = (left: number, right: number) => (
    <TimeScroll dur={dur} t0={t0} t1={t1} left={left} right={right} onPan={panTo} onBusy={grabBusy} />
  );
  return { seg, pickZoom, zoomBox, scroller };
}
export type H2 = H1 & ReturnType<typeof zoomTools>;

/** ปุ่มสีของกราฟความถี่ */
export function styleBits(pg: H2) {
  const { th, prefs, seg, setPref } = pg;
  // ปุ่มสีหน้าวิเคราะห์อยู่มุมขวาบนของกราฟ พี่กันเลือกแบบแถบสีพร้อมชื่อจากมอคอัป pick-ui.html (9 พ.ย. 2569) · ปุ่มหน้ารูปคลื่นกับหน้าความถี่อยู่แถวปุ่มมุมมองตามเดิม พี่กันไม่ได้สั่งย้าย ("รายละเอียด แท่ง audisity ไม่ได้ให้ย้าย")
  const spekSw = (n: Prefs["scmap"]) => <Swatch ramp={spekRamp(n, th.ramp, prefs.spekLight)} />;
  const styleTools = (
    <div className={"plottools onspek" + (prefs.spekLight ? " light" : "")} data-plottools>
      {seg<Prefs["scmap"]>(
        [
          ["heat", <>{spekSw("heat")}สีความร้อน</>],
          ["rainbow", <>{spekSw("rainbow")}สีรุ้ง</>],
          ["mono", <>{spekSw("mono")}ขาวดำ</>],
          ["theme", <>{spekSw("theme")}สีตามชุด</>],
        ],
        prefs.scmap,
        (v) => setPref("scmap", v),
        "data-scmap",
      )}
      <button
        type="button"
        className={"sptick" + (prefs.spekLight ? " on" : "")}
        role="checkbox"
        aria-checked={prefs.spekLight}
        onClick={() => setPref("spekLight", !prefs.spekLight)}
        data-speklight
      >
        <i aria-hidden="true">
          {prefs.spekLight && (
            <Swap
              L={LuCheck}
              c={
                <svg
                  width="11"
                  height="11"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M5 12.5l4.5 4.5L19 7" />
                </svg>
              }
            />
          )}
        </i>
        พื้นสว่าง
      </button>
    </div>
  );
  return { spekSw, styleTools };
}
export type H3 = H2 & ReturnType<typeof styleBits>;
