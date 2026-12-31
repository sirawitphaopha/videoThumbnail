/* หน้าต่างตารางตรวจผลดึงข้อมูลจากรหัส (ROADMAP ข้อ 20 · แผน docs/PLAN-2026-12-11-ข้อมูลหนังผู้ใหญ่.md ขั้น 4)
   แกะรหัสจากชื่อไฟล์ · ดึงจาก .nfo หรือเว็บ (เมื่อเปิดสวิตช์ออกเน็ต) · กดปุ่มตั้งค่าปกเพื่อเปิดหน้าครอปปก · ยืนยันบันทึกรวม */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Dialog from "../../components/Dialog";
import { Switch } from "../../components/ui";
import type { Movie } from "../../lib/api";
import { useOnChange } from "../../lib/useOnChange";
import { raise } from "../../lib/reveal";
import ImagesViewer, { type ImagesView } from "../../components/ImagesViewer";
import { pickCastPhotos } from "../../lib/actressPhotos";
import { useJavMeta } from "../../lib/javMeta";
import { useSettings } from "../../lib/settings";
import { CoverSetDialog, castSite } from "./JavBatchCells";
import { BatchAsk, BatchBar, DropAsk, type BatchDone } from "./JavBatchBar";
import { FindBox, FindPick, useBatchFind } from "./JavBatchSearch";
import BatchFoot from "./JavBatchFoot";
import PickFirst from "./JavBatchPick";
import { saveRows, type SaveResult } from "./javBatchSave";
import JavWebDialog from "./JavWebDialog";
import JavVpnBanner from "./JavVpnBanner";
import { BatchTable } from "./JavBatchTable";
import JavMissDialog, { MissButton } from "./JavMissDialog";
import { unsaved, useJavBatch, type Row } from "./useJavBatch";

export type { Row } from "./useJavBatch";
export { keepManual, sameCode } from "./javBatchSave";

/** สรุปผลบันทึกบนแถบ มีเรื่องที่ยังไม่ได้จับคู่ปกแถบไม่หายเอง */
function doneText(r: SaveResult): BatchDone {
  const some = (list: string[]) => list.slice(0, 5).join(", ") + (list.length > 5 ? " และอื่น ๆ" : "");
  const why = [
    r.review.length && `รอจับคู่ปกเอง ${r.review.length} เรื่อง ${some(r.review)}`,
    r.failed.length && `จับคู่ปกไม่สำเร็จ ${r.failed.length} เรื่อง ${some(r.failed.map((f) => `${f.code} ${f.why}`))}`,
  ].filter(Boolean);
  return {
    ok: !why.length,
    title: `บันทึกข้อมูลแล้ว ${r.saved.length} เรื่อง จับคู่ปก ${r.linked} เรื่อง`,
    detail: why.join(" "),
  };
}

