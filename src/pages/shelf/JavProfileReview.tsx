/* หน้าต่างตรวจประวัตินักแสดงที่อ่านจากหน้าต่างเว็บ ให้อ่านและเลือกช่องก่อนบันทึก
   (BUGS ข้อ 584.123 พี่กัน "พอกดอ่านเเล้ว ข้อมูลจะขึ้นเป็น popup ให้เราอ่านเเละเลือกก่อน")
   เปิดได้สองทาง ปุ่มอ่านประวัตินักแสดงในแถบบนของหน้าต่างเว็บ (เหตุการณ์ Tauri) กับปุ่มในแผงนักแสดง (เหตุการณ์หน้าเว็บพร้อมชื่อคน)
   ช่องที่ไม่ติ๊กคงค่าที่บันทึกไว้เดิม ไม่ลบทิ้ง · วางที่ App ทำงานได้ทุกหน้า */
import { useEffect, useMemo, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import Dialog from "../../components/Dialog";
import Dropdown from "../../components/Dropdown";
import { IbSave, IcClose } from "../../components/icons";
import { useToast } from "../../components/Toasts";
import { javApi, type ActressProfile } from "../../lib/api";
import { canonName } from "../../lib/actressAlias";
import { useJavMeta } from "../../lib/javMeta";
import { ageOf, fmtActive, fmtBirth, PROFILES_CHANGED } from "../../lib/actressProfiles";
import { judgeName } from "../../lib/kana";
import { EV_PROFILE_READ, PROFILE_REVIEW } from "../../lib/profileReview";
import { useDailySiteHealth } from "../../lib/siteHealth";

// ไม่เอาแท็ก (BUGS ข้อ 584.133.2) · สัดส่วนติ๊กทีเดียวครบสามค่า ข้อมูลอก เอว สะโพก เก็บแยกกันให้กรองได้ (ข้อ 584.135 พี่กัน "เอาติ๊กทีเดียวได้หมด เเต่ข้อมูลอ่ะ เเยกกัน")
type Key = "birth" | "height" | "size" | "cup" | "blood" | "hometown" | "agency" | "active" | "debut" | "aliases";
const KEYS: Key[] = ["birth", "height", "size", "cup", "blood", "hometown", "agency", "active", "debut", "aliases"];
const LABEL: Record<Key, string> = { birth: "วันเกิด", height: "ส่วนสูง", size: "สัดส่วน", cup: "คัพ", blood: "กรุ๊ปเลือด", hometown: "บ้านเกิด", agency: "สังกัด", active: "ช่วงที่เล่น", debut: "เดบิวต์", aliases: "ชื่ออื่น" };

function show(p: ActressProfile, k: Key): string {
  switch (k) {
    case "birth": { const a = ageOf(p.birth); return p.birth ? `${fmtBirth(p.birth)}${a != null ? ` (อายุ ${a} ปี)` : ""}` : ""; }
    case "height": return p.height ? `${p.height} ซม.` : "";
    case "size": return p.bust || p.waist || p.hip ? `อก ${p.bust || "-"} เอว ${p.waist || "-"} สะโพก ${p.hip || "-"}` : "";
    case "active": return p.active ? fmtActive(p.active) : "";
    case "aliases": return (p.aliases ?? []).join(", ");
    default: return String(p[k] ?? "");
  }
}

/** ช่องที่ติ๊กเอาจากที่อ่านใหม่ ช่องที่ไม่ติ๊กใช้ค่าเดิม */
function mergePicked(old: ActressProfile | undefined, got: ActressProfile, on: Set<Key>): ActressProfile {
  const base: ActressProfile = old ?? { ...got, birth: "", height: 0, bust: 0, waist: 0, hip: 0, cup: "", blood: "", hometown: "", agency: "", active: "", debut: "", tags: [], aliases: [] };
  const out: ActressProfile = { ...base, kanji: got.kanji, kana: got.kana, roman: got.roman, url: got.url, photo: got.photo, at: got.at };
  if (on.has("birth")) out.birth = got.birth;
  if (on.has("height")) out.height = got.height;
  if (on.has("size")) { out.bust = got.bust; out.waist = got.waist; out.hip = got.hip; }
  if (on.has("cup")) out.cup = got.cup;
  if (on.has("blood")) out.blood = got.blood;
  if (on.has("hometown")) out.hometown = got.hometown;
  if (on.has("agency")) out.agency = got.agency;
  if (on.has("active")) out.active = fmtActive(got.active);
  if (on.has("debut")) out.debut = got.debut;
  if (on.has("aliases")) out.aliases = got.aliases;
  return out;
}

export default function JavProfileReview() {
  // ทดสอบเว็บดึงข้อมูลวันละครั้งเบื้องหลัง วางคู่กันที่ App ทำงานได้ทุกหน้า (BUGS ข้อ 584.130)
  useDailySiteHealth();
  const toast = useToast();
  const jav = useJavMeta();
  const [got, setGot] = useState<ActressProfile | null>(null);
  const [who, setWho] = useState("");
  const [on, setOn] = useState<Set<Key>>(new Set(KEYS));
  const [old, setOld] = useState<ActressProfile | undefined>(undefined);
  const names = useMemo(() => [...new Set(Object.values(jav.map).flatMap((m) => (m.actresses ?? []).map((a) => canonName(a.romaji || a.name || a.kanji))).filter(Boolean))].sort(), [jav.map]);

  useEffect(() => {
    const open = async (preset?: string) => {
      try {
        const p = await javApi.actressProfileRead();
        const match = preset ? [preset] : await javApi.actressProfileMatch(p, names).catch(() => [] as string[]);
        setWho(preset ?? match[0] ?? "");
        setOn(new Set(KEYS.filter((k) => show(p, k))));
        setGot(p);
      } catch (e) {
        toast({ kind: "bad", title: "อ่านประวัติจากหน้าต่างเว็บไม่สำเร็จ", detail: String(e) });
      }
    };
    const un = listen(EV_PROFILE_READ, () => void open());
    const onWin = (e: Event) => void open((e as CustomEvent<{ name?: string }>).detail?.name);
    window.addEventListener(PROFILE_REVIEW, onWin);
    return () => { void un.then((f) => f()); window.removeEventListener(PROFILE_REVIEW, onWin); };
  }, [names, toast]);

  // ค่าที่บันทึกไว้เดิมของคนที่เลือก ขึ้นเทียบข้างค่าใหม่
  useEffect(() => {
    if (!got || !who) { setOld(undefined); return; }
    let live = true;
    void javApi.actressProfiles().then((all) => { if (live) setOld(all[who]); }).catch(() => {});
    return () => { live = false; };
  }, [who, got]);

  if (!got) return null;
  const rows = KEYS.filter((k) => show(got, k));
  const save = async () => {
    try {
      await javApi.actressProfileSave(who, mergePicked(old, got, on));
      window.dispatchEvent(new Event(PROFILES_CHANGED));
      toast({ kind: "ok", title: `บันทึกประวัติของ ${who} แล้ว`, detail: `${on.size} ช่อง` });
      setGot(null);
    } catch (e) {
      toast({ kind: "bad", title: "บันทึกประวัติไม่สำเร็จ", detail: String(e) });
    }
  };
  const why = !who ? "เลือกนักแสดงในคลังที่จะบันทึกลงก่อน" : on.size === 0 ? "ยังไม่ได้ติ๊กช่องไหน" : undefined;
  return (
    <Dialog open onClose={() => setGot(null)} title={`ประวัติจาก minnano-av ${got.kanji}${got.roman ? ` (${got.roman})` : ""}`} width={560}
      actions={<>
        <button type="button" className={"btn " + (why ? "btn-wait" : "btn-main")} aria-disabled={!!why || undefined} title={why ?? "บันทึกช่องที่ติ๊ก ช่องที่ไม่ติ๊กคงค่าเดิม"} onClick={() => { if (!why) void save(); }} data-profile-save><IbSave size={13} />บันทึก ({on.size} ช่อง)</button>
        <button type="button" className="btn btn-ghost" onClick={() => setGot(null)} data-profile-cancel><IcClose size={12} />ไม่บันทึก</button>
      </>}>
      <div className="jprof-who" data-profile-who>
        <span>บันทึกลงนักแสดง</span>
        <Dropdown label="นักแสดงที่จะบันทึกลง" search hint="ค้นชื่อนักแสดง" value={who} onChange={setWho}
          options={[{ value: "", label: "เลือกนักแสดง" }, ...names.map((n) => ({ value: n, label: n }))]} />
      </div>
      {/* ตัวอ่านจากเว็บ ใช้ตรวจชื่อโรมันในคลังว่าสะกดเฮปเบิร์นถูกและนามสกุลก่อนจริง (BUGS ข้อ 584.133.1) */}
      {got.kana && (() => {
        const j = judgeName(who, got.kana, got.roman);
        const txt = !who ? "เลือกนักแสดงก่อนจึงตรวจชื่อได้" : j.verdict === "ok" ? `ชื่อในคลัง ${who} ตรงตัวอ่าน นามสกุลก่อนถูกแล้ว` : j.verdict === "swapped" ? `ชื่อในคลัง ${who} สลับลำดับ ควรเป็น ${got.roman || "นามสกุลก่อน"}` : j.verdict === "unsplit" ? `ชื่อในคลัง ${who} ติดกันเป็นคำเดียว ควรแบ่งเป็น ${got.roman || "นามสกุล ชื่อ"}` : j.verdict === "spelling" ? `ชื่อในคลัง ${who} สะกดต่างจากตัวอ่าน ตัวอ่านเป็น ${j.fromKana}` : "";
        return (
          <div className={"jprof-kana " + j.verdict} data-profile-kana={j.verdict}>
            <span className="jprof-k">ตัวอ่าน</span>
            <span><b>{got.kana}</b> ({j.fromKana})</span>
            {txt && <span className="jprof-judge">{txt}</span>}
          </div>
        );
      })()}
      <div className="jprof-list" data-profile-list>
        {rows.map((k) => {
          const was = old ? show(old, k) : "";
          const now = show(got, k);
          return (
            <label key={k} className={"jprof-row" + (on.has(k) ? " on" : "")} data-profile-row={k}>
              <input type="checkbox" checked={on.has(k)} onChange={() => setOn((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; })} />
              <span className="jprof-k">{LABEL[k]}</span>
              <span className="jprof-v">{now}{was && was !== now && <span className="jprof-was" title="ค่าที่บันทึกไว้เดิม"> เดิม {was}</span>}</span>
            </label>
          );
        })}
      </div>
    </Dialog>
  );
}
