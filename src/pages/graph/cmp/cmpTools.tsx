/* ของที่ทุกแท็บของหน้าเทียบใช้ร่วมกัน แถบซูม แถบล่าง ข้อสรุป (แยกจาก cmpBody.tsx BUGS ข้อ 1194) */
import { ZoomIn as LuZoomIn, ZoomOut as LuZoomOut } from "lucide-react";
import type { CmpCtx } from "../cmpCtx";
import { IbPlay, IcRefresh, Swap } from "../../../components/icons";
import { HZ_MIN, HZoom } from "../zoom";
import { spanDigits, tfmt, tfmtD, THEMES, TimeRuler, ZOOMS } from "../common";
import Dropdown from "../../../components/Dropdown";
import { spekEdge } from "../spek/spekEdge";
import { LABELS } from "../cmpLabels";
import { FixedTime } from "../../../components/ui";
import { lut } from "../draw";
import { SaveBtn } from "../saveImg";
import { edgeAll, khz } from "../compareParts";

/** แถบซูม แถบล่าง และแถวเวลา ที่ทุกแท็บใช้ร่วมกัน */
export function cmpTools(pg: CmpCtx) {
  const { S, files, setZoom, zoom, setCenter, dur, setSpan, span, zoomReset, play, playFrom, saveImage, t0, t1 } = pg;
  const OV = S.map((s) => s.ov!);
  const others = files.map((_, i) => i).slice(1);
  // แถบซูมเรียงแบบเดียวกับหน้าไฟล์เดียว คำว่าซูมนำหน้า เส้นแบ่งกั้นปุ่มรีเซ็ต หัวกราฟแคบปุ่มช่วงซูมเป็นดรอปดาวน์
  // (พี่กันทัก 13 พ.ย. 2569 "แบ่งถูกละเหรอ ทำไปเเยำคำว่าซูมออก" · "ตัวนี้เปลี่ยนเป็นดรอปดาวด้วย ถ้าจอเล็ก" · หน้าเทียบมีแถบของตัวเองแยก เจอตอนไล่ทุกหน้า)
  const pickCmpZoom = (v: string) => {
    const k: number | "all" = v === "all" ? "all" : Number(v);
    setZoom(k);
    if (k !== "all" && zoom === "all") setCenter(Math.min(dur / 2, 60));
  };
  const zoomBar = (
    <span className="zoombox" style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <span className="lbl">ซูม</span>
      <span className="zbtns">
        <button
          type="button"
          className="zb"
          onClick={() => setSpan(span * 2)}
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
        <HZoom dur={dur} span={span} onSpan={setSpan} />
        <button
          type="button"
          className="zb"
          onClick={() => setSpan(span / 2)}
          disabled={span <= HZ_MIN}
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
      <span className="zseg">
        <div className="seg sm">
          {ZOOMS.map(([k, l]) => (
            <button
              key={String(k)}
              type="button"
              className={String(zoom) === String(k) ? "on" : ""}
              onClick={() => pickCmpZoom(String(k))}
              data-cmpzoom={String(k)}
            >
              {l}
            </button>
          ))}
        </div>
      </span>
      <span className="zdd" title={`ช่วงที่ดูยาว ${tfmtD(span, spanDigits(span))}`} data-zoomdd>
        <Dropdown
          label="ช่วงซูม"
          value={String(zoom)}
          onChange={pickCmpZoom}
          keepLeftOf={spekEdge}
          options={ZOOMS.map(([k, l]) => ({ value: String(k), label: l }))}
          display={(o) => o?.label ?? tfmtD(span, spanDigits(span))}
        />
      </span>
      <span className="fsep" aria-hidden="true" />
      <button
        type="button"
        className="zb"
        onClick={zoomReset}
        aria-label="รีเซ็ตซูม"
        title="รีเซ็ต กลับทั้งไฟล์ ซูมแนวตั้ง 1 เท่า"
        data-zoom-reset
      >
        <IcRefresh size={15} />
      </button>
    </span>
  );
  const foot = (lg: React.ReactNode) => (
    <div className="agfoot">
      <div className="lg">{lg}</div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {files.map((p, i) => (
          <button key={p} type="button" className="btn btn-ghost btn-sm" onClick={() => play(p)}>
            <IbPlay size={15} />
            <span>
              เปิด{LABELS[i]} {p.match(/\.([^.\\/]+)$/)?.[1].toUpperCase() ?? ""} ที่{" "}
              <FixedTime t={tfmt(playFrom)} longest={tfmt(dur)} />
            </span>
          </button>
        ))}
        <SaveBtn onClick={saveImage} />
      </div>
    </div>
  );
  const ruler = <TimeRuler t0={t0} t1={t1} left={96} right={30} />;
  return { OV, others, zoomBar, foot, ruler };
}
export type CmpT1 = CmpCtx & ReturnType<typeof cmpTools>;

/** ขอบความถี่ ข้อสรุป และความสูงของช่อง */
export function cmpNotes(pg: CmpT1) {
  const { OV, NM, nyq, n, allTxt, union, paneH } = pg;
  const edges = OV.map((ov, i) => edgeAll(ov, NM[i], nyq[i]));
  const ea = edges[0],
    eb = edges[1];
  const cutNote =
    n === 2
      ? eb.top < ea.top - 1500 && !eb.full
        ? {
            kind: "info" as const,
            b: `${LABELS[1]}ไม่มีเสียงเหนือ ${khz(eb.top)} kHz`,
            d: `${LABELS[0]}มีเสียงถึงราว ${khz(ea.top)} kHz${ea.top > 20000 ? " ซึ่งหูคนไม่ได้ยิน (หูได้ยินถึงราว 20 kHz)" : ""} ส่วนช่วงที่ต่ำกว่านั้นภาพแทบเหมือนกัน`,
          }
        : {
            kind: "info" as const,
            b: "ช่วงความถี่ของสองไฟล์ใกล้เคียงกัน",
            d: `${LABELS[0]}มีเสียงถึงราว ${khz(ea.top)} kHz และ${LABELS[1]}ราว ${khz(eb.top)} kHz`,
          }
      : {
          kind: "info" as const,
          b: `ช่วงความถี่${allTxt}`,
          d: edges.map((e, i) => `${LABELS[i]} ราว ${khz(e.top)} kHz`).join(", "),
        };
  const nLanes = union.reduce((sum, c) => sum + NM.filter((x) => x.includes(c)).length, 0);
  // 205 คือหัวกราฟ แถวเวลา แถบเลื่อน ผลสรุป แถวปุ่มท้าย ระยะขอบรวมกัน (วัดจากหน้าจริง)
  const laneH = Math.max(
    union.length > 4 ? 40 : 46,
    Math.floor((paneH - 205 - (nLanes - 1) * 6) / Math.max(1, nLanes)),
  );
  const colors = lut(THEMES["ชมพู"].ramp);
  return { edges, cutNote, laneH, colors };
}
export type CmpTabPg = CmpT1 & ReturnType<typeof cmpNotes>;
