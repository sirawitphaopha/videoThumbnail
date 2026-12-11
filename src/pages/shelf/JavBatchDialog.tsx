/* หน้าต่างตารางตรวจผลดึงข้อมูลจากรหัส (ROADMAP ข้อ 20 · แผน docs/PLAN-2026-12-11-ข้อมูลหนังผู้ใหญ่.md ขั้น 4)
   แกะรหัสจากชื่อไฟล์ · ดึงจาก .nfo หรือเว็บ (เมื่อเปิดสวิตช์ออกเน็ต) · กดปุ่มตั้งค่าปกเพื่อเปิดหน้าครอปปก · ยืนยันบันทึกรวม */
import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import ThaiInput from "../../components/ThaiInput";
import { kb } from "../../lib/popup";
import Dialog from "../../components/Dialog";
import { Switch } from "../../components/ui";
import { IbTick, IcPoster, IcRefresh, IcSearch } from "../../components/icons";
import { useToast } from "../../components/Toasts";
import { javApi, type CodeConfidence, type JavMeta, type Movie } from "../../lib/api";
import { actressLabel, isNetOffline, useJavMeta } from "../../lib/javMeta";
import { useSettings } from "../../lib/settings";
import type { PosterStart } from "../poster/PosterPage";

type Row = {
  movie: Movie;
  code: string;
  confidence: CodeConfidence;
  checked: boolean;
  busy: boolean;
  meta: JavMeta | null;
  err: string;
};

/** ช่องติ๊กแบบเดียวกับตารางแทร็กในหน้าเสียงและซับ (BUGS ข้อ 369.6 เดิมช่องติ๊กดิบของเบราว์เซอร์กับปุ่มป้าย ดึง/ไม่ดึง) */
const Cbx = ({ on }: { on: boolean }) => <span className={"cbx " + (on ? "on" : "off")}>{on && <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="4" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}</span>;

