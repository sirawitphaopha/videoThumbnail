/* เมนูเล็กของปุ่มเสร็จ ใช้ทั้งหน้าติดแท็กกับแถบล่างของหน้าดูหนัง (BUGS ข้อ 1230 1458) */
import type { RefObject } from "react";
import WordMenu from "../../pages/scene/WordMenu";
import PinPick from "./PinPick";

type PinMenuProps = Omit<Parameters<typeof PinPick>[0], "have"> & {
  from: RefObject<HTMLElement | null>;
  /** ปักที่เวลาไหน */
  head: string;
  have?: readonly string[];
  onClose: () => void;
};
export default function PinMenu({ from, head, have = [], onPick, onClose }: PinMenuProps) {
  return (
    <WordMenu from={from} label="ฉากเสร็จแบบไหน" width={300} onClose={onClose}>
      <div className="sp-mhead">{head}</div>
      <PinPick have={have} onPick={onPick} />
    </WordMenu>
  );
}
