/* หน้าต่างตารางตรวจผลดึงข้อมูลจากรหัส (ROADMAP ข้อ 20 · แผน docs/PLAN-2026-12-11-ข้อมูลหนังผู้ใหญ่.md ขั้น 4)
   แกะรหัสจากชื่อไฟล์ · ดึงจาก .nfo หรือเว็บ (เมื่อเปิดสวิตช์ออกเน็ต) · กดปุ่มตั้งค่าปกเพื่อเปิดหน้าครอปปก · ยืนยันบันทึกรวม */
import { useEffect, useState } from "react";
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
        <button type="button" className="btn btn-ghost" style={{ marginRight: "auto" }} disabled={running || !rows.length} onClick={() => void fetchAll()}>
          <IcSearch size={14} />{running ? "กำลังดึงข้อมูล…" : "ดึงข้อมูลรายการที่ติ๊ก"}
        </button>
        <button type="button" className="btn btn-ghost" disabled={running} onClick={p.onClose}>ปิด</button>
        <button type="button" className="btn btn-main" disabled={running || readyCount === 0} onClick={() => void confirmAll()}>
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
              <th style={{ width: 32 }}><input type="checkbox" checked={rows.length > 0 && rows.every((r) => r.checked)} onChange={(e) => setRows((prev) => prev.map((x) => ({ ...x, checked: e.target.checked })))} /></th>
              <th>ไฟล์ต้นทาง</th>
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
                  <button
                    type="button"
                    className={"javpill " + (r.checked ? "ok" : "warn")}
                    style={{ border: 0, cursor: "pointer" }}
                    title={r.checked ? "กดเพื่อข้ามเรื่องนี้ (ไม่ดึง)" : "กดเพื่อเลือกดึงเรื่องนี้"}
                    onClick={() => setRows((prev) => prev.map((x, k) => (k === i ? { ...x, checked: !x.checked } : x)))}
                  >
                    {r.checked ? "ดึง" : "ไม่ดึง"}
                  </button>
                </td>
                <td style={{ maxWidth: 200, overflowWrap: "anywhere" }}><b>{r.movie.name}</b>.{r.movie.ext}</td>
                <td>
                  <input className="input" style={{ width: 125, height: 28, fontWeight: 700 }} value={r.code}
                    onChange={(e) => setRows((prev) => prev.map((x, k) => (k === i ? { ...x, code: e.target.value } : x)))} />
                  <div style={{ marginTop: 3 }}>
                    <span className={"javpill " + (r.confidence === "exact" ? "ok" : "warn")}>
                      {r.confidence === "exact" ? "แม่นยำ" : r.confidence === "guess" ? "เดาจากชื่อ" : "กรอกเอง"}
                    </span>
                  </div>
                </td>
                <td>
                  {r.busy ? <span className="small">กำลังดึงข้อมูล…</span> : r.err ? <span className="toolbad">{r.err}</span> : r.meta ? (
                    <>
                      <div style={{ fontWeight: 600 }}>{r.meta.titleEn || r.meta.titleOrig || r.meta.code}</div>
                      <div className="small">{r.meta.actresses.map((a) => actressLabel(a, mode)).join(", ")} {r.meta.studio ? `· ${r.meta.studio}` : ""} <span className="javpill ok">{r.meta.source}</span></div>
                    </>
                  ) : <span className="small" style={{ color: "var(--txt3)" }}>ยังไม่ได้ดึง</span>}
                </td>
                <td>
                  <button type="button" className="btn btn-ghost btn-sm" disabled={!r.meta?.coverUrl || !p.onCoverCrop} title="เปิดหน้าต่างครอป/ตั้งค่าปกของเรื่องนี้" onClick={() => void openCover(r)}>
                    <IcPoster size={13} />ตั้งค่าปก
                  </button>
                </td>
                <td>
                  <button type="button" className="btn btn-ghost btn-sm" disabled={r.busy || !r.code.trim()} onClick={() => void fetchRow(i, true)}>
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
