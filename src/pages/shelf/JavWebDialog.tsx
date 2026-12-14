/* หน้าต่างช่วยเปิดเว็บ JavBus / JavLibrary / JavDB ผ่าน WebView2 (บล็อกป๊อปอัป/โฆษณา + จำคุกกี้)
   รองรับทั้งอ่านทั้งหน้า และลากกรอบเลือกเฉพาะส่วนบนหน้าเว็บ (เหมือนแคปภาพ)
   เรียงเป็นสามขั้น ปุ่มของขั้นที่ยังไปไม่ถึงจางพร้อมเหตุผล (BUGS ข้อ 584.11) */
import { useEffect, useRef, useState } from "react";
import { emit, listen } from "@tauri-apps/api/event";
import { EV_TOOLS_DO, EV_TOOLS_HELLO, EV_TOOLS_STATE, type WebToolsDo, type WebToolsState } from "../../lib/webTools";
import Dialog from "../../components/Dialog";
import Dropdown from "../../components/Dropdown";
import ThaiInput from "../../components/ThaiInput";
import { IbCrop, IbTick, IcClose, IcLink, IcRefresh } from "../../components/icons";
import { useToast } from "../../components/Toasts";
import { javApi, type JavMeta, type Movie } from "../../lib/api";
import { isNetOffline, useJavMeta } from "../../lib/javMeta";

type RegionPick = { text: string; links: string[]; imageUrl: string; cancel?: boolean };
type Site = "javbus" | "javlibrary" | "javdb";
const SITE_NAME: Record<Site, string> = { javbus: "JavBus", javlibrary: "JavLibrary", javdb: "JavDB" };

export default function JavWebDialog(p: {
  open: boolean;
  onClose: () => void;
  m: Movie;
  initialCode: string;
  /** เว็บที่เลือกไว้ตอนเปิด เช่นกดหาชื่อนักแสดงจากหน้าต่างดึงข้อมูล เปิดที่ JavLibrary (BUGS ข้อ 584.7) */
  initialSite?: Site;
  /** อ่านทั้งหน้าแล้วได้ข้อมูล ส่งกลับให้หน้าที่เปิดมาอัปเดตแถวของตัวเอง (BUGS ข้อ 584.7) */
  onSaved?: (m: JavMeta) => void;
}) {
  const { map, put, save } = useJavMeta();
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
          toast({ kind: "ok", title: "จับข้อมูลในกรอบที่ลากแล้ว" });
        }
      } catch { /* รอรอบถัดไป */ }
    }, 300);
    return () => window.clearInterval(t);
  }, [sniping, toast]);

  const openWeb = async () => {
    if (isNetOffline()) {
      toast({ kind: "warn", title: "คอมพิวเตอร์ไม่ได้เชื่อมต่ออินเทอร์เน็ต", detail: "กรุณาเชื่อมต่อ Wi-Fi หรือสาย LAN ก่อนเปิดเว็บ" });
      return;
    }
    setBusy(true);
    try {
      await javApi.webOpen(site, code.trim(), p.m.id);
      setOpened(true);
    } catch (e) {
      toast({ kind: "bad", title: "เปิดหน้าต่างเว็บไม่ได้", detail: String(e) });
    } finally {
      setBusy(false);
    }
  };

  const grab = async () => {
    setBusy(true);
    try {
      // อ่านทั้งหน้าเติมเฉพาะช่องที่ว่างของข้อมูลเดิม ทำฝั่ง Rust fill_empty (BUGS ข้อ 394.1 พี่กัน "สามารถดึงมาจากการเปิดเว็บเเล้วดึงมาได้")
      const saved = await javApi.webGrab(p.m.id, code.trim());
      put(saved);
      p.onSaved?.(saved);
      toast({ kind: "ok", title: `บันทึก ${saved.code} แล้ว`, detail: `ดึงจาก ${saved.source}` });
      void javApi.webClose();
      p.onClose();
    } catch (e) {
      toast({ kind: "warn", title: "ยังอ่านข้อมูลไม่ได้", detail: String(e) });
      setMsg({ kind: "warn", text: "ยังอ่านข้อมูลไม่ได้ " + String(e) });
    } finally {
      setBusy(false);
    }
  };

  const startRegion = async () => {
    try {
      await javApi.webRegionStart();
      setSniping(true);
      toast({ kind: "info", title: "ลากกรอบบนหน้าต่างเว็บได้เลย", detail: "ลากคลุมส่วนที่ต้องการดึงข้อมูลแล้วปล่อยเมาส์" });
    } catch (e) {
      toast({ kind: "bad", title: "เริ่มลากกรอบไม่ได้", detail: String(e) });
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
    toast({ kind: "ok", title: "บันทึกส่วนที่เลือกแล้ว" });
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
    return () => { void a.then((f) => f()); void b.then((f) => f()); };
  }, []);

  const close = () => { setSniping(false); void javApi.webClose(); p.onClose(); };
  const notYet = !opened ? "เปิดหน้าต่างเว็บในขั้นที่ 2 ก่อน" : undefined;
  const name = SITE_NAME[site];
  const wait = busy ? "กำลังทำงาน รอให้เสร็จก่อน" : undefined;

  return (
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
                  <button type="button" className="btn btn-ghost btn-sm" style={{ height: "auto", alignSelf: "stretch" }} title="แกะรหัสจากชื่อไฟล์อีกครั้ง" aria-label="แกะรหัสจากชื่อไฟล์อีกครั้ง" onClick={async () => {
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
  );
}
