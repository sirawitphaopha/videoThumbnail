/* หน้าต่างช่วยเปิดเว็บ JavBus / JavLibrary / JavDB ผ่าน WebView2 (บล็อกป๊อปอัป/โฆษณา + จำคุกกี้)
   รองรับทั้งอ่านทั้งหน้า และลากกรอบเลือกเฉพาะส่วนบนหน้าเว็บ (เหมือนแคปภาพ)
   เรียงเป็นสามขั้น ปุ่มของขั้นที่ยังไปไม่ถึงจางพร้อมเหตุผล (BUGS ข้อ 584.11) */
import { useEffect, useRef, useState } from "react";
import { emit, listen } from "@tauri-apps/api/event";
import { EV_TOOLS_DO, EV_TOOLS_HELLO, EV_TOOLS_STATE, EV_WEB_CLOSED, type WebToolsDo, type WebToolsState } from "../../lib/webTools";
import Dialog from "../../components/Dialog";
import Dropdown from "../../components/Dropdown";
import ThaiInput from "../../components/ThaiInput";
import { IbCrop, IbSave, IbTick, IbUncheck, IcClose, IcLink, IcRefresh } from "../../components/icons";
import { useToast } from "../../components/Toasts";
import { javApi, type JavMeta, type Movie } from "../../lib/api";
import { isNetOffline, useJavMeta } from "../../lib/javMeta";

type RegionPick = { text: string; links: string[]; imageUrl: string; cancel?: boolean };
type Site = "javbus" | "javlibrary" | "javdb";
const SITE_NAME: Record<Site, string> = { javbus: "JavBus", javlibrary: "JavLibrary", javdb: "JavDB" };
const GRAB_FIELDS = ["code", "titleOrig", "titleEn", "releaseDate", "studio", "label", "series", "director", "actresses", "tags", "coverUrl"] as const;
type GrabField = (typeof GRAB_FIELDS)[number];
const GRAB_LABEL: Record<GrabField, string> = {
  code: "รหัสหนัง", titleOrig: "ชื่อเรื่องต้นฉบับ", titleEn: "ชื่อเรื่องภาษาอังกฤษ", releaseDate: "วันวางขาย",
  studio: "ค่าย", label: "ป้าย", series: "ซีรีส์", director: "ผู้กำกับ", actresses: "นักแสดง", tags: "แท็ก", coverUrl: "ลิงก์ปก",
};
const STATE_TEXT = { new: "ข้อมูลใหม่", same: "ตรงกับข้อมูลเดิม", over: "ต่างจากข้อมูลเดิม" } as const;
const grabText = (m: JavMeta, f: GrabField): string => {
  if (f === "actresses") return m.actresses.map((a) => a.romaji || a.name || a.kanji).filter(Boolean).join(", ");
  if (f === "tags") return m.tags.join(", ");
  return String(m[f] ?? "");
};
/** เทียบข้อมูลที่อ่านได้กับข้อมูลเดิม: ใหม่ = ยังไม่มี, ตรง = เหมือนเดิม, ทับ = มีอยู่แล้วแต่ค่าไม่เหมือน */
const fieldState = (got: JavMeta, old: JavMeta | undefined, f: GrabField): { kind: "new" | "same" | "over"; nv: string; was: string } => {
  const nv = grabText(got, f).trim();
  const was = old ? grabText(old, f).trim() : "";
  return { kind: !was ? "new" : nv === was ? "same" : "over", nv, was };
};
/** รวมรายชื่อนักแสดงจาก R18 (นามสกุลก่อน) กับชื่อจากหน้าเว็บ ไม่ให้ซ้ำ รวมชื่อกลับลำดับด้วย */
function mergeActresses(primary: JavMeta["actresses"], extra: JavMeta["actresses"]): JavMeta["actresses"] {
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
  const keyOf = (a: JavMeta["actresses"][number]) => norm(a.romaji || a.name || a.kanji);
  const revOf = (a: JavMeta["actresses"][number]) => {
    const w = keyOf(a).split(" ");
    return w.length === 2 ? `${w[1]} ${w[0]}` : "";
  };
  const out = [...primary];
  for (const a of extra) {
    const k = keyOf(a);
    if (!k) continue;
    const r = revOf(a);
    const dup = out.some((x) => {
      const kx = keyOf(x), rx = revOf(x);
      return kx === k || (r && (kx === r || kx === k)) || (!!rx && rx === k) || (!!a.kanji && x.kanji === a.kanji);
    });
    if (!dup) out.push(a);
  }
  return out;
}

