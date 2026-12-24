/* ช่องเลือกว่าเข้ารหัสด้วยตัวไหน ตัวที่แนบหรือตัวที่เพิ่มเอง (แผน encode ชั้น 3.2) · มีตัวเดียวไม่ขึ้น
   ใช้ทั้งหน้าต่างตั้งค่าละเอียดและหัวข้อชุดตั้งต้น */
import Dropdown from "../../../components/Dropdown";
import type { DdOption } from "../../../components/dropdown/types";
import InfoTip from "../../../components/InfoTip";
import { useExes } from "../../../lib/encode/exes";
import { exeTitle, exesOf } from "../../../lib/encode/exeList";
import { tip } from "../../../lib/tips";
import { exeMark } from "./exeMarks";

const LOST = "ตัวที่เลือกไว้ไม่อยู่ในรายชื่อแล้ว";

type Props = {
  /** ชนิดที่เลือกอยู่ */
  codec: string;
  id: string;
  onChange: (id: string) => void;
} & Record<`data-${string}`, string | undefined>;

export default function ExePick({ codec, id, onChange, ...marks }: Props) {
  const all = exesOf(useExes().list, codec),
    now = all.find((x) => x.exe.id === id);
  if (!all.length || (all.length < 2 && !id)) return null;
  const options = all.map(({ exe, state, why }): DdOption<string> => ({
    value: exe.id,
    label: exe.name,
    note: exe.version,
    group: exe.id ? "เพิ่มเอง" : "แนบมากับโปรแกรม",
    icon: exeMark(state),
    hint: exe.path,
    // ตัวที่เลือกอยู่แล้วไม่ต้องจาง ไม่งั้นเหตุผลสีขาวบนแถวที่เลือกอ่านไม่ออก
    off: exe.id !== id && exe.id && state !== "ready" ? why : undefined,
  }));
  return (
    <span
      className={"ex-pick" + (now && (!id || now.state === "ready") ? "" : " bad")}
      title={now?.why || undefined}
      {...marks}
    >
      <span className="ex-pick-k">
        เข้ารหัสด้วย
        <InfoTip title="เข้ารหัสด้วย" tip={tip("encode.exe.pick")} />
      </span>
      <Dropdown
        stretch
        portal
        label="เข้ารหัสด้วย"
        value={id}
        options={now ? options : [...options, { value: id, label: LOST, group: "เพิ่มเอง", icon: exeMark("gone") }]}
        icon={exeMark(now?.state ?? "gone")}
        display={() => (now ? exeTitle(now.exe) : LOST)}
        onChange={onChange}
      />
    </span>
  );
}
