/* ชื่ออื่นทุกชื่อของนักแสดงในแผงประวัติ แต่ละชื่อตั้งเป็นชื่อหลักได้ (BUGS ข้อ 584.188 พี่กัน "เนื่องจากมันหลายชื่อ สร้างระบบงี้เลย เลือกชื่อนั้นๆเป็นชื่อหลักได้")
   ชื่อมาจากสองที่ ชื่ออื่นบน minnano-av พร้อมป้ายว่าใช้ที่ไหน กับชื่ออื่นในคลัง (ข้อมูลเรื่องและที่ตั้งเอง)
   ตั้งแล้ว ชื่อเดิมกลายเป็นชื่ออื่น ประวัติ รูป รูปที่เลือกใช้ คนที่ชอบ ย้ายตาม ข้อมูลเรื่องไม่แก้ · ตั้งชื่อเดิมกลับได้ด้วยวิธีเดียวกัน */
import { useState } from "react";
import { IbSwap, IbTick } from "../../components/icons";
import { useSay } from "../../components/Say";
import { javApi, type ActressProfile, type JavMeta } from "../../lib/api";
import { actressIs, aliasesOf } from "../../lib/actressAlias";
import { aliasCandidates, type AliasItem, type AliasSrc } from "../../lib/aliasCompare";
import { mainPatch } from "../../lib/actressMain";
import { PROFILES_CHANGED } from "../../lib/actressProfiles";
import { useSettings } from "../../lib/settings";

export const ACTRESS_SELECT = "jav-actress-select";
type Item = AliasItem;
const SRC: Record<AliasSrc, string> = { minnano: "minnano-av", javlibrary: "JavLibrary", manual: "ตั้งเอง" };

/** ชื่อที่ใช้เป็นชื่อหลักได้ พร้อมที่มา (เทียบ minnano-av กับ JavLibrary src/lib/aliasCompare.ts BUGS ข้อ 584.229) */
export function mainCandidates(
  name: string,
  prof: ActressProfile | null,
  javMap: Record<string, JavMeta>,
): AliasItem[] {
  const jl: string[] = [];
  for (const m of Object.values(javMap))
    for (const a of m.actresses ?? [])
      if (actressIs(a, name))
        for (const al of a.aliases ?? []) if (al.trim() && !jl.includes(al.trim())) jl.push(al.trim());
  const manual = aliasesOf(name)
    .filter((a) => a.manual)
    .map((a) => a.name);
  return aliasCandidates({ name, prof, javlibrary: jl, manual });
}

export default function JavMainNames(p: {
  name: string;
  prof: ActressProfile | null;
  javMap: Record<string, JavMeta>;
}) {
  const { say, said } = useSay();
  const { settings, update } = useSettings();
  const [busy, setBusy] = useState("");
  const inLib = aliasesOf(p.name).map((a) => a.name);
  const items = mainCandidates(p.name, p.prof, p.javMap);
  if (!items.length) return null;

  const setMain = async (it: Item) => {
    setBusy(it.main);
    try {
      const moved = await javApi.actressSetMain(p.name, it.main);
      const group = [...inLib, ...items.map((x) => x.main)];
      const patch = mainPatch(
        { aliases: settings?.javActressAliases, photos: settings?.javActressPhotos, favs: settings?.javFavActresses },
        p.name,
        it.main,
        group,
        moved,
      );
      if (!(await update(patch))) throw new Error("บันทึกค่าตั้งไม่สำเร็จ");
      window.dispatchEvent(new Event(PROFILES_CHANGED));
      window.dispatchEvent(new Event("jav-actress-photos-changed"));
      window.dispatchEvent(new CustomEvent(ACTRESS_SELECT, { detail: it.main }));
      say({ kind: "ok", title: `ชื่อหลักเป็น ${it.main} แล้ว`, detail: `${p.name} เป็นชื่ออื่น ย้ายรูป ${moved.length} รูป` });
    } catch (e) {
      say({ kind: "bad", title: "ตั้งชื่อหลักไม่สำเร็จ", detail: String(e) });
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="javact-mainnames" data-jav-main-names>
      {/* ชื่อจาก minnano-av อย่างเดียวไม่มีป้าย บอกครั้งเดียวที่หัว ป้ายขึ้นเฉพาะที่ต่าง (BUGS ข้อ 584.229) */}
      <div className="javact-mainnames-h">
        ชื่ออื่น {items.length} ชื่อ <span>ไม่มีป้ายคือชื่อจาก minnano-av กดตั้งเป็นชื่อหลักได้</span>
      </div>
      {said}
      {items.map((it) => (
        <div key={it.main} className="javact-mainname" data-jav-main-name={it.main}>
          <span className="javact-mainname-n">
            {it.label}
            {it.note && <span className="javact-mainname-note">{it.note}</span>}
            {/* ที่มาของชื่อ สองเว็บตรงกันขึ้นป้ายเขียวยืนยันสองเว็บ (BUGS ข้อ 584.229) */}
            {it.src.includes("minnano") && it.src.includes("javlibrary") ? (
              <span className="javact-alias-src both" title="ชื่อนี้มีทั้งใน minnano-av และ JavLibrary" data-alias-src="both">
                <IbTick size={10} />
                ยืนยันสองเว็บ
              </span>
            ) : (
              it.src
                .filter((s) => s !== "minnano")
                .map((s) => (
                  <span key={s} className={"javact-alias-src " + s} title={`ชื่อนี้มาจาก ${SRC[s]}`} data-alias-src={s}>
                    {SRC[s]}
                  </span>
                ))
            )}
          </span>
          <button
            type="button"
            className={"btn btn-ghost btn-xs" + (busy ? " btn-wait" : "")}
            aria-disabled={!!busy || undefined}
            title={`ตั้ง ${it.main} เป็นชื่อหลัก ${p.name} เป็นชื่ออื่น ประวัติกับรูปย้ายตาม`}
            onClick={() => {
              if (!busy) void setMain(it);
            }}
            data-jav-set-main
          >
            <IbSwap size={12} />
            {busy === it.main ? "กำลังตั้ง" : "ตั้งเป็นชื่อหลัก"}
          </button>
        </div>
      ))}
    </div>
  );
}
