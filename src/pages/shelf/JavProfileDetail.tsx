/* รายละเอียดเต็มของประวัติที่อ่านได้ในหน้าต่างดึงหลายคน (BUGS ข้อ 584.200 พี่กัน "กดดูรายละเอียดตัวเต็มได้")
   ช่องเดียวกับหน้าต่างตรวจทีละคน (JavProfileReview.tsx) ใช้ตัวแสดงช่องตัวเดียวกัน · ดูอย่างเดียว ไม่บันทึก */
import Dialog from "../../components/Dialog";
import { IcClose } from "../../components/icons";
import type { ActressProfile } from "../../lib/api";
import { englishReading } from "../../lib/kana";
import { KEYS, LABEL, show } from "./JavProfileReview";

export default function JavProfileDetail(p: { name: string; profile: ActressProfile; onClose: () => void }) {
  const pf = p.profile;
  const rows = KEYS.map((k) => [LABEL[k], show(pf, k)] as const).filter(([, v]) => v);
  return (
    <Dialog open onClose={p.onClose} title={`ประวัติจาก minnano-av ${pf.kanji}${pf.roman ? ` (${pf.roman})` : ""}`} width={560}
      actions={<button type="button" className="btn btn-ghost btn-sm" onClick={p.onClose} data-jav-prof-detail-close><IcClose size={12} />ปิด</button>}>
      <div className="jpd-list" data-jav-prof-detail-list>
        <div className="jpd-row"><span className="jpd-k">ชื่อในคลัง</span><span className="jpd-v">{p.name}</span></div>
        {pf.kana && <div className="jpd-row"><span className="jpd-k">ตัวอ่าน</span><span className="jpd-v">{pf.kana} ({englishReading(pf.kana, p.name, pf.roman)})</span></div>}
        {rows.map(([k, v]) => <div key={k} className="jpd-row"><span className="jpd-k">{k}</span><span className="jpd-v">{v}</span></div>)}
      </div>
    </Dialog>
  );
}
