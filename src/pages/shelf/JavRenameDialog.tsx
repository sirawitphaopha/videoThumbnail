/* หน้าต่างตั้งชื่อไฟล์ตามแพตเทิร์น (ROADMAP ข้อ 20 · แผน docs/PLAN-2026-12-11-ข้อมูลหนังผู้ใหญ่.md ขั้น 5)
   แสดงชื่อเดิม → ชื่อใหม่ และไฟล์ข้างเคียง (.nfo .srt .ass -poster.* -landscape.*) ก่อนยืนยัน · ไม่เขียนทับไฟล์เดิม */
import { useEffect, useState } from "react";
import Dialog from "../../components/Dialog";
import ThaiInput from "../../components/ThaiInput";
import { IbTick } from "../../components/icons";
import { useToast } from "../../components/Toasts";
import { javApi, type Movie, type RenamePreview } from "../../lib/api";
import { useLibrary } from "../../lib/library";
import { useSettings } from "../../lib/settings";

const PRESETS = [
  "{code} [{actress}] {title}",
  "[{studio}] {code} - {actress}",
  "{code} ({year}) {actress}",
  "{code} {title}",
];

export default function JavRenameDialog(p: { open: boolean; onClose: () => void; movies: Movie[] }) {
  const { settings } = useSettings();
  const { scan } = useLibrary();
  const toast = useToast();
  const [pattern, setPattern] = useState(settings?.javRenamePattern || PRESETS[0]);
  const [rows, setRows] = useState<RenamePreview[]>([]);
  const [busy, setBusy] = useState(false);
  // ชุดล่าสุดย้อนกลับได้กี่ไฟล์ (BUGS ข้อ 374.1 Claude chat เสนอ พี่กันสั่ง "ทำตามที่เสนอ")
  const [undoN, setUndoN] = useState(0);
  useEffect(() => { if (p.open) void javApi.renameUndoCount().then(setUndoN, () => setUndoN(0)); }, [p.open]);
  const undo = async () => {
    setBusy(true);
    try { const n = await javApi.renameUndo(); toast({ kind: "ok", title: `คืนชื่อเดิมแล้ว ${n} ไฟล์` }); setUndoN(0); scan(); p.onClose(); }
    catch (e) { toast({ kind: "bad", title: "ย้อนกลับไม่ครบ", detail: String(e) }); setUndoN(0); }
    finally { setBusy(false); }
  };
  const nameMode = settings?.javNameMode ?? "romaji";

  useEffect(() => {
    if (!p.open) return;
    let live = true;
    const items = p.movies.map((m) => ({ movieId: m.id, moviePath: m.path }));
    void javApi.renamePreview(items, pattern, nameMode).then((res) => { if (live) setRows(res); }).catch(() => {});
    return () => { live = false; };
  }, [p.open, p.movies, pattern, nameMode]);

  const ready = rows.filter((r) => !r.conflict && r.newStem);

  const apply = async () => {
    if (!ready.length) return;
    setBusy(true);
    try {
      const n = await javApi.renameApply(ready.map((r) => ({ moviePath: r.moviePath, newStem: r.newStem })));
      toast({ kind: "ok", title: `เปลี่ยนชื่อไฟล์แล้ว ${n} เรื่อง`, detail: "ย้ายไฟล์ข้างเคียงและจดลงบันทึกการใช้งานแล้ว เปิดหน้าต่างนี้อีกครั้งกดย้อนกลับได้" });
      scan();
      p.onClose();
    } catch (e) {
      toast({ kind: "bad", title: "เปลี่ยนชื่อไม่สำเร็จ", detail: String(e) });
    } finally { setBusy(false); }
  };

  return (
    <Dialog open={p.open} onClose={p.onClose} kind="work" width={880} title="ตั้งชื่อไฟล์ตามแพตเทิร์น (Safe Renamer)" actions={
      <>
        <button type="button" className={"btn " + (busy || undoN === 0 ? "btn-wait" : "btn-ghost")} style={{ marginRight: "auto" }} aria-disabled={busy || undoN === 0 || undefined}
          title={busy ? "กำลังทำงาน รอให้เสร็จก่อน" : undoN === 0 ? "ยังไม่มีการเปลี่ยนชื่อที่ย้อนกลับได้" : `คืนชื่อเดิม ${undoN} ไฟล์ของการเปลี่ยนชื่อครั้งล่าสุด`} onClick={() => { if (!busy && undoN > 0) void undo(); }} data-jav-rename-undo>
          ย้อนการเปลี่ยนชื่อครั้งล่าสุด{undoN ? ` (${undoN})` : ""}
        </button>
        <button type="button" className={"btn " + (busy ? "btn-wait" : "btn-ghost")} aria-disabled={busy || undefined} title={busy ? "กำลังเปลี่ยนชื่อ รอให้เสร็จก่อน" : undefined} onClick={() => { if (!busy) p.onClose(); }}>ยกเลิก</button>
        {/* ไม่มีเรื่องที่พร้อมเปลี่ยนชื่อหรือกำลังทำงาน ปุ่มจางและบอกเหตุผลตอนชี้ (BUGS ข้อ 368 เดิมใช้ disabled ปุ่มยังเป็นสีชมพูเข้มเหมือนกดได้) */}
        <button type="button" className={"btn " + (busy || ready.length === 0 ? "btn-wait" : "btn-main")} aria-disabled={busy || ready.length === 0 || undefined}
          title={busy ? "กำลังเปลี่ยนชื่อ รอให้เสร็จก่อน" : ready.length === 0 ? (rows.length ? "ไม่มีเรื่องที่พร้อมเปลี่ยนชื่อ ดูเหตุผลในช่องสถานะของแต่ละแถว" : "กำลังคิดชื่อใหม่") : undefined}
          onClick={() => { if (!busy && ready.length > 0) void apply(); }} data-jav-rename-confirm>
          <IbTick size={14} />ยืนยันเปลี่ยนชื่อ ({ready.length})
        </button>
      </>
    }>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
        {/* ช่องกรอกมาตรฐาน (BUGS ข้อ 369.6 เดิมคลาส input ไม่มีสไตล์ ขอบดำเหลี่ยม) */}
        <div style={{ width: 290, flex: "none" }}><ThaiInput label="แพตเทิร์นตั้งชื่อไฟล์" value={pattern} onChange={setPattern} /></div>
        {PRESETS.map((pr) => (
          <button key={pr} type="button" className="btn btn-ghost btn-sm" onClick={() => setPattern(pr)}>{pr}</button>
        ))}
      </div>
      {/* ป้ายฉบับกับเลขแผ่นจากชื่อเดิมไม่หาย (AUDIT-2026-12-12 ข้อ 13 · BUGS ข้อ 447.1) */}
      <div className="small" style={{ marginBottom: 8 }} data-jav-rename-tail>ป้ายจากชื่อเดิม เช่น -UC -C -4K และเลขแผ่น -cd1 -cd2 ต่อท้ายชื่อใหม่ให้เอง หรือใส่ {"{edition}"} กับ {"{part}"} ในแพตเทิร์นเพื่อวางตำแหน่งเอง</div>
      <div className="tblwrap" style={{ maxHeight: 380 }}>
        <table>
          <thead>
            <tr>
              <th>ชื่อไฟล์เดิม</th>
              <th>ชื่อไฟล์ใหม่ (พรีวิว)</th>
              <th>ไฟล์ข้างเคียงที่ย้ายตาม</th>
              <th style={{ width: 120 }}>สถานะ</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.movieId}>
                <td style={{ color: "var(--txt2)", overflowWrap: "anywhere" }}>{r.oldName}</td>
                <td style={{ fontWeight: 600, color: r.conflict ? "var(--txt3)" : "var(--accent-ink)", overflowWrap: "anywhere" }}>{r.newName || "—"}</td>
                <td>{r.sidecars.length ? r.sidecars.map((s) => <span key={s} className="javpill code" style={{ marginRight: 4 }}>{s}</span>) : <span className="small">—</span>}</td>
                <td>{r.conflict ? <span className="javpill warn">{r.conflict}</span> : <span className="javpill ok">พร้อมเปลี่ยนชื่อ</span>}{r.trimmed && <span className="javpill warn" title="ที่อยู่ไฟล์ทั้งเส้นยาวเกินขีดของ Windows ระบบตัดชื่อเรื่องให้สั้นลง">ตัดชื่อให้สั้นลง</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Dialog>
  );
}