export default function JavBatchDialog(p: {
  open: boolean;
  onClose: () => void;
  /** บันทึกเสร็จ หน้าต่างปิด แถบบนหัวชั้นบอกผล */
  onSaved: (d: BatchDone) => void;
  movies: Movie[];
  /** ผู้ใช้ชี้เรื่องมาเอง เลือกไว้ให้ทุกเรื่องรวมเรื่องที่มีข้อมูลแล้ว */
  picked: boolean;
  /** กดเปิดอีกครั้งตอนพับไว้ เลขนี้เปลี่ยน หน้าต่างเดิมกลับมา */
  ask: number;
  /** ที่ของแถบงานบนหัวชั้น */
  slot: HTMLElement | null;
  /** พาไปหน้าตั้งค่าคลังหนังผู้ใหญ่ ตอนดึงไม่ได้เพราะปิดการออกเน็ต (BUGS ข้อ 427) */
  onSettings?: () => void;
}) {
  const { map, putMany } = useJavMeta();
  const { settings, update } = useSettings();
  const mode = settings?.javNameMode ?? "romaji";
  const online = !!settings?.javOnlineEnabled;

  const b = useJavBatch({ open: p.open, movies: p.movies, picked: p.picked, map, online });
  const { rows, setRows, step } = b;
  const find = useBatchFind(rows);
  const [view, setView] = useState<ImagesView>(null);
  /** แถวแรกที่เพิ่งเลือกจากการพิมพ์จำนวน */
  const [jump, setJump] = useState<{ i: number } | null>(null);
  /** การ์ดตรวจทานปกของเรื่องที่กดตั้งค่าปก เปิดซ้อนบนหน้าต่างนี้ ปิดแล้วอยู่ที่เดิม (BUGS ข้อ 410) */
  const [coverOf, setCoverOf] = useState<string | null>(null);
  /** แถวที่กดหาชื่อนักแสดงจาก JavLibrary เปิดหน้าต่างเปิดเว็บหาข้อมูลซ้อน (BUGS ข้อ 584.7) */
  const [webFor, setWebFor] = useState<Row | null>(null);
  /** พับไว้เบื้องหลัง เหลือแถบบนหัวชั้น */
  const [away, setAway] = useState(false);
  const [asking, setAsking] = useState(false);
  /** ถามก่อนทิ้งข้อมูลที่ดึงมา */
  const [dropping, setDropping] = useState(false);
  useOnChange([p.ask], () => setAway(false));
  const busy = b.running || rows.some((r) => r.busy);
  const left = rows.some(unsaved);
  const { onClose } = p;
  // พับไว้แล้วไม่ได้เรื่องไหนมาเลย ไม่มีอะไรให้ยืนยัน จบงานเลย
  const empty = away && !busy && !left && !b.paused;
  useEffect(() => {
    if (empty) onClose();
  }, [empty, onClose]);

  /** กดปิดหรือ Esc · ดึงอยู่ถามก่อน บันทึกอยู่รอให้เสร็จ มีผลที่ยังไม่บันทึกพับไว้ก่อน ไม่ทิ้งเงียบ ๆ */
  const close = () => {
    if (b.saving) return;
    if (busy) setAsking(true);
    else if (left || b.paused) setAway(true);
    else onClose();
  };
  const leave = (pause: boolean) => {
    if (pause) b.pause();
    setAsking(false);
    setAway(true);
  };
  const confirmAll = async () => {
    const picked = rows.filter((r) => r.checked && r.meta);
    if (!picked.length) {
      b.say({ kind: "info", title: "ยังไม่มีรายการที่มีข้อมูลพร้อมบันทึก" });
      return;
    }
    // หน้าต่างปิดทันทีที่กด แถบบนหัวชั้นบอกผล บันทึกไม่ได้หน้าต่างกลับมาพร้อมเหตุผล (BUGS ข้อ 1444)
    b.setSaving({ n: 0, total: picked.length });
    setAway(true);
    try {
      // เรื่องที่ชั้นยังว่าง ปกค่อย ๆ ขึ้นหลังหน้าต่างปิด
      raise(picked.filter((r) => !r.movie.thumb && !r.movie.linked?.length).map((r) => r.movie.id));
      const got = await saveRows(picked);
      putMany(got.saved);
      p.onSaved(doneText(got));
    } catch (e) {
      b.setSaving(null);
      setAway(false);
      b.say({ kind: "bad", title: "บันทึกไม่สำเร็จ", detail: String(e) });
      return;
    }
    // รูปนักแสดงอยู่บนไดรฟ์แล้ว เลือกให้คนที่ยังไม่มีหลังหน้าต่างปิด คนกดบันทึกไม่ต้องรอ (BUGS ข้อ 1444)
    const cast = picked.flatMap((r) => r.meta?.actresses ?? []);
    const photos = await pickCastPhotos(cast, settings?.javActressPhotos);
    if (photos) await update({ javActressPhotos: photos });
  };

  const drop = (
    <DropAsk
      b={b}
      open={dropping}
      onBack={() => setDropping(false)}
      onDrop={() => {
        setDropping(false);
        b.cancel();
      }}
    />
  );
  if (away)
    return (
      <>
        {p.slot &&
          createPortal(<BatchBar b={b} onShow={() => setAway(false)} onDrop={() => setDropping(true)} />, p.slot)}
        {drop}
      </>
    );
  return (
    <Dialog
      open={p.open}
      onClose={close}
      kind="work"
      width={1600}
      height="calc(100vh - 48px)"
      title="ดึงข้อมูลจากรหัส ตรวจผลก่อนยืนยัน"
      said={b.said}
      actions={<BatchFoot b={b} onClose={close} onDrop={() => setDropping(true)} onConfirm={() => void confirmAll()} />}
    >
      {/* มีแค่ MGStage ที่กันคนนอกญี่ปุ่น ปิดเว็บนี้ไว้แล้วไม่ต้องเตือน (BUGS ข้อ 1424.1) */}
      <JavVpnBanner online={online && !settings?.javSiteSkip?.includes("MGStage")} />
      <div className="jbatch-top">
        <FindBox f={find} />
        {find.found ? (
          <FindPick b={b} found={find.found} />
        ) : online ? (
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
        locked={b.running}
        shown={find.found?.shown ?? null}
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
                close();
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
      <BatchAsk
        b={b}
        open={asking && busy}
        onBack={() => setAsking(false)}
        onAway={() => leave(false)}
        onPause={() => leave(true)}
      />
      {drop}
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
