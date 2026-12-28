/* แถบกรองของหน้านักแสดง ตรึงใต้แถบบนแบบแถบกรองของคลังหนังผู้ใหญ่ (BUGS ข้อ 584.56 พี่กัน "ควรตรึงไว้ เหมือนหน้าชั้นหนังผู้ใหญ่ เเละขอการกรองอื่นๆเท่าที่มีด้วย")
   กรองได้เท่าที่ข้อมูลนักแสดงมี นักแสดงที่ชอบ ค่าย มีรูปหรือยัง เรียงตามชื่อหรือจำนวนเรื่อง · ปุ่มล้างตัวกรองแบบแถบคลังหนังผู้ใหญ่ · ปุ่มดึงรูปนักแสดงชิดขวา */
import Dropdown from "../../components/Dropdown";
import { IbEraser, IcLike, LIKE_PINK } from "../../components/icons";
import type { JavMeta } from "../../lib/api";
import { FetchAllPhotos } from "./JavActressPhotos";
import { FetchAllProfiles } from "./JavProfileBulk";
import {
  matchProfile,
  useActressProfiles,
  type AgeBand,
  type CupBand,
  type HeightBand,
} from "../../lib/actressProfiles";
import { ERA_OPTIONS, matchEra, matchZodiac, ZODIACS, zodiacLabel, type EraBand } from "../../lib/zodiac";
import { getActressPhoto } from "../../lib/javMeta";
import { isWebPhoto } from "../../lib/actressPhotos";
import { useSettings } from "../../lib/settings";

export type ActFilter = {
  favOnly: boolean;
  studio: string;
  photo: "all" | "has" | "none" | "web" | "own";
  sort: "name" | "count";
  age: AgeBand;
  height: HeightBand;
  cup: CupBand;
  bust: string;
  waist: string;
  hip: string;
  era: EraBand;
  zodiac: string;
};
export const NO_ACT_FILTER: ActFilter = {
  favOnly: false,
  studio: "",
  photo: "all",
  sort: "name",
  age: "",
  height: "",
  cup: "",
  bust: "",
  waist: "",
  hip: "",
  era: "",
  zodiac: "",
};

