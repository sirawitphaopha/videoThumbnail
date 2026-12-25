/* ส่วนของหน้ากราฟความถี่ หัว กล่องบอกค่า แถบล่าง (แยกจาก SpekView.tsx BUGS ข้อ 1194) */
import type { Tip } from "../../../lib/codecAdv";
import { tip } from "../../../lib/tips";
import type { SpekPg } from "./useSpekProbe";
import Dropdown from "../../../components/Dropdown";
import { SPK } from "./spekEdge";
import { ASK, minus, noteOf, OKI, spanDigits, tfmt, tfmtD, WARN } from "../common";
import { Fragment2 } from "../lanes/Marks";
import InfoTip from "../../../components/InfoTip";
import { SPEK_RES_TIP } from "../../../lib/graphTips";
import { IbPlay } from "../../../components/icons";
import { FixedTime } from "../../../components/ui";
import { SaveBtn } from "../saveImg";

/** แกนความถี่ บอกความหมายของ Linear กับ Log พร้อมตัวอย่างตัวเลข (พี่กันทัก 13 พ.ย. 2569 "คำอธิบายไม่ได้บอกความหายของ เสนตรง กับ ล็อก เลย" · ปุ่มใช้คำอังกฤษ "อันไหนคำอังกิด ไม่ต้อแปล") */
const SPEK_AXIS_TIP: Tip = tip("SpekView.SPEK_AXIS_TIP");
/** ปุ่มกลุ่มของหน้าความถี่ */
export const segBox = <T extends string>(opts: [T, React.ReactNode][], v: T, on: (x: T) => void, data: string) => (
  <div className="seg" {...{ [data]: "" }}>
    {opts.map(([k, l]) => (
      <button key={k} type="button" className={v === k ? "on" : ""} onClick={() => on(k)} data-k={k}>
        {l}
      </button>
    ))}
  </div>
);

/** หัวกราฟความถี่ ปุ่มเลือกช่องกับแถบซูม */
export function SpekHead({ pg }: { pg: SpekPg }) {
  const { names, chOpts, ch, setCh, zoomBox } = pg;
  return (
    <div className="plotstick">
      <div className="plothead">
        <span style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
          <b>ความถี่</b>
          {/* ปุ่มช่องเป็นแถวเมื่อพอ ไม่พอ (หน้าต่างแคบหรือไฟล์หลายช่อง) เป็นดรอปดาวน์ (พี่กัน "ขอเป็นปุ่มกดเรียงตามยาว ไม่ drop down" · "อันนี้เอาไปปรับใช้ได้") */}
          {names.length <= 3 && (
            <span className="spekch-seg">{segBox(chOpts, String(ch), (v) => setCh(Number(v)), "data-spekchseg")}</span>
          )}
          <span className={names.length <= 3 ? "spekch-dd" : "spekch-dd on"} data-spekch>
            <Dropdown
              label="ช่องที่ดู"
              value={String(ch)}
              onChange={(v) => setCh(Number(v))}
              options={chOpts.map(([value, l]) => ({ value, label: l }))}
            />
          </span>
        </span>
        {zoomBox}
      </div>
    </div>
  );
}

/** เส้นตามเมาส์กับกล่องบอกค่า */
export function SpekTip({ pg }: { pg: SpekPg }) {
  const { probe, light, t1, t0 } = pg;
  return (
    <>
      {probe && (
        <>
          <div
            className={"spekxh" + (light ? " light" : "")}
            style={{ left: probe.x, top: probe.top, height: probe.height }}
            data-spekxh
          />
          <div className={"spekxh h" + (light ? " light" : "")} style={{ top: probe.y, left: SPK.L, right: SPK.R }} />
          <div
            className="tip spektip"
            style={{
              left: probe.x + 14 + 190 > probe.w - SPK.R ? probe.x - 14 - 190 : probe.x + 14,
              top: Math.max(probe.top + 4, probe.y - 70),
            }}
            data-spektip
          >
            <div className="t">
              {tfmtD(probe.t, spanDigits(t1 - t0))}
              {probe.ch && <span style={{ fontWeight: 400, marginLeft: 6 }}>ช่อง {probe.ch}</span>}
            </div>
            <div className="r">
              <Fragment2
                v={probe.f >= 1000 ? `${(probe.f / 1000).toFixed(2)} kHz` : `${Math.round(probe.f)} Hz`}
                k={probe.f > 15 ? `โน้ต ${noteOf(probe.f)}` : "ความถี่"}
              />
              <Fragment2 v={probe.db <= -119.5 ? "เงียบ" : `${minus(probe.db.toFixed(0))} dB`} k="ความดังตรงนี้" />
            </div>
          </div>
        </>
      )}
    </>
  );
}

