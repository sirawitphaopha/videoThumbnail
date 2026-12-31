/* เมนูติดท่า การกระทำ และเสร็จให้ช่วงหนึ่ง กางจากปุ่ม ใช้ทั้งหน้าดูหนังกับหน้าฉาก (BUGS ข้อ 1473)
   ชิ้นข้างในตัวเดียวกับแผงของหน้าติดแท็ก แก้ที่ชิ้นแล้วเปลี่ยนทุกหน้า · เลือกแล้วเมนูยังเปิดอยู่ เลือกต่อได้หลายอย่าง กดซ้ำเอาออก */
import type { RefObject } from "react";
import type { PinHow, PinWho } from "../../lib/api";
import { mainPose } from "../../lib/scene/adultTags";
import type { Labels } from "../../lib/tagging/labels";
import { pinName } from "../../lib/tagging/pins";
import WordMenu from "../../pages/scene/WordMenu";
import { IcAct, IcPose } from "../icons/scene";
import { IcFinish } from "../icons/tagging";
import ActPick from "./ActPick";
import FormPick from "./FormPick";
import PinPick from "./PinPick";
import PosePick from "./PosePick";

/** คำสั่งของเมนู ทุกหน้ารับชุดเดียวกัน */
export type TagDo = {
  pose: (name: string) => void;
  form: (form: string) => void;
  kind: (kind: string) => void;
  act: (name: string) => void;
  pin: (who: PinWho, how: PinHow | null) => void;
};
type TagMenuProps = {
  from: RefObject<HTMLElement | null>;
  /** กำลังติดให้ช่วงไหน */
  head: string;
  /** ที่ติดไว้แล้วในช่วงนี้ */
  has: Labels;
  /** ติดไม่ได้เพราะอะไร */
  why: string | null;
  /** หน้าที่มีปุ่มเสร็จแยกอยู่แล้ว ไม่ต้องมีเสร็จในเมนูนี้ซ้ำ (BUGS ข้อ 1475) */
  noPins?: boolean;
  on: TagDo;
  onClose: () => void;
};
export default function TagMenu({ from, head, has, why, noPins, on, onClose }: TagMenuProps) {
  return (
    <WordMenu
      from={from}
      label={noPins ? "ติดท่าและการกระทำ" : "ติดท่า การกระทำ และเสร็จ"}
      width={noPins ? 1130 : 1010}
      most={600}
      onClose={onClose}
    >
      <div className={"tgm roomy" + (noPins ? " duo" : "")} data-tg-menu>
        <section>
          <h3>
            <IcPose size={15} />
            ท่า
            <small>{head}</small>
          </h3>
          <PosePick now={has.pose && mainPose(has.pose.name)} why={why} onPick={on.pose} about={false} />
          {has.pose && <FormPick pose={has.pose.name} why={why} onForm={on.form} onKind={on.kind} />}
          {!noPins && (
            <>
              <h3>
                <IcFinish size={15} />
                เสร็จ
              </h3>
              <PinPick have={has.pins.map(pinName)} onPick={on.pin} />
            </>
          )}
        </section>
        <section>
          <h3>
            <IcAct size={15} />
            การกระทำ
          </h3>
          <ActPick have={has.acts.map((a) => a.name).join("|")} why={why} onPick={on.act} />
        </section>
      </div>
    </WordMenu>
  );
}