export default function JavActressBar(p: {
  filter: ActFilter;
  onChange: (f: ActFilter) => void;
  favCount: number;
  studios: [string, number][];
  names: string[];
  javMap: Record<string, JavMeta>;
}) {
  const f = p.filter;
  // จำนวนคนต่อท้ายทุกตัวเลือก นับจากนักแสดงทุกคนในคลังทีละตัวกรอง แบบตัวกรองค่าย (BUGS ข้อ 584.236 พี่กัน "ใส่จำนวนให้ครบ กับตัวกรองอื่นๆด้วย")
  const profiles = useActressProfiles();
  const { settings } = useSettings();
  const people = p.names.map((n) => ({
    prof: profiles[n.trim()],
    photo: getActressPhoto(settings?.javActressPhotos, n) ?? null,
  }));
  const total = people.length;
  const cnt = (ok: (x: (typeof people)[number]) => boolean) => String(people.filter(ok).length);
  const NONE = { age: "" as AgeBand, height: "" as HeightBand, cup: "" as CupBand };
  const prof = <V extends string>(
    key: "age" | "height" | "cup" | "bust" | "waist" | "hip",
    opts: { value: V; label: string }[],
  ) =>
    opts.map((o) =>
      o.value
        ? { ...o, note: cnt((x) => matchProfile(x.prof, { ...NONE, [key]: o.value })) }
        : { ...o, label: `${o.label} (${total})` },
    );
  // คัพทีละตัวตามที่มีในประวัติ ไม่เป็นช่วง (ข้อ 584.236.1 พี่กัน "อันนี้ไม่เอาเป็นช่วง")
  const cups = [
    ...new Set(
      people.map((x) => (x.prof?.cup || "").trim().toUpperCase()[0]).filter((c): c is string => !!c && /[A-Z]/.test(c)),
    ),
  ].sort();
  const photoOk: Record<ActFilter["photo"], (x: (typeof people)[number]) => boolean> = {
    all: () => true,
    has: (x) => !!x.photo,
    none: (x) => !x.photo,
    web: (x) => !!x.photo && isWebPhoto(x.photo),
    own: (x) => !!x.photo && !isWebPhoto(x.photo),
  };
  const hasAny =
    f.favOnly ||
    !!f.studio ||
    f.photo !== "all" ||
    !!f.age ||
    !!f.height ||
    !!f.cup ||
    !!f.bust ||
    !!f.waist ||
    !!f.hip ||
    !!f.era ||
    !!f.zodiac;
  return (
    <div className="javbar" data-jav-act-bar>
      {/* ปุ่มกรองแบบปุ่มนักแสดงที่ชอบในแถบกรองของคลังหนังผู้ใหญ่ (BUGS ข้อ 584.52) */}
      <button
        type="button"
        className={f.favOnly ? "btn btn-main btn-sm" : "btn btn-ghost btn-sm"}
        aria-pressed={f.favOnly}
        title={f.favOnly ? "กดอีกครั้งเพื่อแสดงนักแสดงทุกคน" : "แสดงเฉพาะนักแสดงที่กดหัวใจไว้"}
        onClick={() => p.onChange({ ...f, favOnly: !f.favOnly })}
        data-jav-act-favonly
      >
        <IcLike size={14} fill={f.favOnly || p.favCount > 0} stroke={f.favOnly ? "#fff" : LIKE_PINK} />
        นักแสดงที่ชอบ ({p.favCount})
      </button>
      <Dropdown
        label="กรองค่าย"
        search
        hint="ค้นชื่อค่าย"
        value={f.studio}
        onChange={(v) => p.onChange({ ...f, studio: v })}
        options={[
          { value: "", label: `ค่ายทั้งหมด (${p.studios.length})` },
          ...p.studios.map(([s, n]) => ({ value: s, label: s, note: String(n) })),
        ]}
      />
      <Dropdown
        label="กรองรูปนักแสดง"
        value={f.photo}
        onChange={(v) => p.onChange({ ...f, photo: v })}
        options={[
          { value: "all" as const, label: `รูปทั้งหมด (${total})` },
          ...(
            [
              ["has", "มีรูปแล้ว"],
              ["web", "รูปที่ดึงจากเว็บ"],
              ["own", "รูปที่ครอปหรือใส่เอง"],
              ["none", "ยังไม่มีรูป"],
            ] as const
          ).map(([v, l]) => ({ value: v, label: l, note: cnt(photoOk[v]) })),
        ]}
      />
      {/* อายุ ส่วนสูง คัพ จากประวัติ minnano-av ที่ดึงไว้ (BUGS ข้อ 584.106 พี่กัน "อันนี้สามารถกดกรองได้ด้วยนะ") */}
      <Dropdown
        label="กรองอายุ"
        value={f.age}
        onChange={(v) => p.onChange({ ...f, age: v })}
        options={prof("age", [
          { value: "" as const, label: "อายุทั้งหมด" },
          { value: "-24" as const, label: "ไม่เกิน 24 ปี" },
          { value: "25-29" as const, label: "25 ถึง 29 ปี" },
          { value: "30-34" as const, label: "30 ถึง 34 ปี" },
          { value: "35-" as const, label: "35 ปีขึ้นไป" },
          { value: "none" as const, label: "ยังไม่มีข้อมูลอายุ" },
        ])}
      />
      <Dropdown
        label="กรองส่วนสูง"
        value={f.height}
        onChange={(v) => p.onChange({ ...f, height: v })}
        options={prof("height", [
          { value: "" as const, label: "ส่วนสูงทั้งหมด" },
          { value: "-154" as const, label: "ไม่เกิน 154 ซม." },
          { value: "155-159" as const, label: "155 ถึง 159 ซม." },
          { value: "160-164" as const, label: "160 ถึง 164 ซม." },
          { value: "165-169" as const, label: "165 ถึง 169 ซม." },
          { value: "170-" as const, label: "170 ซม. ขึ้นไป" },
          { value: "none" as const, label: "ยังไม่มีข้อมูลส่วนสูง" },
        ])}
      />
      <Dropdown
        label="กรองคัพ"
        value={f.cup}
        onChange={(v) => p.onChange({ ...f, cup: v })}
        options={prof("cup", [
          { value: "", label: "คัพทั้งหมด" },
          ...cups.map((c) => ({ value: c, label: `คัพ ${c}` })),
          { value: "none", label: "ยังไม่มีข้อมูลคัพ" },
        ])}
      />
      {/* อก เอว สะโพก กรองแยกสามค่า (BUGS ข้อ 584.133.5 พี่กัน "สัดส่วนเก็บ 3 ค่าเเยกกัน สามารุกรองได้ทั้งสามค่านะ") */}
      <Dropdown
        label="กรองอก"
        value={f.bust}
        onChange={(v) => p.onChange({ ...f, bust: v })}
        options={prof("bust", [
          { value: "", label: "อกทั้งหมด" },
          { value: "-79", label: "อกไม่เกิน 79" },
          { value: "80-84", label: "อก 80 ถึง 84" },
          { value: "85-89", label: "อก 85 ถึง 89" },
          { value: "90-", label: "อก 90 ขึ้นไป" },
          { value: "none", label: "ยังไม่มีข้อมูลอก" },
        ])}
      />
      <Dropdown
        label="กรองเอว"
        value={f.waist}
        onChange={(v) => p.onChange({ ...f, waist: v })}
        options={prof("waist", [
          { value: "", label: "เอวทั้งหมด" },
          { value: "-54", label: "เอวไม่เกิน 54" },
          { value: "55-59", label: "เอว 55 ถึง 59" },
          { value: "60-", label: "เอว 60 ขึ้นไป" },
          { value: "none", label: "ยังไม่มีข้อมูลเอว" },
        ])}
      />
      <Dropdown
        label="กรองสะโพก"
        value={f.hip}
        onChange={(v) => p.onChange({ ...f, hip: v })}
        options={prof("hip", [
          { value: "", label: "สะโพกทั้งหมด" },
          { value: "-84", label: "สะโพกไม่เกิน 84" },
          { value: "85-89", label: "สะโพก 85 ถึง 89" },
          { value: "90-", label: "สะโพก 90 ขึ้นไป" },
          { value: "none", label: "ยังไม่มีข้อมูลสะโพก" },
        ])}
      />
      {/* ช่วงที่เล่นกับราศีจากประวัติ minnano-av ราศีมีไอคอน คนที่ไม่มีช่องราศีคิดจากวันเกิด (BUGS ข้อ 584.193) */}
      <Dropdown
        label="กรองช่วงที่เล่น"
        value={f.era}
        onChange={(v) => p.onChange({ ...f, era: v })}
        options={ERA_OPTIONS.map((o) =>
          o.value ? { ...o, note: cnt((x) => matchEra(x.prof, o.value)) } : { ...o, label: `${o.label} (${total})` },
        )}
      />
      <Dropdown
        label="กรองราศี"
        value={f.zodiac}
        onChange={(v) => p.onChange({ ...f, zodiac: v })}
        options={[
          { value: "", label: `ราศีทั้งหมด (${total})` },
          ...[
            ...ZODIACS.map((z) => ({ value: z.key, label: zodiacLabel(z) })),
            { value: "none", label: "ยังไม่มีข้อมูลราศี" },
          ].map((o) => ({ ...o, note: cnt((x) => matchZodiac(x.prof, o.value)) })),
        ]}
      />
      <Dropdown
        label="เรียงนักแสดง"
        value={f.sort}
        onChange={(v) => p.onChange({ ...f, sort: v })}
        options={[
          { value: "name" as const, label: "เรียงตามชื่อ" },
          { value: "count" as const, label: "เรียงตามจำนวนเรื่อง" },
        ]}
      />
      <button
        type="button"
        className={"btn btn-sm " + (hasAny ? "btn-ghost" : "btn-wait")}
        aria-disabled={!hasAny || undefined}
        title={hasAny ? "ล้างตัวกรองทุกช่อง กลับไปเห็นนักแสดงทุกคน" : "ยังไม่ได้กรองอะไร"}
        onClick={() => {
          if (hasAny) p.onChange({ ...NO_ACT_FILTER, sort: f.sort });
        }}
        data-jav-act-clear
      >
        <IbEraser size={14} />
        ล้างตัวกรอง
      </button>
      <span style={{ flex: 1 }} />
      {/* ดึงประวัติทุกคน ขึ้นหน้าต่างให้เลือกก่อนบันทึก (BUGS ข้อ 584.119) */}
      <FetchAllProfiles names={p.names} javMap={p.javMap} />
      <FetchAllPhotos names={p.names} javMap={p.javMap} />
    </div>
  );
}
