/* หน้าต่างตารางตรวจผลดึงข้อมูลจากรหัส (ROADMAP ข้อ 20 · แผน docs/PLAN-2026-12-11-ข้อมูลหนังผู้ใหญ่.md ขั้น 4)
   แกะรหัสจากชื่อไฟล์ · ดึงจาก .nfo หรือเว็บ (เมื่อเปิดสวิตช์ออกเน็ต) · กดปุ่มตั้งค่าปกเพื่อเปิดหน้าครอปปก · ยืนยันบันทึกรวม */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { listen } from "@tauri-apps/api/event";
import { kb } from "../../lib/popup";
import Dialog from "../../components/Dialog";
import { Keep, Switch } from "../../components/ui";
import { IbTick, IcClose, IcDownload, IcRefresh, IcStop } from "../../components/icons";
import { useToast } from "../../components/Toasts";
import { javApi, type CodeConfidence, type CoverRec, type JavMeta, type Movie } from "../../lib/api";
import ImageViewer from "../../components/ImageViewer";
import { isNetOffline, useJavMeta } from "../../lib/javMeta";
import { useSettings } from "../../lib/settings";
import { CodeCell, CoverCell, CoverSetDialog, InfoCell, castSite, type Step } from "./JavBatchCells";
import { saveRows } from "./javBatchSave";
import JavWebDialog from "./JavWebDialog";

export type Row = {
  movie: Movie;
  code: string;
  confidence: CodeConfidence;
  checked: boolean;
  busy: boolean;
  meta: JavMeta | null;
  err: string;
  /** ป้ายเวอร์ชันจากชื่อไฟล์ เช่น uncensored (BUGS ข้อ 374) */
  tags: string[];
  /** ปกที่ดึงมาพร้อมข้อมูล ครอปและเทียบแล้ว ยังไม่จับคู่ (BUGS ข้อ 369.7.1) */
  cover: CoverRec | null;
  coverBusy: boolean;
  /** ข้อมูลเดิมที่แก้เองไว้ (source manual) · ดึงซ้ำแล้วบันทึก เติมเฉพาะช่องที่ว่าง ไม่ทับ (AUDIT-2026-12-12 ข้อ 34) */
  manual?: JavMeta | null;
};

export { keepManual, sameCode } from "./javBatchSave";

/** ช่องติ๊กแบบเดียวกับตารางแทร็กในหน้าเสียงและซับ (BUGS ข้อ 369.6 เดิมช่องติ๊กดิบของเบราว์เซอร์กับปุ่มป้าย ดึง/ไม่ดึง) */
const Cbx = ({ on }: { on: boolean }) => <span className={"cbx " + (on ? "on" : "off")}>{on && <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="4" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}</span>;

/** ชื่อไฟล์ที่ตัวหนาเฉพาะรหัส หาไม่เจอในชื่อ (ชื่อเขียนรหัสต่างแบบ) ไม่หนาเลย · เทียบโดยไม่สนตัวพิมพ์ ขีด ขีดล่าง เว้นวรรค (BUGS ข้อ 580.4) */
function SrcName({ name, code }: { name: string; code: string }) {
  const want = code.trim().toUpperCase().replace(/[-_ ]/g, "");
  if (!want) return <TagWords s={name} />;
  // ไล่หาช่วงในชื่อที่ตัดขีดแล้วตรงรหัส เริ่มที่ตัวอักษรหรือตัวเลข
  for (let i = 0; i < name.length; i++) {
    if (!/[A-Za-z0-9]/.test(name[i])) continue;
    let j = i, got = "";
    while (j < name.length && got.length < want.length) { const ch = name[j]; if (!/[-_ ]/.test(ch)) got += ch.toUpperCase(); j++; }
    if (got === want) return <><TagWords s={name.slice(0, i)} /><b>{name.slice(i, j)}</b><TagWords s={name.slice(j)} /></>;
  }
  return <TagWords s={name} />;
}

/** คำบอกรุ่นที่ตัวแกะรหัสรู้จัก (media/javname.rs) ระบายสีเขียวหัวเป็ดเข้ม บอกว่าระบบรู้ว่าคำนี้คือป้าย ต่างจากรหัสที่เป็นตัวหนา
 *  (BUGS ข้อ 584.3 พี่กัน "สื่อว่าระบบก็รู้ว่าคำนี้คืออะไรเพราะมันคือการติด tag เเต่ใส่สีให้ต่างจากรหัส") */
