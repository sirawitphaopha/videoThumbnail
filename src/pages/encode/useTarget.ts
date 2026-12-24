/* กำลังตั้งค่าให้ใคร ทั้งคิว เรื่องเดียว หลายเรื่อง หรือไฟล์ที่จะเพิ่ม และแก้ค่าของกลุ่มนั้น (BUGS ข้อ 1069)
   ตั้งทั้งคิวเปลี่ยนเฉพาะเรื่องที่ใช้ค่าร่วมกัน เรื่องที่ตั้งเองไว้ต่างหากไม่โดนทับ มีปุ่มให้เอาค่านี้ไปทับเอง */
import type { AudioRule, EncodeEdit, EncodeItem, MyPreset, TrackPick, VideoEncodeSpec } from "../../lib/api";
import type { SegmentMode } from "../../lib/api/segments";
import { chosenOf, followExe, fromPreset, looseExe, wholeQueue, withSpec, type Chosen } from "../../lib/encode/presets";
import { editItems } from "../../lib/encode/queue";
import { sameSpec } from "../../lib/encode/same";
import { baseNow, setBase, useBase } from "../../lib/encode/shared";
import type { ViewSet } from "../../lib/encode/views";

export type TargetKind = "new" | "all" | "one" | "many";
export type Target = {
  kind: TargetKind;
  /** เรื่องที่ค่านี้มีผล ไม่รวมเรื่องที่กำลังทำ */
  items: EncodeItem[];
  chosen: Chosen;
  /** เลือกหลายเรื่องที่ตั้งไว้ไม่เหมือนกัน ต้องเลือกชุดก่อนจึงปรับพร้อมกันได้ */
  mixed: boolean;
  /** เรื่องในคิวที่ตั้งเองไว้ต่างหาก ไม่เปลี่ยนตามทั้งคิว */
  own: EncodeItem[];
  /** แก้ไม่ได้เพราะอะไร */
  locked: string | null;
};

/** เรื่องที่ค่าทั้งคิวมีผล เสร็จแล้วไม่นับ ไม่งั้นปรับแถบเดียวแล้วเรื่องที่เสร็จกลับไปรอใหม่หมด */
const open = (x: EncodeItem) => x.state !== "work" && x.state !== "done" && !x.bad;

export function targetOf(items: EncodeItem[], picked: EncodeItem[], base: Chosen): Target {
  if (!picked.length) {
    const { chosen, follow, own } = wholeQueue(items.filter(open), base);
    return { kind: follow.length ? "all" : "new", items: follow, chosen, mixed: false, own, locked: null };
  }
  const free = picked.filter((x) => x.state !== "work"),
    first = free[0] ?? picked[0]!,
    locked = !free.length
      ? "กำลังแปลงอยู่ จึงแก้ค่าไม่ได้จนกว่าจะเสร็จหรือกดหยุด"
      : free.every((x) => x.trashed)
        ? "ต้นฉบับอยู่ในถังขยะแล้ว แปลงใหม่ได้เมื่อกู้คืนต้นฉบับจากถังขยะของ Windows"
        : null;
  return {
    kind: picked.length > 1 ? "many" : "one",
    items: free.length ? free : picked,
    chosen: chosenOf(first),
    mixed: free.some((x) => !sameSpec(x.job.spec, first.job.spec)),
    own: [],
    locked,
  };
}

