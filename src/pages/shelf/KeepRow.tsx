/* จำนวนการ์ดต่อแถวเปลี่ยน (เปิดปิดแผงขวา ขยายหน้าต่าง เปลี่ยนขนาดปก) การ์ดที่ดูอยู่อยู่ระดับเดิมบนจอตั้งแต่เฟรมแรก (BUGS ข้อ 1012.3)
   เดิมชั้นจัดแถวใหม่ก่อน แล้ว useKeepSel.ts ค่อยเลื่อนกลับในเฟรมถัดไป ช่วงนั้นจออยู่ผิดที่ การ์ดที่ดูอยู่ถูกทิ้ง พอเลื่อนกลับต้องสร้างใหม่ทั้งจอ
   ยึดเรื่องที่เลือก ไม่ได้เลือกหรือเลื่อนพ้นจอไปแล้วยึดใบแรกที่เห็น
   เป็นคลาสเพราะต้องจดตำแหน่งก่อนหน้าจอเปลี่ยน getSnapshotBeforeUpdate เป็นทางเดียวที่ React เปิดให้ทำตรงนั้น (BUGS ข้อ 1048) */
import { Component, type RefObject } from "react";
import { scrollQuiet } from "../../components/ovbar/ovCalc";
import { scrollerOf } from "../../lib/nearRows";

type Props = { root: RefObject<HTMLElement | null>; per: number; sel: string | null };
type Mark = { card: HTMLElement; top: number } | null;

/** วางเป็นลูกของชั้น ทำงานก่อนตัวจัดแถวของชั้น เลื่อนให้ตรงก่อนแล้วค่อยหาว่าแถวไหนอยู่บนจอ */
export default class KeepRow extends Component<Props> {
  // จัดแถวใหม่แล้วไม่รู้ว่าเดิมอยู่ตรงไหน จึงจดตอนนี้ หน้าจอยังเป็นของเดิม
  getSnapshotBeforeUpdate(was: Props): Mark {
    const { root, per, sel } = this.props;
    if (was.per === per || !root.current?.clientWidth) return null;
    const sc = scrollerOf(root.current)?.getBoundingClientRect();
    if (!sc) return null;
    const seen = Array.from(root.current.querySelectorAll<HTMLElement>(":scope > [data-mid]"))
      .map((card) => ({ card, r: card.getBoundingClientRect() }))
      .filter(({ r }) => r.bottom > sc.top && r.top < sc.bottom);
    const hit = seen.find(({ card }) => card.dataset.mid === sel) ?? seen[0];
    return hit ? { card: hit.card, top: hit.r.top } : null;
  }
  componentDidUpdate(_was: Props, _state: unknown, mark: Mark) {
    // จำนวนต่อแถวเท่าเดิมไม่มีอะไรต้องเลื่อน ออกก่อนหากล่องเลื่อน การหาบังคับให้คิดสไตล์ทั้งหน้าใหม่ (BUGS ข้อ 1447)
    if (!mark?.card.isConnected) return;
    const root = this.props.root.current,
      sc = root && scrollerOf(root);
    if (!sc) return;
    const d = mark.card.getBoundingClientRect().top - mark.top;
    if (Math.abs(d) > 1) scrollQuiet(sc, sc.scrollTop + d);
  }
  render() {
    return null;
  }
}
