/* ประวัติรุ่นของตัวแปลงที่แนบมา ท้ายหัวข้อตัวแปลงเสียง (BUGS ข้อ 159) ตารางอยู่ VersionHistory.tsx ข้อมูลอยู่ encHistoryData.ts */
import VersionHistory from "./VersionHistory";
import { ENC_HISTORY } from "./encHistoryData";

export default function EncHistory() {
  return (
    <div data-enc-history>
      <VersionHistory
        title="ประวัติรุ่นของตัวแปลงที่แนบมา"
        note="รุ่นที่แนบมากับโปรแกรมเปลี่ยนเมื่อไหร่ เรียงจากครั้งล่าสุดลงไป"
        rows={ENC_HISTORY}
      />
    </div>
  );
}
