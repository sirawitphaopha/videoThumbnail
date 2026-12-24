/* ค่าที่เพิ่งแก้บนจอแต่ Rust ยังไม่ตอบ ทาบบนคิวไว้ก่อน (BUGS ข้อ 1069)
   ลากแถบ crf แล้วแถบต้องตามมือทันที ส่งหา Rust ครั้งเดียวตอนมือหยุด · คิวชุดเก่าที่มาถึงระหว่างนั้นต้องไม่ดีดแถบกลับ */
import type { EncodeEdit, EncodeItem } from "../api";

const has = (e: EncodeEdit, id: string) => e.ids.includes(id);

/** เปลี่ยนแค่วิธีแบ่งท่อน ภาพที่ได้เท่าเดิม ขนาดที่คาดกับ crf ที่หาไว้จึงยังใช้ได้ */
const onlySegments = ({ ids: _ids, segments: _segments, ...rest }: EncodeEdit) =>
  Object.values(rest).every((v) => v === undefined);

function edited(it: EncodeItem, e: EncodeEdit): EncodeItem {
  if (onlySegments(e)) return { ...it, job: { ...it.job, segments: e.segments } };
  return {
    ...it,
    job: {
      ...it.job,
      spec: e.spec ?? it.job.spec,
      tracks: e.tracks ?? it.job.tracks,
      name: e.name ?? it.job.name,
      // null คือเลิกตัดหรือเลิกฝัง ต่างจากไม่ได้ส่งมา
      crop: e.crop === undefined ? it.job.crop : e.crop,
      burn: e.burn === undefined ? it.job.burn : e.burn,
      zones: e.zones ?? it.job.zones,
      segments: e.segments ?? it.job.segments,
    },
    preset: e.preset ?? it.preset,
    presetName: e.presetName ?? it.presetName,
    // ขนาดที่คาดกับ crf ที่หาไว้เป็นของค่าเดิม ขึ้นต่อแล้วจะเป็นตัวเลขที่ผิด
    estimate: null,
    found: null,
  };
}

/** คิวที่ควรเห็นบนจอ ของที่แก้ทีหลังทับของที่แก้ก่อน */
export const withEdits = (items: EncodeItem[], edits: EncodeEdit[]): EncodeItem[] =>
  edits.length
    ? items.map((it) => edits.reduce((x, e) => (has(e, it.id) && x.state !== "work" ? edited(x, e) : x), it))
    : items;

const sameIds = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** รวมการแก้สองครั้งของกลุ่มเดียวกันเป็นครั้งเดียว คนละกลุ่มรวมไม่ได้ ต้องส่งของเก่าไปก่อน */
export const mergeEdit = (old: EncodeEdit | null, e: EncodeEdit): EncodeEdit | null =>
  !old ? e : sameIds(old.ids, e.ids) ? { ...old, ...e } : null;
