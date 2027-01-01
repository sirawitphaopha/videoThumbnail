/* หน้าต่างตั้งชื่อไฟล์ตามแพตเทิร์น (ROADMAP ข้อ 20 · แผน docs/PLAN-2026-12-11-ข้อมูลหนังผู้ใหญ่.md ขั้น 5)
   แสดงชื่อเดิม → ชื่อใหม่ และไฟล์ข้างเคียง (.nfo .srt .ass -poster.* -landscape.*) ก่อนยืนยัน · ไม่เขียนทับไฟล์เดิม */
import { CodeText } from "../../components/JavCode";
import { useEffect, useState } from "react";
import Dialog from "../../components/Dialog";
import ThaiInput from "../../components/ThaiInput";
import { IbRevert, IbTick, IbUndo, IcClose } from "../../components/icons";
import { seen, useSay } from "../../components/Say";
import { javApi, type Movie, type RenameBatch, type RenamePreview } from "../../lib/api";
import { batchSay, leftList } from "../../lib/besideSay";
import JavRenameHistory from "./JavRenameHistory";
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
  const { say, said } = useSay();
  const [pattern, setPattern] = useState(settings?.javRenamePattern || PRESETS[0]);
  const [rows, setRows] = useState<RenamePreview[]>([]);
  /** ไฟล์ที่เปลี่ยนชื่อไปแล้วในรอบที่ได้ไม่ครบ ไม่ต้องอยู่ในตารางอีก */
  const [gone, setGone] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  // ชุดล่าสุดย้อนกลับได้กี่ไฟล์ (BUGS ข้อ 374.1 Claude chat เสนอ พี่กันสั่ง "ทำตามที่เสนอ")
  // ประวัติหลายชุด ย้อนชุดไหนก็ได้ (AUDIT-2026-12-12 ข้อ 73 · BUGS ข้อ 464.4) · ชุดแรกของรายการคือชุดล่าสุด
  const [hist, setHist] = useState<RenameBatch[]>([]);
  const [showHist, setShowHist] = useState(false);
  // คำตอบที่ไม่ใช่รายการถือว่ายังไม่มีประวัติ ไม่ให้หน้าต่างล้ม (BUGS ข้อ 473.1 แบบเดียวกับรายชื่อเว็บในหน้าตั้งค่า)
  const loadHist = () =>
    javApi.renameHistory().then(
      (x) => setHist(Array.isArray(x) ? x : []),
      () => setHist([]),
    );
  useEffect(() => {
    if (p.open) void loadHist();
  }, [p.open]);
  if (!p.open && showHist) setShowHist(false);
  const undoN = hist[0]?.files ?? 0;
  const undo = async (id?: string) => {
    setBusy(true);
    try {
      const n = await javApi.renameUndo(id);
      say({ kind: "ok", title: `คืนชื่อเดิมแล้ว ${n} ไฟล์` });
      setGone([]);
      scan();
      if (!showHist) {
        await seen();
        p.onClose();
      }
    } catch (e) {
      say({ kind: "bad", title: "ย้อนกลับไม่ครบ", detail: String(e) });
    } finally {
      setBusy(false);
      void loadHist();
    }
  };
  const openLog = () => {
    void javApi.renameOpenLog().catch((e) => say({ kind: "bad", title: "เปิดไฟล์บันทึกไม่ได้", detail: String(e) }));
  };
  const nameMode = settings?.javNameMode ?? "romaji";

  useEffect(() => {
    if (!p.open) return;
    let live = true;
    const items = p.movies.filter((m) => !gone.includes(m.path)).map((m) => ({ movieId: m.id, moviePath: m.path }));
    // พิมพ์รัวแล้วรอหยุดมือก่อน ไม่ถามทุกตัวอักษร
    const wait = window.setTimeout(() => {
      javApi
        .renamePreview(items, pattern, nameMode)
        .then((res) => {
          if (live) setRows(res);
        })
        .catch(() => {});
    }, 120);
    return () => {
      live = false;
      window.clearTimeout(wait);
    };
  }, [p.open, p.movies, gone, pattern, nameMode]);

  const ready = rows.filter((r) => !r.conflict && r.newStem);

  const apply = async () => {
    if (!ready.length) return;
    setBusy(true);
    try {
      const out = await javApi.renameApply(ready.map((r) => ({ moviePath: r.moviePath, newStem: r.newStem })));
      const result = batchSay(out);
      say(result);
      scan();
      if (result.kind === "ok") {
        await seen();
        p.onClose();
        return;
      }
      // ได้ไม่ครบ หน้าต่างเปิดค้างให้อ่านเหตุ เหลือในตารางเฉพาะเรื่องที่ยังไม่ได้
      const missed = new Set(out.failed.map((l) => l.name));
      setGone([...gone, ...ready.filter((r) => !missed.has(r.oldName)).map((r) => r.moviePath)]);
      void loadHist();
    } catch (e) {
      say({ kind: "bad", title: "เปลี่ยนชื่อไม่สำเร็จ", detail: String(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={p.open}
      onClose={p.onClose}
      kind="work"
      width={1600}
      height="calc(100vh - 48px)"
      title="ตั้งชื่อไฟล์ตามแพตเทิร์น (Safe Renamer)"
      said={said}
      actions={
        <>
          <button
            type="button"
            className={"btn " + (busy || undoN === 0 ? "btn-wait" : "btn-ghost")}
            style={{ marginRight: "auto" }}
            aria-disabled={busy || undoN === 0 || undefined}
            title={
              busy
                ? "กำลังทำงาน รอให้เสร็จก่อน"
                : undoN === 0
                  ? "ยังไม่มีการเปลี่ยนชื่อที่ย้อนกลับได้"
                  : `คืนชื่อเดิม ${undoN} ไฟล์ของการเปลี่ยนชื่อครั้งล่าสุด`
            }
            onClick={() => {
              if (!busy && undoN > 0) void undo(hist[0]?.id);
            }}
            data-jav-rename-undo
          >
            <IbUndo size={13} />
            ย้อนการเปลี่ยนชื่อครั้งล่าสุด{undoN ? ` (${undoN})` : ""}
          </button>
          <button
            type="button"
            className={"btn btn-ghost" + (showHist ? " on" : "")}
            aria-pressed={showHist}
            title="ดูการเปลี่ยนชื่อทุกชุดที่ยังย้อนได้ แล้วเลือกย้อนชุดไหนก็ได้"
            onClick={() => setShowHist((v) => !v)}
            data-jav-rename-history-toggle
          >
            <IbRevert size={13} />
            ประวัติ ({hist.length} ชุด)
          </button>
          <button
            type="button"
            className={"btn " + (busy ? "btn-wait" : "btn-ghost")}
            aria-disabled={busy || undefined}
            title={busy ? "กำลังเปลี่ยนชื่อ รอให้เสร็จก่อน" : undefined}
            onClick={() => {
              if (!busy) p.onClose();
            }}
          >
            <IcClose size={13} />
            ยกเลิก
          </button>
          {/* ไม่มีเรื่องที่พร้อมเปลี่ยนชื่อหรือกำลังทำงาน ปุ่มจางและบอกเหตุผลตอนชี้ (BUGS ข้อ 368 เดิมใช้ disabled ปุ่มยังเป็นสีชมพูเข้มเหมือนกดได้) */}
          <button
            type="button"
            className={"btn " + (busy || ready.length === 0 ? "btn-wait" : "btn-main")}
            aria-disabled={busy || ready.length === 0 || undefined}
            title={
              busy
                ? "กำลังเปลี่ยนชื่อ รอให้เสร็จก่อน"
                : ready.length === 0
                  ? rows.length
                    ? "ไม่มีเรื่องที่พร้อมเปลี่ยนชื่อ ดูเหตุผลในช่องสถานะของแต่ละแถว"
                    : "กำลังคิดชื่อใหม่"
                  : undefined
            }
            onClick={() => {
              if (!busy && ready.length > 0) void apply();
            }}
            data-jav-rename-confirm
          >
            <IbTick size={14} />
            ยืนยันเปลี่ยนชื่อ ({ready.length})
          </button>
        </>
      }
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
        {/* ช่องกรอกมาตรฐาน (BUGS ข้อ 369.6 เดิมคลาส input ไม่มีสไตล์ ขอบดำเหลี่ยม) */}
        <div style={{ width: 290, flex: "none" }}>
          <ThaiInput label="แพตเทิร์นตั้งชื่อไฟล์" value={pattern} onChange={setPattern} />
        </div>
        {PRESETS.map((pr) => (
          <button key={pr} type="button" className="btn btn-ghost btn-sm" onClick={() => setPattern(pr)}>
            {pr}
          </button>
        ))}
      </div>
      {showHist && <JavRenameHistory list={hist} busy={busy} onUndo={(id) => void undo(id)} onOpenLog={openLog} />}
      {/* ป้ายฉบับกับเลขแผ่นจากชื่อเดิมไม่หาย (AUDIT-2026-12-12 ข้อ 13 · BUGS ข้อ 447.1) */}
      <div className="small" style={{ marginBottom: 8 }} data-jav-rename-tail>
        ป้ายจากชื่อเดิม เช่น -UC -C -4K และเลขแผ่น -cd1 -cd2 ต่อท้ายชื่อใหม่ให้เอง หรือใส่ {"{edition}"} กับ {"{part}"}{" "}
        ในแพตเทิร์นเพื่อวางตำแหน่งเอง
      </div>
      {/* หน้าต่างสูงเกือบเต็มจอ ตารางกินที่ที่เหลือแล้วเลื่อนในตัว คอลัมน์ล็อกความกว้าง (BUGS ข้อ 583.6 เดิมกว้าง 880 สูงตายตัว 380 เห็นสองเรื่องครึ่ง หัวคอลัมน์ไฟล์ข้างเคียงตัดสี่บรรทัด) */}
      <div className="tblwrap jbatch-wrap" data-jav-rename-wrap>
        <table className="jbatch-tbl">
          <colgroup>
            <col />
            <col />
            <col style={{ width: 190 }} />
            <col style={{ width: 170 }} />
          </colgroup>
          <thead>
            <tr>
              <th>ชื่อไฟล์เดิม</th>
              <th>ชื่อไฟล์ใหม่ (พรีวิว)</th>
              <th>ไฟล์ข้างเคียงที่ย้ายตาม</th>
              <th>สถานะ</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.movieId}>
                <td style={{ color: "var(--txt2)", overflowWrap: "anywhere" }}>
                  <CodeText text={r.oldName} />
                </td>
                <td
                  style={{
                    fontWeight: 600,
                    color: r.conflict ? "var(--txt3)" : "var(--accent-ink)",
                    overflowWrap: "anywhere",
                  }}
                >
                  <CodeText text={r.newName || "—"} />
                </td>
                <td>
                  {r.sidecars.length ? (
                    r.sidecars.map((s) => (
                      <span key={s} className="javpill code" style={{ marginRight: 4 }}>
                        {s}
                      </span>
                    ))
                  ) : (
                    <span className="small">—</span>
                  )}
                  {r.stays.length > 0 && (
                    <span className="javpill warn" title={leftList(r.stays)} data-jav-rename-stays={r.stays.length}>
                      ไม่ตามไป {r.stays.length} ไฟล์
                    </span>
                  )}
                </td>
                <td>
                  {r.conflict ? (
                    <span className="javpill warn">{r.conflict}</span>
                  ) : (
                    <span className="javpill ok">พร้อมเปลี่ยนชื่อ</span>
                  )}
                  {r.trimmed && (
                    <span className="javpill warn" title="ที่อยู่ไฟล์ทั้งเส้นยาวเกินขีดของ Windows ระบบตัดชื่อเรื่องให้สั้นลง">
                      ตัดชื่อให้สั้นลง
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Dialog>
  );
}
