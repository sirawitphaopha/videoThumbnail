/* หน้าต่างเตือน อ่านรหัสไม่ออก ไม่แน่ใจ หรือหาไม่เจอ ให้เปลี่ยนชื่อไฟล์แล้วดึงใหม่ได้จากตรงนี้ (BUGS ข้อ 1398 1398.1)
   ช่องเปลี่ยนชื่อเป็นตัวเดียวกับแผงขวาของชั้นวาง (RenameBox) เปลี่ยนชื่อไฟล์หนังจริงเมื่อกดบันทึกชื่อเท่านั้น */
import { useState } from "react";
import Dialog from "../../components/Dialog";
import RenameBox from "../../components/RenameBox";
import { IbPencil, IbTick, IcClose, IcDownload } from "../../components/icons";
import { CardIcon, Phr } from "../../components/ui";
import { missKind, notFound, type MissKind } from "./javMiss";
import type { JavBatch, Row } from "./useJavBatch";

const GROUPS: { kind: MissKind; title: string; hint: string }[] = [
  { kind: "unread", title: "อ่านรหัสจากชื่อไฟล์ไม่ออก", hint: "เปลี่ยนชื่อไฟล์ให้มีรหัสที่มีขีดคั่น เช่น HUNT-976" },
  { kind: "guess", title: "ไม่แน่ใจว่าอ่านรหัสถูก", hint: "ชื่อไฟล์เขียนรหัสไม่ครบแบบ โปรแกรมจึงเดาให้ ดูว่าตรงกับหนังไหม" },
  { kind: "notfound", title: "หาเรื่องไม่เจอ", hint: "รหัสในชื่อไฟล์อาจพิมพ์ผิด" },
];

/** ปุ่มบนหัวหน้าต่างดึงข้อมูล เปิดรายการที่ยังต้องดูอีกครั้ง */
export function MissButton({ b }: { b: JavBatch }) {
  const { left, tell } = b.miss;
  if (!left.length) return null;
  return (
    <button type="button" className="btn btn-ghost btn-sm" onClick={() => tell(left, true)} data-jav-miss-all>
      <IbPencil size={13} />
      เรื่องที่ควรดูชื่อไฟล์ ({left.length})
    </button>
  );
}

export default function JavMissDialog({ b }: { b: JavBatch }) {
  const { shown, close, renamed, sure } = b.miss;
  const [editing, setEditing] = useState<string | null>(null);
  if (!shown) return null;
  const list = b.rows.filter((r) => shown.has(r.movie.id));
  // แก้แล้วและมีรหัส แต่ยังไม่ได้ดึง
  const ready = list.filter((r) => !missKind(r) && !r.meta && r.checked);
  const shut = () => {
    setEditing(null);
    close();
  };
  const why = b.running
    ? "กำลังดึงข้อมูล รอให้เสร็จก่อน"
    : b.paused
      ? "หยุดชั่วคราวอยู่ ดึงต่อหรือยกเลิกก่อน"
      : ready.length
        ? undefined
        : "ยังไม่มีเรื่องที่แก้ชื่อหรือยืนยันรหัสแล้ว";
  return (
    <Dialog
      open
      onClose={shut}
      kind="work"
      width={720}
      title={`มี ${list.length} เรื่องที่ควรดูชื่อไฟล์`}
      actions={
        <>
          <button type="button" className="btn btn-ghost" onClick={shut} data-jav-miss-later>
            <IcClose size={13} />
            ไว้ทีหลัง
          </button>
          <button
            type="button"
            className={"btn " + (why ? "btn-wait" : "btn-main")}
            aria-disabled={!!why || undefined}
            title={why}
            onClick={() => {
              if (why) return;
              shut();
              b.fetchAll(new Set(ready.map((r) => r.movie.id)));
            }}
            data-jav-miss-fetch
          >
            <IcDownload size={14} />
            ดึงเรื่องที่แก้แล้ว ({ready.length})
          </button>
        </>
      }
    >
      <div data-jav-miss>
        <div className="stat warn">
          <CardIcon kind="warn" />
          <div>
            <Phr>เปลี่ยนชื่อไฟล์จากตรงนี้ได้เลย หรือกดไว้ทีหลัง แล้วพิมพ์รหัสเองในช่องรหัสโดยที่ชื่อไฟล์ยังเหมือนเดิม</Phr>
          </div>
        </div>
        {GROUPS.map((g) => {
          const part = list.filter((r) => shown.get(r.movie.id) === g.kind);
          if (!part.length) return null;
          const guess = part.filter((r) => missKind(r) === "guess");
          return (
            <section key={g.kind} className="jmiss-group" data-jav-miss-group={g.kind}>
              <div className="jmiss-head">
                <h4>{`${g.title} ${part.length} เรื่อง`}</h4>
                {guess.length > 1 && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => sure(guess)}
                    data-jav-miss-sure-all
                  >
                    <IbTick size={14} />
                    รหัสถูกแล้วทั้ง {guess.length} เรื่อง
                  </button>
                )}
              </div>
              <div className="small">{g.hint}</div>
              {part.map((r) => (
                <MissRow
                  key={r.movie.id}
                  r={r}
                  editing={editing === r.movie.id}
                  onEdit={(on) => setEditing(on ? r.movie.id : null)}
                  onRenamed={renamed}
                  onSure={() => sure([r])}
                />
              ))}
            </section>
          );
        })}
      </div>
    </Dialog>
  );
}

/** ตอนนี้เรื่องนี้เป็นยังไง แก้แล้วบอกรหัสที่อ่านได้ */
function stateOf(r: Row): string {
  const kind = missKind(r);
  if (kind === "unread") return "ยังไม่รู้รหัส";
  if (kind === "guess") return `เดาว่าเป็น ${r.code}${r.meta?.titleOrig ? ` ${r.meta.titleOrig}` : ""}`;
  const miss = notFound(r.err);
  if (kind === "notfound" && miss)
    return (
      `ไม่มี ${r.code} ใน ${miss.absent} เว็บที่ตอบมา` +
      (miss.unknown ? ` และอีก ${miss.unknown} เว็บเปิดไม่ได้ อาจมีเรื่องนี้อยู่` : "")
    );
  return `รหัส ${r.code}`;
}

function MissRow(p: {
  r: Row;
  editing: boolean;
  onEdit: (on: boolean) => void;
  onRenamed: (m: Row["movie"]) => Promise<void>;
  onSure: () => void;
}) {
  const { r } = p;
  const kind = missKind(r);
  return (
    <div className="jmiss-row" data-jav-miss-row={r.movie.id} data-kind={kind ?? "ok"}>
      <div className="jmiss-line">
        <div className="jmiss-name">
          <b>
            {r.movie.name}.{r.movie.ext}
          </b>
          <div className="small">
            <Phr>{stateOf(r)}</Phr>
          </div>
        </div>
        {!kind && <span className="javpill ok">{r.meta ? "ดึงแล้ว" : "พร้อมดึง"}</span>}
        {kind === "guess" && !p.editing && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={p.onSure} data-jav-miss-sure>
            <IbTick size={14} />
            รหัสถูกแล้ว
          </button>
        )}
        {!p.editing && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => p.onEdit(true)} data-jav-miss-rename>
            <IbPencil size={14} />
            เปลี่ยนชื่อไฟล์
          </button>
        )}
      </div>
      {p.editing && (
        <RenameBox
          m={r.movie}
          onCancel={() => p.onEdit(false)}
          onDone={(m, changed) => {
            p.onEdit(false);
            if (changed) void p.onRenamed(m);
          }}
        />
      )}
    </div>
  );
}
