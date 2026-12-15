/* หน้าต่างตรวจประวัตินักแสดงที่อ่านจากหน้าต่างเว็บ ให้อ่านและเลือกช่องก่อนบันทึก
   (BUGS ข้อ 584.123 พี่กัน "พอกดอ่านเเล้ว ข้อมูลจะขึ้นเป็น popup ให้เราอ่านเเละเลือกก่อน")
   เปิดได้สองทาง ปุ่มอ่านประวัตินักแสดงในแถบบนของหน้าต่างเว็บ (เหตุการณ์ Tauri) กับปุ่มในแผงนักแสดง (เหตุการณ์หน้าเว็บพร้อมชื่อคน)
   ช่องที่ไม่ติ๊กคงค่าที่บันทึกไว้เดิม ไม่ลบทิ้ง · วางที่ App ทำงานได้ทุกหน้า */
import { useEffect, useMemo, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import Dialog from "../../components/Dialog";
import Dropdown from "../../components/Dropdown";
import { IbSave, IbSwap, IcClose } from "../../components/icons";
import { useToast } from "../../components/Toasts";
import { javApi, type ActressProfile } from "../../lib/api";
import { canonName } from "../../lib/actressAlias";
import { useJavMeta } from "../../lib/javMeta";
import { ageOf, fmtActive, fmtBirth, PROFILES_CHANGED } from "../../lib/actressProfiles";
import { englishReading, judgeName } from "../../lib/kana";
import { EV_PROFILE_READ, PROFILE_REVIEW, type ViewPick } from "../../lib/profileReview";
import { useDailySiteHealth } from "../../lib/siteHealth";
import { fixOrderStep, type PhotoFav } from "../../lib/actressOrder";
import { getActressPhoto, reloadJavMeta, withActressPhoto } from "../../lib/javMeta";
import JavProfilePhotoRow from "./JavProfilePhotoRow";
import { bloodLabel, periodLabel, periodsOf, zodiacLabel, zodiacOf } from "../../lib/zodiac";
import { useSettings } from "../../lib/settings";

// ไม่เอาแท็ก (BUGS ข้อ 584.133.2) · สัดส่วนติ๊กทีเดียวครบสามค่า ข้อมูลอก เอว สะโพก เก็บแยกกันให้กรองได้ (ข้อ 584.135 พี่กัน "เอาติ๊กทีเดียวได้หมด เเต่ข้อมูลอ่ะ เเยกกัน")
// ชื่อเล่น ราศี ช่วงที่เล่นทุกช่วง วันเดบิวต์ ชื่ออื่นพร้อมป้าย เพิ่มตามข้อ 584.185 · ไม่เอางานอดิเรกกับลิงก์
export type Key = "nick" | "birth" | "zodiac" | "height" | "size" | "cup" | "blood" | "hometown" | "agency" | "active" | "debut" | "aliases";
export const KEYS: Key[] = ["nick", "birth", "zodiac", "height", "size", "cup", "blood", "hometown", "agency", "active", "debut", "aliases"];
export const LABEL: Record<Key, string> = { nick: "ชื่อเล่น", birth: "วันเกิด", zodiac: "ราศี", height: "ส่วนสูง", size: "สัดส่วน", cup: "คัพ", blood: "กรุ๊ปเลือด", hometown: "บ้านเกิด", agency: "สังกัด", active: "ช่วงที่เล่น", debut: "เดบิวต์", aliases: "ชื่ออื่น" };

export function show(p: ActressProfile, k: Key): string {
  switch (k) {
    case "birth": { const a = ageOf(p.birth); return p.birth ? `${fmtBirth(p.birth)}${a != null ? ` (อายุ ${a} ปี)` : ""}` : ""; }
    case "height": return p.height ? `${p.height} ซม.` : "";
    case "size": return p.bust || p.waist || p.hip ? `อก ${p.bust || "-"} เอว ${p.waist || "-"} สะโพก ${p.hip || "-"}` : "";
    case "blood": return bloodLabel(p.blood);
    case "nick": return (p.nicknames ?? []).join(", ");
    case "zodiac": { const z = zodiacOf(p); return p.zodiac && z ? zodiacLabel(z) : ""; }
    case "active": return periodLabel(periodsOf(p));
    case "debut": return [p.debutDate ? fmtBirth(p.debutDate) : "", p.debut.replace(/（[^（]*）\s*$/, "")].filter(Boolean).join("  ");
    case "aliases": return p.aliasNotes?.length ? p.aliasNotes.map((a) => `${a.name}${a.roman ? ` (${a.roman})` : ""}${a.note ? ` [${a.note}]` : ""}`).join(", ") : (p.aliases ?? []).join(", ");
    default: return String(p[k] ?? "");
  }
}

/** ชื่อโรมันของชื่ออื่นทุกชื่อ ใช้ตรวจว่าชื่อในคลังเป็นชื่อเก่าของคนนี้ไหม (BUGS ข้อ 584.185) */
export function aliasRomans(p: ActressProfile): string[] {
  const fromNotes = (p.aliasNotes ?? []).map((a) => a.roman);
  const fromLines = (p.aliases ?? []).map((a) => /\(([^()]+)\)\s*$/.exec(a)?.[1] ?? "");
  return [...fromNotes, ...fromLines].filter(Boolean);
}

/** ช่องที่ติ๊กเอาจากที่อ่านใหม่ ช่องที่ไม่ติ๊กใช้ค่าเดิม · หน้าต่างดึงรวมใช้ด้วย (BUGS ข้อ 584.234.2) */
export function mergePicked(old: ActressProfile | undefined, got: ActressProfile, on: Set<Key>): ActressProfile {
  const base: ActressProfile = old ?? { ...got, birth: "", height: 0, bust: 0, waist: 0, hip: 0, cup: "", blood: "", hometown: "", agency: "", active: "", debut: "", tags: [], aliases: [] };
  const out: ActressProfile = { ...base, kanji: got.kanji, kana: got.kana, roman: got.roman, url: got.url, photo: got.photo, at: got.at };
  if (on.has("nick")) out.nicknames = got.nicknames;
  if (on.has("birth")) out.birth = got.birth;
  if (on.has("zodiac")) out.zodiac = got.zodiac;
  if (on.has("height")) out.height = got.height;
  if (on.has("size")) { out.bust = got.bust; out.waist = got.waist; out.hip = got.hip; }
  if (on.has("cup")) out.cup = got.cup;
  if (on.has("blood")) out.blood = got.blood;
  if (on.has("hometown")) out.hometown = got.hometown;
  if (on.has("agency")) out.agency = got.agency;
  if (on.has("active")) { out.active = fmtActive(got.active); out.periods = got.periods; }
  if (on.has("debut")) { out.debut = got.debut; out.debutDate = got.debutDate; }
  if (on.has("aliases")) { out.aliases = got.aliases; out.aliasNotes = got.aliasNotes; }
  return out;
}

export default function JavProfileReview() {
  // ทดสอบเว็บดึงข้อมูลวันละครั้งเบื้องหลัง วางคู่กันที่ App ทำงานได้ทุกหน้า (BUGS ข้อ 584.130)
  useDailySiteHealth();
  const toast = useToast();
  const jav = useJavMeta();
  const { settings, update } = useSettings();
  const [got, setGot] = useState<ActressProfile | null>(null);
  const [who, setWho] = useState("");
  const [on, setOn] = useState<Set<Key>>(new Set(KEYS));
  const [old, setOld] = useState<ActressProfile | undefined>(undefined);
  // ตัวตรวจไม่มั่นใจ ผู้ใช้กดสลับนามสกุลเอง (BUGS ข้อ 584.190)
  const [flipOn, setFlipOn] = useState(false);
  useEffect(() => { setFlipOn(false); }, [who, got]);
  // เก็บรูปโปรไฟล์ไหม ตั้งต้นติ๊กเมื่ออ่านได้รูป (BUGS ข้อ 584.213)
  const [photoOn, setPhotoOn] = useState(true);
  useEffect(() => { setPhotoOn(!!got?.photo && presetPhoto.current !== false); }, [got]);
  // เปิดไว้ดูอย่างเดียว เหลือปุ่มปิด (BUGS ข้อ 584.234.1)
  const [view, setView] = useState(false);
  // แบบดูอย่างเดียว ช่องที่ติ๊กส่งกลับไปหน้าต่างดึงรวม ใช้ตอนกดบันทึกที่นั่น (BUGS ข้อ 584.234.2 พี่กัน "มันต้องติ๊กได้")
  const onPick = useRef<((p: Required<ViewPick>) => void) | undefined>(undefined);
  const presetPhoto = useRef<boolean | undefined>(undefined);
  const names = useMemo(() => [...new Set(Object.values(jav.map).flatMap((m) => (m.actresses ?? []).map((a) => canonName(a.romaji || a.name || a.kanji))).filter(Boolean))].sort(), [jav.map]);

  useEffect(() => {
    const open = async (preset?: string, given?: ActressProfile, viewOnly = false, pick?: ViewPick, picked?: (p: Required<ViewPick>) => void) => {
      setView(viewOnly);
      onPick.current = viewOnly ? picked : undefined;
      presetPhoto.current = viewOnly ? pick?.photo : undefined;
      try {
        const p = given ?? await javApi.actressProfileRead();
        const match = preset ? [preset] : await javApi.actressProfileMatch(p, names).catch(() => [] as string[]);
        setWho(preset ?? match[0] ?? "");
        const have = KEYS.filter((k) => show(p, k));
        setOn(new Set(viewOnly && pick?.keys ? have.filter((k) => pick.keys?.includes(k)) : have));
        setGot(p);
      } catch (e) {
        toast({ kind: "bad", title: "อ่านประวัติจากหน้าต่างเว็บไม่สำเร็จ", detail: String(e) });
      }
    };
    const un = listen(EV_PROFILE_READ, () => void open());
    const onWin = (e: Event) => { const d = (e as CustomEvent<{ name?: string; profile?: ActressProfile; view?: boolean; pick?: ViewPick; onPick?: (p: Required<ViewPick>) => void }>).detail; void open(d?.name, d?.profile, !!d?.view, d?.pick, d?.onPick); };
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

  // ติ๊กเปลี่ยนเมื่อไหร่ส่งกลับทันที ปิดหน้าต่างแล้วค่าอยู่ในแถวของหน้าต่างดึงรวม
  useEffect(() => { if (got && view) onPick.current?.({ keys: [...on], photo: photoOn }); }, [on, photoOn, got, view]);

  if (!got) return null;
  const rows = KEYS.filter((k) => show(got, k));
  const save = async () => {
    try {
      // ชื่อในคลังแค่ลำดับสลับ เรียงนามสกุลก่อนทั้งคลังตามเว็บ ไม่ใช่ชื่ออื่น (BUGS ข้อ 584.189)
      const w = who.trim().split(/\s+/);
      const flipped = w.length === 2 ? `${w[1]} ${w[0]}` : who;
      const auto = judgeName(who, got.kana, got.roman, aliasRomans(got)).verdict === "swapped";
      const key = auto ? (got.roman.trim() || flipped) : flipOn ? flipped : who;
      const swapped = key !== who;
      // ค่าตั้งรูปกับคนที่ชอบสะสมแล้วบันทึกครั้งเดียว เรียงชื่อกับตั้งรูปหลักไม่ทับกัน (ข้อ 584.212 584.213)
      let cur: PhotoFav = { photos: settings?.javActressPhotos ?? {}, favs: settings?.javFavActresses ?? [] };
      let films = 0;
      if (swapped) { const x = await fixOrderStep(who, key, got.kanji, cur); films = x.films; cur = { photos: x.photos, favs: x.favs }; }
      if (on.size) await javApi.actressProfileSave(key, mergePicked(old, got, on));
      let photoMsg = "";
      if (photoOn && got.photo) {
        const all = (await javApi.actressPhotoFetch(key, [got.photo])).all;
        const newest = all[all.length - 1];
        if (newest && !getActressPhoto(cur.photos, key)) { cur = { ...cur, photos: withActressPhoto(cur.photos, key, newest) }; photoMsg = "เก็บรูปแล้ว ตั้งเป็นรูปหลัก"; }
        else photoMsg = "เก็บรูปแล้ว";
      }
      await update({ javActressPhotos: cur.photos, javFavActresses: cur.favs });
      if (films) await reloadJavMeta();
      window.dispatchEvent(new Event(PROFILES_CHANGED));
      window.dispatchEvent(new Event("jav-actress-photos-changed"));
      toast({ kind: "ok", title: `บันทึกประวัติของ ${key} แล้ว`, detail: [`${on.size} ช่อง`, photoMsg, swapped ? `เรียงชื่อนามสกุลก่อน แก้ ${films} เรื่อง` : ""].filter(Boolean).join("  ") });
      setGot(null);
    } catch (e) {
      toast({ kind: "bad", title: "บันทึกประวัติไม่สำเร็จ", detail: String(e) });
    }
  };
  const picks = on.size + (photoOn && got.photo ? 1 : 0);
  const why = !who ? "เลือกนักแสดงในคลังที่จะบันทึกลงก่อน" : picks === 0 ? "ยังไม่ได้ติ๊กช่องไหน" : undefined;
  return (
    <Dialog open onClose={() => setGot(null)} title={`ประวัติจาก minnano-av ${got.kanji}${got.roman ? ` (${got.roman})` : ""}`} width={560}
      actions={view ? <button type="button" className="btn btn-ghost" onClick={() => setGot(null)} data-profile-close><IcClose size={12} />ปิด</button> : <>
        <button type="button" className={"btn " + (why ? "btn-wait" : "btn-main")} aria-disabled={!!why || undefined} title={why ?? "บันทึกช่องที่ติ๊ก ช่องที่ไม่ติ๊กคงค่าเดิม"} onClick={() => { if (!why) void save(); }} data-profile-save><IbSave size={13} />บันทึก ({picks} ช่อง)</button>
        <button type="button" className="btn btn-ghost" onClick={() => setGot(null)} data-profile-cancel><IcClose size={12} />ไม่บันทึก</button>
      </>}>
      <div className="jprof-who" data-profile-who>
        <span>บันทึกลงนักแสดง</span>
        <Dropdown label="นักแสดงที่จะบันทึกลง" search hint="ค้นชื่อนักแสดง" value={who} onChange={setWho}
          options={[{ value: "", label: "เลือกนักแสดง" }, ...names.map((n) => ({ value: n, label: n }))]} />
      </div>
      {/* ตัวอ่านจากเว็บ ใช้ตรวจชื่อโรมันในคลังว่าสะกดเฮปเบิร์นถูกและนามสกุลก่อนจริง (BUGS ข้อ 584.133.1) */}
      {got.kana && (() => {
        const j = judgeName(who, got.kana, got.roman, aliasRomans(got));
        const txt = !who ? "เลือกนักแสดงก่อนจึงตรวจชื่อได้" : j.verdict === "ok" ? `ชื่อในคลัง ${who} ตรงตัวอ่าน นามสกุลก่อนถูกแล้ว` : j.verdict === "swapped" ? `ชื่อในคลัง ${who} สลับลำดับ บันทึกแล้วเรียงเป็น ${got.roman || "นามสกุลก่อน"} ทั้งคลัง` : j.verdict === "unsplit" ? `ชื่อในคลัง ${who} ติดกันเป็นคำเดียว ควรแบ่งเป็น ${got.roman || "นามสกุล ชื่อ"}` : j.verdict === "alias" ? `ชื่อในคลัง ${who} เป็นชื่ออื่นของ ${got.roman || got.kanji} บนเว็บ คนเดียวกัน` : j.verdict === "spelling" ? `ชื่อในคลัง ${who} สะกดต่างจากตัวอ่าน ตัวอ่านเป็น ${j.fromKana}` : "";
        return (
          <div className={"jprof-kana " + j.verdict} data-profile-kana={j.verdict}>
            <span className="jprof-k">ตัวอ่าน</span>
            <span><b>{got.kana}</b> ({englishReading(got.kana, who, got.roman)})</span>
            {txt && <span className="jprof-judge">{txt}</span>}
            {(j.verdict === "spelling" || j.verdict === "unknown") && who.trim().split(/\s+/).length === 2 && (
              <button type="button" className="btn btn-ghost btn-xs" title={flipOn ? "ยกเลิก คงลำดับชื่อเดิม" : "เรียงชื่อนี้กลับลำดับทุกเรื่องในคลังตอนบันทึก"} onClick={() => setFlipOn((x) => !x)} data-profile-flip>
                <IbSwap size={12} />{flipOn ? `ไม่สลับ (จะเรียงเป็น ${who.trim().split(/\s+/).reverse().join(" ")})` : "สลับนามสกุล"}
              </button>
            )}
          </div>
        );
      })()}
      <div className="jprof-list" data-profile-list>
        {got.photo && <JavProfilePhotoRow url={got.photo} on={photoOn} onToggle={() => setPhotoOn((x) => !x)} />}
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
