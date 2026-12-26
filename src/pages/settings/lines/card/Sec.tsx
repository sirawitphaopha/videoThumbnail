/* หัวข้อในกล่องรายละเอียดไฟล์ ไอคอน ชื่อ และปุ่ม ⓘ ของเรื่องที่อ่านแล้วไม่เข้าใจเอง (BUGS ข้อ 1225.7)
   ข้อความในปุ่ม ⓘ อยู่ทะเบียนหมายเหตุ src/lib/tips/files.json รหัส files.card.<เรื่อง> */
import type { ReactNode } from "react";
import { IcCopy, IcExpand } from "../../../../components/icons";
import InfoTip from "../../../../components/InfoTip";
import { tip } from "../../../../lib/tips";
import { ic } from "./cardIcons";

const TOLD = ["grow", "log", "inside", "name", "notes", "from", "usedBy", "tools", "rank", "twins", "dict"];
/** ไอคอนเดียวกับบนปุ่มของช่องโค้ด เรียงตามหัวข้อใน files.card.tools */
const TOOLS = [
  <ic.smaller key="smaller" />,
  <ic.bigger key="bigger" />,
  <ic.wrap key="wrap" />,
  <ic.pack key="pack" />,
  <ic.fold key="fold" />,
  <ic.code key="code" />,
  <ic.note key="note" />,
  <ic.map key="map" />,
  <ic.play key="play" />,
  <ic.stop key="stop" size={13} />,
  <ic.dice key="dice" />,
  <IcCopy key="copy" size={15} />,
  <IcExpand key="full" size={14} />,
];

/** ปุ่ม ⓘ ของเรื่องนั้น เรื่องที่อ่านแล้วเข้าใจเองไม่ขึ้นปุ่ม */
export function Why({ of }: { of: string }) {
  if (!TOLD.includes(of)) return null;
  const t = tip(`files.card.${of}`);
  return <InfoTip title={t.title ?? ""} tip={t} icons={of === "tools" ? TOOLS : undefined} />;
}

export const Head = ({ icon, title }: { icon: keyof typeof ic; title: string }) => {
  const I = ic[icon];
  return (
    <>
      <I />
      {title}
    </>
  );
};

export const Sec = ({ icon, title, children }: { icon: keyof typeof ic; title: string; children: ReactNode }) => (
  <section className="fc-sec">
    <h5>
      <Head icon={icon} title={title} />
      <Why of={icon} />
    </h5>
    {children}
  </section>
);
