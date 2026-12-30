/* เลือกหลายเรื่องก่อนดึงปกใหม่ (BUGS ข้อ 783 783.1) · ปุ่มบนแถบบน กับแผ่นใสคลุมการ์ดตอนเปิดโหมดเลือก */
import { IbSelect, IbTick, IcClose } from "../../components/icons";
import { Keep } from "../../components/ui";
import { kb } from "../../lib/popup";
import type { CoverRec } from "../../lib/api";
import type { CoverPick } from "./useCoverPick";

/** ข้อความสองแบบของปุ่มเดียวกัน กันที่ไว้เท่าแบบยาว กดแล้วของข้าง ๆ ไม่ขยับ (BUGS ข้อ 796) */
const TOGGLE = ["เลือกหลายเรื่อง", "เลิกเลือก"];

/** ปุ่มเปิดปิดโหมดเลือก · เปิดแล้วมีช่องเลือกทั้งหมดที่ตัวกรองแสดงอยู่ · ใช้ทั้งหน้าปกหนังผู้ใหญ่กับชั้นคลังหนังผู้ใหญ่ (BUGS ข้อ 1424.2)
    hint เปิดแล้วทำอะไรได้ · mark ชื่อป้ายให้ตัวตรวจหา */
export function PickBar({
  pick,
  shown,
  hint,
  mark,
}: {
  pick: Pick<CoverPick, "on" | "all" | "open" | "close" | "toggleShown">;
  shown: number;
  hint: string;
  mark: string;
}) {
  if (!pick.on)
    return (
      <button
        type="button"
        className="btn btn-sm btn-ghost"
        onClick={pick.open}
        title={hint}
        {...{ [`data-${mark}-pickmode`]: "off" }}
      >
        <Keep all={TOGGLE} icon={<IbSelect size={13} />}>
          เลือกหลายเรื่อง
        </Keep>
      </button>
    );
  return (
    <>
      <button
        type="button"
        className="btn btn-sm btn-ghost"
        onClick={pick.close}
        title="ล้างที่เลือกไว้ กลับไปกดปุ่มในการ์ดได้ตามเดิม"
        {...{ [`data-${mark}-pickmode`]: "on" }}
      >
        <Keep all={TOGGLE} icon={<IcClose size={13} />}>
          เลิกเลือก
        </Keep>
      </button>
      <span
        className="chk jcov-pick"
        aria-checked={pick.all}
        title="เลือกทุกเรื่องที่ตัวกรองแสดงอยู่"
        {...kb(pick.toggleShown)}
        role="checkbox"
        {...{ [`data-${mark}-pickall`]: "" }}
      >
        <span className={"cbx " + (pick.all ? "on" : "off")}>{pick.all && <IbTick size={11} />}</span>
        เลือกทั้งหมดที่แสดง ({shown})
      </span>
    </>
  );
}

/** คลุมทั้งการ์ด กดตรงไหนก็เลือก ปุ่มในการ์ดกดไม่โดน · ป้ายทับตรงปุ่มดึงปกใหม่พอดี การ์ดไม่ขยับ */
export function PickOver({ rec, pick }: { rec: CoverRec; pick: CoverPick }) {
  if (!pick.on) return null;
  const on = pick.has(rec);
  return (
    <button
      type="button"
      className={"jcov-over" + (on ? " on" : "")}
      aria-pressed={on}
      aria-label={`เลือก ${rec.code} ไว้ดึงปกใหม่`}
      onClick={() => pick.toggle(rec)}
      data-jcov-pick
    >
      <span>
        {on ? <IbTick size={13} /> : <IbSelect size={13} />}
        {on ? "เลือกแล้ว" : "กดเพื่อเลือก"}
      </span>
    </button>
  );
}
