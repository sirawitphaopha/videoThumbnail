/* ขนาดภาพกับเวลา
   แยกจาก IcvLeft.tsx ตอนต่อการจัดเส้นฐาน (BUGS ข้อ 983.1) เนื้อโค้ดยกมาทั้งก้อน */
import { type ImgReq } from "../../lib/api";
import Dropdown from "../Dropdown";
import InfoTip from "../InfoTip";
import { Switch } from "../ui";
import { NumBox } from "../subedit/StyleDialogs";
import { FPS, RES, FILTERS, RES_TIP, SCALE_TIP, FILTER_TIP, FPS_TIP, DELAY_TIP, SHORT_TIP } from "./icvData";
import { row, OnOff } from "./icvRow";
import type { IcvCtx } from "./icvCtx";

/** ขนาดจอ ย่อขยายภาพซับ วิธีย่อขยาย (เฉพาะ BDSup2Sub++) */
export function IcvSize({ pg }: { pg: IcvCtx }) {
  const { opts, set } = pg;
  return (
    <>
      <div className="icv-head">ขนาดภาพ</div>
      {row(
        <>
          เปลี่ยนขนาดจอ
          <InfoTip title="ขนาดจอ" tip={RES_TIP} />
        </>,
        <>
          <OnOff pg={pg} k="useRes" label="เปลี่ยนขนาดจอ" />
          <Dropdown
            label="ขนาดจอ"
            value={opts.resolution}
            disabled={!opts.useRes ? "เปิดสวิตช์ก่อน" : undefined}
            options={RES.map((r) => ({ value: r.v, label: r.label }))}
            onChange={(v) => set("resolution", v as ImgReq["resolution"])}
          />
        </>,
        "res",
      )}
      {row(
        <>
          ย่อขยายภาพซับ
          <InfoTip title="ย่อขยายภาพซับ" tip={SCALE_TIP} />
        </>,
        <>
          <OnOff pg={pg} k="useScale" label="ย่อขยายภาพซับ" />
          <label className="icv-f">
            แนวนอน
            <NumBox
              value={opts.scaleX}
              onChange={(x) => set("scaleX", Math.max(0.5, Math.min(2, x)))}
              width={60}
              data="icv-scale-x"
            />
            เท่า
          </label>
          <label className="icv-f">
            แนวตั้ง
            <NumBox
              value={opts.scaleY}
              onChange={(x) => set("scaleY", Math.max(0.5, Math.min(2, x)))}
              width={60}
              data="icv-scale-y"
            />
            เท่า
          </label>
        </>,
        "scale",
      )}
      {row(
        <>
          วิธีย่อขยาย
          <InfoTip title="วิธีย่อขยาย" tip={FILTER_TIP} />
        </>,
        <Dropdown
          label="วิธีย่อขยาย"
          value={opts.filter}
          options={FILTERS.map(([v, l]) => ({ value: v, label: l }))}
          onChange={(v) => set("filter", v)}
        />,
        "filter",
      )}
    </>
  );
}

/** อัตราเฟรม เลื่อนเวลา ภาพที่ขึ้นสั้นไป */
export function IcvTime({ pg }: { pg: IcvCtx }) {
  const { opts, se, set } = pg;
  return (
    <>
      <div className="icv-head">เวลา</div>
      {!se &&
        row(
          <>
            อัตราเฟรม
            <InfoTip title="อัตราเฟรม" tip={FPS_TIP} />
          </>,
          <>
            <OnOff pg={pg} k="useFps" label="เปลี่ยนอัตราเฟรม" />
            <Dropdown
              label="อัตราเฟรมต้นทาง"
              value={opts.fpsSource}
              disabled={!opts.useFps ? "เปิดสวิตช์ก่อน" : undefined}
              options={[{ value: "auto", label: "อัตโนมัติ" }, ...FPS.map((f) => ({ value: f, label: `${f} fps` }))]}
              onChange={(v) => set("fpsSource", v)}
            />
            <span className="small">เป็น</span>
            <Dropdown
              label="อัตราเฟรมปลายทาง"
              value={opts.fpsTarget}
              disabled={!opts.useFps ? "เปิดสวิตช์ก่อน" : undefined}
              options={[{ value: "keep", label: "เท่าเดิม" }, ...FPS.map((f) => ({ value: f, label: `${f} fps` }))]}
              onChange={(v) => set("fpsTarget", v)}
            />
          </>,
          "fps",
        )}
      {row(
        <>
          เลื่อนเวลา
          <InfoTip title="เลื่อนเวลา" tip={DELAY_TIP} />
        </>,
        <>
          <NumBox
            value={opts.delay}
            onChange={(x) => set("delay", Math.round(Math.max(se ? 0 : -3600000, Math.min(3600000, x))))}
            width={84}
            data="icv-delay"
          />
          <span className="small">{se ? "มิลลิวินาที และเลื่อนให้ช้าลงได้อย่างเดียว" : "มิลลิวินาที"}</span>
          {se && opts.delay < 0 && (
            <span className="small icv-bad" data-icv-delay-bad>
              ค่าติดลบใช้กับ Subtitle Edit ไม่ได้
            </span>
          )}
        </>,
        "delay",
      )}
      {!se &&
        row(
          <>
            ภาพที่ขึ้นสั้นไป
            <InfoTip title="ภาพที่ขึ้นสั้นไป" tip={SHORT_TIP} />
          </>,
          <>
            <Switch on={opts.fixShort} onChange={(v) => set("fixShort", v)} label="ยืดภาพที่ขึ้นสั้นไป" />
            <span className="small">ขั้นต่ำ</span>
            <NumBox
              value={opts.minTime}
              onChange={(x) => set("minTime", Math.round(Math.max(1, Math.min(60000, x))))}
              width={72}
              data="icv-min-time"
            />
            <span className="small">มิลลิวินาที</span>
          </>,
          "short",
        )}
    </>
  );
}
