/* หน้าต่างดึงรูปนักแสดง เลือกคนที่จะดึงก่อน แล้วเลือกรูปที่จะใช้ (BUGS ข้อ 584.53 พี่กัน "ปุ่มดึงภาพนักแสดง ต้องขึ้น popup ให้ผู้ใช้เลือกด้วย")
   แถวละคน ช่องเลือก รูปที่ใช้อยู่ ชื่อ จำนวนลิงก์รูป · ดึงแล้วรูปทุกรูปของคนนั้นขึ้นในแถว กดรูปไหนใช้รูปนั้น
   เลือกไว้ตั้งแต่เปิดเฉพาะคนที่ยังไม่มีรูป · รูปที่ผู้ใช้เลือกไว้ไม่โดนรูปที่ดึงทับ (ข้อ 584.50) */
import { Swap } from "../../components/icons";
import { Check as LuCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import Dialog from "../../components/Dialog";
import { Keep, Seg } from "../../components/ui";
import { IbCrop, IbSave, IbTrash, IcClose, IcDownload, IcPoster, IcStop } from "../../components/icons";
import { useLibrary } from "../../lib/library";
import { actressIs } from "../../lib/actressAlias";
import JavActressCrop, { resolveMovieCoverPath } from "./JavActressCrop";
import { useToast } from "../../components/Toasts";
import { kb } from "../../lib/popup";
import { javApi, pickFile, thumbUrl, type JavMeta } from "../../lib/api";
import { fetchActressPhotos, photoUrlsOf } from "../../lib/actressPhotos";
import { getActressPhoto, withActressPhoto } from "../../lib/javMeta";
import { useSettings } from "../../lib/settings";

type Row = { name: string; urls: number; /** ลิงก์ที่ยังไม่เคยดึง ศูนย์คือดึงครบแล้ว ช่องติ๊กจาง (BUGS ข้อ 584.65) · -1 ยังไม่รู้ */ pending: number; checked: boolean; all: string[]; state: "" | "busy" | "ok" | "none" | "bad"; err: string };

const Cbx = ({ on }: { on: boolean }) => <span className={"cbx " + (on ? "on" : "off")}>{on && <Swap L={LuCheck} c={<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="4" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>} />}</span>;

export default function JavActressPhotoDialog(p: { names: string[]; javMap: Record<string, JavMeta>; onClose: () => void }) {
  const { settings, update } = useSettings();
  const toast = useToast();
  const photos = settings?.javActressPhotos ?? {};
  const [rows, setRows] = useState<Row[]>(() => p.names.map((name) => {
    const urls = photoUrlsOf(name, p.javMap).length;
    return { name, urls, pending: -1, checked: false, all: [], state: "", err: "" };
  }));
  const [prog, setProg] = useState<{ n: number; total: number } | null>(null);
  // ร่างที่ยังไม่บันทึก รูปที่จะใช้ของแต่ละคน กับไฟล์ที่ได้มาในรอบนี้ · กดบันทึกถึงเข้าฐาน ปิดโดยไม่บันทึก ไฟล์รอบนี้ลงถังขยะ
  // (BUGS ข้อ 584.121 พี่กัน "ให้การดึงปก เราต้องกดบันทึกก่อน มันถึงเอาเข้าฐาน" · เดิมดึงหรือครอปแล้วตั้งเป็นรูปที่ใช้ทันที การ์ดย้ายไปกลุ่มมีรูปแล้วต่อหน้า)
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [added, setAdded] = useState<string[]>([]);
  const [askClose, setAskClose] = useState(false);
  const dirty = Object.keys(draft).length > 0 || added.length > 0;
  // กลุ่มยังไม่มีรูป มีรูปแล้ว ตัดสินจากตอนเปิดกับที่บันทึกแล้วเท่านั้น การ์ดไม่ย้ายกลุ่มระหว่างทำ
  const [base, setBase] = useState<Record<string, number>>({});
  const stop = useRef(false);
  // รูปที่มีในเครื่องแล้วขึ้นตั้งแต่เปิด
  useEffect(() => {
    let live = true;
    void Promise.all(p.names.map((n) => Promise.all([javApi.actressPhotoList(n).catch(() => [] as string[]), javApi.actressPhotoPending(n, photoUrlsOf(n, p.javMap)).catch(() => 0)]))).then((got) => {
      // เลือกไว้ให้เฉพาะคนที่ยังมีลิงก์ไม่เคยดึง และยังไม่มีรูป (เปิดจากแผงคนเดียวเลือกไว้ถ้ามีลิงก์ใหม่)
      if (live) setRows((rs) => rs.map((r, i) => { const [all, pending] = got[i] ?? [[], 0]; return { ...r, all, pending, checked: pending > 0 && (p.names.length === 1 || !getActressPhoto(photos, r.name)) }; }));
      if (live) setBase(Object.fromEntries(p.names.map((n, i) => [n, (got[i]?.[0] ?? []).length])));
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const set = (i: number, f: (r: Row) => Row) => setRows((rs) => rs.map((r, k) => (k === i ? f(r) : r)));
  const run = async () => {
    const todo = rows.map((r, i) => (r.checked ? i : -1)).filter((i) => i >= 0);
    stop.current = false;
    let cur = { ...(settings?.javActressPhotos ?? {}), ...draft };
    let used = 0, got = 0, bad = 0, broken = 0;
    for (let k = 0; k < todo.length && !stop.current; k++) {
      const i = todo[k];
      setProg({ n: k + 1, total: todo.length });
      set(i, (r) => ({ ...r, state: "busy", err: "" }));
      try {
        const before = rows[i].all;
        const res = await fetchActressPhotos(rows[i].name, p.javMap, cur);
        got += res.added;
        const fresh = res.all.filter((x) => !before.includes(x));
        if (fresh.length) setAdded((a) => [...a, ...fresh]);
        // รูปที่จะใช้เข้าร่าง ยังไม่บันทึก
        if (res.nextPhotos) { cur = res.nextPhotos; used++; const n = rows[i].name, pick = res.nextPhotos[n] ?? getActressPhoto(res.nextPhotos, n); if (pick) setDraft((d) => ({ ...d, [n]: pick })); }
        // ลิงก์ที่พังยังนับเป็นลิงก์ที่ยังไม่ได้ดึง บอกจำนวนในการ์ด (BUGS ข้อ 584.128 ข้อ 5)
        if (res.failed.length) broken += res.failed.length;
        set(i, (r) => ({ ...r, all: res.all, pending: res.failed.length, checked: false, state: res.added ? "ok" : "none", err: res.failed.length ? `ลิงก์พัง ${res.failed.length} ลิงก์ · ${res.failed.join(" · ")}` : "" }));
      } catch (e) {
        bad++;
        set(i, (r) => ({ ...r, state: "bad", err: e instanceof Error ? e.message : String(e) }));
      }
    }
    setProg(null);
    toast({ kind: bad || broken ? "warn" : "ok", title: `ดึงรูปได้ ${got} รูป เลือกให้คนที่ยังไม่มีรูป ${used} คน`, detail: (bad ? `ไม่สำเร็จ ${bad} คน · ` : "") + (broken ? `ลิงก์พัง ${broken} ลิงก์ · ` : "") + "กดบันทึกเพื่อใช้รูปที่เลือก" });
  };
  // ใส่รูปเองหรือครอปจากปก ใช้หน้าต่างครอปรูปนักแสดงตัวเดียวกับแผงนักแสดง (BUGS ข้อ 584.67)
  const { movies } = useLibrary();
  const [crop, setCrop] = useState<{ name: string; path: string } | null>(null);
  const pickOwn = async (name: string) => { const f = await pickFile("image"); if (f) setCrop({ name, path: f }); };
  const cropCover = async (name: string) => {
    for (const m of movies) {
      const meta = p.javMap[m.id];
      if (!meta || !(meta.actresses ?? []).some((a) => actressIs(a, name))) continue;
      const path = await resolveMovieCoverPath(m, meta).catch(() => "");
      if (path) { setCrop({ name, path }); return; }
    }
    toast({ kind: "warn", title: `หาปกของหนังที่มี ${name} ไม่เจอ` });
  };
  const choose = (name: string, path: string) => setDraft((d) => ({ ...d, [name]: path }));
  const chosenOf = (name: string) => draft[name] ?? getActressPhoto(settings?.javActressPhotos, name) ?? null;
  const save = async () => {
    let next = settings?.javActressPhotos;
    for (const [n, path] of Object.entries(draft)) next = withActressPhoto(next, n, path);
    await update({ javActressPhotos: next });
    const n = Object.keys(draft).length, f = added.length;
    setDraft({}); setAdded([]);
    setBase(Object.fromEntries(rows.map((r) => [r.name, r.all.length])));
    toast({ kind: "ok", title: "บันทึกรูปนักแสดงแล้ว", detail: `ตั้งรูปที่ใช้ ${n} คน เก็บรูปใหม่ ${f} รูป` });
  };
  // ปิดโดยไม่บันทึก ไฟล์ที่ได้มารอบนี้ย้ายลงถังขยะ รูปที่ใช้อยู่เดิมไม่เปลี่ยน
  const discard = async () => {
    for (const x of added) await javApi.actressPhotoRemove(x).catch(() => {});
    p.onClose();
  };
  const tryClose = () => { if (prog) return; if (dirty) setAskClose(true); else p.onClose(); };

  const picked = rows.filter((r) => r.checked).length;
  // กรองคนในหน้าต่าง ยังไม่มีรูป มีรูปแล้ว ทั้งหมด · ตั้งต้นยังไม่มีรูปเมื่อมีคนที่ยังไม่มีรูป คลังใหญ่ไม่ต้องไล่ดูทุกคน
  // (BUGS ข้อ 584.70 พี่กัน "ไม่งั้นเราเอาเข้า 100 เรื่อง มันจะเเสดง 100 คน เเล้วมันดูไม่ไหวนะ")
  const hasPic = (r: Row) => !!getActressPhoto(settings?.javActressPhotos, r.name) || (base[r.name] ?? 0) > 0;
  const nNone = rows.filter((r) => !hasPic(r)).length, nHas = rows.length - nNone;
  const [show, setShow] = useState<"none" | "has" | "all">(() => (p.names.length > 1 && p.names.some((n) => !getActressPhoto(photos, n)) ? "none" : "all"));
  const shown = rows.map((r, i) => ({ r, i })).filter(({ r }) => show === "all" || (show === "none" ? !hasPic(r) : hasPic(r)));
  const can = (r: Row) => r.pending > 0;
  const all = rows.some(can) && rows.filter(can).every((r) => r.checked);
  const why = prog ? undefined : !rows.some(can) ? "ทุกคนดึงรูปจากลิงก์ครบแล้ว ดึงข้อมูลเรื่องใหม่ถ้ามีลิงก์รูปเพิ่ม" : picked === 0 ? "ยังไม่ได้เลือกนักแสดง" : undefined;
  return (
    <Dialog open onClose={tryClose} kind="work" width={1240} height="calc(100vh - 48px)" title="ดึงรูปนักแสดง" actions={<>
      <button type="button" className={"btn " + (prog || why ? "btn-wait" : "btn-main")} style={{ marginRight: "auto" }} aria-disabled={!!prog || !!why || undefined} title={why ?? (prog ? "กำลังดึงรูป" : "ดึงรูปจากเว็บของคนที่เลือก รูปที่ใช้อยู่ไม่เปลี่ยน")} onClick={() => { if (!prog && !why) void run(); }} data-jav-photo-run>
        <Keep all={["ดึงรูปคนที่ 00 จาก 00", "ดึงรูปคนที่เลือก (00)"]} icon={<IcDownload size={14} />}>{prog ? `ดึงรูปคนที่ ${prog.n} จาก ${prog.total}` : `ดึงรูปคนที่เลือก (${picked})`}</Keep>
      </button>
      {prog
        ? <button type="button" className="btn btn-ghost" onClick={() => { stop.current = true; }} title="หยุดหลังคนที่กำลังดึง"><IcStop size={13} />หยุดดึง</button>
        : <>
          <button type="button" className={"btn " + (dirty ? "btn-main" : "btn-wait")} aria-disabled={!dirty || undefined} title={dirty ? "ตั้งรูปที่เลือกเป็นรูปที่ใช้ และเก็บรูปที่ได้มารอบนี้" : "ยังไม่มีอะไรเปลี่ยน"} onClick={() => { if (dirty) void save(); }} data-jav-photo-save><IbSave size={13} />บันทึก{dirty ? ` (${Object.keys(draft).length} คน)` : ""}</button>
          <button type="button" className="btn btn-ghost" onClick={tryClose} data-jav-photo-close><IcClose size={13} />ปิด</button>
        </>}
    </>}>
      <div className="small" style={{ color: "var(--txt2)", marginBottom: 8 }}>รูปมาจากลิงก์ที่ข้อมูลเรื่องบอก (DMM) เลือกไว้ให้แล้วเฉพาะคนที่ยังไม่มีรูป ดึงแล้วกดรูปไหนก็ใช้รูปนั้น รูปที่เลือกไว้เองไม่โดนทับ</div>
      {/* การ์ดละคน เรียงเป็นตาราง รูปทุกรูปอยู่ในการ์ด รูปที่ใช้อยู่ขอบชมพูกับเครื่องหมายถูก ไม่ขึ้นซ้ำสองช่อง
          (BUGS ข้อ 584.57 พี่กัน "แปลกๆนะ" · เดิมตารางแถวละคน รูปที่ใช้ซ้ำกับรูปทั้งหมด ช่องรูปกว้างโล่ง) */}
      {/* ช่องเลือกทุกคนกับตัวกรองอยู่แถวเดียวกัน (BUGS ข้อ 584.72 พี่กัน "ให้อยู่เเถวเดียวกันกับปุ่มติ๊กทั้งหมด") */}
      <div className="jphoto-head">
      {/* กดได้ทั้งแถว ทั้งช่องติ๊กและตัวหนังสือ (BUGS ข้อ 584.61 พี่กัน "ปุ่มนี้กดไม่ได้" · เดิมกดได้แค่ช่องติ๊ก ตัวหนังสือข้างช่องกดแล้วไม่มีอะไรเกิดขึ้น) */}
      <div className="jphoto-bar" aria-checked={all} aria-label="เลือกทุกคนที่มีลิงก์รูปใหม่" {...kb(() => setRows((rs) => rs.map((r) => ({ ...r, checked: can(r) && !all }))))} role="checkbox" data-jav-photo-all>
        <span className="chk"><Cbx on={all} /></span>
        <span className="small">เลือกทุกคนที่มีลิงก์รูปใหม่ เลือกอยู่ {picked} คน{rows.some(can) ? "" : " (ทุกคนดึงรูปจากลิงก์ครบแล้ว)"}</span>
      </div>
      {p.names.length > 1 && (
        <div className="jphoto-filter" data-jav-photo-filter>
          <Seg small label="กรองนักแสดง" value={show} onChange={setShow} options={[
            { value: "none" as const, label: `ยังไม่มีรูป (${nNone})` },
            { value: "has" as const, label: `มีรูปแล้ว (${nHas})` },
            { value: "all" as const, label: `ทั้งหมด (${rows.length})` },
          ]} />
        </div>
      )}
      </div>
      <div className="jphoto-grid" data-jav-photo-dialog>
        {!shown.length && <div className="small" style={{ color: "var(--txt3)", gridColumn: "1 / -1", padding: 12 }}>{show === "none" ? "นักแสดงทุกคนมีรูปแล้ว" : "ยังไม่มีนักแสดงที่มีรูป"}</div>}
        {shown.map(({ r, i }) => {
          const chosen = chosenOf(r.name);
          const pics = chosen && !r.all.includes(chosen) ? [chosen, ...r.all] : r.all;
          return (
            // กดตรงไหนในกรอบการ์ดก็ติ๊ก ยกเว้นรูปซึ่งเป็นการเลือกรูปที่ใช้ (BUGS ข้อ 584.62 พี่กัน "ให้กดจุดไหนในกรอบ มันจะติ๊กเลย")
            <div key={r.name} className={"jphoto-card" + (r.checked ? " picked" : "") + (can(r) ? " can" : "") + (r.urls > 0 && r.pending === 0 ? " done" : "")} data-jav-photo-row={r.name} onClick={() => { if (can(r)) set(i, (x) => ({ ...x, checked: !x.checked })); }}>
              <div className="jphoto-top">
                {can(r)
                  ? <span className="chk" aria-checked={r.checked} aria-label={`ดึงรูปของ ${r.name}`} role="checkbox" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); set(i, (x) => ({ ...x, checked: !x.checked })); } }}><Cbx on={r.checked} /></span>
                  : <span className="chk off-pick" aria-disabled="true" title={r.urls === 0 ? "ข้อมูลเรื่องของคนนี้ไม่มีลิงก์รูป ดึงข้อมูลเรื่องจากรหัสก่อน" : r.pending < 0 ? "กำลังเช็กลิงก์" : "ดึงรูปจากลิงก์ครบแล้ว ดึงข้อมูลเรื่องใหม่ถ้ามีลิงก์รูปเพิ่มจึงเลือกได้"} data-jav-photo-done={r.urls > 0 && r.pending === 0 || undefined}><Cbx on={false} /></span>}
                <div className="jphoto-name">
                  <b title={r.name}>{r.name}</b>
                  <span className="small">{r.urls ? (r.pending === 0 ? `ดึงครบ ${r.urls} ลิงก์แล้ว` : r.pending > 0 ? `ลิงก์รูปใหม่ ${r.pending} จาก ${r.urls}` : `ลิงก์รูป ${r.urls}`) : "ไม่มีลิงก์รูป"}{r.state === "busy" ? " กำลังดึง…" : r.state === "ok" ? " ได้รูปใหม่" : r.state === "none" ? " ไม่มีรูปใหม่" : ""}</span>
                  {r.state === "bad" && <span className="small toolbad" title={r.err}>ดึงไม่สำเร็จ</span>}
                  {r.state !== "bad" && r.err && <span className="small toolbad" title={r.err} data-jav-photo-broken>{r.err.split(" · ")[0]}</span>}
                </div>
              </div>
              <div className="jphoto-list">
                {pics.map((path) => (
                  <button key={path} type="button" className={"jphoto-item" + (path === chosen ? " on" : "")} aria-pressed={path === chosen} title={path === chosen ? "รูปที่ใช้อยู่" : "ใช้รูปนี้"} onClick={(e) => { e.stopPropagation(); choose(r.name, path); }}>
                    <img src={thumbUrl(path) ?? ""} alt="" draggable={false} />
                    {path === chosen && <span className="jphoto-tick" aria-hidden="true"><Swap L={LuCheck} c={<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="4"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>} /></span>}
                  </button>
                ))}
                {!pics.length && <span className="jphoto-item none" title="ยังไม่มีรูป"><span className="small">ยังไม่มีรูป</span></span>}
              </div>
              {/* ไม่มีลิงก์รูปจากเว็บ ใส่รูปเองหรือครอปจากปกได้เลย ไม่ติดตัน (BUGS ข้อ 584.67 พี่กัน "คนนี้ไม่มีรูป เเต่่กดดึงไม่ได้เลย") */}
              {r.urls === 0 && (
                <div className="jphoto-own" onClick={(e) => e.stopPropagation()}>
                  <button type="button" className="btn btn-ghost btn-sm" title="เลือกไฟล์รูปในเครื่องแล้วครอป" onClick={() => void pickOwn(r.name)} data-jav-photo-pick><IcPoster size={13} />ใส่รูปเอง</button>
                  <button type="button" className="btn btn-ghost btn-sm" title="ครอปหน้านักแสดงจากปกหนังเรื่องแรกของคนนี้" onClick={() => void cropCover(r.name)} data-jav-photo-crop><IbCrop size={13} />ครอปจากปก</button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {crop && <JavActressCrop actressName={crop.name} imagePath={crop.path}
        onStaged={(saved) => { const n = crop.name; setAdded((a) => [...a, saved]); setDraft((d) => ({ ...d, [n]: saved })); }}
        onClose={() => { const n = crop.name; setCrop(null); void javApi.actressPhotoList(n).then((all) => setRows((rs) => rs.map((x) => (x.name === n ? { ...x, all } : x)))); }} />}
      <Dialog open={askClose} onClose={() => setAskClose(false)} title="ยังไม่ได้บันทึก" splitActions width={380}
        actions={<><button type="button" className="btn btn-danger btn-sm" onClick={() => { setAskClose(false); void discard(); }} data-jav-photo-discard><IbTrash size={13} />ไม่บันทึก</button><button type="button" className="btn btn-main btn-sm" onClick={() => { setAskClose(false); void save().then(p.onClose); }}><IbSave size={13} />บันทึกแล้วปิด</button></>}>
        <div style={{ fontSize: 13.5, lineHeight: 1.65 }}>
          <div>รูปที่เลือก {Object.keys(draft).length} คน กับรูปที่ได้มา {added.length} รูป ยังไม่เข้าฐาน</div>
          <div>ไม่บันทึก รูปที่ได้มารอบนี้ย้ายลงถังขยะ</div>
        </div>
      </Dialog>
    </Dialog>
  );
}
