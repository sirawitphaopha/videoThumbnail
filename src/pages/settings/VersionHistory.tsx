/* ตารางประวัติรุ่น วันที่ช่องซ้าย สิ่งที่เปลี่ยนช่องขวาบรรทัดละตัว ใช้แถวแบบหัวข้อชนิดไฟล์ (.ftrow)
   ใช้ร่วมกันสองที่ ท้ายหัวข้อตัวแปลงเสียง (EncHistory.tsx BUGS ข้อ 159) และท้ายหน้าขอบคุณ (BUGS ข้อ 728.2) */
import { Phr } from "../../components/ui";
import type { EncChange, EncHistoryRow } from "./encHistoryData";

const line = (c: EncChange) =>
  `รุ่น ${c.from ? `${c.from} → ${c.to}` : `${c.to} ${c.first ?? "แนบมาครั้งแรก"}`}${c.note ? ` ${c.note}` : ""}`;

type Props = { title: string; note: string; rows: EncHistoryRow[] };

export default function VersionHistory({ title, note, rows }: Props) {
  return (
    <>
      <h4 className="imghead">{title}</h4>
      <div className="small" style={{ marginBottom: 2 }}>
        <Phr>{note}</Phr>
      </div>
      {rows.map((h) => (
        <div key={h.iso} className="ftrow" data-enc-hist={h.iso}>
          <div className="ftname">{h.date}</div>
          <div className="ftbody">
            {h.changes.map((c) => (
              <div key={c.tool + c.to} className="small" data-enc-change>
                <b style={{ color: "var(--txt)" }}>{c.tool}</b> <Phr>{line(c)}</Phr>
              </div>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}
