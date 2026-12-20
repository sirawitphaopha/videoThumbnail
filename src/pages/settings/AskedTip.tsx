/* ปุ่มหมายเหตุบอกความหมายของเครื่องหมายหน้าชื่อเว็บที่ถาม · ใช้ที่แถบบนของหน้าตรวจทานปกกับหน้าต่างดึงปก (BUGS ข้อ 780) */
import InfoTip from "../../components/InfoTip";
import { tip } from "../../lib/tips";

const ASKED_TIP = tip("JavCoverCands.ASKED_TIP");

export default function AskedTip() {
  return (
    <span className="small jcov-legend" data-jcov-legend>
      เครื่องหมายหน้าชื่อเว็บ <InfoTip title="เครื่องหมายหน้าชื่อเว็บ" tip={ASKED_TIP} />
    </span>
  );
}
