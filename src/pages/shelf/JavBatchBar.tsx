/* งานดึงข้อมูลที่พับไว้เบื้องหลัง แถบบนหัวชั้นบอกว่าถึงไหน หยุดหรือเปิดดูได้ กับกล่องถามก่อนปิดหน้าต่างตอนดึงอยู่ (BUGS ข้อ 1441.1)
   หยุดชั่วคราวแล้วดึงต่อจากเรื่องที่ค้าง ยกเลิกแล้วทิ้งข้อมูลที่ดึงมา (ข้อ 1448)
   พี่กัน "เราอยากให้เตือน แล้วบอกว่ายังทำงานเบื้องหลังอยู่นะ หรือจะยกเลิกเลยก็ได้" */
import { useEffect } from "react";
import Dialog from "../../components/Dialog";
import { useSeconds } from "../../components/Elapsed";
import { IbBack, IbPause, IbPlay, IbTrash, IcClose, IcDownload, IcLayers, IcSearch } from "../../components/icons";
import { StatIcon } from "../../components/ui";
import { leftText } from "./javBatchCalc";
import { fetched, unsaved, type JavBatch } from "./useJavBatch";

export type BatchDone = { ok: boolean; title: string; detail: string };

/** เวลาเดินในชิ้นนี้ชิ้นเดียว ชั้นข้างล่างไม่วาดใหม่ทุกวินาที */
function Left({ prog }: { prog: NonNullable<JavBatch["prog"]> }) {
  const sec = useSeconds(prog.t0);
  return <span className="javjob-sub">{leftText(prog, sec)}</span>;
}

export function BatchBar(p: {
  b: JavBatch;
  onShow: () => void;
  /** ทิ้งผลที่ยังไม่บันทึก ถามก่อน */
  onDrop: () => void;
}) {
  const { prog, paused, saving, rows } = p.b;
  const at = prog ?? paused,
    wait = rows.filter(unsaved).length,
    miss = rows.filter((r) => r.checked && r.err).length;
  return (
    <div className="javjob" role="status" data-javjob={prog ? "run" : saving ? "save" : paused ? "pause" : "wait"}>
      <IcDownload size={15} />
      <span className="javjob-t">
        {saving
          ? `กำลังบันทึก ${saving.total} เรื่อง`
          : prog
            ? `กำลังดึงข้อมูล เรื่องที่ ${prog.n} จาก ${prog.total}`
            : paused
              ? `หยุดชั่วคราวที่เรื่องที่ ${paused.n} จาก ${paused.total}`
              : `ดึงแล้ว ${wait} เรื่องรอยืนยัน`}
      </span>
      {prog && <Left prog={prog} />}
      {!prog && !saving && miss > 0 && <span className="javjob-sub">{`ไม่ได้ข้อมูล ${miss} เรื่อง`}</span>}
      {at && (
        <span className="javjob-bar" aria-hidden="true">
          <i style={{ width: `${(100 * (at.n - 1)) / at.total}%` }} />
        </span>
      )}
      <span className="javjob-acts">
        {prog && (
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            title="หยุดทันที เรื่องที่ได้แล้วไม่หาย กดดึงต่อได้"
            onClick={p.b.pause}
            data-javjob-pause
          >
            <IbPause size={13} />
            หยุดชั่วคราว
          </button>
        )}
        {paused && !saving && (
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            title={`เริ่มที่เรื่องที่ ${paused.n} แล้วไปต่อ`}
            onClick={() => p.b.fetchAll()}
            data-javjob-resume
          >
            <IbPlay size={13} />
            ดึงต่อ
          </button>
        )}
        {!saving && (
          <button type="button" className="btn btn-sm btn-ghost" onClick={p.onShow} data-javjob-show>
            <IcSearch size={13} />
            เปิดดู
          </button>
        )}
        {!saving && (
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            title="ทิ้งข้อมูลที่ดึงมาและยังไม่บันทึก"
            onClick={p.onDrop}
            data-javjob-drop
          >
            <IcClose size={13} />
            {at ? "ยกเลิกการดึง" : "ไม่บันทึก"}
          </button>
        )}
      </span>
    </div>
  );
}

