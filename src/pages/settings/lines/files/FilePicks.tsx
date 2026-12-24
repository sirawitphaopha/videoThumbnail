/* สองแถวเลือกของหน้าไฟล์ แบ่งตามอะไร กับดูค่าอะไร (BUGS ข้อ 1178)
   จอกว้างอยู่ในแถวปุ่ม FileBar จอเล็กอยู่บนสุดของแผงกรอง FileFilterPop เลือกด้วย @container ใน line-files-view.css */
import InfoTip from "../../../../components/InfoTip";
import { Seg } from "../../../../components/ui";
import { tip } from "../../../../lib/tips";
import type { Metric } from "./fileCalc";
import type { View } from "./fileKinds";
import type { FileFilterState } from "./useFileFilter";

const VIEWS: { value: View; label: string }[] = [
  { value: "role", label: "หน้าที่" },
  { value: "lang", label: "ภาษา" },
  { value: "ext", label: "นามสกุล" },
];
const METRICS: { value: Metric; label: string }[] = [
  { value: "files", label: "จำนวน" },
  { value: "size", label: "ขนาด" },
  { value: "ratio", label: "บรรทัดต่อไฟล์" },
];

/** ข้อความสั้นบอกว่ากำลังดูอะไรอยู่ ขึ้นหน้าแถวปุ่ม */
export const nowShowing = (view: View, metric: Metric) => {
  const v = VIEWS.find((x) => x.value === view)?.label,
    m = { files: "จำนวนไฟล์", size: "ขนาดไฟล์", ratio: "บรรทัดต่อไฟล์" }[metric];
  return `${m} แบ่งตาม${v}`;
};

export function ViewPick({ ff }: { ff: FileFilterState }) {
  return (
    <span className="fst-pick">
      <span className="small">แบ่งตาม</span>
      <InfoTip title="แบ่งไฟล์ตามอะไร" tip={tip("files.VIEW_TIP")} />
      <Seg<View> label="แบ่งไฟล์ตาม" small value={ff.f.view} onChange={ff.setView} options={VIEWS} />
    </span>
  );
}

export function MetricPick({ ff }: { ff: FileFilterState }) {
  return (
    <span className="fst-pick">
      <span className="small">ดู</span>
      <InfoTip title="กราฟดูค่าอะไร" tip={tip("files.METRIC_TIP")} />
      <Seg<Metric> label="กราฟดูค่า" small value={ff.f.metric} onChange={ff.setMetric} options={METRICS} />
    </span>
  );
}