export function useTarget(items: EncodeItem[], picked: EncodeItem[], mine: MyPreset[]) {
  const target = targetOf(items, picked, useBase());
  const whole = target.kind === "all" || target.kind === "new";
  const write = (c: Chosen, list = target.items) => {
    // ชุดจำกัดขนาดให้ Rust เก็บเสียงแทร็กเดียว ย้ายไปชุดอื่นต้องคืนทุกแทร็ก ไม่งั้นเสียงที่เหลือหายเงียบ ๆ
    const backTracks = target.chosen.spec.video.rate.mode === "size" && c.spec.video.rate.mode !== "size";
    if (whole) setBase(looseExe(c));
    editItems({ ids: list.map((x) => x.id), ...c, ...(backTracks ? { tracks: [] } : {}) });
  };
  const setSpec = (patch: (s: VideoEncodeSpec) => VideoEncodeSpec) =>
    write(withSpec(target.chosen, patch(target.chosen.spec), mine));
  /** แก้ที่เลือกไว้รายแทร็กของทุกเรื่อง เฉพาะเรื่องที่มีอะไรต้องแก้ */
  const eachTracks = (change: (it: EncodeItem) => TrackPick[]) => {
    for (const it of target.items) {
      const tracks = change(it);
      if (JSON.stringify(tracks) !== JSON.stringify(it.job.tracks)) editItems({ ids: [it.id], tracks });
    }
  };
  return {
    target,
    /** ใช้ค่านี้พร้อมชื่อชุดที่มาของมัน ใช้กับหน้าต่างตั้งค่าละเอียดที่บันทึกเป็นชุดใหม่แล้วแก้ต่อได้ */
    setChosen: (from: Pick<Chosen, "preset" | "presetName">, spec: VideoEncodeSpec) =>
      write(withSpec({ ...from, spec }, spec, mine)),
    choose: (p: { id: string; name: string; spec: VideoEncodeSpec }) =>
      write(fromPreset({ ...p, group: "", note: "" })),
    setSpec,
    /** เก็บซับทั้งหมดหรือไม่เอาเลย ที่เคยเลือกรายแทร็กไว้ชนะกฎของชุด จึงต้องล้างด้วย ไม่งั้นกดแล้วไม่มีผล */
    keepSubs: (on: boolean) => {
      setSpec((s) => ({ ...s, subs: on }));
      eachTracks((it) => it.job.tracks.filter((t) => !it.source?.subs.some((x) => x.stream === t.stream)));
    },
    /** กฎเสียงของทุกแทร็ก แทร็กที่เอาออกไว้ยังเอาออก */
    setAudioRule: (audio: AudioRule) => {
      setSpec((s) => ({ ...s, audio }));
      eachTracks((it) => it.job.tracks.map((t) => (t.audio ? { ...t, audio: null } : t)));
    },
    setTracks: (it: EncodeItem, tracks: TrackPick[]) => editItems({ ids: [it.id], tracks }),
    /** ขอบ ซับที่ฝัง และช่วงเวลา เป็นของเรื่องนั้นเรื่องเดียว ไม่ไปกับชุด */
    setOwn: (it: EncodeItem, own: Pick<EncodeEdit, "crop" | "burn" | "zones">) => editItems({ ids: [it.id], ...own }),
    /** วิธีแบ่งท่อนอยู่กับเรื่อง ไม่ไปกับชุด และไม่เปลี่ยนภาพที่ได้ */
    setView: (view: ViewSet) => editItems({ ids: target.items.map((x) => x.id), view }),
    setSegments: (segments: SegmentMode) => editItems({ ids: target.items.map((x) => x.id), segments }),
    /** แก้ค่าเฉพาะบางเรื่องของกลุ่ม ไม่เปลี่ยนค่าของทั้งคิว ไฟล์ที่เพิ่มทีหลังจึงไม่ได้ค่านี้ตาม */
    setSome: (list: EncodeItem[], patch: (s: VideoEncodeSpec) => VideoEncodeSpec) => {
      const [first] = list;
      if (first) editItems({ ids: list.map((x) => x.id), ...withSpec(chosenOf(first), patch(first.job.spec), mine) });
    },
    /** เอาค่าของทั้งคิวไปทับเรื่องที่ตั้งเองไว้ */
    pullOwn: () => write(target.chosen, [...target.items, ...target.own]),
    /** ค่าที่ไฟล์ใหม่จะได้ ตรงกับที่เห็นตอนตั้งทั้งคิว · ชุดเดียวกับที่จดไว้ต่างกันได้แค่ตัวเข้ารหัส เรื่องในคิวใช้ตัวเดิม ไฟล์ใหม่ใช้ตามที่จด */
    forNew: (): Chosen => {
      const base = baseNow(),
        same = target.chosen.preset !== "" && target.chosen.preset === base.preset;
      return !whole || same ? base : followExe(target.chosen);
    },
  };
}
export type TargetTools = ReturnType<typeof useTarget>;