/** แถบเลื่อนย่านความถี่ตอนซูมแนวตั้ง */
export function SpekThumb({ pg }: { pg: SpekPg }) {
  const { fz, vsRef, light, vsDragRef, vsTo, fb } = pg;
  return (
    <>
      {fz > 1 && (
        <div
          ref={vsRef}
          className={"spekvs" + (light ? " light" : "")}
          style={{ top: SPK.T, bottom: SPK.B, right: SPK.R - 14 }}
          title="ลากเพื่อเลื่อนย่านความถี่ขึ้นลง หรือหมุนล้อเมาส์บนกราฟก็ได้"
          data-spekvs
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            vsDragRef.current = true;
            vsTo(e.clientY);
          }}
          onPointerMove={(e) => {
            if (vsDragRef.current) vsTo(e.clientY);
          }}
          onPointerUp={() => {
            vsDragRef.current = false;
          }}
          onPointerCancel={() => {
            vsDragRef.current = false;
          }}
        >
          <i style={{ height: 100 / fz + "%", bottom: fb * 100 + "%" }} data-spekthumb />
        </div>
      )}
    </>
  );
}

/** แถบล่าง ผลตรวจ ความละเอียด แกน และปุ่ม */
export function SpekFoot({ pg }: { pg: SpekPg }) {
  const { footRef, verdict, vFull, edge, tight, vTip, res, setRes, axis, setAxis, audioOnly, play, at, ov, save } = pg;
  return (
    <div className="agfoot" ref={footRef}>
      {/* ผลตรวจในแถบล่างเขียนสั้นบรรทัดเดียว กดปุ่ม ⓘ อ่านเพิ่มเติม · แถบล่างสูงเท่าเดิมทุกไฟล์
            เดิมข้อความเต็มตัดบรรทัดในกล่อง กล่องสูงหลายบรรทัดดันแถบล่างให้ใหญ่ (พี่กันทัก 13 พ.ย. 2569 "มาสร้างกรอบคำเตือนที่ทำให้กรอบล่างมันใหญ่ทำไม" · "ก็เขียนคำย่อ เเล้วให้กดอ่านเพิ่มเติมเองสิ") */}
      {/* สี เตือนสีเหลือง ปกติสีเขียวแบบป้ายสมบูรณ์ ตรวจไม่ได้กับบอกแน่ไม่ได้สีกลาง */}
      <div
        className={"stat " + (verdict.warn ? "warn" : verdict.s === "ปกติ" ? "ok" : "info")}
        title={vFull}
        data-spekverdict
        data-full={vFull}
        data-cliff={Math.round(edge.cliff)}
      >
        {/* ทุกกล่องมีไอคอนนำหน้า เตือนสามเหลี่ยม ปกติติ๊กถูก ตรวจไม่ได้กับบอกแน่ไม่ได้เครื่องหมายคำถาม · เดิมผลปกติใช้วงกลม i เหมือนปุ่ม ⓘ เห็นสองอันติดกัน */}
        {verdict.warn ? WARN : verdict.s === "ปกติ" ? OKI : ASK}
        <b className={tight ? "hid" : undefined} aria-hidden={tight || undefined}>
          {verdict.s}
        </b>
        <InfoTip title={verdict.warn ? "ทำไมน่าจะแปลงมา" : "ผลตรวจขอบบนของเสียง"} tip={vTip} />
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        {/* ละเอียด กับ ภาพรวม · แกนเส้นตรงกับล็อก (BUGS ข้อ 14 พี่กัน "เพิ่มอีกตัวเลือก คือแสดงแบบหยาบ" · "เอ้ย งี้ได้ด้วยเหรอ เอาด้วยสิ") */}
        {/* เส้นแบ่งระหว่างกลุ่มปุ่ม (พี่กันสั่ง 13 พ.ย. 2569 "ขอเส้นแบ่งเเยกปุ่มที") */}
        {segBox<"fine" | "coarse">(
          [
            ["fine", "ละเอียด"],
            ["coarse", "ภาพรวม"],
          ],
          res,
          setRes,
          "data-spekres",
        )}
        <InfoTip title="ละเอียด กับ ภาพรวม" tip={SPEK_RES_TIP} />
        <span className="fsep" aria-hidden="true" />
        <span className="lbl">แกน</span>
        {segBox<"lin" | "log">(
          [
            ["lin", "Linear"],
            ["log", "Log"],
          ],
          axis,
          setAxis,
          "data-spekaxis",
        )}
        <InfoTip title="แกนความถี่" tip={SPEK_AXIS_TIP} />
        <span className="fsep" aria-hidden="true" />
        {!audioOnly && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={play}>
            <IbPlay size={15} />
            <span>
              เปิดเล่นที่ <FixedTime t={tfmt(at)} longest={tfmt(ov.duration)} />
            </span>
          </button>
        )}
        <SaveBtn onClick={save} />
      </div>
    </div>
  );
}
