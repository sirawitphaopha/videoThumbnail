/* แถบปุ่มล่างของหน้าต่างดึงข้อมูลจากรหัส ดึง หยุดชั่วคราว ดึงต่อ ยกเลิก ปิด ยืนยัน กับคำเตือนปกที่ต้องจับคู่เอง · แยกจาก JavBatchDialog.tsx (BUGS ข้อ 761) */
import { IbPause, IbPlay, IbTick, IcClose, IcDownload } from "../../components/icons";
import { Keep } from "../../components/ui";
import { waitWhy } from "../settings/coverState";
import { clock, useSeconds } from "../../components/Elapsed";
import { leftText } from "./javBatchCalc";
import type { JavBatch } from "./useJavBatch";

/** ข้อความบนปุ่มดึงตอนกำลังดึงหลายเรื่อง เวลาที่เหลือคิดจากเวลาเฉลี่ยของเรื่องที่ดึงจบแล้ว (BUGS ข้อ 580.4)
    เวลาเดินในชิ้นนี้ชิ้นเดียว เดิมเดินที่หน้าต่าง ทุกวินาทีวาดใหม่ทั้งตาราง (ข้อ 1424.1) */
function ProgText({ prog }: { prog: NonNullable<JavBatch["prog"]> }) {
  const sec = useSeconds(prog.t0),
    left = leftText(prog, sec);
  return <>{`ดึงเรื่องที่ ${prog.n} จาก ${prog.total} ผ่านไป ${clock(sec)}${left && " " + left}`}</>;
}

export default function BatchFoot(p: { b: JavBatch; onClose: () => void; onDrop: () => void; onConfirm: () => void }) {
  const { b } = p;
  const { rows, running, saving, prog, paused, fetchAll } = b;
  const readyCount = rows.filter((r) => r.checked && r.meta).length;
  const checkedCount = rows.filter((r) => r.checked && r.code.trim()).length;
  // กันที่ปุ่มเท่าข้อความยาวสุดของรอบนี้ ตัวเลขเปลี่ยนแล้วปุ่มไม่หดขยาย (docs/claude/design-text-ui.md ปุ่มที่ข้อความเปลี่ยนตามสถานะ)
  const progGhost = prog
    ? [`ดึงเรื่องที่ ${prog.total} จาก ${prog.total} ผ่านไป 00:00 เหลือราว 00 นาที`.replace(/\d/g, "0")]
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
            ? saving
              ? "กำลังบันทึก รอให้เสร็จก่อน"
              : "กำลังดึงข้อมูล รอให้เสร็จก่อน"
            : !rows.length
              ? "กำลังแกะรหัสจากชื่อไฟล์"
              : checkedCount === 0
                ? "ยังไม่ได้ติ๊กเลือกเรื่องที่จะดึง"
                : undefined
        }
        onClick={() => {
          if (!running && checkedCount > 0) fetchAll();
        }}
        data-jav-fetch
      >
        {prog ? (
          <Keep all={progGhost} icon={<IcDownload size={14} />}>
            <ProgText prog={prog} />
          </Keep>
        ) : paused ? (
          <>
            <IbPlay size={14} />
            {`ดึงต่อ เรื่องที่ ${paused.n} จาก ${paused.total}`}
          </>
        ) : (
          <>
            <IcDownload size={14} />
            ดึงข้อมูลเรื่องที่เลือก
          </>
        )}
      </button>
      {/* ยกเลิกทิ้งข้อมูลที่ดึงมา ถามก่อน · หยุดชั่วคราวไม่ทิ้งอะไร (BUGS ข้อ 1448) */}
      {(prog || (paused && !saving)) && (
        <button type="button" className="btn btn-ghost" onClick={p.onDrop} data-jav-cancel>
          <IcClose size={13} />
          ยกเลิกการดึง
        </button>
      )}
      {/* ระหว่างดึงหลายเรื่อง ปุ่มปิดเป็นปุ่มหยุดชั่วคราว (BUGS ข้อ 580.4) */}
      {prog ? (
        <button
          type="button"
          className="btn btn-ghost"
          title="หยุดทันที เรื่องที่ได้แล้วไม่หาย กดดึงต่อได้"
          onClick={b.pause}
          data-jav-pause
        >
          <IbPause size={13} />
          หยุดชั่วคราว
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
        {saving ? (
          <Keep all={[`กำลังบันทึกเรื่องที่ ${saving.total} จาก ${saving.total}`]} icon={<IbTick size={14} />}>
            กำลังบันทึกเรื่องที่ {saving.n} จาก {saving.total}
          </Keep>
        ) : (
          <>
            <IbTick size={14} />
            ยืนยันที่เลือก ({readyCount})
          </>
        )}
      </button>
    </>
  );
}
