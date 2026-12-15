/* ดึงประวัตินักแสดงทุกคนจาก minnano-av (BUGS ข้อ 584.119 พี่กัน "เอาตามเธอ เเต่ไม่เอาบันทึกอัตโนมัต มันต้องมี popup ขึ้นมาเหมือนหน้าดึงต่างๆ")
   โปรแกรมพาหน้าต่างเว็บไปหน้าของแต่ละคนเอง เว้นคนละราว 6 วินาที อ่านแล้วขึ้นในตาราง ยังไม่บันทึก
   ติ๊กเลือกคนที่จะบันทึก คนที่ตัวอ่านคานะยืนยันว่าชื่อตรงติ๊กไว้ให้ก่อน ที่เหลือพี่กันดูเอง แล้วกดบันทึก
   เจอหลายคนชื่อคล้ายกันไม่เลือกให้ บอกรายชื่อไว้ · ติดด่าน Cloudflare หยุดรอให้ผ่านด่านในหน้าต่างเว็บก่อน */
import { useEffect, useRef, useState } from "react";
import { emit, listen } from "@tauri-apps/api/event";
import { EV_BULK_SCAN, EV_BULK_SCAN_HELLO, openProfileReview, type BulkScan } from "../../lib/profileReview";
import { readProfile, sendScan } from "../../lib/profileFetch";
import Dialog from "../../components/Dialog";
import { IbBack, IbEye, IbStop, IbSwap, IbTick, IbTrash, IcClose, IcRefresh, IcDownload, IcExternal } from "../../components/icons";
import { useToast } from "../../components/Toasts";
import { javApi, thumbUrl, type ActressProfile, type JavMeta } from "../../lib/api";
import { getActressPhoto, withActressPhoto } from "../../lib/javMeta";
import { fmtBirth, PROFILES_CHANGED, useActressProfiles } from "../../lib/actressProfiles";
import { englishReading, judgeName, type NameVerdict } from "../../lib/kana";
import { namesOf } from "./JavActressProfile";
import { aliasRomans, mergePicked, type Key } from "./JavProfileReview";
import { fixOrderStep, type PhotoFav } from "../../lib/actressOrder";
import { reloadJavMeta } from "../../lib/javMeta";
import { useSettings } from "../../lib/settings";

type Row = { name: string; want: string; go: boolean; order?: string; state: "wait" | "run" | "ok" | "many" | "none" | "err"; profile?: ActressProfile; verdict?: NameVerdict; cands?: string[]; msg?: string; pick: boolean; keys?: Key[]; photo?: boolean };
const STATE: Record<Row["state"], string> = { wait: "รอ", run: "กำลังอ่าน", ok: "ได้ประวัติ", many: "เจอหลายคน", none: "ไม่เจอ", err: "อ่านไม่ได้" };
const VERDICT: Record<NameVerdict, string> = { ok: "ชื่อตรง", swapped: "ลำดับชื่อสลับ", spelling: "สะกดต่าง", unsplit: "ชื่อติดกัน", alias: "ชื่อเก่าของคนนี้", unknown: "เทียบไม่ได้" };
// ชื่อตรง ชื่อในคลังเป็นชื่ออื่นของคนนี้บนเว็บ หรือแค่ลำดับสลับ ถือว่าคนเดียวกัน ติ๊กไว้ให้ (BUGS ข้อ 584.185 584.189)
const SURE: NameVerdict[] = ["ok", "alias", "swapped"];
/** ชื่อสองคำสลับลำดับ Alice Nanase เป็น Nanase Alice */
const flip = (n: string) => { const w = n.trim().split(/\s+/); return w.length === 2 ? `${w[1]} ${w[0]}` : n; };

/** ปุ่มบนหน้านักแสดง ข้างปุ่มดึงรูป · เลขคือคนที่ยังไม่มีประวัติ */
export function FetchAllProfiles(p: { names: string[]; javMap: Record<string, JavMeta> }) {
  const all = useActressProfiles();
  const [dlg, setDlg] = useState(false);
  const todo = p.names.filter((n) => !all[n.trim()]);
  const why = todo.length ? undefined : "ทุกคนมีประวัติแล้ว ดึงใหม่ทีละคนได้ที่แผงของคนนั้น";
  return (<>
    <button type="button" className={"btn btn-sm " + (why ? "btn-wait" : "btn-ghost")} aria-disabled={!!why || undefined}
      title={why ?? `ดึงประวัติจาก minnano-av ทีละคน ขึ้นให้เลือกก่อนบันทึก ยังไม่มีประวัติ ${todo.length} คน`} onClick={() => { if (!why) setDlg(true); }} data-jav-prof-all>
      <IcDownload size={14} />ดึงประวัตินักแสดง ({todo.length})
    </button>
    {dlg && <BulkDialog names={todo} javMap={p.javMap} onClose={() => setDlg(false)} />}
  </>);
}

