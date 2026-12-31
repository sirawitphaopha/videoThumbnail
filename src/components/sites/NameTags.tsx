/* ป้ายหกสีใต้ชื่อนักแสดง บอกว่าเว็บเขียนต่างเพราะอะไร กับแถบกดกรองทีละป้าย (BUGS ข้อ 1035 1035.2 พี่กัน "สีต่างกันไปเลย จะได้เเยกย่อยได้") */
import { useMemo } from "react";
import { useActressProfiles } from "../../lib/actressProfiles";
import type { SiteBook } from "../../lib/api";
import { castTags, knownNames, tagLabel, type CastTags, type Seen } from "../../lib/castTags";
import { NAME_TAGS, type NameTag } from "../../lib/nameTag";
import { tip } from "../../lib/tips";
import InfoTip from "../InfoTip";

type Coded = { code: string; book: SiteBook | null };
/** ป้ายของทุกเรื่องที่ส่งมา หาด้วยรหัส · ประวัติ minnano-av บอกว่าใครเคยใช้ชื่ออะไร */
/** ป้ายชื่อของทุกเรื่องใน rows · คิดแพง คลังพันกว่าเรื่องราวครึ่งวินาที ส่ง null เมื่อหน้านั้นไม่ได้ใช้ (BUGS ข้อ 1489) */
export function useCastTags(rows: Coded[] | null): Map<string, CastTags> {
  const profiles = useActressProfiles();
  const known = useMemo(() => knownNames(profiles), [profiles]);
  return useMemo(() => {
    const seen: Seen = new Map();
    return new Map((rows ?? []).map((r) => [r.code, castTags(r.book, known, seen)]));
  }, [rows, known]);
}

export const hasTag = (tags: CastTags | undefined, want: NameTag) =>
  Object.values(tags ?? {}).some((list) => list.includes(want));

export function TagBadge({ tag }: { tag: NameTag }) {
  return (
    <span className={`ntag t-${tag}`} title={NAME_TAGS.find((x) => x.id === tag)!.hint} data-name-tag={tag}>
      {tagLabel(tag)}
    </span>
  );
}

/** แถบป้ายพร้อมจำนวนเรื่อง กดแล้วเหลือเฉพาะเรื่องที่มีป้ายนั้น กดซ้ำเลิกกรอง */
export function TagFilter(p: { all: Map<string, CastTags>; on: NameTag | null; pick: (t: NameTag | null) => void }) {
  const counts = useMemo(
    () => NAME_TAGS.map((t) => [...p.all.values()].filter((x) => hasTag(x, t.id)).length),
    [p.all],
  );
  return (
    <div className="jcmp-tags" role="group" aria-label="กรองตามป้ายชื่อ" data-name-tags>
      <span>ป้ายชื่อที่ไม่ตรง</span>
      {NAME_TAGS.map((t, i) => (
        <button
          key={t.id}
          type="button"
          className={`ntag t-${t.id}` + (p.on === t.id ? " on" : "")}
          aria-pressed={p.on === t.id}
          title={t.hint}
          onClick={() => p.pick(p.on === t.id ? null : t.id)}
          data-tag-keep={t.id}
        >
          {t.label} ({counts[i]!.toLocaleString()})
        </button>
      ))}
      <InfoTip title="ป้ายชื่อนักแสดง" tip={tip("NameTags.what")} />
    </div>
  );
}
