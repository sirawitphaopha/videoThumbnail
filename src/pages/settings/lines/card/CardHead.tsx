/* บาร์บนของกล่องรายละเอียดไฟล์ ปุ่มกลับ ชื่อไฟล์กับที่อยู่ ปุ่มหัวข้อ พจนานุกรม ไฟล์ก่อนหน้าและถัดไป (BUGS ข้อ 1225.7) */
import type { ReactNode } from "react";
import { IbBack, IbNext, IcClose } from "../../../../components/icons";
import { IcGuide } from "../../../../components/icons/guide";
import { Seg } from "../../../../components/ui";
import type { Card, Cards } from "./cardData";
import Crumbs from "./Crumbs";
import { Badge } from "./Facts";
import { Icon } from "./Kin";
import { Head } from "./Sec";

export type Tab = "home" | "log" | "kin" | "code";
const TABS: { value: Tab; label: ReactNode }[] = [
  { value: "home", label: <Head icon="home" title="ภาพรวม" /> },
  { value: "log", label: <Head icon="log" title="เส้นทาง" /> },
  { value: "kin", label: <Head icon="kin" title="ครอบครัว" /> },
  { value: "code", label: <Head icon="code" title="โค้ด" /> },
];

type Props = {
  c: Card;
  all: Cards;
  go: (i: number) => void;
  /** ไฟล์ที่กดมา null คือเปิดจากผังตรง ๆ */ was: Card | null;
  onBack: () => void;
  tab: Tab;
  onTab: (t: Tab) => void;
  /** ที่ว่างข้างปุ่มหัวข้อ ช่องโค้ดยกช่องค้นกับธีมมาวาง */ slotRef: (el: HTMLElement | null) => void;
  onDict: () => void;
  /** ไฟล์ก่อนหน้า −1 ถัดไป 1 ในผัง */ onSide: (d: number) => void;
  onClose: () => void;
};
export default function CardHead(p: Props) {
  const { c, was } = p;
  return (
    <span className="fc-head" data-fc-head={c.p}>
      <span className="fc-headleft">
        <button
          type="button"
          className="btn btn-ghost fc-back"
          disabled={!was}
          title={was ? `กลับไป ${was.name}` : "ยังไม่ได้กดมาจากไฟล์อื่น"}
          aria-label="กลับไปไฟล์ที่กดมา"
          onClick={p.onBack}
          data-fc-back
        >
          <IbBack size={15} />
          <span className="fc-backname">กลับ</span>
        </button>
        <Icon c={c} />
        <span className="fc-title">
          <span className="fc-nameline">
            <b title={c.name}>{c.name}</b>
            <Badge c={c} />
          </span>
          <Crumbs c={c} all={p.all} go={p.go} />
        </span>
      </span>
      <span className="fc-headtabs">
        <Seg small label="ดูอะไร" options={TABS} value={p.tab} onChange={p.onTab} />
      </span>
      <span className="fc-tabslot" ref={p.slotRef} />
      <span className="fc-gap" />
      <button
        type="button"
        className="btn btn-main"
        title="ความหมายของทุกคำที่ใช้ตั้งชื่อไฟล์"
        aria-label="พจนานุกรมชื่อไฟล์"
        onClick={p.onDict}
        data-fc-opendict
      >
        <IcGuide size={15} />
        <span className="fc-dictname">พจนานุกรม</span>
      </button>
      <button
        type="button"
        className="icon-btn"
        aria-label="ไฟล์ก่อนหน้าในผัง"
        title="ไฟล์ก่อนหน้าในผัง"
        onClick={() => p.onSide(-1)}
        data-fc-prev
      >
        <IbBack size={15} />
        <span className="fc-toolname">ก่อนหน้า</span>
      </button>
      <button
        type="button"
        className="icon-btn"
        aria-label="ไฟล์ถัดไปในผัง"
        title="ไฟล์ถัดไปในผัง"
        onClick={() => p.onSide(1)}
        data-fc-next
      >
        <span className="fc-toolname">ถัดไป</span>
        <IbNext size={15} />
      </button>
      <button type="button" className="btn btn-main" onClick={p.onClose} data-fc-close>
        <IcClose size={15} />
        ปิด
      </button>
    </span>
  );
}
