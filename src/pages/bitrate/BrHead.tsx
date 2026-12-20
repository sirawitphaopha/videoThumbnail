/* หัวกราฟบิตเรต ชื่อ ช่วงเวลา รูปแบบกราฟ และแถบซูม
   แยกจาก BrPlot.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 844) เนื้อโค้ดเดิม */
import { ZoomIn as LuZoomIn, ZoomOut as LuZoomOut } from "lucide-react";
import Dropdown from "../../components/Dropdown";
import { Swap, IcRefresh } from "../../components/icons";
import InfoTip from "../../components/InfoTip";
import { Seg } from "../../components/ui";
import type { BrOpenCtx } from "./brCtx";
import { STYLES, TIP_STYLE, clock } from "./common";
import { BrHZoom, HZ_MIN, Z_OPTS } from "./zoom";

/** แถบซูมเรียงแบบหน้ากราฟเสียง คำว่าซูม ปุ่มแว่นขยายกับเส้นเลื่อน ปุ่มช่วงซูม เส้นแบ่ง ปุ่มรีเซ็ต · หัวกราฟแคบ ปุ่มช่วงซูมเป็นดรอปดาวน์ (BUGS ข้อ 103 พี่กันสั่ง 13 พ.ย. 2569 "ที่หน้าบิตเรต เธอยังไม่ปรับเรื่องปุ่มซูมเลยนะ เอาให้มันเหมือนกันสิ" · เดิมรีเซ็ตติดแว่นขยาย คำว่าซูมอยู่กลาง) */
function HeadZoom({ pg }: { pg: BrOpenCtx }) {
  const { S, pickZ, resetZoom, setSpan, span, total, vz, zKey, zoom, zoomBy } = pg;
  return (
    <div className="brn-zoom zoombox">
      <span className="lbl">ซูม</span>
      <span className="zbtns">
        <button
          type="button"
          className="zb"
          onClick={() => zoomBy(2)}
          disabled={!zoom.length}
          aria-label="ซูมออก"
          title="ซูมออก (หมุนล้อเมาส์ลงในกราฟ)"
          data-brnzoomout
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
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="M8 11h6M20 20l-4-4" />
              </svg>
            }
          />
        </button>
        <BrHZoom total={total} span={span} onSpan={setSpan} off={!S.n} />
        <button
          type="button"
          className="zb"
          onClick={() => zoomBy(0.5)}
          disabled={!S.n || span <= HZ_MIN * 1.01}
          aria-label="ซูมเข้า"
          title="ซูมเข้า (หมุนล้อเมาส์ขึ้นในกราฟ)"
          data-brnzoomin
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
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="M8 11h6M11 8v6M20 20l-4-4" />
              </svg>
            }
          />
        </button>
      </span>
      <span className="zseg">
        <Seg small label="ช่วงซูม" value={zKey} onChange={pickZ} options={Z_OPTS} />
      </span>
      <span className="zdd" title={`ช่วงที่ดูยาว ${clock(span)}`} data-brnzoomdd>
        <Dropdown
          label="ช่วงซูม"
          value={zKey}
          onChange={pickZ}
          options={Z_OPTS}
          display={(o) => o?.label ?? clock(span)}
        />
      </span>
      <span className="fsep" aria-hidden="true" />
      <button
        type="button"
        className="zb"
        onClick={resetZoom}
        disabled={!zoom.length && vz === 1}
        aria-label="รีเซ็ตซูม"
        title={!zoom.length && vz === 1 ? "ดูทั้งไฟล์และขยายแนวตั้ง 1 เท่าอยู่แล้ว" : "รีเซ็ต กลับทั้งไฟล์ ขยายแนวตั้ง 1 เท่า"}
        data-brnzoomreset
      >
        <IcRefresh size={15} />
      </button>
    </div>
  );
}

/** หัวกราฟไม่พอ ซ่อนข้อความช่วงเวลา (แกนเวลาบอกอยู่แล้ว) วัดจากที่ว่างจริง · เดิมข้อความตกสองบรรทัดหัวกราฟสูงขึ้น (เจอตอนตรวจที่ 1280) */
export default function BrHead({ pg }: { pg: BrOpenCtx }) {
  const { S, audio, bstyle, headCompact, headRef, setBStyle, z0, z1 } = pg;
  return (
    <div className="brn-head" ref={headRef} data-brnhead={headCompact ? "compact" : "full"}>
      <div>
        <b>{audio ? "Audio Bitrate" : "Video Bitrate"}</b>
        {!headCompact && (
          <span className="small" data-brnheadinfo>
            {S.n ? ` ช่วง ${clock(z0)}–${clock(z1)}` : ""}
          </span>
        )}
      </div>
      {/* รูปแบบกราฟ (BUGS ข้อ 42) */}
      {/* ชื่อหน้าดรอปดาวน์ เดิมเห็นแค่คำว่าแท่ง ไม่รู้ว่าเลือกอะไร (BUGS ข้อ 105 พี่กันสั่ง 13 พ.ย. 2569 "ใส่ชื่อหน่อย แบบ ชนิดกราฟ หรืออะไรก็ได้ ตามที่เธอคิด") */}
      <span className="brn-style" data-brnstyle>
        <span className="lbl">รูปแบบกราฟ</span>
        <Dropdown label="รูปแบบกราฟ" value={bstyle} onChange={setBStyle} options={STYLES} />
        <InfoTip title="รูปแบบกราฟ" tip={TIP_STYLE} />
      </span>
      <HeadZoom pg={pg} />
    </div>
  );
}