function BulkDialog(p: { names: string[]; javMap: Record<string, JavMeta>; onClose: () => void }) {
  const toast = useToast();
  const { settings, update } = useSettings();
  const [rows, setRows] = useState<Row[]>(() => p.names.map((n) => ({ name: n, want: namesOf(n, p.javMap)[0] ?? n, state: "wait", go: true, pick: false })));
  const [running, setRunning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [askClose, setAskClose] = useState(false);
  const stop = useRef(false);
  // สถานะสแกนล่าสุด ตอบแถบบนของหน้าต่างเว็บที่เพิ่งเปิด (BUGS ข้อ 584.201)
  const scanNow = useRef<BulkScan>(null);
  useEffect(() => {
    const un = listen(EV_BULK_SCAN_HELLO, () => { if (scanNow.current) void emit(EV_BULK_SCAN, scanNow.current).catch(() => {}); });
    return () => { void un.then((f) => f()); };
  }, []);
  const set = (i: number, r: Partial<Row>) => setRows((all) => all.map((x, j) => (j === i ? { ...x, ...r } : x)));
  const picked = rows.filter((r) => r.pick && r.profile);

  // only = ดึงใหม่เฉพาะแถวนั้น ไม่สนสถานะกับช่องติ๊ก (BUGS ข้อ 584.204)
  const run = async (only?: number) => {
    stop.current = false;
    setRunning(true);
    let blocked = false;
    // แถบสแกนในหน้าต่างเว็บ ลำดับนับเฉพาะคนที่ติ๊กดึง (BUGS ข้อ 584.201)
    const take = (x: Row, j: number) => (only != null ? j === only : (x.state === "wait" || x.state === "err") && x.go);
    const queue = rows.filter(take).map((x) => x.name);
    const scan = (s: BulkScan) => { scanNow.current = s; sendScan(s); };
    for (let i = 0; i < rows.length; i++) {
      if (stop.current) break;
      const r = rows[i];
      // เลือกรายคนได้ คนที่เอาติ๊กออกข้าม (BUGS ข้อ 584.194 พี่กัน "ขอเลือกรายคนได้")
      if (!take(r, i)) continue;
      set(i, { state: "run", keys: undefined, photo: undefined, msg: undefined, profile: undefined, verdict: undefined, order: undefined, cands: undefined, pick: false });
      const at = { i: queue.indexOf(r.name) + 1, n: queue.length };
      try {
        // ขั้นตอนดึงตัวกลาง ใช้ร่วมกับปุ่มดึงของคนเดียว (src/lib/profileFetch.ts BUGS ข้อ 584.210)
        const s = await readProfile(r.want, r.name, at, scan);
        if (s.kind === "profile" && s.profile) {
          const v = judgeName(r.name, s.profile.kana, s.profile.roman, aliasRomans(s.profile)).verdict;
          // ลำดับสลับ บันทึกแล้วเรียงนามสกุลก่อน ใช้ชื่อโรมันของเว็บ ไม่มีก็กลับลำดับชื่อเดิม (ข้อ 584.189)
          set(i, { state: "ok", profile: s.profile, verdict: v, pick: SURE.includes(v), order: v === "swapped" ? (s.profile.roman.trim() || flip(r.name)) : undefined });
        } else if (s.kind === "many") set(i, { state: "many", cands: s.candidates.map((c) => c.name) });
        else set(i, { state: "none" });
      } catch (e) {
        set(i, { state: "err", msg: String(e) });
        // ติดด่าน หยุดทั้งชุด ผ่านด่านแล้วกดเริ่มต่อ คนที่ทำไปแล้วไม่ทำซ้ำ
        if (/Cloudflare|ไม่ใช่หน้า minnano/.test(String(e))) {
          toast({ kind: "info", title: "ติดด่านของ minnano-av", detail: "ผ่านด่านในหน้าต่างเว็บก่อน แล้วกด ดึงต่อ", ms: 8000 });
          blocked = true;
          break;
        }
      }
    }
    setRunning(false);
    scan(null);
    // ดึงครบทุกคนที่ติ๊กแล้วปิดหน้าต่างเว็บเอง · ติดด่านหรือกดหยุดไม่ปิด ต้องใช้หน้าต่างผ่านด่านหรือดูต่อ (BUGS ข้อ 584.195 พี่กัน "ถ้าดึงเสร็จ เราอยากให้ตัวเบราเซอร์มันปิดเองด้วย")
    if (!blocked && !stop.current) void javApi.webClose().catch(() => {});
  };

  const save = async () => {
    setSaving(true);
    try {
      // ลำดับชื่อสลับ เรียงนามสกุลก่อนตามเว็บทั้งคลัง ไม่ใช่ชื่ออื่น บันทึกประวัติใต้ชื่อที่เรียงแล้ว (ข้อ 584.189)
      // ค่าตั้งรูปที่เลือกใช้กับคนที่ชอบสะสมทีละคน บันทึกครั้งเดียวตอนท้าย คนหลังไม่ทับคนก่อน (ข้อ 584.212)
      let cur: PhotoFav = { photos: settings?.javActressPhotos ?? {}, favs: settings?.javFavActresses ?? [] };
      let fixed = 0, films = 0, got = 0, setMain = 0;
      // คนที่เลือกช่องในหน้าต่างดูทั้งหมด บันทึกเฉพาะช่องที่ติ๊ก ช่องที่ไม่ติ๊กคงค่าเดิม (ข้อ 584.234.2)
      const saved = picked.some((r) => r.keys) ? await javApi.actressProfiles().catch(() => ({} as Record<string, ActressProfile>)) : {};
      for (const r of picked) {
        if (!r.profile) continue;
        const key = r.order?.trim() || r.name;
        if (key !== r.name) { const x = await fixOrderStep(r.name, key, r.profile.kanji, cur); films += x.films; cur = { photos: x.photos, favs: x.favs }; fixed++; }
        if (!r.keys || r.keys.length) await javApi.actressProfileSave(key, r.keys ? mergePicked(saved[key], r.profile, new Set(r.keys)) : r.profile);
        // รูปโปรไฟล์จาก minnano-av เก็บเป็นรูปหนึ่งของคนนี้ ยังไม่มีรูปหลักตั้งให้ใช้เลย มีแล้วไม่เปลี่ยน (ข้อ 584.212 พี่กัน "แบบรวม ให้ดึงรูปมาด้วยสิ")
        if (r.profile.photo && r.photo !== false) {
          try {
            const all = (await javApi.actressPhotoFetch(key, [r.profile.photo])).all;
            got++;
            const newest = all[all.length - 1];
            if (newest && !getActressPhoto(cur.photos, key)) { cur = { ...cur, photos: withActressPhoto(cur.photos, key, newest) }; setMain++; }
          } catch { /* รูปดึงไม่ได้ ประวัติยังบันทึกแล้ว */ }
        }
      }
      await update({ javActressPhotos: cur.photos, javFavActresses: cur.favs });
      if (films) await reloadJavMeta();
      window.dispatchEvent(new Event(PROFILES_CHANGED));
      window.dispatchEvent(new Event("jav-actress-photos-changed"));
      toast({ kind: "ok", title: `บันทึกประวัติแล้ว ${picked.length} คน`, detail: [got ? `เก็บรูป ${got} คน ตั้งเป็นรูปหลัก ${setMain} คน` : "", fixed ? `เรียงชื่อนามสกุลก่อน ${fixed} คน แก้ ${films} เรื่อง` : ""].filter(Boolean).join("  ") || undefined });
      p.onClose();
    } catch (e) {
      toast({ kind: "bad", title: "บันทึกประวัติไม่สำเร็จ", detail: String(e) });
    } finally { setSaving(false); }
  };
  const close = () => { stop.current = true; if (picked.length) setAskClose(true); else p.onClose(); };
  const started = rows.some((r) => r.state !== "wait");
  // ไม่เหลือคนที่ต้องดึง ปุ่มเริ่มกลายเป็น ดึงครบแล้ว กดไม่ได้ (BUGS ข้อ 584.181)
  const pending = rows.filter((r) => r.state === "wait" || r.state === "err");
  const goCount = pending.filter((r) => r.go).length;
  const done = !pending.length;
  const allGo = pending.length > 0 && goCount === pending.length;
  const setAllGo = (v: boolean) => setRows((all) => all.map((x) => (x.state === "wait" || x.state === "err" ? { ...x, go: v } : x)));

  // ความสูงคงที่ คนเดียวก็หน้าต่างใหญ่เท่าตอนหลายคน คนเยอะเลื่อนในหน้าต่าง (BUGS ข้อ 584.237 พี่กัน "แถบดึงนี้ ขอคงเดิม คืออันใหญ่")
  return (
    <Dialog open onClose={close} title={`ดึงประวัตินักแสดง ${rows.length} คน`} width={860} height="min(720px, 88vh)" splitActions
      actions={<>
        {/* ปิดซ้ายสุดแยกจากปุ่มงาน ขวาเรียงตามขั้น ดึงก่อนแล้วบันทึก ปุ่มหลักขวาสุด (BUGS ข้อ 584.196 พี่กัน "เรียงใหม่ อัไรอยู่ตรงไหน") */}
        <button type="button" className="btn btn-ghost btn-sm" onClick={close} data-jav-prof-close><IcClose size={12} />ปิด</button>
        <span style={{ display: "flex", gap: 8 }}>
        {running
          ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => { stop.current = true; }} data-jav-prof-stop><IbStop size={13} />หยุด</button>
          : done
            ? <button type="button" className="btn btn-wait btn-sm" aria-disabled title="ดึงครบทุกคนแล้ว คนที่เจอหลายคนหรือไม่เจอ ดึงเองที่แผงของคนนั้น" data-jav-prof-run data-done><IbTick size={13} />ดึงครบแล้ว</button>
            : <button type="button" className={"btn btn-sm " + (goCount ? "btn-ghost" : "btn-wait")} aria-disabled={!goCount || undefined} title={goCount ? undefined : "ยังไม่ได้ติ๊กคนที่จะดึง"} onClick={() => { if (goCount) void run(); }} data-jav-prof-run><IcExternal size={13} />{started ? "ดึงต่อ" : "เริ่มดึง"} {goCount} คน</button>}
        <button type="button" className={"btn btn-sm " + (saving || !picked.length ? "btn-wait" : "btn-main")} aria-disabled={saving || !picked.length || undefined}
          title={!picked.length ? "ยังไม่ได้ติ๊กคนที่จะบันทึก" : undefined} onClick={() => { if (!saving && picked.length) void save(); }} data-jav-prof-save><IbTick size={14} />บันทึก {picked.length} คน</button>
        </span>
      </>}>
      <div style={{ display: "grid", gap: 10, textAlign: "left" }} data-jav-prof-bulk>
        <div className="small" style={{ color: "var(--txt2)" }}>โปรแกรมเปิดหน้าของแต่ละคนในหน้าต่างเว็บเอง คนละราว 6 วินาที ครั้งแรกถ้าติดด่าน Cloudflare ผ่านด่านในหน้าต่างเว็บก่อน  ยังไม่บันทึกจนกว่าจะกดบันทึก คนที่ชื่อตรงติ๊กไว้ให้ก่อน</div>
        <table className="sitehealth-table javprof-bulk">
          {/* ความกว้างคอลัมน์ตายตัว ก่อนกับหลังดึงไม่เลื่อนที่ ช่องข้อมูลรับที่เหลือ (BUGS ข้อ 584.206) */}
          <colgroup><col className="jpb-c-check" /><col className="jpb-c-photo" /><col className="jpb-c-name" /><col className="jpb-c-res" /><col /></colgroup>
          <thead><tr><th>{pending.length > 0 && !running && <input type="checkbox" checked={allGo} onChange={(e) => setAllGo(e.target.checked)} aria-label="เลือกดึงทุกคนที่ยังไม่ได้ดึง" title={allGo ? "เอาติ๊กออกทุกคน" : "เลือกดึงทุกคน"} data-jav-prof-goall />}</th><th /><th>นักแสดง</th><th>ผล</th><th>ข้อมูลที่อ่านได้</th></tr></thead>
          <tbody>{rows.map((r, i) => <BulkRow key={i} r={r} photo={thumbUrl(getActressPhoto(settings?.javActressPhotos, r.name) ?? null)} onGo={(v) => set(i, { go: v })} onPick={(v) => set(i, { pick: v })} onFlip={() => set(i, { order: r.order ? undefined : flip(r.name), pick: true })} onDetail={() => { if (r.profile) openProfileReview(r.name, r.profile, true, { keys: r.keys, photo: r.photo }, (x) => set(i, { keys: x.keys as Key[], photo: x.photo })); }}
            onRefetch={() => { if (!running) void run(i); }} onClear={() => set(i, { state: "wait", keys: undefined, photo: undefined, profile: undefined, verdict: undefined, order: undefined, cands: undefined, msg: undefined, pick: false, go: false })} busy={running} />)}</tbody>
        </table>
      </div>
      {/* ถามก่อนปิด ซ้ายทิ้ง ขวากลับไปเลือกต่อกับปุ่มหลัก เรียงแบบหน้าต่างหลัก บอกชื่อคนที่จะเสีย (BUGS ข้อ 584.211 พี่กัน "แปลกๆนะ") */}
      <Dialog open={askClose} onClose={() => setAskClose(false)} title="ยังไม่ได้บันทึก" width={420} splitActions
        actions={<>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setAskClose(false); p.onClose(); }} data-jav-prof-discard><IcClose size={12} />ไม่บันทึก</button>
          <span style={{ display: "flex", gap: 8 }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAskClose(false)} data-jav-prof-back><IbBack size={13} />กลับไปเลือกต่อ</button>
            <button type="button" className="btn btn-main btn-sm" onClick={() => { setAskClose(false); void save(); }} data-jav-prof-saveclose><IbTick size={14} />บันทึกแล้วปิด</button>
          </span>
        </>}>
        <div style={{ display: "grid", gap: 8, fontSize: 13.5, textAlign: "left" }} data-jav-prof-askclose>
          <div>ติ๊กเลือกไว้ {picked.length} คน ยังไม่ได้บันทึก ปิดตอนนี้ข้อมูลที่ดึงมาจะหาย ต้องดึงใหม่</div>
          <div className="jpb-asklist">{picked.map((r) => <span key={r.name} className="jpb-askname">{r.order?.trim() || r.name}</span>)}</div>
        </div>
      </Dialog>
    </Dialog>
  );
}