export default function JavWebDialog(p: {
  open: boolean;
  onClose: () => void;
  m: Movie;
  initialCode: string;
  /** เว็บที่เลือกไว้ตอนเปิด เช่นกดหาชื่อนักแสดงจากหน้าต่างดึงข้อมูล เปิดที่ JavLibrary (BUGS ข้อ 584.7) */
  initialSite?: Site;
  /** อ่านทั้งหน้าแล้วได้ข้อมูล ส่งกลับให้หน้าที่เปิดมาอัปเดตแถวของตัวเอง (BUGS ข้อ 584.7) */
  onSaved?: (m: JavMeta) => void;
  /** เปิดจากปุ่มหาชื่อนักแสดง อ่านหน้าแล้วเอาเฉพาะชื่อนักแสดง ไม่แตะช่องอื่น (BUGS ข้อ 634) */
  castOnly?: boolean;
}) {
  const { map, save } = useJavMeta();
  const toast = useToast();
  const [site, setSite] = useState<Site>(p.initialSite ?? "javbus");
  const [code, setCode] = useState(p.initialCode || p.m.name);
  const [busy, setBusy] = useState(false);
  const [sniping, setSniping] = useState(false);
  const [pick, setPick] = useState<RegionPick | null>(null);
  /** เปิดหน้าต่างเว็บแล้วหรือยัง · ยังไม่เปิด ปุ่มอ่านทั้งหน้ากับลากกรอบจางพร้อมเหตุผล
   *  (BUGS ข้อ 584.11 พี่กันทัก "คนใช้จะรู้เหรอว่าต้องเปิดน้าเว็บก่อน ปุ่มไหนยังไม่ได้ใช้ก็ทำให้กดไม่ได้สิ")
   *  เปลี่ยนเว็บหรือรหัสต้องเปิดใหม่ เพราะหน้าต่างเว็บยังเป็นหน้าเดิม */
  const [opened, setOpened] = useState(false);
  /** ข้อความผลล่าสุดที่แสดงในแถวเครื่องมือของหน้าต่างเว็บ (BUGS ข้อ 584.12) */
  const [msg, setMsg] = useState<NonNullable<WebToolsState>["msg"]>(null);
  /** ข้อมูลที่อ่านจากเว็บ รอให้ผู้ใช้ตรวจแล้วเลือกช่องก่อนบันทึก (BUGS ข้อ 625) */
  const [preview, setPreview] = useState<{ got: JavMeta; old?: JavMeta; fields: GrabField[]; on: GrabField[] } | null>(null);
  /** ยืนยันเขียนทับข้อมูลเดิมก่อนบันทึก (BUGS ข้อ 638) */
  const [askOver, setAskOver] = useState(false);
  /** ข้อความสรุปเรื่องชื่อนักแสดงจาก R18 */
  const [r18Note, setR18Note] = useState("");
  const previewRef = useRef(preview);
  previewRef.current = preview;
  useEffect(() => () => {
    const pv = previewRef.current;
    if (!pv) return;
    if (pv.old) void javApi.save(pv.old).catch(() => {});
    else void javApi.remove(pv.got.movieId).catch(() => {});
  }, []);

  useEffect(() => {
    if (!sniping) return;
    const t = window.setInterval(async () => {
      try {
        const res: RegionPick | null = await javApi.webRegionPoll();
        // กด Esc หรือลากกรอบเล็กเกิน หยุดรอ ปุ่มไม่ค้าง (AUDIT-2026-12-12 ข้อ 31 · BUGS ข้อ 450.4)
        if (res?.cancel) { setSniping(false); return; }
        if (res) {
          setSniping(false);
          setPick(res);
          toast({ kind: "ok", title: "จับข้อมูลในกรอบที่ลากแล้ว", key: "jav-web-pick" });
        }
      } catch { /* รอรอบถัดไป */ }
    }, 300);
    return () => window.clearInterval(t);
  }, [sniping, toast]);

  const openWeb = async () => {
    if (isNetOffline()) {
      toast({ kind: "warn", title: "คอมพิวเตอร์ไม่ได้เชื่อมต่ออินเทอร์เน็ต", detail: "กรุณาเชื่อมต่อ Wi-Fi หรือสาย LAN ก่อนเปิดเว็บ", key: "jav-web-offline" });
      return;
    }
    setBusy(true);
    try {
      await javApi.webOpen(site, code.trim(), p.m.id);
      setOpened(true);
    } catch (e) {
      toast({ kind: "bad", title: "เปิดหน้าต่างเว็บไม่ได้", detail: String(e), key: "jav-web-open" });
    } finally {
      setBusy(false);
    }
  };

  const grab = async () => {
    setBusy(true);
    setR18Note("");
    try {
      // อ่านทั้งหน้าเติมเฉพาะช่องที่ว่างของข้อมูลเดิมก่อน แล้วขึ้นหน้าต่างให้เลือกช่องก่อนบันทึก (BUGS ข้อ 625)
      let got = await javApi.webGrab(p.m.id, code.trim());
      const old = map[p.m.id];
      // ปุ่มหาชื่อนักแสดง: ถาม R18 อีกทาง ระบบเก็บชื่อแบบนามสกุลก่อน · R18 ส่ง name_romaji มาแบบนั้น (BUGS ข้อ 638)
      if (code.trim()) {
        try {
          const r18 = await javApi.fetchOne(p.m.id, code.trim(), false, true);
          got = { ...got, actresses: mergeActresses(r18.actresses, got.actresses) };
          setR18Note(r18.actresses.length ? "ชื่อนักแสดงใช้ข้อมูลจาก R18 ร่วมกับหน้าเว็บ เรียงนามสกุลก่อนชื่อ" : "R18 ไม่มีรายชื่อนักแสดง ใช้ชื่อจากหน้าเว็บ");
        } catch (e) {
          setR18Note("ดึงชื่อจาก R18 ไม่ได้: " + String(e));
        }
      }
      const fields = GRAB_FIELDS.filter((f) => {
        if (p.castOnly && f !== "actresses") return false;
        return !!grabText(got, f).trim();
      });
      if (!fields.length) {
        const none = p.castOnly ? "ไม่พบชื่อนักแสดงจาก R18 หรือหน้าเว็บ" : "ไม่พบข้อมูลใหม่จากหน้านี้";
        toast({ kind: "info", title: none, key: "jav-web-grab", ms: 4000 });
        setMsg({ kind: "info", text: none });
        return;
      }
      setMsg(null);
      setPreview({ got, old, fields, on: fields });
    } catch (e) {
      toast({ kind: "warn", title: "ยังอ่านข้อมูลไม่ได้", detail: String(e), key: "jav-web-grab", ms: 6000 });
      setMsg({ kind: "warn", text: "ยังอ่านข้อมูลไม่ได้ " + String(e) });
    } finally {
      setBusy(false);
    }
  };

  const cancelPreview = () => {
    const pv = preview;
    if (!pv) return;
    previewRef.current = null;
    setAskOver(false);
    setR18Note("");
    setPreview(null);
    if (pv.old) void javApi.save(pv.old).catch(() => {});
    else void javApi.remove(pv.got.movieId).catch(() => {});
  };

  const overCountOf = (pv: NonNullable<typeof preview>) => pv.fields.filter((f) => pv.on.includes(f) && fieldState(pv.got, pv.old, f).kind === "over").length;

  const doSavePreview = async () => {
    const pv = preview;
    if (!pv || pv.on.length === 0) return;
    setBusy(true);
    try {
      const base: JavMeta = pv.old ? { ...pv.old } : {
        movieId: pv.got.movieId, code: "", titleOrig: "", titleEn: "", releaseDate: "", studio: "", label: "", series: "",
        director: "", actresses: [], tags: [], coverUrl: "", source: "", updatedAt: "", covers: pv.got.covers,
      };
      const next: JavMeta = { ...base };
      for (const f of GRAB_FIELDS) {
        if (!pv.on.includes(f)) continue;
        switch (f) {
          case "code": next.code = pv.got.code; break;
          case "titleOrig": next.titleOrig = pv.got.titleOrig; break;
          case "titleEn": next.titleEn = pv.got.titleEn; break;
          case "releaseDate": next.releaseDate = pv.got.releaseDate; break;
          case "studio": next.studio = pv.got.studio; break;
          case "label": next.label = pv.got.label; break;
          case "series": next.series = pv.got.series; break;
          case "director": next.director = pv.got.director; break;
          case "actresses": next.actresses = pv.got.actresses; break;
          case "tags": next.tags = pv.got.tags; break;
          case "coverUrl": next.coverUrl = pv.got.coverUrl; break;
        }
      }
      next.source = p.castOnly ? (pv.old?.source || pv.got.source || "WebView") : (pv.got.source || "WebView");
      next.updatedAt = new Date().toISOString();
      const saved = await save(next);
      toast({ kind: "ok", title: p.castOnly ? "บันทึกชื่อนักแสดงแล้ว" : `บันทึก ${saved.code} แล้ว`, detail: p.castOnly ? `${saved.actresses.length} คน` : `ดึงจาก ${saved.source}`, key: "jav-web-grab" });
      previewRef.current = null;
      setAskOver(false);
      setR18Note("");
      setPreview(null);
      p.onSaved?.(saved);
      void javApi.webClose();
      p.onClose();
    } catch (e) {
      toast({ kind: "bad", title: "บันทึกข้อมูลไม่สำเร็จ", detail: String(e), key: "jav-web-grab" });
    } finally {
      setBusy(false);
    }
  };

  const savePreview = async () => {
    const pv = preview;
    if (!pv || pv.on.length === 0) return;
    if (overCountOf(pv) > 0) { setAskOver(true); return; }
    await doSavePreview();
  };

  const overFields = preview ? preview.fields.filter((f) => preview.on.includes(f) && fieldState(preview.got, preview.old, f).kind === "over") : [];
  const allRef = useRef<HTMLInputElement>(null);
  const allOn = !!preview && preview.fields.length > 0 && preview.on.length === preview.fields.length;
  const someOn = !!preview && preview.on.length > 0 && !allOn;
  useEffect(() => { if (allRef.current) allRef.current.indeterminate = someOn; }, [someOn, preview]);
  const oldSelected = preview ? preview.on.filter((f) => fieldState(preview.got, preview.old, f).was !== "").length : 0;

  const startRegion = async () => {
    try {
      await javApi.webRegionStart();
      setSniping(true);
      toast({ kind: "info", title: "ลากกรอบบนหน้าต่างเว็บได้เลย", detail: "ลากคลุมส่วนที่ต้องการดึงข้อมูลแล้วปล่อยเมาส์", key: "jav-web-region" });
    } catch (e) {
      toast({ kind: "bad", title: "เริ่มลากกรอบไม่ได้", detail: String(e), key: "jav-web-region" });
    }
  };

  const applyRegion = async (kind: "title" | "actresses" | "studio" | "cover") => {
    if (!pick) return;
    const cur = map[p.m.id] ?? {
      movieId: p.m.id, code: code.trim().toUpperCase(), titleOrig: "", titleEn: "", releaseDate: "",
      studio: "", label: "", series: "", director: "", actresses: [], tags: [], coverUrl: "",
      source: "WebView", updatedAt: new Date().toISOString(),
    };
    const next = { ...cur, updatedAt: new Date().toISOString() };
    if (kind === "title") next.titleOrig = pick.text;
    else if (kind === "studio") next.studio = pick.links[0] || pick.text;
    else if (kind === "cover") next.coverUrl = pick.imageUrl;
    else if (kind === "actresses") {
      const list = (pick.links.length ? pick.links : pick.text.split(/[,\s]+/)).map((s) => s.trim()).filter(Boolean);
      next.actresses = list.map((name) => ({ name, romaji: /^[\x00-\x7F]+$/.test(name) ? name : "", kanji: /^[\x00-\x7F]+$/.test(name) ? "" : name, aliases: [] }));
    }
    await save(next);
    p.onSaved?.(next);
    setPick(null);
    setMsg({ kind: "ok", text: "บันทึกส่วนที่เลือกแล้ว" });
    toast({ kind: "ok", title: "บันทึกส่วนที่เลือกแล้ว", key: "jav-web-apply" });
  };

  // แถวเครื่องมือในหน้าต่างเว็บ ส่งคำสั่งมาทำที่นี่ สถานะส่งกลับไปแสดงที่นั่น (BUGS ข้อ 584.12 · src/lib/webTools.ts)
  const state: WebToolsState = opened ? { code: code.trim().toUpperCase(), busy, sniping, msg, pick } : null;
  const stateRef = useRef(state);
  stateRef.current = state;
  useEffect(() => { void emit(EV_TOOLS_STATE, state); }, [JSON.stringify(state)]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { void emit(EV_TOOLS_STATE, null); }, []);
  const doRef = useRef<(d: WebToolsDo) => void>(() => {});
  doRef.current = (d) => {
    if (busy) return;
    if (d.action === "grab") void grab();
    else if (d.action === "region") { if (sniping) setSniping(false); else { setMsg(null); void startRegion(); } }
    else if (d.action === "apply") void applyRegion(d.kind);
    else if (d.action === "dropPick") setPick(null);
  };
  useEffect(() => {
    const a = listen(EV_TOOLS_HELLO, () => { void emit(EV_TOOLS_STATE, stateRef.current); });
    const b = listen<WebToolsDo>(EV_TOOLS_DO, (e) => doRef.current(e.payload));
    // หน้าต่างเว็บถูกปิดแล้ว ต้องกลับเป็นยังไม่เปิด ปุ่มลากกรอบกับอ่านทั้งหน้าจึงกดไม่ได้ (BUGS ข้อ 621)
    const c = listen(EV_WEB_CLOSED, () => { setOpened(false); setSniping(false); setPick(null); setMsg(null); });
    return () => { void a.then((f) => f()); void b.then((f) => f()); void c.then((f) => f()); };
  }, []);

  const close = () => { setSniping(false); void javApi.webClose(); p.onClose(); };
  const notYet = !opened ? "เปิดหน้าต่างเว็บในขั้นที่ 2 ก่อน" : undefined;
  const name = SITE_NAME[site];
  const wait = busy ? "กำลังทำงาน รอให้เสร็จก่อน" : undefined;

  return (
    <>
    <Dialog open={p.open} onClose={close} kind="work" width={640} title="เปิดเว็บหาข้อมูล" actions={
      <>
        <button type="button" className={"btn " + (busy ? "btn-wait" : "btn-ghost")} style={{ marginRight: "auto" }} aria-disabled={busy || undefined} title={wait} onClick={() => { if (!busy) close(); }} data-jav-web-close>
          <IcClose size={13} />ปิด
        </button>
        {/* ปุ่มของขั้นที่ 3 จางจนกว่าจะเปิดหน้าต่างเว็บ ชี้แล้วบอกเหตุผล (BUGS ข้อ 584.11) */}
        <button type="button" className={"btn " + (busy || notYet ? "btn-wait" : "btn-ghost")} aria-disabled={busy || !!notYet || undefined}
          title={wait ?? notYet ?? (sniping ? "กดอีกครั้งเพื่อเลิกรอ" : "ลากคลุมเฉพาะส่วนบนหน้าเว็บ เช่นชื่อนักแสดง")}
          onClick={() => { if (sniping) { setSniping(false); return; } if (!busy && !notYet) void startRegion(); }} data-jav-region>
          <IbCrop size={14} />{sniping ? "กำลังรอลากกรอบ กดเพื่อเลิกรอ" : "ลากกรอบเลือกส่วน"}
        </button>
        <button type="button" className={"btn " + (busy || notYet ? "btn-wait" : "btn-main")} aria-disabled={busy || !!notYet || undefined}
          title={wait ?? notYet ?? "อ่านหน้าเว็บที่เปิดอยู่ เติมเฉพาะช่องที่ยังว่าง"} onClick={() => { if (!busy && !notYet) void grab(); }} data-jav-web-grab>
          <IbTick size={14} />อ่านทั้งหน้า
        </button>
      </>
    }>
      <div className="javform jweb">
        <div className="jweb-step">
          <span className="jweb-n">1</span>
          <div className="jweb-body">
            <div className="jweb-t">เลือกเว็บกับรหัส</div>
            <div className="javgrid2">
              <label className="javfld">
                <span>เว็บ</span>
                {/* รายการลอยบนสุดของหน้า ไม่ดันหน้าต่างให้ยืดแล้วหดตอนกางและเลือก (BUGS ข้อ 584.11 พี่กันทัก "เราเลือกเเล้วมันกระตุก") */}
                <Dropdown stretch portal label="เลือกเว็บ" value={site} onChange={(v) => { setSite(v); setOpened(false); }} options={[
                  { value: "javbus" as const, label: "JavBus (javbus.com)" },
                  { value: "javlibrary" as const, label: "JavLibrary (javlibrary.com)" },
                  { value: "javdb" as const, label: "JavDB (javdb.com)" },
                ]} />
              </label>
              <label className="javfld">
                <span>รหัสหนัง</span>
                <div style={{ display: "flex", gap: 6 }}>
                  <div style={{ flex: 1, minWidth: 0 }}><ThaiInput label="รหัสหนัง" value={code} onChange={(v) => { setCode(v); setOpened(false); }} placeholder="เช่น SSIS-001" /></div>
                  <button type="button" className="btn btn-ghost btn-sm" style={{ height: 40 }} title="แกะรหัสจากชื่อไฟล์อีกครั้ง" aria-label="แกะรหัสจากชื่อไฟล์อีกครั้ง" onClick={async () => {
                    const r = await javApi.parseCode(p.m.name + "." + p.m.ext).catch(() => null);
                    if (r?.code) { setCode(r.code); setOpened(false); }
                  }}><IcRefresh size={13} /></button>
                </div>
              </label>
            </div>
          </div>
        </div>
        <div className="jweb-step" data-now={!opened || undefined}>
          <span className="jweb-n">2</span>
          <div className="jweb-body">
            <div className="jweb-t">เปิด {name} ในหน้าต่างเว็บ</div>
            <div className="small jweb-d">หน้าต่างเว็บกันป๊อปอัปโฆษณา เปิดได้เฉพาะเว็บนี้ และจำคุกกี้ไว้ ผ่านด่านยืนยันอายุหรือ Cloudflare ครั้ง⁠เดียว ครั้งต่อไปตัวดึงอัตโนมัติผ่านเองด้วย</div>
            {/* ปุ่มเปิดเว็บอยู่ในขั้นของมัน สีเข้มจนกว่าจะเปิด (BUGS ข้อ 584.11 พี่กันสั่ง "ปุ่มเปิดหน้าเว็บควรเด่นกว่านี้") */}
            <div>
              <button type="button" className={"btn " + (busy || !code.trim() ? "btn-wait" : opened ? "btn-ghost" : "btn-main")} aria-disabled={busy || !code.trim() || undefined}
                title={wait ?? (!code.trim() ? "กรอกรหัสหนังก่อน" : undefined)} onClick={() => { if (!busy && code.trim()) void openWeb(); }} data-jav-web-open>
                <IcLink size={14} />{opened ? `เปิด ${name} อีกครั้ง` : `เปิด ${name} หน้า ${code.trim().toUpperCase() || "รหัสนี้"}`}
              </button>
            </div>
          </div>
        </div>
        <div className="jweb-step" data-now={opened || undefined}>
          <span className="jweb-n">3</span>
          <div className="jweb-body">
            <div className="jweb-t">อ่านข้อมูลจากหน้าเว็บ</div>
            <div className="small jweb-d" data-jav-web-hint>{opened
              ? "ปุ่มอ่านทั้งหน้ากับลากกรอบเลือกส่วนอยู่ในแถบบนของหน้าต่างเว็บแล้ว กดจากหน้าต่างเว็บได้เลย ไม่ต้องสลับกลับมา อ่านแล้วเติมเฉพาะช่องที่ยังว่าง"
              : "เปิดหน้าต่างเว็บในขั้นที่ 2 ก่อน ปุ่มอ่านทั้งหน้ากับลากกรอบเลือกส่วนจึงกดได้"}</div>
          </div>
        </div>
        {pick && (
          <div className="javcard" style={{ margin: 0 }}>
            <div className="small" style={{ fontWeight: 700 }}>ข้อมูลในกรอบที่ลาก</div>
            {pick.text && <div className="small" style={{ color: "var(--txt)" }}>{pick.text}</div>}
            {pick.imageUrl && <div className="small" style={{ color: "var(--txt2)", overflowWrap: "anywhere" }}>รูป {pick.imageUrl}</div>}
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {pick.text && <button type="button" className="btn btn-ghost btn-sm" onClick={() => void applyRegion("title")}>ใส่เป็นชื่อเรื่อง</button>}
              {(pick.links.length > 0 || pick.text) && <button type="button" className="btn btn-ghost btn-sm" onClick={() => void applyRegion("actresses")}>ใส่เป็นนักแสดง</button>}
              {(pick.links.length > 0 || pick.text) && <button type="button" className="btn btn-ghost btn-sm" onClick={() => void applyRegion("studio")}>ใส่เป็นค่าย</button>}
              {pick.imageUrl && <button type="button" className="btn btn-ghost btn-sm" onClick={() => void applyRegion("cover")}>ใส่เป็นลิงก์ปก</button>}
            </div>
          </div>
        )}
      </div>
    </Dialog>
    {preview && (
      <Dialog open onClose={cancelPreview} kind="work" width={960} title={p.castOnly ? "ตรวจชื่อนักแสดงที่อ่านจากเว็บ" : "ตรวจข้อมูลที่อ่านจากเว็บ"} actions={
        <>
          <button type="button" className={"btn " + (preview.on.length === 0 ? "btn-wait" : "btn-main")} aria-disabled={preview.on.length === 0 || undefined} title={preview.on.length === 0 ? "ยังไม่ได้เลือกช่องไหน" : "บันทึกช่องที่เลือก ช่องที่ไม่ได้เลือกจะคงค่าเดิม"} onClick={() => { if (preview.on.length) void savePreview(); }} data-jav-web-prev-ok><IbSave size={14} />บันทึก ({preview.on.length} ช่อง)</button>
          <button type="button" className="btn btn-ghost" onClick={cancelPreview} data-jav-web-prev-cancel><IcClose size={14} />ไม่บันทึก</button>
        </>
      }>
        <div className="small" style={{ color: "var(--txt2)", textAlign: "left" }}>
          {p.castOnly ? "แสดงชื่อนักแสดงที่อ่านได้จาก R18 และหน้าเว็บ ช่องที่ไม่ได้เลือกจะคงค่าเดิม" : "แสดงข้อมูลทุกช่องที่อ่านได้จากหน้าเว็บและเทียบกับข้อมูลเดิม ช่องที่ไม่ได้เลือกจะคงค่าเดิม"}
        </div>
        {r18Note && (
          <div className="small" style={{ color: r18Note.startsWith("ดึงชื่อจาก R18 ไม่ได้") ? "var(--warn-ink)" : "var(--txt2)", textAlign: "left" }} data-jav-web-r18note>{r18Note}</div>
        )}
        <div className={"jprof-warn" + (overFields.length === 0 ? " none" : "")} data-jav-web-prev-warn
          title={overFields.length > 0 ? "ช่องที่ต่างจากข้อมูลเดิม: " + overFields.map((f) => GRAB_LABEL[f]).join(", ") : undefined}>
          {overFields.length > 0
            ? `มี ${overFields.length} ช่องที่ข้อมูลจากเว็บต่างจากข้อมูลเดิม ถ้าบันทึกจะเขียนทับข้อมูลเดิม`
            : preview.on.length === 0
              ? "ยังไม่ได้เลือกช่องที่จะบันทึก"
              : "ช่องที่เลือกอยู่ไม่มีข้อมูลต่างจากเดิม จึงไม่มีการเขียนทับ"}
        </div>
        <div className="jprof-list" data-jav-web-prev>
          <div className="jprof-row jprof-pickhead" data-jav-web-prev-head>
            <label className="jprof-pickall">
              <input ref={allRef} type="checkbox" checked={allOn} onChange={() => setPreview((cur) => cur ? { ...cur, on: allOn ? [] : cur.fields } : cur)} data-jav-web-prev-all />
              เลือกทั้งหมด
            </label>
            <span className="small" style={{ color: "var(--txt3)" }}>เลือกแล้ว {preview.on.length}/{preview.fields.length}</span>
            <button type="button" style={{ marginLeft: "auto" }} className={"btn btn-sm " + (oldSelected === 0 ? "btn-wait" : "btn-ghost")} aria-disabled={oldSelected === 0 || undefined}
              title={oldSelected === 0 ? "ไม่มีช่องที่มีข้อมูลเดิมถูกเลือกอยู่" : "ยกเลิกการเลือกช่องที่มีข้อมูลบันทึกอยู่แล้ว เหลือเฉพาะช่องที่ยังไม่มีข้อมูล"}
              onClick={() => { if (oldSelected > 0) setPreview((cur) => cur ? { ...cur, on: cur.on.filter((f) => fieldState(cur.got, cur.old, f).was === "") } : cur); }} data-jav-web-prev-old><IbUncheck size={13} />ยกเลิกช่องที่มีข้อมูลเดิม</button>
          </div>
          {preview.fields.map((f) => {
            const on = preview.on.includes(f);
            const st = fieldState(preview.got, preview.old, f);
            return (
              <label key={f} className={"jprof-row" + (on ? " on" : "")} data-jav-web-prev-row={f}>
                <input type="checkbox" checked={on} onChange={() => setPreview((cur) => cur ? { ...cur, on: cur.on.includes(f) ? cur.on.filter((x) => x !== f) : [...cur.on, f] } : cur)} />
                <span className="jprof-k">{GRAB_LABEL[f]}</span>
                <span className="jprof-v">{st.nv}
                  {st.kind === "over" && <span className="jprof-was" title="ข้อมูลที่บันทึกไว้เดิม"> ข้อมูลเดิม: {st.was}</span>}
                </span>
                <span className={"jprof-tag " + st.kind} data-jav-web-prev-state={st.kind}>{STATE_TEXT[st.kind]}</span>
              </label>
            );
          })}
        </div>
      </Dialog>
    )}
    {preview && askOver && (
      <Dialog open onClose={() => setAskOver(false)} kind="work" confirm width={420} splitActions title="ยืนยันเขียนทับข้อมูลเดิมไหม"
        actions={<>
          <button type="button" className="btn btn-danger btn-sm" onClick={() => void doSavePreview()} data-jav-web-overwrite-ok><IbSave size={13} />ยืนยันเขียนทับ</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAskOver(false)}><IcClose size={12} />ย้อนกลับ</button>
        </>}>
        <div style={{ fontSize: 13.5, textAlign: "left" }}>มี {overFields.length} ช่องที่ข้อมูลจากเว็บต่างจากข้อมูลเดิม: {overFields.map((f) => GRAB_LABEL[f]).join(", ")} ถ้ากดบันทึกจะเขียนทับข้อมูลเดิม ช่องที่ไม่ได้เลือกจะคงค่าเดิม</div>
      </Dialog>
    )}
    </>
  );
}
