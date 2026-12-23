/* ค่าที่หน้าต่างปรับภาพจำระหว่างเปิดอยู่ (BUGS ข้อ 1074) · แก้ในสำเนา กดใช้จึงส่งเข้าคิว ยกเลิกแล้วคิวไม่เปลี่ยน
   ตั้งหลายเรื่องพร้อมกันได้ทุกอย่างยกเว้นขอบกับซับ เพราะสองอย่างนั้นเป็นของแต่ละเรื่อง */
import { useState } from "react";
import type { Edges, EncodeJob, EncodeLook, PictureFilters } from "../../../lib/api";
import {
  adjusted,
  draftOf,
  NO_LOOK,
  oddSides,
  pictureOf,
  tabOff,
  tabOn,
  tidy,
  type PicDraft,
  type PicTab,
} from "../../../lib/encode/filters";
import { chromaOf, layoutOf } from "../../../lib/encode/picture";
import { originOf } from "../../../lib/encode/presets";
import { sameSpec } from "../../../lib/encode/same";
import type { PictureHost } from "../dialogHosts";
import { useFindLook } from "./useFindLook";
import { usePreview } from "./usePreview";

/** ภาพที่เหลือหลังตัดต้องไม่เล็กกว่านี้ ตรงกับที่ venc_check ไม่ให้เริ่ม */
export const LEAST = 16;

export function usePicture(pg: PictureHost, first: PicTab) {
  const { target, mine } = pg,
    { spec } = target.chosen,
    many = target.items.length > 1;
  const [movie, setMovie] = useState(target.items[0]?.id ?? "");
  const it = target.items.find((x) => x.id === movie) ?? target.items[0] ?? null,
    src = it?.source ?? null;
  const [draft, setDraft] = useState(() => draftOf(spec.picture, many ? {} : it?.job));
  const [tab, setTab] = useState(first);
  const [subsOn, setSubsOn] = useState(true);

  const [from, to] = it?.job.cut ?? [0, src?.duration ?? 0];
  /** เวลาที่ดูอยู่ของแต่ละเรื่อง ยังไม่เลือกเริ่มที่หนึ่งในสี่ของเรื่อง พ้นโลโก้ค่ายกับจอดำ */
  const [times, setTimes] = useState<Record<string, number>>({});
  const at = Math.min(to, Math.max(from, times[movie] ?? from + (to - from) / 4)),
    setAt = (t: number) => setTimes((all) => ({ ...all, [movie]: Math.min(to, Math.max(from, t)) }));

  const edit = (patch: (d: PicDraft) => PicDraft) => setDraft((d) => tidy(patch(d)));
  const setFilter = (patch: Partial<PictureFilters>) => edit((d) => ({ ...d, filters: { ...d.filters, ...patch } }));

  // หลายเรื่องดูตัวอย่างด้วยขอบกับซับของเรื่องนั้นเอง
  const own = many ? { crop: it?.job.crop, burn: it?.job.burn } : draft,
    crop = own.crop ?? null,
    burn = own.burn ?? null,
    picture = pictureOf(draft),
    job: EncodeJob | null = it && src && { ...it.job, spec: { ...spec, picture }, crop, burn },
    seen: EncodeJob | null = job && { ...job, burn: subsOn ? burn : null };
  const chroma = src ? chromaOf(spec, src.video) : "",
    layout = src && layoutOf(picture, src.video, chroma, crop),
    // ขอบตัดบนภาพต้นฉบับก่อนแปลงสี เลขคี่จึงดูสีของต้นฉบับ ตรงกับ problems_filters.rs
    cropChroma = src?.video.chroma ?? "",
    odd = many ? [] : oddSides(crop, cropChroma),
    gone = !!layout && (layout.cut.w < LEAST || layout.cut.h < LEAST);

  const found = useFindLook(it);
  const look: EncodeLook = found.look ?? NO_LOOK;
  const preview = usePreview(seen, src?.video ?? null, at, `picture-${it?.id ?? ""}`);

  const setCrop = (patch: Partial<Edges>) =>
    edit((d) => ({ ...d, crop: { top: 0, bottom: 0, left: 0, right: 0, ...d.crop, ...patch } }));
  /** ค่าของชุดที่ใช้อยู่ ชุดแนวตั้งมีสัดส่วนของมันเอง คืนแล้วต้องได้ของชุด ไม่ใช่ปิดหมด */
  const reset = () =>
    setDraft(draftOf(originOf(target.chosen, mine)?.spec.picture ?? { short: 0, aspect: "", aspectFit: "" }));

  const apply = () => {
    if (!sameSpec(picture, spec.picture)) pg.setSpec((s) => ({ ...s, picture }));
    if (many || !it) return;
    const was = draftOf(spec.picture, it.job),
      changed = {
        ...(sameSpec(draft.crop, was.crop) ? {} : { crop: draft.crop }),
        ...(sameSpec(draft.burn, was.burn) ? {} : { burn: draft.burn }),
      };
    if (Object.keys(changed).length) pg.setOwn(it, changed);
  };

  return {
    pg,
    it,
    src,
    many,
    movies: target.items,
    movie,
    setMovie,
    draft,
    edit,
    setFilter,
    setCrop,
    tab,
    setTab,
    on: (t: PicTab) => tabOn(draft, t),
    turnOff: (t: PicTab) => edit((d) => tabOff(d, t)),
    adjusted: adjusted(draft),
    reset,
    apply,
    at,
    setAt,
    range: [from, to] as [number, number],
    fps: src?.video.fps ?? 24,
    job,
    crop,
    burn,
    chroma,
    cropChroma,
    layout,
    odd,
    gone,
    found,
    look,
    preview,
    subsOn,
    setSubsOn,
  } as const;
}
export type Pic = ReturnType<typeof usePicture>;
