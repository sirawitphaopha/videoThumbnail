/* หน้าต่างตารางตรวจผลดึงข้อมูลจากรหัส (ROADMAP ข้อ 20 · แผน docs/PLAN-2026-12-11-ข้อมูลหนังผู้ใหญ่.md ขั้น 4)
   แกะรหัสจากชื่อไฟล์ · ดึงจาก .nfo หรือเว็บ (เมื่อเปิดสวิตช์ออกเน็ต) · กดปุ่มตั้งค่าปกเพื่อเปิดหน้าครอปปก · ยืนยันบันทึกรวม */
import { useState } from "react";
import Dialog from "../../components/Dialog";
import { Switch } from "../../components/ui";
import { useToast } from "../../components/Toasts";
import type { Movie } from "../../lib/api";
import ImagesViewer, { type ImagesView } from "../../components/ImagesViewer";
import { pickCastPhotos } from "../../lib/actressPhotos";
import { useJavMeta } from "../../lib/javMeta";
import { useSettings } from "../../lib/settings";
import { CoverSetDialog, castSite } from "./JavBatchCells";
import BatchFoot from "./JavBatchFoot";
import PickFirst from "./JavBatchPick";
import { saveRows } from "./javBatchSave";
import JavWebDialog from "./JavWebDialog";
import JavVpnBanner from "./JavVpnBanner";
import { BatchTable } from "./JavBatchTable";
import JavMissDialog, { MissButton } from "./JavMissDialog";
import { useJavBatch, type Row } from "./useJavBatch";

export type { Row } from "./useJavBatch";
export { keepManual, sameCode } from "./javBatchSave";