export default function JavBatchDialog(p: {
  open: boolean;
  onClose: () => void;
  movies: Movie[];
  onCoverCrop?: (moviePath: string, image: PosterStart) => void;
}) {
  const { map, save } = useJavMeta();
  const { settings, update } = useSettings();
  const toast = useToast();
  const mode = settings?.javNameMode ?? "romaji";
  const online = !!settings?.javOnlineEnabled;

  const [rows, setRows] = useState<Row[]>([]);
  const [running, setRunning] = useState(false);
  // ระหว่างดึง บอกเว็บที่กำลังลองจริงจากฝั่ง Rust (เหตุการณ์ jav-fetch-step) กับเวลาที่เดิน (BUGS ข้อ 369.4 พี่กันสั่ง "ระหว่างรอ ต้องมีการบอกนะ ไม่เงียบ")
  // เดิมขึ้นแค่ กำลังดึงข้อมูล… นิ่ง ทั้งที่ไล่หลายเว็บนานได้เป็นนาที
  const [step, setStep] = useState<{ code: string; source: string; n: number; total: number; t0: number } | null>(null);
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
        const parsed = await javApi.parseCode(movie.name + "." + movie.ext).catch(() => ({ code: "", confidence: "none" as CodeConfidence }));
        const code = existing?.code || parsed.code;
        return { movie, code, confidence: existing?.code ? "exact" : parsed.confidence, checked: !!code, busy: false, meta: existing, err: "" };
      }),
    ).then((list) => { if (live) setRows(list); });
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
      setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, busy: false, meta: got, checked: true, err: "" } : x)));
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
      await fetchRow(i, false);
      if (i + 1 < rows.length) await new Promise((ok) => setTimeout(ok, 1200));
    }
    setRunning(false);
  };

  const openCover = async (r: Row) => {
    if (!r.meta?.coverUrl || !p.onCoverCrop) {
      toast({ kind: "info", title: "ยังไม่มีลิงก์รูปปก", detail: "ดึงข้อมูลจากรหัสก่อนจึงจะโหลดรูปปกมาครอปได้" });
      return;
    }
    try {
      const localPath = await javApi.downloadCover(r.meta.coverUrl, r.code || r.movie.name);
      // ครอปฝั่งขวา (ปกตั้ง 2:3) เป็นค่าตั้งต้นในหน้าต่างครอปปก
      p.onCoverCrop(r.movie.path, { path: localPath, geo: { rotate: 0, flip: false, mode: "crop", pad: "#f6dbe5", x: 0.525, y: 0, w: 0.475, h: 1 } });
      p.onClose();
    } catch (e) {
      toast({ kind: "bad", title: "โหลดรูปปกไม่สำเร็จ", detail: String(e) });
    }
  };

  const confirmAll = async () => {
    const picked = rows.filter((r) => r.checked && r.meta);
    if (!picked.length) {
      toast({ kind: "info", title: "ยังไม่มีรายการที่มีข้อมูลพร้อมบันทึก" });
      return;
    }
    setRunning(true);
    let ok = 0;
    for (const r of picked) {
      if (!r.meta) continue;
      try {
        await save({ ...r.meta, code: r.code.trim().toUpperCase() || r.meta.code, updatedAt: new Date().toISOString() });
        ok++;
      } catch { /* ข้ามรายการที่พัง */ }
    }
    setRunning(false);
    toast({ kind: "ok", title: `บันทึกข้อมูลแล้ว ${ok} เรื่อง` });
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
          {online ? "โหมดออนไลน์เปิดอยู่: ลอง MGStage (รหัส MGS) / FANZA (ถ้าใส่คีย์) → r18.dev → JavDB → JavBus → JavLibrary · หน่วง 1.2 วินาที/เรื่อง" : "โหมดออฟไลน์: แกะรหัสให้ก่อน (เปิดสวิตช์ด้านขวาเพื่ออนุญาตดึงข้อมูลจากเว็บ)"}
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
              <th style={{ width: 92 }}>ปก</th>
              <th style={{ width: 92 }}></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.movie.id} style={r.checked ? undefined : { opacity: 0.55 }}>
                <td>
                  <span className="chk" aria-checked={r.checked} aria-label={`ดึงข้อมูล ${r.movie.name}`} title={r.checked ? "ติ๊กออกเพื่อข้ามเรื่องนี้ (ไม่ดึง)" : "ติ๊กเพื่อดึงเรื่องนี้"}
                    {...kb(() => setRows((prev) => prev.map((x, k) => (k === i ? { ...x, checked: !x.checked } : x))))} role="checkbox" data-jav-pick><Cbx on={r.checked} /></span>
                </td>
                {/* คอลัมน์กว้างอย่างน้อย 220 ชื่อยาวตัดที่ช่องว่างก่อน ชิดซ้าย ไม่ใช้จัดกระจายแบบไทยที่ยืดตัวอักษร (BUGS ข้อ 369.3 พี่กันทัก "ชื่อไฟลฺ์ต้นทาง เเคบมาก" เดิมแคบ 200 ตัดกลางคำ S S I S - 001.mk v) */}
                <td style={{ minWidth: 220, textAlign: "left", textJustify: "auto", overflowWrap: "break-word", wordBreak: "normal" }} data-jav-src><b>{r.movie.name}</b>.{r.movie.ext}</td>
                <td>
                  <div style={{ width: 140 }}><ThaiInput label={`รหัสของ ${r.movie.name}`} value={r.code} onChange={(v) => setRows((prev) => prev.map((x, k) => (k === i ? { ...x, code: v } : x)))} /></div>
                  <div style={{ marginTop: 3 }}>
                    <span className={"javpill " + (r.confidence === "exact" ? "ok" : "warn")}>
                      {r.confidence === "exact" ? "แม่นยำ" : r.confidence === "guess" ? "เดาจากชื่อ" : "กรอกเอง"}
                    </span>
                  </div>
                </td>
                <td>
                  {r.busy ? <span className="small" data-jav-step>{step && step.code === r.code.trim().toUpperCase() && step.source
                    ? `กำลังลอง ${step.source} (แหล่งที่ ${step.n} จาก ${step.total}) · ${Math.round((Date.now() - step.t0) / 1000)} วินาที`
                    : `กำลังเริ่มดึงข้อมูล · ${step ? Math.round((Date.now() - step.t0) / 1000) : 0} วินาที`}</span> : r.err ? <span className="toolbad">{r.err}</span> : r.meta ? (
                    <>
                      <div style={{ fontWeight: 600 }}>{r.meta.titleEn || r.meta.titleOrig || r.meta.code}</div>
                      <div className="small">{r.meta.actresses.map((a) => actressLabel(a, mode)).join(", ")} {r.meta.studio ? `· ${r.meta.studio}` : ""} <span className="javpill ok">{r.meta.source}</span></div>
                    </>
                  ) : <span className="small" style={{ color: "var(--txt3)" }}>ยังไม่ได้ดึง</span>}
                </td>
                <td>
                  <button type="button" className={"btn btn-sm " + (!r.meta?.coverUrl || !p.onCoverCrop ? "btn-wait" : "btn-ghost")} aria-disabled={!r.meta?.coverUrl || !p.onCoverCrop || undefined}
                    title={!r.meta?.coverUrl ? "ยังไม่มีลิงก์รูปปก ดึงข้อมูลก่อน" : !p.onCoverCrop ? "หน้านี้ตั้งค่าปกไม่ได้" : "เปิดหน้าต่างครอป/ตั้งค่าปกของเรื่องนี้"} onClick={() => { if (r.meta?.coverUrl && p.onCoverCrop) void openCover(r); }}>
                    <IcPoster size={13} />ตั้งค่าปก
                  </button>
                </td>
                <td>
                  <button type="button" className={"btn btn-sm " + (r.busy || !r.code.trim() ? "btn-wait" : "btn-ghost")} aria-disabled={r.busy || !r.code.trim() || undefined}
                    title={r.busy ? "กำลังดึงเรื่องนี้อยู่" : !r.code.trim() ? "กรอกรหัสก่อน" : "ดึงใหม่จากเว็บ ไม่ใช้ข้อมูลที่จำไว้"} onClick={() => { if (!r.busy && r.code.trim()) void fetchRow(i, true); }}>
                    <IcRefresh size={13} />ดึงซ้ำ
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Dialog>
  );
}
