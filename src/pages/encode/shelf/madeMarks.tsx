/* ป้ายสภาพของไฟล์ที่แปลง ใช้ทั้งใต้ปก ในตาราง และในแผง (BUGS ข้อ 1105) */
import { IcAdult, IcClock, IcShelf } from "../../../components/icons";
import { IcCap, IcDrive, IcGrew, IcScene, IcSteady, IcWarn } from "../../../components/icons/encode";
import type { EncodedAway, EncodedItem } from "../../../lib/api";
import { AWAY_NAME, fileAway } from "../../../lib/encode/shelf";
import { savedText } from "../RowStatus";
import { savedPercent } from "../../../lib/encode/describe";
import { fmtSize } from "../../../lib/format";

type Pill = { kind: "ok" | "bad" | "warn"; icon: React.ReactNode; text: string };
/** ไฟล์หายเป็นแดง ไดรฟ์ไม่ได้ต่อหรือยังไม่ตอบเป็นเหลือง เสียบแล้วกลับมาเอง */
const AWAY: Record<Exclude<EncodedAway, "">, Omit<Pill, "text">> = {
  gone: { kind: "bad", icon: <IcWarn size={12} /> },
  drive: { kind: "warn", icon: <IcDrive size={12} /> },
  slow: { kind: "warn", icon: <IcClock size={12} /> },
};

function pillsOf(it: EncodedItem, away: EncodedAway): Pill[] {
  return [
    ...(away ? [{ ...AWAY[away], text: AWAY_NAME[away] }] : []),
    ...(it.onShelf
      ? [{ kind: "ok" as const, icon: it.adult ? <IcAdult size={12} /> : <IcShelf size={12} />, text: "อยู่บนชั้น" }]
      : []),
    ...(it.damaged ? [{ kind: "warn" as const, icon: <IcWarn size={12} />, text: "ต้นฉบับมีจุดเสีย" }] : []),
  ];
}

/** away เท็จคือไม่ขึ้นป้ายว่าไฟล์ไม่อยู่ ใช้ในแผงที่มีการ์ดบอกเหตุแล้ว */
export function Pills({ it, away = true }: { it: EncodedItem; away?: boolean }) {
  const pills = pillsOf(it, away ? fileAway(it) : "");
  return pills.length ? (
    <span className="es-pills">
      {pills.map((p) => (
        <span key={p.text} className={"encpill " + p.kind} data-es-pill>
          {p.icon}
          {p.text}
        </span>
      ))}
    </span>
  ) : null;
}

/** ไอคอนหน้าบรรทัดขนาด ทิศตรงกับคำของ Shrunk */
export function SizeWay({ it }: { it: EncodedItem }) {
  const saved = savedPercent(it.srcSize, it.size),
    Icon = it.cut ? IcScene : saved > 0 ? IcCap : saved < 0 ? IcGrew : IcSteady;
  return <Icon size={15} />;
}

/** ขนาดต้นฉบับ สคริปต์ไม่มีขนาดของหนัง */
export const srcSizeText = (it: EncodedItem) => (it.srcSize ? fmtSize(it.srcSize) : "—");

/** เล็กลงหรือใหญ่ขึ้นกี่เปอร์เซ็นต์ ใหญ่ขึ้นบอกตรง ๆ */
export const Shrunk = ({ it }: { it: EncodedItem }) =>
  it.cut ? (
    <b data-es-cut>ตัดมาช่วงเดียว</b>
  ) : !it.srcSize ? (
    <b data-es-script>แปลงจากสคริปต์</b>
  ) : (
    <b className={it.size > it.srcSize ? "grew" : "saved"}>{savedText(it.srcSize, it.size)}</b>
  );
