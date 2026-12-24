/* ปุ่มคะแนนข้างปุ่มจุดต่าง กดครั้งแรกวัดแล้วเปิดกราฟ กดอีกครั้งซ่อนกราฟ งานที่วัดอยู่เดินต่อ (แผน encode ชั้น 4.2) */
import { IcGauge } from "../../../components/icons/encode";
import type { Scoring } from "./useScore";

export default function ScoreButton({ score: { open, off, run, busy, show, hide } }: { score: Scoring }) {
  const stuck = !open && !run && !busy ? off : null;
  return (
    <button
      type="button"
      className={"btn btn-sm " + (stuck ? "btn-wait" : open ? "btn-ok" : "btn-ghost")}
      aria-pressed={open}
      aria-disabled={!!stuck || undefined}
      title={stuck ?? (open ? "ซ่อนกราฟคะแนน" : "วัดว่าทั้งไฟล์เหมือนต้นฉบับแค่ไหน แล้วหาเฟรมที่แย่สุดให้")}
      onClick={() => !stuck && (open ? hide() : show())}
      {...(open ? { "data-score-hide": "" } : { "data-score-go": "" })}
    >
      <IcGauge size={14} />
      คะแนน
    </button>
  );
}
