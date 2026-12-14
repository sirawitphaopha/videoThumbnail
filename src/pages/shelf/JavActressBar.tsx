/* แถบกรองของหน้านักแสดง ตรึงใต้แถบบนแบบแถบกรองของคลังหนังผู้ใหญ่ (BUGS ข้อ 584.56 พี่กัน "ควรตรึงไว้ เหมือนหน้าชั้นหนังผู้ใหญ่ เเละขอการกรองอื่นๆเท่าที่มีด้วย")
   กรองได้เท่าที่ข้อมูลนักแสดงมี นักแสดงที่ชอบ ค่าย มีรูปหรือยัง เรียงตามชื่อหรือจำนวนเรื่อง · ปุ่มล้างตัวกรองแบบแถบคลังหนังผู้ใหญ่ · ปุ่มดึงรูปนักแสดงชิดขวา */
import Dropdown from "../../components/Dropdown";
import { IbEraser, IcLike, LIKE_PINK } from "../../components/icons";
import type { JavMeta } from "../../lib/api";
import { FetchAllPhotos } from "./JavActressPhotos";
import { FetchAllProfiles } from "./JavProfileBulk";
import type { AgeBand, CupBand, HeightBand } from "../../lib/actressProfiles";
import { ERA_OPTIONS, ZODIACS, zodiacLabel, type EraBand } from "../../lib/zodiac";

export type ActFilter = { favOnly: boolean; studio: string; photo: "all" | "has" | "none" | "web" | "own"; sort: "name" | "count"; age: AgeBand; height: HeightBand; cup: CupBand; bust: string; waist: string; hip: string; era: EraBand; zodiac: string };
export const NO_ACT_FILTER: ActFilter = { favOnly: false, studio: "", photo: "all", sort: "name", age: "", height: "", cup: "", bust: "", waist: "", hip: "", era: "", zodiac: "" };

