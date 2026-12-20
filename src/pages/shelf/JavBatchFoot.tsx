/* แถบปุ่มล่างของหน้าต่างดึงข้อมูลจากรหัส ดึง หยุด ปิด ยืนยัน กับคำเตือนปกที่ต้องจับคู่เอง · แยกจาก JavBatchDialog.tsx (BUGS ข้อ 761) */
import { IbTick, IcClose, IcDownload, IcStop } from "../../components/icons";
import { Keep } from "../../components/ui";
import { waitWhy } from "../settings/coverState";
import type { JavBatch } from "./useJavBatch";

export default function BatchFoot(p: { b: JavBatch; onClose: () => void; onConfirm: () => void }) {
  const { b } = p;
  const { rows, running, prog, stopping, fetchAll } = b;
  const readyCount = rows.filter((r) => r.checked && r.meta).length;
  const checkedCount = rows.filter((r) => r.checked && r.code.trim()).length;
  // ข้อความบนปุ่มดึงตอนกำลังดึงหลายเรื่อง เวลาที่เหลือคิดจากเวลาเฉลี่ยของเรื่องที่ดึงจบแล้ว (BUGS ข้อ 580.4)
  const progText = (() => {
    if (!prog) return "";
    const now = Math.max(b.now, prog.t0);
    const mmss = (ms: number) => {
      const s = Math.max(0, Math.floor(ms / 1000));
      return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    };
    let left = "";
    if (prog.n > 1) {
      const avg = prog.doneMs / (prog.n - 1);
      const cur = now - (prog.t0 + prog.doneMs);
      const rem = Math.max(0, avg * (prog.total - prog.n + 1) - cur);
      left = rem < 60000 ? " เหลือไม่ถึงนาที" : ` เหลือราว ${Math.round(rem / 60000)} นาที`;
    }
    return `ดึงเรื่องที่ ${prog.n} จาก ${prog.total} ผ่านไป ${mmss(now - prog.t0)}${left}`;
  })();
  // กันที่ปุ่มเท่าข้อความยาวสุดของรอบนี้ ตัวเลขเปลี่ยนแล้วปุ่มไม่หดขยาย (docs/claude/design-text-ui.md ปุ่มที่ข้อความเปลี่ยนตามสถานะ)
  const progGhost = prog
    ? [`ดึงเรื่องที่ ${prog.total} จาก ${prog.total} ผ่านไป 00:00 เหลือราว 00 นาที`.replace(/\d/g, "0"), "กำลังหยุดหลังเรื่องที่ดึงอยู่…"]
    : [];
  // เรื่องที่เลือกไว้และได้ปกแล้ว แต่ระบบไม่มั่นใจ กดยืนยันแล้วได้แค่ข้อมูล บอกก่อนกด (BUGS ข้อ 761)
  const hold = rows.filter((r) => r.checked && r.meta && r.cover && !r.cover.nowPrinting && waitWhy(r.cover)).length;
  return (
    <>
      {/* ปุ่มที่กดไม่ได้จางและบอกเหตุผล (BUGS ข้อ 369.6) */}
      <button
        type="button"
        className={"btn " + (running || checkedCount === 0 ? "btn-wait" : "btn-ghost")}
        style={{ marginRight: "auto" }}
        aria-disabled={running || checkedCount === 0 || undefined}
        title={
          running
            ? "กำลังดึงข้อมูล รอให้เสร็จก่อน"
            : !rows.length
              ? "กำลังแกะรหัสจากชื่อไฟล์"
              : checkedCount === 0
                ? "ยังไม่ได้ติ๊กเลือกเรื่องที่จะดึง"
                : undefined
        }
        onClick={() => {
          if (!running && checkedCount > 0) void fetchAll();
        }}
      >
        {prog ? (
          <Keep all={progGhost} icon={<IcDownload size={14} />}>
            {stopping ? "กำลังหยุดหลังเรื่องที่ดึงอยู่…" : progText}
          </Keep>
        ) : (
          <>
            <IcDownload size={14} />
            {running ? "กำลังดึงข้อมูล…" : "ดึงข้อมูลเรื่องที่เลือก"}
          </>
        )}
      </button>
      {/* ระหว่างดึงหลายเรื่อง ปุ่มปิดเป็นปุ่มหยุดดึง จบหลังเรื่องที่กำลังดึง แล้วกลับเป็นปุ่มปิด (BUGS ข้อ 580.4 · ไอคอนข้อ 580.6) */}
      {prog ? (
        <button
          type="button"
          className={"btn " + (stopping ? "btn-wait" : "btn-ghost")}
          aria-disabled={stopping || undefined}
          title={stopping ? "รอเรื่องที่กำลังดึงอยู่จบก่อน" : "หยุดหลังเรื่องที่กำลังดึงอยู่ เรื่องที่ได้แล้วยังเลือกบันทึกได้"}
          onClick={() => {
            if (!stopping) {
              b.halt();
            }
          }}
          data-jav-stop
        >
          <Keep all={["หยุดดึง", "กำลังหยุด…"]} icon={<IcStop size={13} />}>
            {stopping ? "กำลังหยุด…" : "หยุดดึง"}
          </Keep>
        </button>
      ) : (
        <button
          type="button"
          className={"btn " + (running ? "btn-wait" : "btn-ghost")}
          aria-disabled={running || undefined}
          title={running ? "กำลังบันทึก รอให้เสร็จก่อน" : undefined}
          onClick={() => {
            if (!running) p.onClose();
          }}
          data-jav-close
        >
          <IcClose size={13} />
          ปิด
        </button>
      )}
      {hold > 0 && (
        <span
          className="small jbatch-hold"
          role="status"
          data-jav-hold
        >{`ปก ${hold} เรื่องระบบไม่มั่นใจ ยืนยันแล้วได้แค่ข้อมูล กดตั้งค่าปกในแถวนั้นเพื่อจับคู่เอง`}</span>
      )}
      {/* ไม่มีรายการพร้อมบันทึกหรือกำลังทำงาน ปุ่มจางและบอกเหตุผลตอนชี้ (BUGS ข้อ 368 เดิมใช้ disabled ปุ่มยังเป็นสีชมพูเข้มเหมือนกดได้) */}
      <button
        type="button"
        className={"btn " + (running || readyCount === 0 ? "btn-wait" : "btn-main")}
        aria-disabled={running || readyCount === 0 || undefined}
        title={
          running
            ? "กำลังทำงาน รอให้เสร็จก่อน"
            : readyCount === 0
              ? "ยังไม่มีเรื่องที่เลือกและดึงข้อมูลแล้ว ดึงข้อมูลก่อนจึงบันทึกได้"
              : undefined
        }
        onClick={() => {
          if (!running && readyCount > 0) p.onConfirm();
        }}
        data-jav-confirm
      >
        <IbTick size={14} />
        ยืนยันที่เลือก ({readyCount})
      </button>
    </>
  );
}
