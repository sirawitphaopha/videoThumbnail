/* แถวปุ่มบนสุดของหน้าไฟล์ จอกว้างเลือกมุมกับค่าที่ดูตรงนี้ จอเล็กบอกแค่ว่าดูอะไรอยู่ ตัวเลือกไปอยู่ในปุ่มกรอง แถบซูม ปุ่มกรอง และคัดลอก บรรทัดเดียวทุกขนาดจอ (BUGS ข้อ 1178) */
import { IcCopy } from "../../../../components/icons";
import LineZoomBar from "../LineZoomBar";
import type { LineSpan } from "../useLineSpan";
import FileFilterPop from "./FileFilterPop";
import { MetricPick, ViewPick, nowShowing } from "./FilePicks";
import type { KindRow } from "./fileCalc";
import type { FileFilterState } from "./useFileFilter";

type Props = {
  ff: FileFilterState;
  s: LineSpan;
  /** ชนิดทั้งหมดของมุมที่ดู ให้ปุ่มกรอง */ list: KindRow[];
  onReset: () => void;
  onCopy: () => void;
};

export default function FileBar({ ff, s, list, onReset, onCopy }: Props) {
  return (
    <div className="fst-bar">
      <span className="fst-picks">
        <ViewPick ff={ff} />
        <MetricPick ff={ff} />
      </span>
      <span className="fst-now small">{nowShowing(ff.f.view, ff.f.metric)}</span>
      <LineZoomBar z={s.z} where="row" />
      <span className="fst-acts">
        <FileFilterPop ff={ff} s={s} list={list} onReset={onReset} />
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={onCopy}
          aria-label="คัดลอกสรุป"
          title="เปิดข้อความสรุปจำนวนไฟล์ แยกตามหน้าที่ ภาษา และนามสกุล เลือกส่วนที่ใส่ได้ แล้วคัดลอกไปวางในแชทหรือโน้ต"
          data-lines-copy
        >
          <IcCopy size={15} />
          คัดลอกสรุป
        </button>
      </span>
    </div>
  );
}
