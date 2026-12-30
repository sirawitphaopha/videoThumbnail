/* ระหว่างดึงในหน้าต่างดึงข้อมูล แถบความคืบหน้ากับโครงจางรูปร่างเดียวกับข้อมูลจริง ได้ข้อมูลแล้วแถวไม่ขยับ (BUGS ข้อ 817)
   แถบนับเว็บที่ถามครบแล้ว แบบเดียวกับหน้าต่างดึงปก */
import Elapsed from "../../components/Elapsed";
import { FetchBar } from "../settings/CoverRefetchButtons";
import type { Step } from "./JavBatchCells";

/** ช่องข้อมูลที่จะบันทึก ตอนกำลังถามเว็บ · step ของเรื่องอื่นไม่ใช้ */
export function InfoWait({ step, t0 }: { step: Step | null; t0?: number }) {
  const at = step?.t0 ?? t0;
  return (
    <div className="jwait" role="status" data-jav-step>
      <div className="jwait-top small">
        <span>{step?.source ? `กำลังถาม ${step.source} แหล่งที่ ${step.n} จาก ${step.total}` : "กำลังเริ่มดึงข้อมูล"}</span>
        <span>ผ่านไป {at ? <Elapsed t0={at} /> : 0} วินาที</span>
      </div>
      <FetchBar n={step?.source ? step.n - 1 : 0} total={step?.total ?? 0} />
      <span className="skel jwait-line" />
      <span className="skel jwait-line short" />
      <div className="jinfo-cards" aria-hidden="true">
        {["นักแสดง", "ค่าย", "วางขาย"].map((k) => (
          <div key={k} className="jinfo-card">
            <span className="jinfo-k">{k}</span>
            <span className="skel jwait-val" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** ช่องปก ตอนยังไม่มีปกให้ดู ขนาดเท่าปกจริง */
export const CoverWait = ({ label }: { label: string }) => (
  <>
    <span className="skel jwait-cover" role="status" aria-label={label} />
    <span className="jcov-side">
      <span className="small">{label}</span>
      <span className="skel jwait-pill" />
      <span className="skel jwait-pill short" />
    </span>
  </>
);

/** ตอนเปิดหน้าต่าง ยังแกะรหัสจากชื่อไฟล์ไม่จบ ขึ้นแถวจางพร้อมจำนวนเรื่อง (BUGS ข้อ 1424 เดิมตารางว่างเฉย ๆ) */
export const RowsWait = ({ n }: { n: number }) =>
  [0, 1, 2, 3].map((k) => (
    <tr key={"wait" + k} data-jav-rows-wait>
      <td />
      <td className="jsrc" role={k ? undefined : "status"}>
        {k ? <span className="skel jwait-line" /> : `กำลังแกะรหัสจากชื่อไฟล์ ${n.toLocaleString("en")} เรื่อง`}
      </td>
      <td>
        <span className="skel jwait-pill" />
      </td>
      <td>
        <span className="skel jwait-line" />
      </td>
      <td>
        <span className="skel jwait-cover" />
      </td>
      <td />
    </tr>
  ));