const TAG_RE = /\[?(?<![A-Za-z0-9])(?:reduc(?:ing|ed)[ _-]?mosaic|uncensored|leak(?:ed)?|blu[ -]?ray|4k|1080p|720p|chinese[ _-]?sub|thai[ _-]?sub|debut)(?![A-Za-z0-9])\]?|デビュー/gi;
function TagWords({ s }: { s: string }) {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of s.matchAll(TAG_RE)) {
    const at = m.index ?? 0;
    if (at > last) out.push(s.slice(last, at));
    out.push(<span key={at} className="jsrc-tag" data-jav-name-tag>{m[0]}</span>);
    last = at + m[0].length;
  }
  if (last < s.length) out.push(s.slice(last));
  return <>{out}</>
}

export default function JavBatchDialog(p: {
  open: boolean;
  onClose: () => void;
  movies: Movie[];
  /** พาไปหน้าตั้งค่าคลังหนังผู้ใหญ่ ตอนดึงไม่ได้เพราะปิดการออกเน็ต (BUGS ข้อ 427) */
  onSettings?: () => void;
}) {
  const { map, save } = useJavMeta();
  const { settings, update } = useSettings();
  const toast = useToast();
  const mode = settings?.javNameMode ?? "romaji";
  const online = !!settings?.javOnlineEnabled;

  const [rows, setRows] = useState<Row[]>([]);
  const [view, setView] = useState<string | null>(null);
  /** การ์ดตรวจทานปกของเรื่องที่กดตั้งค่าปก เปิดซ้อนบนหน้าต่างนี้ ปิดแล้วอยู่ที่เดิม (BUGS ข้อ 410) */
  const [coverOf, setCoverOf] = useState<string | null>(null);
  /** แถวที่กดหาชื่อนักแสดงจาก JavLibrary เปิดหน้าต่างเปิดเว็บหาข้อมูลซ้อน (BUGS ข้อ 584.7) */
  const [webFor, setWebFor] = useState<Row | null>(null);
  const [running, setRunning] = useState(false);
  /** ความคืบหน้าของดึงทุกเรื่อง เรื่องที่เท่าไหร่ จากทั้งหมด เวลาเริ่ม เวลารวมของเรื่องที่จบแล้ว (BUGS ข้อ 580.4 พี่กันทัก "ไม่บอกเวลาเลยว่าใช้เวลาดึงนานเเค่ไหน") */
  const [prog, setProg] = useState<{ n: number; total: number; t0: number; doneMs: number } | null>(null);
  /** กดหยุดดึง จบหลังเรื่องที่กำลังดึงอยู่ เรื่องที่ได้แล้วยังอยู่ในตาราง (BUGS ข้อ 580.4 พี่กันสั่ง "มันต้องหยุดได้สิ") */
  const stopRef = useRef(false);
  const [stopping, setStopping] = useState(false);
  // ระหว่างดึง บอกเว็บที่กำลังลองจริงจากฝั่ง Rust (เหตุการณ์ jav-fetch-step) กับเวลาที่เดิน (BUGS ข้อ 369.4 พี่กันสั่ง "ระหว่างรอ ต้องมีการบอกนะ ไม่เงียบ")
  // เดิมขึ้นแค่ กำลังดึงข้อมูล… นิ่ง ทั้งที่ไล่หลายเว็บนานได้เป็นนาที
  const [step, setStep] = useState<Step | null>(null);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!p.open) return;
    const off = listen<{ code: string; source: string; n: number; total: number }>("jav-fetch-step", (e) => setStep((cur) => ({ ...e.payload, t0: cur && cur.code === e.payload.code ? cur.t0 : Date.now() })));
    return () => { void off.then((f) => f()); };
  }, [p.open]);
  const anyBusy = rows.some((r) => r.busy) || !!prog;
  useEffect(() => {
    if (!anyBusy) return;
    const id = window.setInterval(() => tick((x) => x + 1), 1000);
    return () => window.clearInterval(id);
  }, [anyBusy]);

  useEffect(() => {
    if (!p.open) return;
    let live = true;
    void Promise.all(
      p.movies.map(async (movie): Promise<Row> => {
        const existing = map[movie.id] ?? null;
        const parsed = await javApi.parseCode(movie.name + "." + movie.ext).catch(() => ({ code: "", confidence: "none" as CodeConfidence, tags: [] as string[] }));
        const code = existing?.code || parsed.code;
        return { movie, code, confidence: existing?.code ? "exact" : parsed.confidence, checked: !!code, busy: false, meta: existing, err: "", tags: parsed.tags ?? [], cover: null, coverBusy: false, manual: existing?.source === "manual" ? existing : null };
      }),
    ).then(async (list) => {
      // ปกที่เตรียมไว้แล้วจากรอบก่อน โชว์ตั้งแต่เปิดหน้าต่าง (BUGS ข้อ 386 เดิมเปิดใหม่แล้วเห็นแต่ปุ่มตั้งค่าปก)
      const recs = await javApi.coverList().catch(() => [] as CoverRec[]);
      // รหัสเดียวกันหลายไฟล์ ทุกไฟล์เห็นปกของรหัสนั้น (AUDIT-2026-12-12 ข้อ 9)
      const byMovie = new Map(recs.flatMap((c) => [c.movieId, ...(c.movieIds ?? [])].map((id) => [id, c] as const)));
      if (live) setRows(list.map((r) => ({ ...r, cover: byMovie.get(r.movie.id) ?? null })));
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.open]);

  const fetchRow = async (idx: number, force = false) => {
    if (isNetOffline()) {
      toast({ kind: "warn", title: "คอมพิวเตอร์ไม่ได้เชื่อมต่ออินเทอร์เน็ต", detail: "กรุณาเชื่อมต่อ Wi-Fi หรือสาย LAN ก่อนดึงข้อมูลจากเว็บ" });
      return;
    }
    const r = rows[idx];
    if (!r || !r.code.trim()) return;
    setStep({ code: r.code.trim().toUpperCase(), source: "", n: 0, total: 0, t0: Date.now() });
    setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, busy: true, err: "" } : x)));
    try {
      const got = await javApi.fetchOne(r.movie.id, r.code.trim(), force);
      setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, busy: false, meta: got, checked: true, err: "", coverBusy: !!got.coverUrl } : x)));
      // ดึงข้อมูลแล้วได้ปกมาด้วย ทั้งปกฉบับดาวน์โหลดกับปกกล่องดีวีดี ครอปปกตั้งให้ (BUGS ข้อ 369.7.1 พี่กัน "มันจะมาทั้งปกเลย")
      if (got.coverUrl) {
        const rec = await javApi.coverPrepare(r.movie.id, got.code || r.code.trim(), got.coverUrl, got.covers).catch((e) => { toast({ kind: "warn", title: `โหลดปก ${r.code} ไม่สำเร็จ`, detail: String(e) }); return null; });
        setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, cover: rec, coverBusy: false } : x)));
      }
    } catch (e) {
      setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, busy: false, err: String(e) } : x)));
    }
  };

  const fetchAll = async () => {
    if (isNetOffline()) {
      toast({ kind: "warn", title: "คอมพิวเตอร์ไม่ได้เชื่อมต่ออินเทอร์เน็ต", detail: "กรุณาเชื่อมต่อ Wi-Fi หรือสาย LAN ก่อนดึงข้อมูลจากเว็บ" });
      return;
    }
    if (!online) {
      toast({ kind: "warn", title: "ปิดการออกเน็ตอยู่", detail: "เปิดสวิตช์อนุญาตออกเน็ตในตั้งค่า → คลังหนังผู้ใหญ่ก่อนดึงข้อมูล" });
      return;
    }
    const todo = rows.map((r, i) => (r.checked && r.code.trim() ? i : -1)).filter((i) => i >= 0);
    stopRef.current = false;
    setStopping(false);
    setRunning(true);
    const t0 = Date.now();
    let doneMs = 0;
    for (let k = 0; k < todo.length; k++) {
      if (stopRef.current) break;
      setProg({ n: k + 1, total: todo.length, t0, doneMs });
      const s = Date.now();
      // ตัวดึงฝั่ง Rust หน่วงแยกตามเว็บให้เองแล้ว ไม่หน่วงซ้ำตรงนี้ (BUGS ข้อ 370.9)
      await fetchRow(todo[k], false);
      doneMs += Date.now() - s;
    }
    setProg(null);
    setStopping(false);
    setRunning(false);
  };


  const confirmAll = async () => {
    const picked = rows.filter((r) => r.checked && r.meta);
    if (!picked.length) {
      toast({ kind: "info", title: "ยังไม่มีรายการที่มีข้อมูลพร้อมบันทึก" });
      return;
    }
    setRunning(true);
    const { ok, linked, review } = await saveRows(picked, save);
    setRunning(false);
    toast({ kind: "ok", title: `บันทึกข้อมูลแล้ว ${ok} เรื่อง และจับคู่ปก ${linked} เรื่อง`, detail: review ? `อีก ${review} เรื่องรอตรวจในตั้งค่า หัวข้อปกหนังผู้ใหญ่` : undefined });
    p.onClose();
  };

  const readyCount = rows.filter((r) => r.checked && r.meta).length;
  // ข้อความบนปุ่มดึงตอนกำลังดึงหลายเรื่อง เวลาที่เหลือคิดจากเวลาเฉลี่ยของเรื่องที่ดึงจบแล้ว (BUGS ข้อ 580.4)
  const progText = (() => {
    if (!prog) return "";
    const now = Date.now();
    const mmss = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
    let left = "";
    if (prog.n > 1) {
      const avg = prog.doneMs / (prog.n - 1);
      const cur = now - (prog.t0 + prog.doneMs);
      const rem = Math.max(0, avg * (prog.total - prog.n + 1) - cur);
      left = rem < 60000 ? " เหลือไม่ถึงนาที" : ` เหลือราว ${Math.round(rem / 60000)} นาที`;
    }
    return `ดึงเรื่องที่ ${prog.n} จาก ${prog.total} ผ่านไป ${mmss(now - prog.t0)}${left}`;
  })();
  // กันที่ปุ่มเท่าข้อความยาวสุดของรอบนี้ ตัวเลขเปลี่ยนแล้วปุ่มไม่หดขยาย (docs/claude/design-text-ui.md ปุ่มที่ข้อความเปลี่ยนตามสถานะ)
  const progGhost = prog ? [`ดึงเรื่องที่ ${prog.total} จาก ${prog.total} ผ่านไป 00:00 เหลือราว 00 นาที`.replace(/\d/g, "0"), "กำลังหยุดหลังเรื่องที่ดึงอยู่…"] : [];

  return (
    <Dialog open={p.open} onClose={p.onClose} kind="work" width={1600} height="calc(100vh - 48px)" title="ดึงข้อมูลจากรหัส ตรวจผลก่อนยืนยัน" actions={
      <>
        {/* ปุ่มที่กดไม่ได้จางและบอกเหตุผล (BUGS ข้อ 369.6) */}
        <button type="button" className={"btn " + (running || !rows.length ? "btn-wait" : "btn-ghost")} style={{ marginRight: "auto" }} aria-disabled={running || !rows.length || undefined}
          title={running ? "กำลังดึงข้อมูล รอให้เสร็จก่อน" : !rows.length ? "กำลังแกะรหัสจากชื่อไฟล์" : undefined} onClick={() => { if (!running && rows.length) void fetchAll(); }}>
          {prog ? <Keep all={progGhost} icon={<IcDownload size={14} />}>{stopping ? "กำลังหยุดหลังเรื่องที่ดึงอยู่…" : progText}</Keep>
            : <><IcDownload size={14} />{running ? "กำลังดึงข้อมูล…" : "ดึงข้อมูลเรื่องที่เลือก"}</>}
        </button>
        {/* ระหว่างดึงหลายเรื่อง ปุ่มปิดเป็นปุ่มหยุดดึง จบหลังเรื่องที่กำลังดึง แล้วกลับเป็นปุ่มปิด (BUGS ข้อ 580.4 · ไอคอนข้อ 580.6) */}
        {prog ? (
          <button type="button" className={"btn " + (stopping ? "btn-wait" : "btn-ghost")} aria-disabled={stopping || undefined}
            title={stopping ? "รอเรื่องที่กำลังดึงอยู่จบก่อน" : "หยุดหลังเรื่องที่กำลังดึงอยู่ เรื่องที่ได้แล้วยังเลือกบันทึกได้"}
            onClick={() => { if (!stopping) { stopRef.current = true; setStopping(true); } }} data-jav-stop>
            <Keep all={["หยุดดึง", "กำลังหยุด…"]} icon={<IcStop size={13} />}>{stopping ? "กำลังหยุด…" : "หยุดดึง"}</Keep>
          </button>
        ) : (
          <button type="button" className={"btn " + (running ? "btn-wait" : "btn-ghost")} aria-disabled={running || undefined} title={running ? "กำลังบันทึก รอให้เสร็จก่อน" : undefined} onClick={() => { if (!running) p.onClose(); }} data-jav-close>
            <IcClose size={13} />ปิด
          </button>
        )}
        {/* ไม่มีรายการพร้อมบันทึกหรือกำลังทำงาน ปุ่มจางและบอกเหตุผลตอนชี้ (BUGS ข้อ 368 เดิมใช้ disabled ปุ่มยังเป็นสีชมพูเข้มเหมือนกดได้) */}
        <button type="button" className={"btn " + (running || readyCount === 0 ? "btn-wait" : "btn-main")} aria-disabled={running || readyCount === 0 || undefined}
          title={running ? "กำลังทำงาน รอให้เสร็จก่อน" : readyCount === 0 ? "ยังไม่มีเรื่องที่เลือกและดึงข้อมูลแล้ว ดึงข้อมูลก่อนจึงบันทึกได้" : undefined}
          onClick={() => { if (!running && readyCount > 0) void confirmAll(); }} data-jav-confirm>
          <IbTick size={14} />ยืนยันที่เลือก ({readyCount})
        </button>
      </>
    }>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 8 }}>
        <div className="small" style={{ color: "var(--txt2)" }}>
          {online ? "โหมดออนไลน์เปิดอยู่ ลอง MGStage (รหัส MGS) หรือ FANZA (ถ้าใส่คีย์) → r18.dev → JavDB → JavBus → JavLibrary โดยหน่วงเวลาแยกตามเว็บให้เอง" : "โหมดออฟไลน์: แกะรหัสให้ก่อน (เปิดสวิตช์ด้านขวาเพื่ออนุญาตดึงข้อมูลจากเว็บ)"}
        </div>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 7, flex: "none" }}>
          <span className="small" style={{ fontWeight: 600 }}>{online ? "ดึงจากเว็บ: เปิด" : "ดึงจากเว็บ: ปิด"}</span>
          <Switch on={online} onChange={(v) => void update({ javOnlineEnabled: v })} label="อนุญาตดึงข้อมูลจากเว็บ" />
        </div>
      </div>
      {/* หน้าต่างกว้างได้ถึง 1,600 สูงเกือบเต็มจอ ตารางกินที่ที่เหลือแล้วเลื่อนในตัว หัวตารางตรึง (BUGS ข้อ 580.4 พี่กันสั่ง "ขยาย หน้าจอตั้งใหญ่ จะกรอบเล็กทำไม")
          เดิมหน้าต่าง 920 ตารางสูงตายตัว 420 จอ 1080 เห็นสองเรื่องครึ่ง คอลัมน์ปกกับปุ่มดึงซ้ำเลยขอบขวา (ข้อ 580 580.5) */}
      <div className="tblwrap jbatch-wrap" data-jav-batch-wrap>
        {/* ล็อกความกว้างคอลัมน์ ช่องข้อมูลได้ที่มากสุด ชื่อไฟล์ไม่กินที่ (BUGS ข้อ 580.7 พี่กันตีตกรอบแรก "มันใช้จริงไม่ได้เลย") */}
        <table className="jbatch-tbl">
          <colgroup><col style={{ width: 44 }} /><col style={{ width: "24%" }} /><col style={{ width: 168 }} /><col /><col style={{ width: 250 }} /><col style={{ width: 140 }} /></colgroup>
          <thead>
            <tr>
              <th>{(() => { const all = rows.length > 0 && rows.every((r) => r.checked); return (
                <span className="chk" aria-checked={all} aria-label="เลือกทุกเรื่อง" title={all ? "ไม่ดึงทุกเรื่อง" : "ดึงทุกเรื่อง"} {...kb(() => setRows((prev) => prev.map((x) => ({ ...x, checked: !all }))))} role="checkbox" data-jav-allpick><Cbx on={all} /></span>); })()}</th>
              <th>ไฟล์ต้นทาง</th>
              <th>รหัสที่แกะได้</th>
              <th>ข้อมูลที่จะบันทึก</th>
              <th>ปก</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.movie.id} style={r.checked ? undefined : { opacity: 0.55 }}>
                <td>
                  <span className="chk" aria-checked={r.checked} aria-label={`ดึงข้อมูล ${r.movie.name}`} title={r.checked ? "เอาออกจากที่เลือก ข้ามเรื่องนี้ไม่ดึง" : "เลือกเพื่อดึงเรื่องนี้"}
                    {...kb(() => setRows((prev) => prev.map((x, k) => (k === i ? { ...x, checked: !x.checked } : x))))} role="checkbox" data-jav-pick><Cbx on={r.checked} /></span>
                </td>
                {/* ชื่อไฟล์จองสี่บรรทัด ยาวกว่านั้นขึ้นครบ (BUGS ข้อ 584.2 584.15) ชี้แล้วเห็นชื่อเต็ม ตัวหนาเฉพาะรหัส (BUGS ข้อ 580.4 · เดิมตัวหนาทั้งชื่อตัดห้าบรรทัด ข้อ 580.1 พี่กันทัก "ชื่อมันเบียดเสียดมาก") */}
                <td className="jsrc" title={`${r.movie.name}.${r.movie.ext}`} data-jav-src><div className="jsrc-in"><SrcName name={r.movie.name} code={r.code} />.{r.movie.ext}</div></td>
                <CodeCell r={r} i={i} setRows={setRows} />
                <InfoCell r={r} mode={mode} step={step} onFindCast={() => setWebFor(r)} onSettings={p.onSettings ? () => { p.onClose(); p.onSettings?.(); } : undefined} />
                <CoverCell r={r} onSet={setCoverOf} />
                <td>
                  <button type="button" className={"btn btn-sm " + (r.busy || !r.code.trim() ? "btn-wait" : "btn-ghost")} aria-disabled={r.busy || !r.code.trim() || undefined}
                    title={r.busy ? "กำลังดึงเรื่องนี้อยู่" : !r.code.trim() ? "กรอกรหัสก่อน" : "ดึงใหม่จากเว็บ ไม่ใช้ข้อมูลที่จำไว้"} onClick={() => { if (!r.busy && r.code.trim()) void fetchRow(i, true); }}>
                    <IcRefresh size={13} />ดึงซ้ำ
                  </button>
                  {/* แหล่งที่ได้ข้อมูลอยู่ใต้ปุ่มดึงซ้ำ (BUGS ข้อ 380 พี่กันสั่ง "เอาชื่อ api อยู่ล่างอันนี้") */}
                  {/* แหล่งข้อมูลป้ายละเว็บเรียงลงมา (BUGS ข้อ 583.6 เดิมป้ายเดียว r18.dev + Jav321 + libredmm ในคอลัมน์แคบโดนจัดกระจายตัวอักษรถ่าง) */}
                  {r.meta?.source && <div className="jsrc-pills" data-jav-source>{r.meta.source.split(" + ").map((s) => <span key={s} className="javpill ok">{s}</span>)}</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {webFor && <JavWebDialog open m={webFor.movie} initialCode={webFor.code} initialSite={castSite(webFor)} onClose={() => setWebFor(null)}
        onSaved={(m) => setRows((rs) => rs.map((x) => (x.movie.id === webFor.movie.id ? { ...x, meta: m, checked: true, err: "" } : x)))} />}
      {view && <ImageViewer src={view} onClose={() => setView(null)} />}
      <CoverSetDialog rec={coverOf ? rows.find((x) => x.cover?.code === coverOf)?.cover ?? null : null} onClose={() => setCoverOf(null)} onView={setView}
        onChange={(n) => setRows((rs) => rs.map((x) => (x.cover?.code === n.code ? { ...x, cover: n } : x)))} />
    </Dialog>
  );
}
