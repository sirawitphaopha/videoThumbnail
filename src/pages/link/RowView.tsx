/* แถวของตารางตรวจผลจับคู่ปก วางช่องติ๊ก หนัง รูป เหตุผล ปุ่ม (แยกจาก LinkPage.tsx BUGS ข้อ 161 ชุด 3)
   แต่ละช่องอยู่ RowTick RowPick RowActs ของใช้ร่วมอยู่ rowShared (ข้อ 840.1) */
import HoverBig from "../../components/HoverBig";
import { thumbUrl } from "../../lib/api/index";
import RowActs from "./RowActs";
import RowPick from "./RowPick";
import RowTick from "./RowTick";
import { PILL, baseName } from "./linkUtil";
import type { RowProps } from "./rowShared";

export function RowView(p: RowProps) {
  const { r } = p;
  return (
    <div
      className={"lkrow " + r.status + (p.over ? " over" + (p.over.bad ? " bad" : "") : "")}
      data-link-row={r.id}
      data-link-status={r.status}
    >
      <RowTick {...p} />
      <div className="lpick">
        {p.coverThumb ? (
          <HoverBig src={thumbUrl(p.coverThumb)} name={"ปกที่มีอยู่ของ " + r.title}>
            <img
              className="lthumb"
              src={thumbUrl(p.coverThumb) ?? undefined}
              alt="ปกที่เรื่องนี้มีอยู่"
              loading="lazy"
              draggable={false}
            />
          </HoverBig>
        ) : (
          <span className="lthumb none">ไม่มีปก</span>
        )}
        <div className="lname">
          <b title={r.title}>{r.title}</b>
          <span className="fn" title={r.movie}>
            {baseName(r.movie)}
          </span>
        </div>
      </div>
      <div className="larrow" aria-hidden="true">
        →
      </div>
      <RowPick {...p} />
      {/* เหตุผลสองท่อน (… แต่อีกแนว…) ขึ้นบรรทัดใหม่ตรงคำว่า แต่ ไม่ตัดกลางวลี (BUGS ข้อ 174.15 · เดิมตัดเป็น แต่อีกแนว / ไม่มีปีในชื่อรูป) */}
      <div>
        <span className={"pill " + PILL[r.status]} data-link-reason style={{ whiteSpace: "pre-line" }}>
          {r.reason.replace(" แต่", "\nแต่")}
        </span>
      </div>
      <RowActs {...p} />
    </div>
  );
}
