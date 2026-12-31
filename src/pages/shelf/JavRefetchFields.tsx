/* ดึงข้อมูลจากเว็บทับเฉพาะช่องที่เลือก ในหน้าแก้ไขข้อมูลหนังผู้ใหญ่ (BUGS ข้อ 518.2)
   พี่กันสั่ง "สามารถดึงมาทับใหม่ได้เฉพาะบางเรื่อง แบบเรื่องนี้ขอดึงเฉพาะชื่อนักแสดง"
   ดึงแล้วเติมลงฟอร์มให้เห็นก่อน ช่องที่ไม่ได้เลือกอยู่ตามเดิม ยังไม่บันทึกจนกว่าจะกดบันทึก
   คำสั่ง jav_fetch_one ไม่เขียนคลัง คืนข้อมูลกลับมาอย่างเดียว */
import { useState } from "react";
import { javApi, type JavMeta } from "../../lib/api";
import { useSay } from "../../components/Say";
import { IcRefresh } from "../../components/icons";

export type RefetchField =
  "title" | "date" | "studio" | "series" | "actresses" | "director" | "tags" | "runtime" | "rating" | "plot" | "cover";

export const REFETCH_FIELDS: { id: RefetchField; label: string }[] = [
  { id: "title", label: "ชื่อเรื่อง" },
  { id: "date", label: "วันวางขาย" },
  { id: "studio", label: "ค่าย" },
  { id: "series", label: "ซีรีส์" },
  { id: "actresses", label: "นักแสดง" },
  { id: "director", label: "ผู้กำกับ" },
  { id: "tags", label: "แท็ก" },
  { id: "runtime", label: "ความยาว" },
  { id: "rating", label: "คะแนน" },
  { id: "plot", label: "เรื่องย่อ" },
  { id: "cover", label: "ลิงก์ปก" },
];

export default function JavRefetchFields(p: {
  movieId: string;
  code: string;
  onGot: (meta: JavMeta, fields: RefetchField[]) => void;
}) {
  const { say, said } = useSay();
  const [pick, setPick] = useState<RefetchField[]>([]);
  const [busy, setBusy] = useState(false);
  const code = p.code.trim();
  const why = busy ? "กำลังดึงข้อมูล รอสักครู่" : !code ? "ใส่รหัสหนังก่อน" : pick.length === 0 ? "เลือกช่องที่จะดึงก่อน" : "";
  const toggle = (id: RefetchField) => setPick((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]));
  const run = async () => {
    if (why) return;
    setBusy(true);
    try {
      // ดึงใหม่จากเว็บ ไม่ใช้แคช
      const got = await javApi.fetchOne(p.movieId, code, true);
      p.onGot(got, pick);
      say({ kind: "ok", title: "ดึงทับช่องที่เลือกแล้ว", detail: "ตรวจในฟอร์มแล้วกดบันทึก" });
    } catch (e) {
      say({ kind: "bad", title: "ดึงข้อมูลไม่สำเร็จ", detail: String(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="javfld" data-jav-refetch>
      <span>ดึงจากเว็บทับเฉพาะช่องที่เลือก</span>
      <div className="javchips" style={{ alignItems: "center" }}>
        {REFETCH_FIELDS.map((f) => {
          const on = pick.includes(f.id);
          return (
            <button
              key={f.id}
              type="button"
              className={"javchip pick" + (on ? " act fav" : "")}
              aria-pressed={on}
              data-refetch-field={f.id}
              onClick={() => toggle(f.id)}
            >
              {f.label}
            </button>
          );
        })}
        <button
          type="button"
          className={"btn btn-sm " + (why ? "btn-wait" : "btn-main")}
          style={{ marginLeft: "auto" }}
          aria-disabled={!!why || undefined}
          title={why || undefined}
          data-refetch-run
          onClick={() => void run()}
        >
          <IcRefresh size={13} />
          {busy ? "กำลังดึง…" : "ดึงทับ"}
        </button>
      </div>
      {said}
    </div>
  );
}
