/* หน้าต่างช่วยเปิดเว็บ JavBus / JavLibrary / JavDB ผ่าน WebView2 (บล็อกป๊อปอัป/โฆษณา + จำคุกกี้)
   รองรับทั้งอ่านทั้งหน้า และลากกรอบเลือกเฉพาะส่วนบนหน้าเว็บ (เหมือนแคปภาพ) */
import { useEffect, useState } from "react";
import Dialog from "../../components/Dialog";
import Dropdown from "../../components/Dropdown";
import ThaiInput from "../../components/ThaiInput";
import { IbCrop, IbTick, IcLink, IcRefresh } from "../../components/icons";
import { useToast } from "../../components/Toasts";
import { javApi, type Movie } from "../../lib/api";
import { isNetOffline, useJavMeta } from "../../lib/javMeta";

type RegionPick = { text: string; links: string[]; imageUrl: string; cancel?: boolean };

export default function JavWebDialog(p: {
  open: boolean;
  onClose: () => void;
  m: Movie;
  initialCode: string;
}) {
  const { map, put, save } = useJavMeta();
  const toast = useToast();
  const [site, setSite] = useState<"javbus" | "javlibrary" | "javdb">("javbus");
  const [code, setCode] = useState(p.initialCode || p.m.name);
  const [busy, setBusy] = useState(false);
  const [sniping, setSniping] = useState(false);
  const [pick, setPick] = useState<RegionPick | null>(null);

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
      toast({ kind: "info", title: "เปิดหน้าต่างเว็บแล้ว", detail: "กดยืนยันอายุ/Cloudflare ในหน้าต่างนั้น แล้วกดอ่านทั้งหน้า หรือลากกรอบเลือกส่วน" });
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
      toast({ kind: "ok", title: `บันทึก ${saved.code} แล้ว`, detail: `ดึงจาก ${saved.source}` });
      p.onClose();
    } catch (e) {
      toast({ kind: "warn", title: "ยังอ่านข้อมูลไม่ได้", detail: String(e) });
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
    toast({ kind: "ok", title: "บันทึกส่วนที่เลือกแล้ว" });
  };

  return (
    <Dialog open={p.open} onClose={() => { setSniping(false); void javApi.webClose(); p.onClose(); }} kind="work" width={580} title="เปิดเว็บหาข้อมูล (WebView2 บล็อกโฆษณา)" actions={
      <>
        {/* ปุ่มที่กดไม่ได้จางและบอกเหตุผล (BUGS ข้อ 369.6 เดิมใช้ disabled เฉย ๆ) */}
        <button type="button" className={"btn " + (busy ? "btn-wait" : "btn-ghost")} aria-disabled={busy || undefined} title={busy ? "กำลังทำงาน รอให้เสร็จก่อน" : undefined} onClick={() => { if (!busy) { setSniping(false); void javApi.webClose(); p.onClose(); } }}>ปิด</button>
        <button type="button" className={"btn " + (busy || !code.trim() ? "btn-wait" : "btn-ghost")} aria-disabled={busy || !code.trim() || undefined} title={busy ? "กำลังทำงาน รอให้เสร็จก่อน" : !code.trim() ? "กรอกรหัสหนังก่อน" : undefined} onClick={() => { if (!busy && code.trim()) void openWeb(); }}>
          <IcLink size={14} />1. เปิดหน้าต่างเว็บ
        </button>
        <button type="button" className={"btn " + (busy ? "btn-wait" : "btn-ghost")} aria-disabled={busy || undefined} title={busy ? "กำลังทำงาน รอให้เสร็จก่อน" : sniping ? "กดอีกครั้งเพื่อเลิกรอ" : undefined} onClick={() => { if (sniping) { setSniping(false); return; } if (!busy) void startRegion(); }} data-jav-region>
          <IbCrop size={14} />{sniping ? "กำลังรอลากกรอบ… กดเพื่อเลิกรอ" : "ลากกรอบเลือกส่วน"}
        </button>
        <button type="button" className={"btn " + (busy ? "btn-wait" : "btn-main")} aria-disabled={busy || undefined} title={busy ? "กำลังทำงาน รอให้เสร็จก่อน" : undefined} onClick={() => { if (!busy) void grab(); }}>
          <IbTick size={14} />2. อ่านทั้งหน้า
        </button>
      </>
    }>
      <div className="javform">
        <div className="small" style={{ color: "var(--txt2)", lineHeight: 1.55 }}>
          หน้าต่างเว็บจะบล็อกป๊อปอัปโฆษณา, ล็อกโดเมน, และจำคุกกี้ยืนยันไว้ให้ · เลือกได้ทั้ง <b>อ่านทั้งหน้า</b> หรือกด <b>ลากกรอบเลือกส่วน</b> เพื่อลากครอบเฉพาะชื่อเรื่อง/นักแสดง/รูปปกบนหน้าเว็บเหมือนแคปภาพ
        </div>
        <div className="javgrid2">
          <label className="javfld">
            <span>เลือกเว็บ</span>
            {/* ดรอปดาวน์มาตรฐานของโปรแกรม (BUGS ข้อ 369.6 เดิมเป็น select ดิบของเบราว์เซอร์) */}
            <Dropdown stretch label="เลือกเว็บ" value={site} onChange={(v) => setSite(v)} options={[
              { value: "javbus" as const, label: "JavBus (javbus.com)" },
              { value: "javlibrary" as const, label: "JavLibrary (javlibrary.com)" },
              { value: "javdb" as const, label: "JavDB (javdb.com)" },
            ]} />
          </label>
          <label className="javfld">
            <span>รหัสหนัง</span>
            <div style={{ display: "flex", gap: 6 }}>
              <div style={{ flex: 1, minWidth: 0 }}><ThaiInput label="รหัสหนัง" value={code} onChange={setCode} placeholder="เช่น SSIS-001" /></div>
              <button type="button" className="btn btn-ghost btn-sm" title="แกะรหัสจากชื่อไฟล์" onClick={async () => {
                const r = await javApi.parseCode(p.m.name + "." + p.m.ext).catch(() => null);
                if (r?.code) setCode(r.code);
              }}><IcRefresh size={13} /></button>
            </div>
          </label>
        </div>
        {pick && (
          <div className="javcard" style={{ margin: 0 }}>
            <div className="small" style={{ fontWeight: 700 }}>ข้อมูลในกรอบที่ลาก:</div>
            {pick.text && <div className="small" style={{ color: "var(--txt)" }}>{pick.text}</div>}
            {pick.imageUrl && <div className="small" style={{ color: "var(--txt2)", overflowWrap: "anywhere" }}>รูป: {pick.imageUrl}</div>}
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
