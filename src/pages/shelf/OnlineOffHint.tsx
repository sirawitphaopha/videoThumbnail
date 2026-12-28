/* ข้อความผิดพลาดจากฝั่ง Rust ตอนปิดการออกเน็ต มีปุ่มพาไปหน้าตั้งค่า หัวข้อคลังหนังผู้ใหญ่ที่มีสวิตช์ (BUGS ข้อ 427 พี่กัน "ก็ให้มีปุ่มกดไปตั้งค่าเลย")
   ข้อความอื่นแสดงแบบเดิม */
import { IcSettings } from "../../components/icons";

export const isOnlineOff = (err: string) => err.includes("ปิดการออกเน็ต");

export default function OnlineOffHint(p: { err: string; onSettings?: () => void }) {
  if (!isOnlineOff(p.err) || !p.onSettings) return <span className="toolbad">{p.err}</span>;
  return (
    <span className="jl-offhint" data-online-off>
      <span className="toolbad">{p.err}</span>
      <button type="button" className="btn btn-ghost btn-sm" onClick={p.onSettings} data-online-off-go>
        <IcSettings size={13} />
        ไปตั้งค่า
      </button>
    </span>
  );
}
