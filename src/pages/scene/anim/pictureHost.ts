/* ต่อหน้าต่างปรับภาพของหน้า encode เข้ากับภาพเคลื่อนไหว (BUGS ข้อ 1113 1074) · ใช้หน้าต่างเดิมทั้งบาน ไม่เขียนใหม่
   หน้าต่างนั้นคุยกับคิว encode ที่นี่จึงทำเรื่องเดียวในคิวให้มันแก้ แล้วแปลงค่าที่ได้กลับ
   ขนาดกับเฟรมเรตของภาพเคลื่อนไหวเป็นช่องของตัวเอง หน้าต่างนั้นเห็นเป็นด้านสั้นกับเฟรมเรตคงที่ บรรทัดไฟล์ใหม่จึงบอกตรงกับที่จะได้ */
import type { EncodeItem, EncodeSource, PictureSpec, VideoEncodeSpec } from "../../../lib/api";
import type { AnimSpec } from "../../../lib/api/anim";
import { ENCODE_PRESETS } from "../../../lib/encode/data";
import { FILTERS_OFF, filtersOf } from "../../../lib/encode/filtersOff";
import { layoutOf } from "../../../lib/encode/picture";
import { chromaOf, heightOf, rateOf, type Film } from "../../../lib/scene/animSpec";
import type { PictureHost } from "../../encode/dialogHosts";

type Has = { spec: AnimSpec; film: Film; source: EncodeSource; title: string; acts: PictureHost["acts"] };
const ID = "anim";

/** ภาพที่หน้าต่างนั้นเห็น */
function seen({ spec, film }: Has, picture: PictureSpec): PictureSpec {
  return {
    ...picture,
    short: Math.min(spec.width, heightOf(spec, film)),
    filters: { ...filtersOf(picture), fps: { mode: "cfr", value: String(+rateOf(spec, film.fps).toFixed(3)) } },
  };
}
/** ภาพที่ AnimSpec เก็บ ขนาดกับเฟรมเรตอยู่ช่องของตัวเองแล้ว */
const kept = (p: PictureSpec): PictureSpec => ({
  ...p,
  short: 0,
  filters: { ...filtersOf(p), fps: FILTERS_OFF.fps },
});

/** ไฟล์ปลายทางสมมติ ชุดไหนก็ได้ ใช้แค่ให้ตัวกรองทำงาน · หนัง HDR แปลงเป็นภาพธรรมดาแบบเดียวกับไฟล์ที่ได้ */
function encodeSpec(kind: AnimSpec["kind"], picture: PictureSpec): VideoEncodeSpec {
  const base = ENCODE_PRESETS[0]!.spec;
  return { ...base, picture, video: { ...base.video, chroma: chromaOf(kind), hdr: "sdr" } };
}

export function pictureHost(has: Has, change: (patch: Partial<AnimSpec>) => void, close: () => void): PictureHost {
  const { spec, film, source, title } = has,
    picture = seen(has, spec.picture),
    whole = encodeSpec(spec.kind, picture),
    clean = encodeSpec(spec.kind, seen(has, { short: 0, aspect: "", aspectFit: "" }));
  const item: EncodeItem = {
    id: ID,
    job: {
      src: source.path,
      outDir: "",
      name: "",
      spec: whole,
      tracks: [],
      cut: [spec.from, spec.to],
      crop: spec.crop,
      burn: spec.burn,
    },
    preset: ID,
    presetName: "",
    title,
    movie: null,
    adult: false,
    state: "wait",
    source,
    bad: null,
    problem: null,
    result: null,
    estimate: null,
    trashed: false,
    added: 0,
    finished: null,
  };
  /** ด้านสั้นที่เลือกใหม่ ต้องคิดความกว้างซ้ำถ้ากดใช้ครั้งเดียวกันเปลี่ยนขอบด้วย */
  let resized: PictureSpec | null = null;
  const widthOf = (p: PictureSpec, crop: AnimSpec["crop"]) => layoutOf(p, film.shape, chromaOf(spec.kind), crop).out.w;
  return {
    target: {
      kind: "one",
      items: [item],
      chosen: { spec: whole, preset: ID, presetName: "" },
      mixed: false,
      own: [],
      locked: null,
    },
    // ปุ่มคืนค่าหาชุดเดิมจากรายการนี้ คืนแล้วขนาดกับเฟรมเรตยังเป็นของภาพเคลื่อนไหว
    mine: [{ id: ID, name: "", spec: clean }],
    setSpec: (patch) => {
      const next = patch(whole).picture;
      resized = next.short === picture.short ? null : next;
      change({ picture: kept(next), ...(resized && { width: widthOf(resized, spec.crop) }) });
    },
    setOwn: (_, { crop, burn }) =>
      change({
        ...(crop === undefined ? {} : { crop, ...(resized && { width: widthOf(resized, crop) }) }),
        ...(burn === undefined ? {} : { burn }),
      }),
    setDlg: close,
    acts: has.acts,
  };
}
