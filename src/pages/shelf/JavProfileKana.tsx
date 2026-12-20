/* แถวตัวอ่านในหน้าต่างตรวจประวัติ บอกว่าชื่อในคลังตรงตัวอ่านของเว็บไหม (BUGS ข้อ 584.133.1 584.190)
   แยกจาก JavProfileReview.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 841) เนื้อโค้ดเดิม */
import { IbSwap } from "../../components/icons";
import type { ActressProfile } from "../../lib/api";
import { englishReading, judgeName } from "../../lib/kana";
import { aliasRomans } from "./profileFields";

export default function JavProfileKana(p: { who: string; got: ActressProfile; flipOn: boolean; onFlip: () => void }) {
  const { who, got } = p;
  const j = judgeName(who, got.kana, got.roman, aliasRomans(got));
  const txt = !who
    ? "เลือกนักแสดงก่อนจึงตรวจชื่อได้"
    : j.verdict === "ok"
      ? `ชื่อในคลัง ${who} ตรงตัวอ่าน นามสกุลก่อนถูกแล้ว`
      : j.verdict === "swapped"
        ? `ชื่อในคลัง ${who} สลับลำดับ บันทึกแล้วเรียงเป็น ${got.roman || "นามสกุลก่อน"} ทั้งคลัง`
        : j.verdict === "unsplit"
          ? `ชื่อในคลัง ${who} ติดกันเป็นคำเดียว ควรแบ่งเป็น ${got.roman || "นามสกุล ชื่อ"}`
          : j.verdict === "alias"
            ? `ชื่อในคลัง ${who} เป็นชื่ออื่นของ ${got.roman || got.kanji} บนเว็บ คนเดียวกัน`
            : j.verdict === "spelling"
              ? `ชื่อในคลัง ${who} สะกดต่างจากตัวอ่าน ตัวอ่านเป็น ${j.fromKana}`
              : "";
  return (
    <div className={"jprof-kana " + j.verdict} data-profile-kana={j.verdict}>
      <span className="jprof-k">ตัวอ่าน</span>
      <span>
        <b>{got.kana}</b> ({englishReading(got.kana, who, got.roman)})
      </span>
      {txt && <span className="jprof-judge">{txt}</span>}
      {(j.verdict === "spelling" || j.verdict === "unknown") && who.trim().split(/\s+/).length === 2 && (
        <button
          type="button"
          className="btn btn-ghost btn-xs"
          title={p.flipOn ? "ยกเลิก คงลำดับชื่อเดิม" : "เรียงชื่อนี้กลับลำดับทุกเรื่องในคลังตอนบันทึก"}
          onClick={p.onFlip}
          data-profile-flip
        >
          <IbSwap size={12} />
          {p.flipOn ? `ไม่สลับ (จะเรียงเป็น ${who.trim().split(/\s+/).reverse().join(" ")})` : "สลับนามสกุล"}
        </button>
      )}
    </div>
  );
}
