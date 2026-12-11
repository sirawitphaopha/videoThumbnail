/* หน้าต่างตั้งชื่อไฟล์ตามแพตเทิร์น (ROADMAP ข้อ 20 · แผน docs/PLAN-2026-12-11-ข้อมูลหนังผู้ใหญ่.md ขั้น 5)
   แสดงชื่อเดิม → ชื่อใหม่ และไฟล์ข้างเคียง (.nfo .srt .ass -poster.* -landscape.*) ก่อนยืนยัน · ไม่เขียนทับไฟล์เดิม */
import { useEffect, useState } from "react";
import Dialog from "../../components/Dialog";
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
      toast({ kind: "ok", title: `เปลี่ยนชื่อไฟล์แล้ว ${n} เรื่อง`, detail: "ย้ายไฟล์ข้างเคียงและจดลงบันทึกการใช้งานแล้ว" });
      scan();
      p.onClose();
    } catch (e) {
      toast({ kind: "bad", title: "เปลี่ยนชื่อไม่สำเร็จ", detail: String(e) });
    } finally { setBusy(false); }
  };

  return (
    <Dialog open={p.open} onClose={p.onClose} kind="work" width={880} title="ตั้งชื่อไฟล์ตามแพตเทิร์น (Safe Renamer)" actions={
      <>
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={p.onClose}>ยกเลิก</button>
        <button type="button" className="btn btn-main" disabled={busy || ready.length === 0} onClick={() => void apply()}>
          <IbTick size={14} />ยืนยันเปลี่ยนชื่อ ({ready.length})
        </button>
      </>
    }>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
        <input className="input" style={{ width: 290, height: 32, fontWeight: 600 }} value={pattern} onChange={(e) => setPattern(e.target.value)} />
        {PRESETS.map((pr) => (
          <button key={pr} type="button" className="btn btn-ghost btn-sm" onClick={() => setPattern(pr)}>{pr}</button>
        ))}
      </div>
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
                <td>{r.conflict ? <span className="javpill warn">{r.conflict}</span> : <span className="javpill ok">พร้อมเปลี่ยนชื่อ</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Dialog>
  );
}
