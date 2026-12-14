/* ชื่ออื่นทุกชื่อของนักแสดงในแผงประวัติ แต่ละชื่อตั้งเป็นชื่อหลักได้ (BUGS ข้อ 584.188 พี่กัน "เนื่องจากมันหลายชื่อ สร้างระบบงี้เลย เลือกชื่อนั้นๆเป็นชื่อหลักได้")
   ชื่อมาจากสองที่ ชื่ออื่นบน minnano-av พร้อมป้ายว่าใช้ที่ไหน กับชื่ออื่นในคลัง (ข้อมูลเรื่องและที่ตั้งเอง)
   ตั้งแล้ว ชื่อเดิมกลายเป็นชื่ออื่น ประวัติ รูป รูปที่เลือกใช้ คนที่ชอบ ย้ายตาม ข้อมูลเรื่องไม่แก้ · ตั้งชื่อเดิมกลับได้ด้วยวิธีเดียวกัน */
import { useState } from "react";
import { IbSwap } from "../../components/icons";
import { useToast } from "../../components/Toasts";
import { javApi, type ActressProfile } from "../../lib/api";
import { aliasesOf } from "../../lib/actressAlias";
import { mainPatch } from "../../lib/actressMain";
import { PROFILES_CHANGED } from "../../lib/actressProfiles";
import { useSettings } from "../../lib/settings";

export const ACTRESS_SELECT = "jav-actress-select";
type Item = { main: string; label: string; note: string };

/** ชื่อที่ใช้เป็นชื่อหลักได้ ชื่อโรมันก่อน ไม่มีใช้ชื่อญี่ปุ่น · ไม่ซ้ำกับชื่อหลักตอนนี้ */
export function mainCandidates(name: string, prof: ActressProfile | null, inLib: string[]): Item[] {
  const out: Item[] = [];
  const seen = new Set([name.trim().toLowerCase()]);
  const add = (main: string, label: string, note: string) => {
    const k = main.trim().toLowerCase();
    if (!k || seen.has(k)) return;
    seen.add(k);
    out.push({ main: main.trim(), label, note });
  };
  if (prof?.roman) add(prof.roman, `${prof.kanji} (${prof.roman})`, "ชื่อบนเว็บ");
  for (const a of prof?.aliasNotes ?? []) add(a.roman || a.name, a.roman ? `${a.name} (${a.roman})` : a.name, a.note);
  for (const n of inLib) add(n, n, "");
  return out;
}

export default function JavMainNames(p: { name: string; prof: ActressProfile | null }) {
  const toast = useToast();
  const { settings, update } = useSettings();
  const [busy, setBusy] = useState("");
  const inLib = aliasesOf(p.name).map((a) => a.name);
  const items = mainCandidates(p.name, p.prof, inLib);
  if (!items.length) return null;

  const setMain = async (it: Item) => {
    setBusy(it.main);
    try {
      const moved = await javApi.actressSetMain(p.name, it.main);
      const group = [...inLib, ...items.map((x) => x.main)];
      const patch = mainPatch({ aliases: settings?.javActressAliases, photos: settings?.javActressPhotos, favs: settings?.javFavActresses }, p.name, it.main, group, moved);
      if (!(await update(patch))) throw new Error("บันทึกค่าตั้งไม่สำเร็จ");
      window.dispatchEvent(new Event(PROFILES_CHANGED));
      window.dispatchEvent(new Event("jav-actress-photos-changed"));
      window.dispatchEvent(new CustomEvent(ACTRESS_SELECT, { detail: it.main }));
      toast({ kind: "ok", title: `ชื่อหลักเป็น ${it.main} แล้ว`, detail: `${p.name} เป็นชื่ออื่น ย้ายรูป ${moved.length} รูป` });
    } catch (e) {
      toast({ kind: "bad", title: "ตั้งชื่อหลักไม่สำเร็จ", detail: String(e) });
    } finally { setBusy(""); }
  };

  return (
    <div className="javact-mainnames" data-jav-main-names>
      <div className="javact-mainnames-h">ชื่ออื่น {items.length} ชื่อ <span>กดตั้งเป็นชื่อหลักได้</span></div>
      {items.map((it) => (
        <div key={it.main} className="javact-mainname" data-jav-main-name={it.main}>
          <span className="javact-mainname-n">{it.label}{it.note && <span className="javact-mainname-note">{it.note}</span>}</span>
          <button type="button" className={"btn btn-ghost btn-xs" + (busy ? " btn-wait" : "")} aria-disabled={!!busy || undefined}
            title={`ตั้ง ${it.main} เป็นชื่อหลัก ${p.name} เป็นชื่ออื่น ประวัติกับรูปย้ายตาม`} onClick={() => { if (!busy) void setMain(it); }} data-jav-set-main>
            <IbSwap size={12} />{busy === it.main ? "กำลังตั้ง" : "ตั้งเป็นชื่อหลัก"}
          </button>
        </div>
      ))}
    </div>
  );
}