/** บันทึกครบไม่มีปัญหา แถบผลอยู่นานเท่านี้แล้วหายเอง */
const DONE_MS = 4000;

/** ผลบันทึก มีเรื่องที่ยังไม่ได้จับคู่ปก แถบอยู่จนกดปิด */
export function DoneBar({ d, onClose }: { d: BatchDone; onClose: () => void }) {
  useEffect(() => {
    if (!d.ok) return;
    const t = window.setTimeout(onClose, DONE_MS);
    return () => window.clearTimeout(t);
  }, [d, onClose]);
  return (
    <div className="javjob" role="status" data-javjob="done">
      <StatIcon kind={d.ok ? "ok" : "warn"} />
      <span className="javjob-t">{d.title}</span>
      {d.detail && <span className="javjob-sub">{d.detail}</span>}
      <span className="javjob-acts">
        <button type="button" className="btn btn-sm btn-ghost" onClick={onClose} data-javjob-drop>
          <IcClose size={13} />
          ปิด
        </button>
      </span>
    </div>
  );
}

/** ถามก่อนปิดหน้าต่างตอนดึงอยู่ · Esc เท่ากับกลับไปดู กดพลาดแล้วไม่มีอะไรเกิดขึ้น */
export function BatchAsk(p: {
  b: JavBatch;
  open: boolean;
  onBack: () => void;
  onAway: () => void;
  onPause: () => void;
}) {
  const { prog } = p.b;
  return (
    <Dialog
      open={p.open}
      onClose={p.onBack}
      kind="work"
      confirm
      width={520}
      title={prog ? `ยังดึงข้อมูลอยู่ เรื่องที่ ${prog.n} จาก ${prog.total}` : "ยังดึงข้อมูลอยู่"}
      actions={
        <>
          <button type="button" className="btn btn-ghost" onClick={p.onPause} data-javask-pause>
            <IbPause size={13} />
            หยุดชั่วคราว
          </button>
          <button type="button" className="btn btn-ghost" onClick={p.onBack} data-javask-back>
            <IbBack size={14} />
            กลับไปดู
          </button>
          <button type="button" className="btn btn-main" onClick={p.onAway} data-javask-away>
            <IcLayers size={14} />
            ทำต่อเบื้องหลัง
          </button>
        </>
      }
    >
      <div className="small closeask">
        <div>ทำต่อเบื้องหลัง มีแถบบนหัวชั้นบอกว่าดึงถึงไหน หยุดหรือเปิดดูได้</div>
        <div>หยุดชั่วคราว กดดึงต่อจากแถบบนหัวชั้นเมื่อไหร่ก็ได้</div>
        <div>เรื่องที่ได้มาแล้วไม่หายทั้งสองแบบ รอกดยืนยันก่อนบันทึก</div>
      </div>
    </Dialog>
  );
}

/** ถามก่อนทิ้งข้อมูลที่ดึงมา · Esc เท่ากับไม่ทิ้ง */
export function DropAsk(p: { b: JavBatch; open: boolean; onBack: () => void; onDrop: () => void }) {
  const n = p.b.rows.filter(fetched).length;
  return (
    <Dialog
      open={p.open}
      onClose={p.onBack}
      kind="work"
      confirm
      width={520}
      title={n ? `ทิ้งข้อมูลที่ดึงมา ${n} เรื่อง` : "ยกเลิกการดึง"}
      actions={
        <>
          <button type="button" className="btn btn-ghost" onClick={p.onBack} data-javdrop-back>
            <IbBack size={14} />
            กลับไปดู
          </button>
          <button type="button" className="btn btn-bad" onClick={p.onDrop} data-javdrop-go>
            <IbTrash size={14} />
            {n ? "ยกเลิกและทิ้งข้อมูล" : "ยกเลิกการดึง"}
          </button>
        </>
      }
    >
      <div className="small closeask">
        <div>ข้อมูลที่ดึงมาและยังไม่บันทึกหายทั้งหมด ดึงใหม่ต้องถามเว็บตั้งแต่ต้น</div>
        <div>ข้อมูลที่บันทึกไว้ก่อนแล้วกับไฟล์หนังไม่เปลี่ยน</div>
      </div>
    </Dialog>
  );
}
