/* ติดท่า การกระทำ และเสร็จให้ช่วงของหนังเรื่องหนึ่ง จากหน้าไหนก็ได้ (BUGS ข้อ 1473) · เก็บใน scene-tags ผ่าน lib/filmTags.ts
   run หน้าที่เรียกเป็นคนบอกผลกับทำปุ่มเลิกทำ ตามแบบของหน้านั้น */
import type { PinHow, PinWho } from "../../lib/api";
import type { TagDo } from "../../components/tagmenu/TagMenu";
import { useFilmTags } from "../../lib/filmTags";
import { usePoseBook } from "../../lib/poses/poseBook";
import { autoCast } from "../../lib/tagging/cast";
import {
  actPlan,
  labelsOn,
  NO_LABELS,
  partPlan,
  pinPlan,
  posePlan,
  type Plan,
  type Where,
} from "../../lib/tagging/labels";
import { useFilmCast } from "./useFilmCast";

const newId = () => crypto.randomUUID();

export function useRangeTags(path: string, movie: string | null) {
  const film = useFilmTags(path, movie),
    { tags, broken, failed } = film,
    { label } = usePoseBook(),
    stars = useFilmCast(movie),
    cant = broken ?? (tags ? null : failed),
    why = cant ? `อ่านแท็กของเรื่องนี้ไม่ได้ ${String(cant)}` : tags ? null : "กำลังเปิดแท็กของเรื่องนี้ รอสักครู่",
    labelsOf = (w: Where) => (tags ? labelsOn(tags, w) : NO_LABELS);
  /** คำสั่งทั้งชุดของเมนูสำหรับช่วงนี้ */
  const menuFor = (w: Where, run: (p: Plan) => void): TagDo => {
    const has = labelsOf(w),
      maker = { has, w, cast: autoCast(stars.map((s) => s.name)), newId, say: label },
      part = (kind: "form" | "kind") => (word: string) => {
        const p = partPlan(maker, kind, word);
        if (p) run(p);
      };
    return {
      pose: (name) => run(posePlan(maker, name)),
      form: part("form"),
      kind: part("kind"),
      act: (name) => run(actPlan(maker, name)),
      pin: (who: PinWho, how: PinHow | null) =>
        run(pinPlan(has.pins, { who, how, at: w.from, frame: w.frames[0], end: w.to }, newId())),
    };
  };
  return { ...film, why, label, labelsOf, menuFor };
}
export type RangeTags = ReturnType<typeof useRangeTags>;
