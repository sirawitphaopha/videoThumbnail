/* ปุ่มกรองของหน้าไฟล์ (BUGS ข้อ 1178) รวมช่วงเวลา ชุดไฟล์ และชนิดที่นับไว้ที่เดียว จอเล็กรวมแบ่งตามกับดูค่าอะไรด้วย
   (พี่กันสั่ง "ควรกรองได้ทุกอย่างมาไว้ที่จุดนี้จุดเดียว") */
import ClearAllBtn, { SelectAllBtn } from "../../../../components/ClearAllBtn";
import InfoTip from "../../../../components/InfoTip";
import { IcRefresh } from "../../../../components/icons";
import { Seg } from "../../../../components/ui";
import { tip } from "../../../../lib/tips";
import LineFilterPop from "../LineFilterPop";
import SpanPick from "../SpanPick";
import { fmt } from "../lineCalc";
import type { LineSpan } from "../useLineSpan";
import { MetricPick, ViewPick } from "./FilePicks";
import type { KindRow, Preset } from "./fileCalc";
import type { FileFilterState } from "./useFileFilter";
import Swatch from "../Swatch";

const PRESETS: { value: Preset; label: string }[] = [
  { value: "all", label: "ทั้งหมด" },
  { value: "code", label: "เฉพาะ Code" },
  { value: "live", label: "ใช้งานจริง" },
];
const VIEW_NAME = { role: "หน้าที่", lang: "ภาษา", ext: "นามสกุล" } as const;

/** list ชนิดทั้งหมดของมุมที่ดู · onReset ล้างทุกอย่างรวมการซูม */
type Props = { ff: FileFilterState; s: LineSpan; list: KindRow[]; onReset: () => void };

export default function FileFilterPop({ ff, s, list, onReset }: Props) {
  const { f } = ff,
    off = f.off[f.view];
  const hidden = list.filter((r) => off.includes(r.id)).length;
  const active = s.month !== "all" || f.preset !== "all" || hidden > 0;
  return (
    <LineFilterPop label="กรอง" partial={active} align="right">
      <div className="fst-popicks">
        <ViewPick ff={ff} />
        <MetricPick ff={ff} />
      </div>
      <SpanPick s={s} />
      <div className="lst-fhead small">
        ชุดไฟล์ <InfoTip title="ชุดไฟล์" tip={tip("files.PRESET_TIP")} />
      </div>
      <div className="fst-presets">
        <Seg<Preset> label="เลือกชุดไฟล์ที่นับ" small value={f.preset} onChange={ff.setPreset} options={PRESETS} />
      </div>
      <div className="lst-fhead small">
        ชนิดที่นับ แบ่งตาม{VIEW_NAME[f.view]}
        <span className="lst-fbtns">
          <SelectAllBtn
            onClick={ff.showAll}
            disabled={!off.length}
            title={off.length ? "ใส่กลับทุกชนิด" : "เลือกครบทุกชนิดแล้ว"}
            data-lines-selall
          />
          <ClearAllBtn
            kind="text"
            onClick={() => ff.hide(list.map((r) => r.id))}
            disabled={hidden === list.length}
            title={hidden === list.length ? "ยังไม่ได้เลือกชนิด" : "เอาออกทุกชนิด แล้วเลือกใหม่ทีละชนิด"}
            data-lines-clear
          />
        </span>
      </div>
      <div className="lst-chips" role="group" aria-label="ชนิดไฟล์ที่นับ">
        {list.map((r) => {
          const on = !off.includes(r.id);
          return (
            <button
              key={r.id}
              type="button"
              className={"lst-chip" + (on ? " on" : "")}
              aria-pressed={on}
              title={on ? `เอา ${r.name} ออก` : `ใส่ ${r.name} กลับ`}
              onClick={() => ff.toggle([r.id])}
              data-files-chip={r.id}
            >
              <Swatch color={r.color} />
              <span className="fst-kname">{r.name}</span>
              <em>{fmt(r.now[0])}</em>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        className="btn btn-ghost btn-sm fst-reset"
        onClick={onReset}
        disabled={!active}
        title={active ? "กลับไปดูทุกไฟล์ ทุกช่วงเวลา" : "ยังไม่ได้กรองอะไร"}
        data-files-reset
      >
        <IcRefresh size={14} />
        ล้างตัวกรองทั้งหมด
      </button>
    </LineFilterPop>
  );
}
