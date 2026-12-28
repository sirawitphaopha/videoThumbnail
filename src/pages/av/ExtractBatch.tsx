/* แยกชิ้นแบบเดียวกันจากหลายไฟล์ (BUGS ข้อ 130 แบบ gMKVExtractGUI) งานกับการ์ดแถวรายไฟล์ · การ์ดแยกไฟล์เดียวอยู่ ExtractCard (แบ่งไฟล์ BUGS ข้อ 1294) */
import { useRef, useState } from "react";
import { infoApi, pickMkvFiles, type ExtractItem } from "../../lib/api";
import { IbNext, IbStop } from "../../components/icons";

export function useExtractBatch(path: string, batchItems: ExtractItem[], pattern: string | undefined) {
  /** แยกหลายไฟล์ ทีละไฟล์ตามลำดับที่เลือก · stop กดหยุดแล้วไม่เริ่มไฟล์ถัดไป */
  const [batch, setBatch] = useState<{
    files: string[];
    rows: { file: string; text: string; ok: boolean }[];
    running: boolean;
  } | null>(null);
  const stopBatch = useRef(false);

  const startBatch = async () => {
    const files = (await pickMkvFiles()).filter((f) => f.toLowerCase() !== path.toLowerCase());
    if (!files.length) return;
    stopBatch.current = false;
    setBatch({ files, rows: [], running: true });
    for (const f of files) {
      if (stopBatch.current) break;
      let row: { file: string; text: string; ok: boolean };
      try {
        const r = await infoApi.extract(
          f,
          null,
          batchItems,
          batchItems.map(() => "number"),
          pattern,
          true,
        );
        // ซับ VobSub ชิ้นเดียวได้สองไฟล์ นับไฟล์ที่ได้จริง (BUGS ข้อ 150)
        const ok = r.states.reduce((n, s, i) => n + (s === "done" ? (r.pair?.[i] ? 2 : 1) : 0), 0),
          miss = r.states.filter((s) => s === "missing").length;
        if (r.states.includes("cancelled")) {
          stopBatch.current = true;
          row = { file: f, text: "หยุดแล้ว", ok: false };
        }
        // แถวของแต่ละไฟล์บอกสาเหตุด้วย ไม่ใช่แค่ว่าไม่สำเร็จ (BUGS ข้อ 150)
        else if (r.error) row = { file: f, text: r.error.split("  ").slice(0, 2).join(" "), ok: false };
        else row = { file: f, text: `แยกแล้ว ${ok} ไฟล์${miss ? ` และไฟล์นี้ไม่มี ${miss} อย่าง` : ""}`, ok: true };
      } catch (e) {
        row = { file: f, text: String(e), ok: false };
      }
      setBatch((b) => b && { ...b, rows: [...b.rows, row] });
    }
    setBatch((b) => b && { ...b, running: false });
  };

  const stop = () => {
    stopBatch.current = true;
    void infoApi.extractCancel();
  };
  return { batch, startBatch, stop, close: () => setBatch(null) };
}
type Batch = ReturnType<typeof useExtractBatch>;

/** รายชื่อไฟล์กับผลของแต่ละไฟล์ แทนการ์ดแยกทั้งใบระหว่างทำและตอนเสร็จ */
export function ExtractBatchRun({
  batch,
  stop,
  close,
}: { batch: NonNullable<Batch["batch"]> } & Pick<Batch, "stop" | "close">) {
  return (
    <div className="card" data-extract data-extract-batchrun>
      <h3>แยกแบบเดียวกันจากหลายไฟล์</h3>
      <div className="workbox">
        {batch.files.map((f, i) => {
          const r = batch.rows[i];
          const word = r
            ? r.text
            : batch.running && i === batch.rows.length
              ? "กำลังแยก…"
              : batch.running
                ? "รอคิว"
                : "ไม่ได้แยก";
          return (
            <div key={f} className="setrow" style={i === 0 ? { borderTop: 0 } : undefined} data-batch-row={i}>
              <div className="lbl" style={{ overflowWrap: "anywhere" }}>
                {f.split(/[\\/]/).pop()}
              </div>
              <div className={"small" + (r && !r.ok ? " bad" : "")}>{word}</div>
            </div>
          );
        })}
        <div className="minirow" style={{ marginTop: 0 }}>
          {batch.running ? (
            <button type="button" className="btn btn-bad btn-sm" onClick={stop} data-batch-stop>
              <IbStop size={15} />
              หยุด
            </button>
          ) : (
            <button type="button" className="btn btn-ghost btn-sm" onClick={close} data-batch-close>
              <IbNext size={15} />
              เสร็จแล้ว
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