function BulkRow({ r, photo, onGo, onPick, onFlip, onDetail, onRefetch, onClear, busy }: { r: Row; photo: string | null; onDetail: () => void; onRefetch: () => void; onClear: () => void; busy: boolean; onGo: (v: boolean) => void; onPick: (v: boolean) => void; onFlip: () => void }) {
  // ปุ่มสลับนามสกุลเอง ใช้ตอนโปรแกรมไม่มั่นใจ (ข้อ 584.190 พี่กัน "ถ้าไม่มันใจก้ให้ผู้ใช้กดสลับนามสกุลเอง") · ชื่อคำเดียวสลับไม่ได้
  const unsure = !!r.verdict && !SURE.includes(r.verdict) && r.name.trim().split(/\s+/).length === 2;
  const pf = r.profile;
  const size = pf && (pf.bust || pf.waist || pf.hip) ? `B${pf.bust || "-"} W${pf.waist || "-"} H${pf.hip || "-"}${pf.cup ? ` คัพ ${pf.cup}` : ""}` : "";
  return (
    // กดตรงไหนในแถวก็ติ๊กได้ ยังไม่ดึงสลับช่องเลือกดึง ดึงแล้วสลับช่องเลือกบันทึก · กดปุ่มหรือช่องติ๊กเองไม่นับซ้ำ (BUGS ข้อ 584.198 พี่กัน "กดทั้งเเถว ก็ติ๊กได้เลย")
    <tr className={"jpb-" + r.state + (pf || r.state === "wait" || r.state === "err" ? " jpb-click" : "")} data-jav-prof-row={r.name}
      onClick={(e) => { if ((e.target as HTMLElement).closest("button, input, a")) return; if (pf) onPick(!r.pick); else if (r.state === "wait" || r.state === "err") onGo(!r.go); }}>
      <td>{pf ? <input type="checkbox" checked={r.pick} onChange={(e) => onPick(e.target.checked)} aria-label={`บันทึกประวัติของ ${r.name}`} />
        : (r.state === "wait" || r.state === "err") ? <input type="checkbox" checked={r.go} onChange={(e) => onGo(e.target.checked)} aria-label={`ดึงประวัติของ ${r.name}`} title="ติ๊กคนที่จะดึง" data-jav-prof-go /> : null}</td>
      <td className="jpb-photo">{photo ? <img src={photo} alt="" loading="lazy" draggable={false} /> : <span aria-hidden>{r.name.trim()[0] ?? ""}</span>}</td>
      <td className="nw"><b>{r.name}</b><div className="small" style={{ color: "var(--txt3)" }}>ค้นด้วย {r.want}</div></td>
      {/* ผลกับผลตรวจชื่อเป็นป้ายทรงเดียวกันซ้อนกัน ขอบซ้ายตรงกัน (BUGS ข้อ 584.199 พี่กัน "เรียงไม่สวย") */}
      <td className="nw"><div className="jpb-result">
        <span className={"sh-chip " + (r.state === "ok" ? "sh-ok" : r.state === "err" ? "sh-down" : r.state === "many" || r.state === "none" ? "sh-notfound" : r.state === "run" ? "sh-run" : "sh-skip")}>{STATE[r.state]}</span>
        {r.verdict && <span className={"sh-chip jpb-verdict " + (SURE.includes(r.verdict) ? "sure" : "check")} data-jav-prof-verdict>{VERDICT[r.verdict]}</span>}
        {/* ช่องที่เลือกในหน้าต่างดูทั้งหมด บันทึกเฉพาะเท่านี้ (ข้อ 584.234.2) */}
        {r.keys && <span className="small jpb-note" data-jav-prof-keys>บันทึก {r.keys.length} ช่อง{r.photo === false ? " ไม่เก็บรูป" : ""}</span>}
        {r.order && <span className="small jpb-note" data-jav-prof-order>บันทึกแล้วเรียงเป็น {r.order}</span>}
        {unsure && <button type="button" className="btn btn-ghost btn-xs" title={r.order ? "ยกเลิก คงลำดับชื่อเดิม" : `เรียงเป็น ${flip(r.name)} ทุกเรื่องในคลังตอนบันทึก`} onClick={onFlip} data-jav-prof-flip><IbSwap size={12} />{r.order ? "ไม่สลับ" : "สลับนามสกุล"}</button>}
      </div></td>
      <td className="small">
        {/* ตัวอ่านภาษาอังกฤษคู่คานะ นามสกุลก่อนตามตัวอ่าน (ข้อ 584.190 พี่กัน "เราก็อยากอ่านออก") */}
        {pf && <>{pf.kanji} {pf.roman}{pf.kana && <> <span data-jav-prof-reading>ตัวอ่าน {pf.kana} ({englishReading(pf.kana, r.name, pf.roman)})</span></>}<br />
          {[pf.birth && `เกิด ${fmtBirth(pf.birth)}`, pf.height ? `สูง ${pf.height}` : "", size].filter(Boolean).join("  ")}<br />
          <button type="button" className="btn btn-ghost btn-xs" style={{ marginTop: 4 }} title="ดูทุกช่องที่อ่านได้ในหน้าต่างแบบดึงคนเดียว ดูอย่างเดียว บันทึกด้วยปุ่มบันทึกของหน้าต่างนี้" onClick={onDetail} data-jav-prof-detail><IbEye size={12} />ดูทั้งหมด</button>
          {/* ดึงใหม่เฉพาะคนนี้ กับลบที่อ่านได้ทิ้ง ยังไม่บันทึกอะไร ข้อมูลที่บันทึกไว้แล้วไม่แตะ (BUGS ข้อ 584.204 พี่กัน "ดูทั้งหมด เพิ่มปุ่มลบข้อมูล เเละดึงใหม่ด้วย") */}
          <button type="button" className={"btn btn-xs " + (busy ? "btn-wait" : "btn-ghost")} style={{ marginTop: 4, marginLeft: 6 }} aria-disabled={busy || undefined} title={busy ? "กำลังดึงคนอื่นอยู่ รอให้เสร็จก่อน" : "เปิดหน้าของคนนี้แล้วอ่านใหม่"} onClick={onRefetch} data-jav-prof-refetch><IcRefresh size={12} />ดึงใหม่</button>
          <button type="button" className={"btn btn-xs " + (busy ? "btn-wait" : "btn-ghost")} style={{ marginTop: 4, marginLeft: 6 }} aria-disabled={busy || undefined} title={busy ? "กำลังดึงอยู่ รอให้เสร็จก่อน" : "ลบข้อมูลที่อ่านได้ของคนนี้ ไม่บันทึก ประวัติที่บันทึกไว้แล้วไม่หาย"} onClick={() => { if (!busy) onClear(); }} data-jav-prof-clear><IbTrash size={12} />ลบข้อมูล</button>
        </>}
        {r.cands && <>ชื่อคล้ายกัน {r.cands.slice(0, 6).join(", ")}{r.cands.length > 6 ? ` อีก ${r.cands.length - 6} คน` : ""}  เลือกเองในแผงของคนนี้</>}
        {r.msg && <span style={{ color: "#a2203a" }}>{r.msg}</span>}
      </td>
    </tr>
  );
}