export default function JavBatchDialog(p: {
  open: boolean;
  onClose: () => void;
  movies: Movie[];
  /** ผู้ใช้ชี้เรื่องมาเอง เลือกไว้ให้ทุกเรื่องรวมเรื่องที่มีข้อมูลแล้ว */
  picked: boolean;
  /** พาไปหน้าตั้งค่าคลังหนังผู้ใหญ่ ตอนดึงไม่ได้เพราะปิดการออกเน็ต (BUGS ข้อ 427) */
  onSettings?: () => void;
}) {
  const { map, save } = useJavMeta();
  const { settings, update } = useSettings();
  const toast = useToast();
  const mode = settings?.javNameMode ?? "romaji";
  const online = !!settings?.javOnlineEnabled;

  const b = useJavBatch({ open: p.open, movies: p.movies, picked: p.picked, map, online });
  const { rows, setRows, step } = b;
  const [view, setView] = useState<ImagesView>(null);
  /** แถวแรกที่เพิ่งเลือกจากการพิมพ์จำนวน */
  const [jump, setJump] = useState<{ i: number } | null>(null);
  /** การ์ดตรวจทานปกของเรื่องที่กดตั้งค่าปก เปิดซ้อนบนหน้าต่างนี้ ปิดแล้วอยู่ที่เดิม (BUGS ข้อ 410) */
  const [coverOf, setCoverOf] = useState<string | null>(null);
  /** แถวที่กดหาชื่อนักแสดงจาก JavLibrary เปิดหน้าต่างเปิดเว็บหาข้อมูลซ้อน (BUGS ข้อ 584.7) */
  const [webFor, setWebFor] = useState<Row | null>(null);
  const confirmAll = async () => {
    const picked = rows.filter((r) => r.checked && r.meta);
    if (!picked.length) {
      toast({ kind: "info", title: "ยังไม่มีรายการที่มีข้อมูลพร้อมบันทึก" });
      return;
    }
    const { ok, linked, review } = await saveRows(picked, save, (n) => b.setSaving({ n, total: picked.length }));
    const photos = await pickCastPhotos(
      picked.flatMap((r) => r.meta?.actresses ?? []),
      settings?.javActressPhotos,
    );
    if (photos) await update({ javActressPhotos: photos });
    b.setSaving(null);
    toast({
      kind: review.length ? "warn" : "ok",
      title: `บันทึกข้อมูลแล้ว ${ok} เรื่อง และจับคู่ปก ${linked} เรื่อง`,
      detail: review.length
        ? `ยังไม่จับคู่ปก ${review.length} เรื่อง ${review.slice(0, 5).join(", ")}${review.length > 5 ? " และอื่น ๆ" : ""} ไปจับคู่เองได้ในตั้งค่า หัวข้อปกหนังผู้ใหญ่`
        : undefined,
    });
    p.onClose();
  };

  return (
    <Dialog
      open={p.open}
      onClose={p.onClose}
      kind="work"
      width={1600}
      height="calc(100vh - 48px)"
      title="ดึงข้อมูลจากรหัส ตรวจผลก่อนยืนยัน"
      actions={<BatchFoot b={b} onClose={p.onClose} onConfirm={() => void confirmAll()} />}
    >
      {/* มีแค่ MGStage ที่กันคนนอกญี่ปุ่น ปิดเว็บนี้ไว้แล้วไม่ต้องเตือน (BUGS ข้อ 1424.1) */}
      <JavVpnBanner online={online && !settings?.javSiteSkip?.includes("MGStage")} />
      <div className="jbatch-top">
        {online ? (
          <PickFirst b={b} onPicked={(i) => setJump({ i })} />
        ) : (
          <div className="small" style={{ color: "var(--txt2)" }}>
            โหมดออฟไลน์: แกะรหัสให้ก่อน (เปิดสวิตช์ด้านขวาเพื่ออนุญาตดึงข้อมูลจากเว็บ)
          </div>
        )}
        <div style={{ display: "inline-flex", alignItems: "center", gap: 7, flex: "none" }}>
          <MissButton b={b} />
          <span
            className="small"
            style={{ fontWeight: 600 }}
            title={online ? "ถามทุกเว็บพร้อมกัน หน่วงเวลาแยกตามเว็บให้เอง" : undefined}
          >
            {online ? "ดึงจากเว็บ: เปิด" : "ดึงจากเว็บ: ปิด"}
          </span>
          <Switch on={online} onChange={(v) => void update({ javOnlineEnabled: v })} label="อนุญาตดึงข้อมูลจากเว็บ" />
        </div>
      </div>
      <BatchTable
        rows={rows}
        waiting={b.ready ? 0 : p.movies.length}
        at={b.prog?.i ?? null}
        jump={jump}
        setRows={setRows}
        mode={mode}
        step={step}
        onFindCast={setWebFor}
        onSetCover={setCoverOf}
        onRefetch={(i) => void b.refetch(i)}
        onRename={(r) => b.miss.tell([r], true)}
        onSettings={
          p.onSettings
            ? () => {
                p.onClose();
                p.onSettings?.();
              }
            : undefined
        }
      />
      {webFor && (
        <JavWebDialog
          open
          m={webFor.movie}
          initialCode={webFor.code}
          initialSite={castSite(webFor)}
          onClose={() => setWebFor(null)}
          castOnly
          onSaved={(m) =>
            setRows((rs) =>
              rs.map((x) =>
                x.movie.id === webFor.movie.id
                  ? { ...x, meta: x.meta ? { ...x.meta, actresses: m.actresses } : m, checked: true, err: "" }
                  : x,
              ),
            )
          }
        />
      )}
      <JavMissDialog b={b} />
      <ImagesViewer view={view} onChange={setView} />
      <CoverSetDialog
        rec={coverOf ? (rows.find((x) => x.cover?.code === coverOf)?.cover ?? null) : null}
        onClose={() => setCoverOf(null)}
        onView={setView}
        onChange={(n) => setRows((rs) => rs.map((x) => (x.cover?.code === n.code ? { ...x, cover: n } : x)))}
      />
    </Dialog>
  );
}
