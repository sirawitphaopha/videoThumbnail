/* แถวประวัติในแผงนักแสดง อายุ ส่วนสูง สัดส่วน คัพ ช่วงที่เล่น กับป้ายผลตรวจชื่อ
   แยกจาก JavActressProfile.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 841) เนื้อโค้ดเดิม */
import { IbTick } from "../../components/icons";
import { ageOf, fmtBirth } from "../../lib/actressProfiles";
import type { ActressProfile } from "../../lib/api";
import { englishReading, judgeName, type NameVerdict } from "../../lib/kana";
import { bloodLabel, periodLabel, periodsOf, zodiacLabel, zodiacOf } from "../../lib/zodiac";
import { aliasRomans } from "./profileFields";

/** ป้ายผลตรวจชื่อต่อท้ายตัวอ่าน เขียวมีเครื่องหมายถูกเมื่อตรง ส้มเมื่อต้องดู (BUGS ข้อ 584.225) */
const MARK: Record<NameVerdict, string> = {
  ok: "ชื่อถูก",
  alias: "ชื่อเก่าของคนนี้",
  swapped: "ลำดับชื่อสลับ",
  spelling: "สะกดต่างจากตัวอ่าน",
  unsplit: "ชื่อติดกัน",
  unknown: "",
};
function NameMark({ v }: { v: NameVerdict }) {
  if (!MARK[v]) return null;
  const sure = v === "ok" || v === "alias";
  return (
    <span className={"jav-namemark " + (sure ? "sure" : "check")} data-jav-namemark={v}>
      {sure && <IbTick size={11} />}
      {MARK[v]}
    </span>
  );
}

/** แถวที่มีข้อมูล ชื่อช่องกับค่า */
function rowsOf(name: string, prof: ActressProfile): [string, string][] {
  const age = ageOf(prof.birth);
  const size =
    prof.bust || prof.waist || prof.hip ? `B${prof.bust || "-"} W${prof.waist || "-"} H${prof.hip || "-"}` : "";
  // ชื่อเล่น ราศี ช่วงที่เล่นทุกช่วง วันเดบิวต์ ชื่ออื่นพร้อมป้าย (BUGS ข้อ 584.185) · ประวัติเก่าไม่มีช่องเหล่านี้ ใช้ค่าเดิม
  return (
    [
      // ตัวอ่านคานะคู่ตัวอ่านอังกฤษ นามสกุลก่อน (BUGS ข้อ 584.224 พี่กัน "ตัวอ่านอยู่ไหน")
      ["ตัวอ่าน", prof.kana ? `${prof.kana} (${englishReading(prof.kana, name, prof.roman)})` : ""],
      // ป้ายผลตรวจชื่อแสดงต่อท้ายแถวตัวอ่าน ด้านล่าง (ข้อ 584.225)
      ["ชื่อเล่น", (prof.nicknames ?? []).join(", ")],
      ["อายุ", age != null ? `${age} ปี (เกิด ${fmtBirth(prof.birth)})` : ""],
      [
        "ราศี",
        (() => {
          const z = zodiacOf(prof);
          return z ? zodiacLabel(z) : "";
        })(),
      ],
      ["ส่วนสูง", prof.height ? `${prof.height} ซม.` : ""],
      ["สัดส่วน", size],
      ["คัพ", prof.cup],
      ["กรุ๊ปเลือด", bloodLabel(prof.blood)],
      ["บ้านเกิด", prof.hometown],
      ["สังกัด", prof.agency],
      ["ช่วงที่เล่น", periodLabel(periodsOf(prof))],
      [
        "เดบิวต์",
        [prof.debutDate ? fmtBirth(prof.debutDate) : "", prof.debut.replace(/（[^（]*）\s*$/, "")]
          .filter(Boolean)
          .join("  "),
      ],
    ] as [string, string][]
  ).filter(([, v]) => v);
}

export default function JavActressBox({ name, prof }: { name: string; prof: ActressProfile }) {
  // ผลตรวจชื่อในคลังเทียบตัวอ่านกับชื่อโรมันของเว็บ ตัวเดียวกับหน้าต่างดึง (ข้อ 584.225 พี่กัน "ใส่เครื่องหมายที่ยืนยันชื่อถูกไหม")
  const verdict = prof.kana ? judgeName(name, prof.kana, prof.roman, aliasRomans(prof)).verdict : null;
  const rows = rowsOf(name, prof);
  if (!rows.length)
    return (
      <div className="small" style={{ color: "var(--txt3)" }}>
        หน้าเว็บของคนนี้ยังไม่มีข้อมูลรูปร่าง
      </div>
    );
  return (
    // แถวประวัติอยู่ในกรอบ ปุ่มเก็บรูปอยู่นอกกรอบ (BUGS ข้อ 584.215 พี่กัน "ใส่กรอบ")
    <div className="javact-prof-box" data-jav-act-prof-box>
      {rows.map(([k, v]) => (
        <div key={k} className="javact-prof-row">
          <span>{k}</span>
          <b>
            {v}
            {k === "ตัวอ่าน" && verdict && <NameMark v={verdict} />}
          </b>
        </div>
      ))}
    </div>
  );
}
