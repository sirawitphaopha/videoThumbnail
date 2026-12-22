/* ตำแหน่งกับสี (เฉพาะ BDSup2Sub++)
   แยกจาก IcvLeft.tsx ตอนต่อการจัดเส้นฐาน (BUGS ข้อ 983.1) เนื้อโค้ดยกมาทั้งก้อน */
import Dropdown from "../Dropdown";
import InfoTip from "../InfoTip";
import { Seg, Switch } from "../ui";
import { NumBox } from "../subedit/StyleDialogs";
import { MOVEY_TIP, RATIO_TIP, MOVEX_TIP, BASE_TIP, PAL_TIP, INVIS_TIP, type Opts } from "./icvData";
import { row, OnOff } from "./icvRow";
import type { IcvCtx } from "./icvCtx";

/** ย้ายแนวตั้ง ย้ายแนวนอน จัดเส้นฐาน */
export function IcvPlace({ pg }: { pg: IcvCtx }) {
  const { opts, ratioBad, set } = pg;
  return (
    <>
      <div className="icv-head">ตำแหน่ง</div>
      {row(
        <>
          ย้ายแนวตั้ง
          <InfoTip title="ย้ายแนวตั้ง" tip={MOVEY_TIP} />
        </>,
        <>
          <OnOff pg={pg} k="useMove" label="ย้ายตำแหน่ง" />
          <Dropdown
            label="ย้ายแนวตั้ง"
            value={opts.moveY}
            disabled={!opts.useMove ? "เปิดสวิตช์ย้ายตำแหน่งก่อน" : undefined}
            onChange={(v) => set("moveY", v as Opts["moveY"])}
            options={[
              { value: "none", label: "ไม่ย้าย" },
              { value: "inside", label: "ย้ายเข้าในภาพ" },
              { value: "outside", label: "ย้ายออกนอกภาพ" },
              { value: "up", label: "เลื่อนขึ้น" },
              { value: "down", label: "เลื่อนลง" },
            ]}
          />
          <label className="icv-f">
            ระยะ
            <NumBox
              value={opts.moveYOffset}
              onChange={(x) => set("moveYOffset", Math.round(Math.max(-2000, Math.min(2000, x))))}
              width={60}
              data="icv-move-y"
            />
            จุด
          </label>
        </>,
        "move-y",
      )}
      {opts.useMove &&
        (opts.moveY === "inside" || opts.moveY === "outside") &&
        row(
          <>
            สัดส่วนภาพหนัง
            <InfoTip title="สัดส่วนภาพหนัง" tip={RATIO_TIP} />
          </>,
          <>
            <NumBox value={opts.ratio} onChange={(x) => set("ratio", x)} width={60} data="icv-ratio" />
            {ratioBad && <span className="small icv-bad">ต้องกว้างกว่า 1.78</span>}
          </>,
          "ratio",
        )}
      {row(
        <>
          ย้ายแนวนอน
          <InfoTip title="ย้ายแนวนอน" tip={MOVEX_TIP} />
        </>,
        <>
          <Dropdown
            label="ย้ายแนวนอน"
            value={opts.moveX}
            disabled={!opts.useMove ? "เปิดสวิตช์ย้ายตำแหน่งก่อน" : undefined}
            onChange={(v) => set("moveX", v as Opts["moveX"])}
            options={[
              { value: "none", label: "ไม่ย้าย" },
              { value: "left", label: "ชิดซ้าย" },
              { value: "right", label: "ชิดขวา" },
              { value: "center", label: "กึ่งกลาง" },
              { value: "origin", label: "ตำแหน่งเดิม" },
            ]}
          />
          <label className="icv-f">
            ระยะ
            <NumBox
              value={opts.moveXOffset}
              onChange={(x) => set("moveXOffset", Math.round(Math.max(-2000, Math.min(2000, x))))}
              width={60}
              data="icv-move-x"
            />
            จุด
          </label>
        </>,
        "move-x",
      )}
      {row(
        <>
          เส้นฐาน
          <InfoTip title="เส้นฐาน" tip={BASE_TIP} />
        </>,
        <>
          <Switch on={opts.alignBase} onChange={(v) => set("alignBase", v)} label="จัดเส้นฐานให้เท่ากัน" />
          <span className="small">ให้ซับด้านล่างทุกภาพอยู่ระดับเดียวกัน</span>
        </>,
        "base",
      )}
    </>
  );
}

/** จานสีกับภาพที่มองไม่เห็น */
export function IcvColor({ pg }: { pg: IcvCtx }) {
  const { opts, set } = pg;
  return (
    <>
      <div className="icv-head">สีและซับบังคับ</div>
      {row(
        <>
          จานสี
          <InfoTip title="จานสี" tip={PAL_TIP} />
        </>,
        <Seg
          small
          label="จานสี"
          value={opts.palette}
          onChange={(v) => set("palette", v)}
          options={[
            { value: "keep", label: "คงเดิม" },
            { value: "create", label: "สร้างใหม่" },
            { value: "dither", label: "กระจายจุดสี" },
          ]}
        />,
        "palette",
      )}
      {row(
        <>
          ภาพที่มองไม่เห็น
          <InfoTip title="ภาพที่มองไม่เห็น" tip={INVIS_TIP} />
        </>,
        <>
          <Switch on={opts.fixInvisible} onChange={(v) => set("fixInvisible", v)} label="แก้ภาพที่มองไม่เห็น" />
          <span className="small">ให้ภาพที่ใสทั้งภาพกลับมาเห็น</span>
        </>,
        "invisible",
      )}
    </>
  );
}
