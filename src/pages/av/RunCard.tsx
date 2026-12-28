/* การ์ดงานรวมไฟล์ที่ทำอยู่ เสร็จ ไม่สำเร็จ และหน้าต่างถามก่อนหยุด ของหน้าเสียงและซับ (แบ่งไฟล์ BUGS ข้อ 1294) */
import Dialog from "../../components/Dialog";
import { CardIcon, Phr } from "../../components/ui";
import { mergeApi, type MergeResult } from "../../lib/api";
import { getAv } from "../../lib/avJob";
import { IbNext, IbStop, IcRefresh, IcShelf, IcGraph } from "../../components/icons";
import { baseName } from "./parts";

function fmtEta(s: number) {
  return s < 60 ? `${Math.max(1, Math.round(s))} วินาที` : `${Math.floor(s / 60)} นาที ${Math.round(s % 60)} วินาที`;
}

export function RunCard(p: {
  run: ReturnType<typeof getAv>["run"];
  pct: number;
  runMovie: string | null;
  onStop: () => void;
  onShelf: () => void;
  onGraph: (path: string) => void;
  onRetry: () => void;
}) {
  const { run } = p;
  if (run.state === "working") {
    return (
      <>
        <div style={{ fontSize: 14 }}>{run.progress?.phase ?? "กำลังเริ่ม…"}</div>
        <div className="bar" role="progressbar" aria-valuenow={p.pct} aria-valuemin={0} aria-valuemax={100}>
          <i style={{ width: `${p.pct}%` }} />
        </div>
        <div className="small">
          {p.pct}%
          {run.progress?.eta != null && run.progress.eta > 0 ? (
            <>
              {" "}
              เหลือราว <span className="nw">{fmtEta(run.progress.eta)}</span>
            </>
          ) : null}
          {run.progress?.next ? (
            <>
              <br />
              ขั้นถัดไป {run.progress.next}
            </>
          ) : null}
        </div>
        {/* เลยจุดที่หยุดได้แล้ว ไม่มีปุ่มหยุด บอกเหตุผล (AUDIT ข้อ 14) · ความสูงสองบรรทัดเท่าเดิม ช่องไม่ยืดหด */}
        {run.progress?.final ? (
          <>
            <button
              type="button"
              className="btn btn-wait btn-sm"
              style={{ alignSelf: "flex-start" }}
              aria-disabled="true"
              title="ไฟล์ใหม่เข้าที่แล้ว จึงหยุดไม่ได้"
              data-stop-final
            >
              <IbStop size={15} />
              หยุดไม่ได้
            </button>
            <div className="small">
              <Phr>ไฟล์ใหม่เข้าที่แล้ว กำลังจดข้อมูลให้เสร็จ จึงหยุดตอนนี้ไม่ได้</Phr>
            </div>
          </>
        ) : (
          <>
            <button type="button" className="btn btn-bad btn-sm" style={{ alignSelf: "flex-start" }} onClick={p.onStop}>
              <IbStop size={15} />
              หยุด
            </button>
            <div className="small">
              <Phr>กดหยุด ไฟล์ที่ทำค้างถูกลบ ไฟล์เดิมไม่ถูกแตะ</Phr>
            </div>
          </>
        )}
      </>
    );
  }
  if (run.state === "done") return <DoneCard r={run.result} onShelf={p.onShelf} onGraph={p.onGraph} />;
  if (run.state === "failed") {
    return (
      <>
        <div className={"stat " + (run.problem.kind === "cancelled" ? "warn" : "bad")} role="alert">
          <CardIcon kind={run.problem.kind === "cancelled" ? "warn" : "bad"} />
          <div>
            <b>{run.problem.title}</b>
            {run.problem.detail.map((d, i) => (
              <div key={i}>
                <Phr>{d}</Phr>
              </div>
            ))}
          </div>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" style={{ alignSelf: "flex-start" }} onClick={p.onRetry}>
          <IcRefresh size={15} />
          ลองใหม่
        </button>
      </>
    );
  }
  return null;
}

function DoneCard({ r, onShelf, onGraph }: { r: MergeResult; onShelf: () => void; onGraph: (path: string) => void }) {
  const c = r.counts;
  const where = r.original === "kept" && r.originalTo ? r.originalTo.replace(/[\\/][^\\/]+$/, "") : null;
  return (
    <>
      <div className="stat ok" role="status">
        <CardIcon kind="done" />
        <div>
          <b>{r.verified ? "รวมเสร็จ ไฟล์ใหม่ตรวจผ่าน" : "รวมเสร็จ"}</b>ภาพ {c.video} เสียง {c.audio} ซับ {c.subs}{" "}
          {r.verified ? "ครบตามที่ตั้ง และความยาวเท่าเดิม" : "ไม่ได้ตรวจไฟล์ใหม่"}
          <br />
          <span style={{ overflowWrap: "anywhere" }}>{r.output}</span>
        </div>
      </div>
      {where && <div className="small">ไฟล์เดิมย้ายไปที่ {where}</div>}
      {r.original === "trash" && <div className="small">ไฟล์เดิมอยู่ในถังขยะของ Windows กู้คืนได้จนกว่าจะล้างถังขยะ</div>}
      {r.notes.map((n, i) => (
        <div key={i} className="small">
          <Phr>{n}</Phr>
        </div>
      ))}
      <div style={{ display: "flex", gap: 6 }}>
        <button type="button" className="btn btn-ok btn-sm" onClick={onShelf}>
          <IcShelf size={15} />
          ไปดูบนชั้นวาง
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onGraph(r.output)}>
          <IcGraph size={15} />
          ดูกราฟเสียง
        </button>
      </div>
    </>
  );
}

export function StopDialog(p: { open: boolean; pct: number; name: string | null; onClose: () => void }) {
  return (
    <Dialog
      open={p.open}
      onClose={p.onClose}
      title="ยืนยันหยุดรวมไฟล์"
      actions={
        <>
          <button type="button" className="btn btn-ghost btn-sm" onClick={p.onClose}>
            <IbNext size={15} />
            ทำต่อ
          </button>
          <button
            type="button"
            className="btn btn-bad btn-sm"
            onClick={() => {
              p.onClose();
              mergeApi.cancel();
            }}
            data-stop-ok
          >
            <IbStop size={15} />
            หยุด
          </button>
        </>
      }
    >
      <div style={{ fontSize: 14, lineHeight: 1.6 }}>
        <Phr>{`ไฟล์ใหม่ที่ทำไปได้ ${p.pct}% จะถูกลบทิ้ง`}</Phr> <Phr>{`ไฟล์เดิม ${p.name ? baseName(p.name) : ""} ไม่ถูกแตะ`}</Phr>
      </div>
    </Dialog>
  );
}