export default function JavActressBar(p: { filter: ActFilter; onChange: (f: ActFilter) => void; favCount: number; studios: [string, number][]; names: string[]; javMap: Record<string, JavMeta> }) {
  const f = p.filter;
  const hasAny = f.favOnly || !!f.studio || f.photo !== "all" || !!f.age || !!f.height || !!f.cup || !!f.bust || !!f.waist || !!f.hip || !!f.era || !!f.zodiac;
  return (
    <div className="javbar" data-jav-act-bar>
      {/* ปุ่มกรองแบบปุ่มนักแสดงที่ชอบในแถบกรองของคลังหนังผู้ใหญ่ (BUGS ข้อ 584.52) */}
      <button type="button" className={f.favOnly ? "btn btn-main btn-sm" : "btn btn-ghost btn-sm"} aria-pressed={f.favOnly} title={f.favOnly ? "กดอีกครั้งเพื่อแสดงนักแสดงทุกคน" : "แสดงเฉพาะนักแสดงที่กดหัวใจไว้"} onClick={() => p.onChange({ ...f, favOnly: !f.favOnly })} data-jav-act-favonly>
        <IcLike size={14} fill={f.favOnly || p.favCount > 0} stroke={f.favOnly ? "#fff" : LIKE_PINK} />นักแสดงที่ชอบ ({p.favCount})
      </button>
      <Dropdown label="กรองค่าย" search hint="ค้นชื่อค่าย" value={f.studio} onChange={(v) => p.onChange({ ...f, studio: v })}
        options={[{ value: "", label: `ค่ายทั้งหมด (${p.studios.length})` }, ...p.studios.map(([s, n]) => ({ value: s, label: s, note: String(n) }))]} />
      <Dropdown label="กรองรูปนักแสดง" value={f.photo} onChange={(v) => p.onChange({ ...f, photo: v })}
        options={[{ value: "all" as const, label: "รูปทั้งหมด" }, { value: "has" as const, label: "มีรูปแล้ว" }, { value: "web" as const, label: "รูปที่ดึงจากเว็บ" }, { value: "own" as const, label: "รูปที่ครอปหรือใส่เอง" }, { value: "none" as const, label: "ยังไม่มีรูป" }]} />
      {/* อายุ ส่วนสูง คัพ จากประวัติ minnano-av ที่ดึงไว้ (BUGS ข้อ 584.106 พี่กัน "อันนี้สามารถกดกรองได้ด้วยนะ") */}
      <Dropdown label="กรองอายุ" value={f.age} onChange={(v) => p.onChange({ ...f, age: v })}
        options={[{ value: "" as const, label: "อายุทั้งหมด" }, { value: "-24" as const, label: "ไม่เกิน 24 ปี" }, { value: "25-29" as const, label: "25 ถึง 29 ปี" }, { value: "30-34" as const, label: "30 ถึง 34 ปี" }, { value: "35-" as const, label: "35 ปีขึ้นไป" }, { value: "none" as const, label: "ยังไม่มีข้อมูลอายุ" }]} />
      <Dropdown label="กรองส่วนสูง" value={f.height} onChange={(v) => p.onChange({ ...f, height: v })}
        options={[{ value: "" as const, label: "ส่วนสูงทั้งหมด" }, { value: "-154" as const, label: "ไม่เกิน 154 ซม." }, { value: "155-159" as const, label: "155 ถึง 159 ซม." }, { value: "160-164" as const, label: "160 ถึง 164 ซม." }, { value: "165-" as const, label: "165 ซม. ขึ้นไป" }, { value: "none" as const, label: "ยังไม่มีข้อมูลส่วนสูง" }]} />
      <Dropdown label="กรองคัพ" value={f.cup} onChange={(v) => p.onChange({ ...f, cup: v })}
        options={[{ value: "" as const, label: "คัพทั้งหมด" }, { value: "AB" as const, label: "คัพ A ถึง B" }, { value: "CD" as const, label: "คัพ C ถึง D" }, { value: "EF" as const, label: "คัพ E ถึง F" }, { value: "G-" as const, label: "คัพ G ขึ้นไป" }, { value: "none" as const, label: "ยังไม่มีข้อมูลคัพ" }]} />
      {/* อก เอว สะโพก กรองแยกสามค่า (BUGS ข้อ 584.133.5 พี่กัน "สัดส่วนเก็บ 3 ค่าเเยกกัน สามารุกรองได้ทั้งสามค่านะ") */}
      <Dropdown label="กรองอก" value={f.bust} onChange={(v) => p.onChange({ ...f, bust: v })}
        options={[{ value: "", label: "อกทั้งหมด" }, { value: "-79", label: "อกไม่เกิน 79" }, { value: "80-84", label: "อก 80 ถึง 84" }, { value: "85-89", label: "อก 85 ถึง 89" }, { value: "90-", label: "อก 90 ขึ้นไป" }, { value: "none", label: "ยังไม่มีข้อมูลอก" }]} />
      <Dropdown label="กรองเอว" value={f.waist} onChange={(v) => p.onChange({ ...f, waist: v })}
        options={[{ value: "", label: "เอวทั้งหมด" }, { value: "-54", label: "เอวไม่เกิน 54" }, { value: "55-59", label: "เอว 55 ถึง 59" }, { value: "60-", label: "เอว 60 ขึ้นไป" }, { value: "none", label: "ยังไม่มีข้อมูลเอว" }]} />
      <Dropdown label="กรองสะโพก" value={f.hip} onChange={(v) => p.onChange({ ...f, hip: v })}
        options={[{ value: "", label: "สะโพกทั้งหมด" }, { value: "-84", label: "สะโพกไม่เกิน 84" }, { value: "85-89", label: "สะโพก 85 ถึง 89" }, { value: "90-", label: "สะโพก 90 ขึ้นไป" }, { value: "none", label: "ยังไม่มีข้อมูลสะโพก" }]} />
      {/* ช่วงที่เล่นกับราศีจากประวัติ minnano-av ราศีมีไอคอน คนที่ไม่มีช่องราศีคิดจากวันเกิด (BUGS ข้อ 584.193) */}
      <Dropdown label="กรองช่วงที่เล่น" value={f.era} onChange={(v) => p.onChange({ ...f, era: v })} options={ERA_OPTIONS} />
      <Dropdown label="กรองราศี" value={f.zodiac} onChange={(v) => p.onChange({ ...f, zodiac: v })}
        options={[{ value: "", label: "ราศีทั้งหมด" }, ...ZODIACS.map((z) => ({ value: z.key, label: zodiacLabel(z) })), { value: "none", label: "ยังไม่มีข้อมูลราศี" }]} />
      <Dropdown label="เรียงนักแสดง" value={f.sort} onChange={(v) => p.onChange({ ...f, sort: v })}
        options={[{ value: "name" as const, label: "เรียงตามชื่อ" }, { value: "count" as const, label: "เรียงตามจำนวนเรื่อง" }]} />
      <button type="button" className={"btn btn-sm " + (hasAny ? "btn-ghost" : "btn-wait")} aria-disabled={!hasAny || undefined} title={hasAny ? "ล้างตัวกรองทุกช่อง กลับไปเห็นนักแสดงทุกคน" : "ยังไม่ได้กรองอะไร"}
        onClick={() => { if (hasAny) p.onChange({ ...NO_ACT_FILTER, sort: f.sort }); }} data-jav-act-clear>
        <IbEraser size={14} />ล้างตัวกรอง
      </button>
      <span style={{ flex: 1 }} />
      {/* ดึงประวัติทุกคน ขึ้นหน้าต่างให้เลือกก่อนบันทึก (BUGS ข้อ 584.119) */}
      <FetchAllProfiles names={p.names} javMap={p.javMap} />
      <FetchAllPhotos names={p.names} javMap={p.javMap} />
    </div>
  );
}
