/* หน้าต่างตารางตรวจผลดึงข้อมูลจากรหัส (ROADMAP ข้อ 20 · แผน docs/PLAN-2026-12-11-ข้อมูลหนังผู้ใหญ่.md ขั้น 4)
   แกะรหัสจากชื่อไฟล์ · ดึงจาก .nfo หรือเว็บ (เมื่อเปิดสวิตช์ออกเน็ต) · กดปุ่มตั้งค่าปกเพื่อเปิดหน้าครอปปก · ยืนยันบันทึกรวม */
import { Fragment, useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { kb } from "../../lib/popup";
import Dialog from "../../components/Dialog";
import { Switch } from "../../components/ui";
import { IbTick, IcRefresh, IcSearch } from "../../components/icons";
import { useToast } from "../../components/Toasts";
import { EDITION_LABEL, javApi, type CodeConfidence, type CoverRec, type JavMeta, type Movie } from "../../lib/api";
import ImageViewer from "../../components/ImageViewer";
import { isNetOffline, useJavMeta } from "../../lib/javMeta";
import { useSettings } from "../../lib/settings";
import { CodeCell, CoverCell, CoverSetDialog, InfoCell, TitleRow, type Step } from "./JavBatchCells";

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

/** รหัสเดียวกันไหม ไม่สนตัวพิมพ์ ขีด ช่องว่าง */
export const sameCode = (a: string, b: string) => a.replace(/[-\s]/g, "").toUpperCase() === b.replace(/[-\s]/g, "").toUpperCase();

/** บันทึกทับข้อมูลที่แก้เอง · ช่องที่แก้เองไว้คงเดิม เติมเฉพาะช่องที่ว่างจากข้อมูลที่ดึงมา (AUDIT-2026-12-12 ข้อ 34 · BUGS ข้อ 450.7) */
export function keepManual(manual: JavMeta, got: JavMeta): JavMeta {
  const pick = (a: string, b: string) => (a.trim() ? a : b);
  return {
    ...got,
    titleOrig: pick(manual.titleOrig, got.titleOrig), titleEn: pick(manual.titleEn, got.titleEn), releaseDate: pick(manual.releaseDate, got.releaseDate),
    studio: pick(manual.studio, got.studio), label: pick(manual.label, got.label), series: pick(manual.series, got.series), director: pick(manual.director, got.director),
    actresses: manual.actresses.length ? manual.actresses : got.actresses, tags: manual.tags.length ? manual.tags : got.tags,
    coverUrl: pick(manual.coverUrl, got.coverUrl), source: "manual",
  };
}

/** ช่องติ๊กแบบเดียวกับตารางแทร็กในหน้าเสียงและซับ (BUGS ข้อ 369.6 เดิมช่องติ๊กดิบของเบราว์เซอร์กับปุ่มป้าย ดึง/ไม่ดึง) */
const Cbx = ({ on }: { on: boolean }) => <span className={"cbx " + (on ? "on" : "off")}>{on && <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="4" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}</span>;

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
  const [running, setRunning] = useState(false);
  // ระหว่างดึง บอกเว็บที่กำลังลองจริงจากฝั่ง Rust (เหตุการณ์ jav-fetch-step) กับเวลาที่เดิน (BUGS ข้อ 369.4 พี่กันสั่ง "ระหว่างรอ ต้องมีการบอกนะ ไม่เงียบ")
  // เดิมขึ้นแค่ กำลังดึงข้อมูล… นิ่ง ทั้งที่ไล่หลายเว็บนานได้เป็นนาที
  const [step, setStep] = useState<Step | null>(null);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!p.open) return;
    const off = listen<{ code: string; source: string; n: number; total: number }>("jav-fetch-step", (e) => setStep((cur) => ({ ...e.payload, t0: cur && cur.code === e.payload.code ? cur.t0 : Date.now() })));
    return () => { void off.then((f) => f()); };
  }, [p.open]);
  const anyBusy = rows.some((r) => r.busy);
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
        const rec = await javApi.coverPrepare(r.movie.id, got.code || r.code.trim(), got.coverUrl).catch((e) => { toast({ kind: "warn", title: `โหลดปก ${r.code} ไม่สำเร็จ`, detail: String(e) }); return null; });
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
    setRunning(true);
    for (let i = 0; i < rows.length; i++) {
      if (!rows[i].checked || !rows[i].code.trim()) continue;
      // ตัวดึงฝั่ง Rust หน่วงแยกตามเว็บให้เองแล้ว ไม่หน่วงซ้ำตรงนี้ (BUGS ข้อ 370.9)
      await fetchRow(i, false);
    }
    setRunning(false);
  };


  const confirmAll = async () => {
    const picked = rows.filter((r) => r.checked && r.meta);
    if (!picked.length) {
      toast({ kind: "info", title: "ยังไม่มีรายการที่มีข้อมูลพร้อมบันทึก" });
      return;
    }
    setRunning(true);
    let ok = 0, linked = 0, review = 0;
    const linkedCodes = new Set<string>();
    for (const r of picked) {
      if (!r.meta) continue;
      try {
        // ป้ายเวอร์ชันจากชื่อไฟล์เก็บเป็นแท็ก กรองได้ (BUGS ข้อ 374 "สำคัญคือสิ่งที่บอกว่าอันเซ็นแหละ")
        const extra = r.tags.map((t) => EDITION_LABEL[t] ?? t).filter((t) => !r.meta!.tags.includes(t));
        // ข้อมูลเดิมแก้เองไว้ และรหัสยังตรงกัน เติมเฉพาะช่องที่ว่าง ไม่ทับทั้งเรื่อง
        const base = r.manual && r.meta !== r.manual && sameCode(r.manual.code, r.code) ? keepManual(r.manual, r.meta) : r.meta;
        await save({ ...base, tags: [...extra.filter((t) => !base.tags.includes(t)), ...base.tags], code: r.code.trim().toUpperCase() || base.code, updatedAt: new Date().toISOString() });
        ok++;
      } catch { /* ข้ามรายการที่พัง */ }
      // ยืนยันแล้วจับคู่ปกทันที แบบจับคู่อย่างเดียว ไม่เขียนไฟล์ · ปกเดิมในเครื่องไม่ตรงกับปกจากเว็บ ไม่จับคู่เอง ส่งไปตรวจในตั้งค่า
      const c = r.cover;
      if (c && !c.nowPrinting && (c.digital || c.dvd)) {
        if (c.existing && c.existing.verdict !== "same") { review++; continue; }
        // จับคู่ครั้งเดียวต่อรหัส ฝั่งโปรแกรมจับคู่ให้ทุกไฟล์ของรหัสนั้นแล้ว
        if (linkedCodes.has(c.code)) { linked++; continue; }
        try { await javApi.coverLink(c.code); linkedCodes.add(c.code); linked++; } catch { review++; }
      }
    }
    setRunning(false);
    toast({ kind: "ok", title: `บันทึกข้อมูลแล้ว ${ok} เรื่อง · จับคู่ปก ${linked} เรื่อง`, detail: review ? `อีก ${review} เรื่องรอตรวจในตั้งค่า หัวข้อปกหนังผู้ใหญ่` : undefined });
    p.onClose();
  };

  const readyCount = rows.filter((r) => r.checked && r.meta).length;

  return (
    <Dialog open={p.open} onClose={p.onClose} kind="work" width={920} title="ดึงข้อมูลจากรหัส · ตารางตรวจผลก่อนยืนยัน" actions={
      <>
        {/* ปุ่มที่กดไม่ได้จางและบอกเหตุผล (BUGS ข้อ 369.6) */}
        <button type="button" className={"btn " + (running || !rows.length ? "btn-wait" : "btn-ghost")} style={{ marginRight: "auto" }} aria-disabled={running || !rows.length || undefined}
          title={running ? "กำลังดึงข้อมูล รอให้เสร็จก่อน" : !rows.length ? "กำลังแกะรหัสจากชื่อไฟล์" : undefined} onClick={() => { if (!running && rows.length) void fetchAll(); }}>
          <IcSearch size={14} />{running ? "กำลังดึงข้อมูล…" : "ดึงข้อมูลรายการที่ติ๊ก"}
        </button>
        <button type="button" className={"btn " + (running ? "btn-wait" : "btn-ghost")} aria-disabled={running || undefined} title={running ? "กำลังดึงข้อมูล รอให้เสร็จก่อน" : undefined} onClick={() => { if (!running) p.onClose(); }}>ปิด</button>
        {/* ไม่มีรายการพร้อมบันทึกหรือกำลังทำงาน ปุ่มจางและบอกเหตุผลตอนชี้ (BUGS ข้อ 368 เดิมใช้ disabled ปุ่มยังเป็นสีชมพูเข้มเหมือนกดได้) */}
        <button type="button" className={"btn " + (running || readyCount === 0 ? "btn-wait" : "btn-main")} aria-disabled={running || readyCount === 0 || undefined}
          title={running ? "กำลังทำงาน รอให้เสร็จก่อน" : readyCount === 0 ? "ยังไม่มีรายการที่ติ๊กและดึงข้อมูลแล้ว ดึงข้อมูลก่อนจึงบันทึกได้" : undefined}
          onClick={() => { if (!running && readyCount > 0) void confirmAll(); }} data-jav-confirm>
          <IbTick size={14} />ยืนยันที่เลือก ({readyCount})
        </button>
      </>
    }>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 8 }}>
        <div className="small" style={{ color: "var(--txt2)" }}>
          {online ? "โหมดออนไลน์เปิดอยู่: ลอง MGStage (รหัส MGS) / FANZA (ถ้าใส่คีย์) → r18.dev → JavDB → JavBus → JavLibrary · หน่วงแยกตามเว็บให้เอง" : "โหมดออฟไลน์: แกะรหัสให้ก่อน (เปิดสวิตช์ด้านขวาเพื่ออนุญาตดึงข้อมูลจากเว็บ)"}
        </div>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 7, flex: "none" }}>
          <span className="small" style={{ fontWeight: 600 }}>{online ? "ดึงจากเว็บ: เปิด" : "ดึงจากเว็บ: ปิด"}</span>
          <Switch on={online} onChange={(v) => void update({ javOnlineEnabled: v })} label="อนุญาตดึงข้อมูลจากเว็บ" />
        </div>
      </div>
      <div className="tblwrap" style={{ maxHeight: 420 }}>
        <table>
          <thead>
            <tr>
              <th style={{ width: 40 }}>{(() => { const all = rows.length > 0 && rows.every((r) => r.checked); return (
                <span className="chk" aria-checked={all} aria-label="เลือกทุกเรื่อง" title={all ? "ไม่ดึงทุกเรื่อง" : "ดึงทุกเรื่อง"} {...kb(() => setRows((prev) => prev.map((x) => ({ ...x, checked: !all }))))} role="checkbox" data-jav-allpick><Cbx on={all} /></span>); })()}</th>
              <th style={{ minWidth: 220 }}>ไฟล์ต้นทาง</th>
              <th style={{ width: 145 }}>รหัสที่แกะได้</th>
              <th>ข้อมูลที่จะบันทึก</th>
              <th style={{ width: 130 }}>ปก</th>
              <th style={{ width: 92 }}></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <Fragment key={r.movie.id}>
              <tr style={r.checked ? undefined : { opacity: 0.55 }} className={r.meta && !r.busy && !r.err ? "jrow-top" : undefined}>
                <td>
                  <span className="chk" aria-checked={r.checked} aria-label={`ดึงข้อมูล ${r.movie.name}`} title={r.checked ? "ติ๊กออกเพื่อข้ามเรื่องนี้ (ไม่ดึง)" : "ติ๊กเพื่อดึงเรื่องนี้"}
                    {...kb(() => setRows((prev) => prev.map((x, k) => (k === i ? { ...x, checked: !x.checked } : x))))} role="checkbox" data-jav-pick><Cbx on={r.checked} /></span>
                </td>
                {/* คอลัมน์กว้างอย่างน้อย 220 ชื่อยาวตัดที่ช่องว่างก่อน ชิดซ้าย ไม่ใช้จัดกระจายแบบไทยที่ยืดตัวอักษร (BUGS ข้อ 369.3 พี่กันทัก "ชื่อไฟลฺ์ต้นทาง เเคบมาก" เดิมแคบ 200 ตัดกลางคำ S S I S - 001.mk v) */}
                <td style={{ minWidth: 220, textAlign: "left", textJustify: "auto", overflowWrap: "break-word", wordBreak: "normal" }} data-jav-src><b>{r.movie.name}</b>.{r.movie.ext}</td>
                <CodeCell r={r} i={i} setRows={setRows} />
                <InfoCell r={r} mode={mode} step={step} onSettings={p.onSettings ? () => { p.onClose(); p.onSettings?.(); } : undefined} />
                <CoverCell r={r} onView={setView} onSet={setCoverOf} />
                <td>
                  <button type="button" className={"btn btn-sm " + (r.busy || !r.code.trim() ? "btn-wait" : "btn-ghost")} aria-disabled={r.busy || !r.code.trim() || undefined}
                    title={r.busy ? "กำลังดึงเรื่องนี้อยู่" : !r.code.trim() ? "กรอกรหัสก่อน" : "ดึงใหม่จากเว็บ ไม่ใช้ข้อมูลที่จำไว้"} onClick={() => { if (!r.busy && r.code.trim()) void fetchRow(i, true); }}>
                    <IcRefresh size={13} />ดึงซ้ำ
                  </button>
                  {/* แหล่งที่ได้ข้อมูลอยู่ใต้ปุ่มดึงซ้ำ (BUGS ข้อ 380 พี่กันสั่ง "เอาชื่อ api อยู่ล่างอันนี้") */}
                  {r.meta?.source && <div style={{ marginTop: 4 }}><span className="javpill ok" data-jav-source>{r.meta.source}</span></div>}
                </td>
              </tr>
              {/* ชื่อเรื่องเต็มอยู่แถวที่สอง กว้างเต็มตาราง ไม่ยึดคอลัมน์ ชิดซ้าย ไม่ยืดตัวอักษร (BUGS ข้อ 378 พี่กันสั่ง "ชื่อเต็มยาวไป เราว่าย้ายไปบรรทัดที่สองดีมั้ย ที่มันไม่ต้องยึดกับตาราง") */}
              <TitleRow r={r} />
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      {view && <ImageViewer src={view} onClose={() => setView(null)} />}
      <CoverSetDialog rec={coverOf ? rows.find((x) => x.cover?.code === coverOf)?.cover ?? null : null} onClose={() => setCoverOf(null)} onView={setView}
        onChange={(n) => setRows((rs) => rs.map((x) => (x.cover?.code === n.code ? { ...x, cover: n } : x)))} />
    </Dialog>
  );
}
