/* ทุกอย่างที่หน้าต่างตั้งค่าละเอียดจำระหว่างเปิดอยู่ รวมไว้ก้อนเดียวส่งให้ส่วนของหน้าต่าง (BUGS ข้อ 1075)
   ตั้งให้ทั้งคิว ให้เรื่องที่เลือก หรือแก้ชุดของฉัน · กดใช้จึงส่งเข้าคิวหรือเขียนลงชุด */
import { useEffect, useMemo, useState } from "react";
import { myPresetApi, type EncodeJob, type EncodeProblem, type EncodeTable, type MyPreset } from "../../../lib/api";
import { advRows, readField, type AdvField } from "../../../lib/encode/advFields";
import { openExeSettings } from "../../../lib/encode/exes";
import { sentVideo } from "../../../lib/encode/exeFields";
import { encodeFields, type EncodeFields, type FieldTab } from "../../../lib/encode/fields";
import { originOf } from "../../../lib/encode/presets";
import { sameSpec } from "../../../lib/encode/same";
import { myPresets } from "../../../lib/encode/shared";
import { draftZones, zonesOf, zoneWrong } from "../../../lib/encode/zones";
import type { AdvHost } from "../dialogHosts";
import { plainKey, rowStates } from "./advRowState";
import { useAdvCommand, useAdvProblems } from "./useAdvCommand";
import { useAdvDraft } from "./useAdvDraft";
import { useAdvExe } from "./useAdvExe";
import { useAdvFind } from "./useAdvFind";

/** ข้อมูลช่องที่โหลดแล้ว เปิดหน้าต่างครั้งต่อไปหรือสลับกลับมาขึ้นทันที */
const loaded = new Map<string, EncodeFields | null>();
/** undefined คือกำลังโหลด · null คือตัวนี้ไม่มีค่าละเอียด */
function useFields(id: string) {
  const [failed, setFailed] = useState<string | null>(null),
    [tries, setTries] = useState(0),
    [, redraw] = useState(0);
  useEffect(() => {
    if (loaded.has(id)) return;
    let live = true;
    encodeFields(id).then(
      (d) => {
        loaded.set(id, d);
        if (live) redraw((n) => n + 1);
      },
      (e: unknown) => live && setFailed(String(e)),
    );
    return () => {
      live = false;
    };
  }, [id, tries]);
  return {
    data: loaded.get(id),
    failed: loaded.has(id) ? null : failed,
    retry: () => {
      setFailed(null);
      setTries((n) => n + 1);
    },
  };
}

/** หน้าต่างที่ซ้อนอยู่บนหน้าต่างนี้ · path ไฟล์ที่จะดึงค่า ไม่มีคือวางเป็นข้อความ */
export type AdvOver =
  | { kind: "matrix"; name: string }
  | { kind: "paste"; path: string | null }
  | { kind: "save" }
  /** ห้องลองค่า field null คือลองสองรุ่นของตัวเข้ารหัส */
  | { kind: "lab"; field: AdvField | null }
  /** settings ปิดแล้วไปเพิ่มตัวเข้ารหัสในหน้าตั้งค่า */
  | { kind: "leave"; settings?: boolean };

const count = (n: number, unit: string) => `${n} ${unit}`;
/** ข้อความจาก Rust ขึ้นต้นด้วยชื่อค่าอยู่แล้วบ้าง ไม่ใส่ซ้ำ */
const named = (name: string, why: string) => (why.startsWith(name) ? why : `${name} ${why}`);

export function useAdv(pg: AdvHost, table: EncodeTable, mine: MyPreset | null) {
  const { target } = pg;
  const [start, setStart] = useState(mine?.spec ?? target.chosen.spec),
    /** ชุดที่ใช้เทียบ บันทึกเป็นชุดใหม่แล้วเทียบกับชุดนั้น */
    [from, setFrom] = useState(() =>
      mine
        ? { preset: mine.id, presetName: mine.name }
        : { preset: target.chosen.preset, presetName: target.chosen.presetName },
    );
  const origin = originOf(from, pg.mine),
    draft = useAdvDraft(start, (mine ? start : (origin?.spec ?? start)).video, table),
    { codec, video, base } = draft;

  const fields = useFields(codec.id),
    data = fields.data ?? null,
    ready = fields.data !== undefined,
    given = useMemo(() => (ready ? advRows(codec, data) : []), [ready, codec, data]),
    { rows, spec, typed, exe } = useAdvExe(draft, given),
    find = useAdvFind(rows);

  // เรื่องที่ใช้ถามคำสั่งกับข้อที่ขัดกัน แก้ชุดอยู่ใช้เรื่องไหนในคิวก็ได้เป็นตัวอย่าง
  const usable = (list: typeof pg.items) => list.find((x) => x.source && !x.bad) ?? null,
    it = usable(target.items) ?? (mine ? usable(pg.items) : null),
    single = !mine && target.kind === "one" ? it : null,
    duration = single?.source?.duration ?? 0;
  const [zones, setZones] = useState(() => draftZones(single?.job.zones)),
    zoneBad = zones.map((_, i) => zoneWrong(zones, i, duration)),
    zoned = single && zoneBad.every((w) => !w) ? zonesOf(zones) : (single?.job.zones ?? []);
  const job: EncodeJob | null = it && { ...it.job, spec, zones: single ? zoned : [] },
    command = useAdvCommand(job),
    problems = useAdvProblems(job);

  // Rust เรียงข้อที่ห้ามใช้ไว้ก่อน ช่องเดียวมีหลายข้อจึงใส่จากท้าย ให้ข้อแรกชนะ
  const byField = useMemo(() => new Map([...problems].reverse().map((p) => [plainKey(p.field), p])), [problems]);
  const states = useMemo(
    () => rowStates({ rows, data, codec, video, base, typed, problems: byField }),
    [rows, data, codec, video, base, typed, byField],
  );
  const changed = (tab: FieldTab) => states.filter((s) => s.changed && s.field.tab === tab).length;
  const about = (field: string): EncodeProblem[] => problems.filter((p) => plainKey(p.field) === field);

  const wrong = states.filter((s) => s.kind === "bad" && s.why),
    badZones = zoneBad.filter(Boolean).length,
    // ข้อที่ไม่ได้อยู่ในแถวไหน ตัวเข้ารหัส ค่าที่พิมพ์เอง และช่วงเวลา · ตัวที่ไฟล์หายอาจกลับมา จึงใช้ค่านี้ได้ ตัวที่เอาออกจากรายชื่อแล้วต้องเลือกใหม่
    lost = exe.all.length > 0 && !exe.all.some((x) => x.exe.id === exe.id),
    places = ["encoder", "extra", "zones", ...(lost ? ["exe"] : [])],
    loose = problems.filter((p) => p.block && places.includes(plainKey(p.field)));
  /** กดใช้ไม่ได้เพราะอะไร name คือแถวแรกที่ต้องแก้ */
  const stuck: { text: string; name: string | null } | null = wrong[0]
    ? {
        text:
          wrong.length > 1
            ? `ใช้ไม่ได้ ${count(wrong.length, "ค่า")}`
            : named(wrong[0].field.label ?? wrong[0].field.name, wrong[0].why ?? ""),
        name: wrong[0].field.name,
      }
    : badZones
      ? { text: `ช่วงเวลาใช้ไม่ได้ ${count(badZones, "แถว")}`, name: null }
      : loose[0]
        ? { text: loose[0].text, name: null }
        : null;

  const zonesDirty = !!single && !sameSpec(zonesOf(zones), single.job.zones ?? []);
  // ชุดหรือเรื่องที่เปิดมามีค่าที่ตัวเข้ารหัสไม่มีอยู่แล้ว ไม่นับว่าแก้ค้าง
  const dirty =
    zonesDirty || Object.keys(typed).length > 0 || !sameSpec(spec, { ...start, video: sentVideo(start.video, rows) });
  const [over, setOver] = useState<AdvOver | null>(null),
    [busy, setBusy] = useState(false);
  const leave = (settings = false) => {
    pg.setDlg(null);
    if (settings) openExeSettings();
  };
  const close = (settings = false) => (dirty ? setOver({ kind: "leave", settings }) : leave(settings));

  /** ใช้กับคิว หรือเขียนลงชุดที่กำลังแก้ */
  const apply = async () => {
    if (stuck || busy) return;
    if (!mine) {
      if (!sameSpec(spec, target.chosen.spec) || from.preset !== target.chosen.preset) pg.setChosen(from, spec);
      if (single && zonesDirty) pg.setOwn(single, { zones: zonesOf(zones) });
      leave();
      return;
    }
    setBusy(true);
    try {
      const p = await myPresetApi.save({ id: mine.id, name: mine.name, spec });
      await myPresets.refresh();
      // เรื่องที่ใช้ชุดนี้อยู่ตอนเปิดหน้าต่างได้ค่าใหม่ด้วย ไม่งั้นชื่อชุดกับค่าจริงไม่ตรงกัน
      if (p && target.chosen.preset === mine.id) pg.choose(p);
      pg.acts.toast({ kind: "ok", title: `บันทึกลงชุด ${mine.name} แล้ว` });
      leave();
    } catch (e) {
      setBusy(false);
      pg.acts.bad(e, "บันทึกลงชุดไม่ได้");
    }
  };

  return {
    pg,
    mine,
    origin,
    ...draft,
    spec,
    typed,
    exe,
    data,
    ready,
    failed: fields.failed,
    retry: fields.retry,
    find,
    rows,
    states,
    changed,
    changedAll: states.filter((s) => s.changed).length,
    about,
    it,
    /** งานของเรื่องนั้นพร้อมค่าที่ตั้งอยู่ในหน้าต่าง ยังไม่มีเรื่องได้ null */
    job,
    single,
    duration,
    zones,
    setZones,
    zoneBad,
    command,
    stuck,
    dirty,
    over,
    setOver,
    busy,
    apply,
    /** แก้ค้างไว้ถามก่อน ไม่ได้แก้อะไรปิดเลย */
    close: () => close(),
    leave,
    toSettings: () => close(true),
    /** ค่านี้ใช้กับตัวที่เลือกอยู่ไม่ได้ ไปตัวที่ใช้ได้ หรือไปเพิ่มในหน้าตั้งค่า */
    swapFor: ({ name, swap }: AdvField) => {
      if (!swap?.title) return close(true);
      draft.setExe(swap.id);
      find.goto(name);
    },
    resetAll: () => {
      draft.resetAll();
      if (single) setZones([]);
    },
    /** บันทึกเป็นชุดใหม่แล้ว ค่าที่ตั้งอยู่คือชุดนั้นพอดี ยังไม่ส่งเข้าคิวจนกว่าจะกดใช้ */
    saved: (p: MyPreset) => {
      setFrom({ preset: p.id, presetName: p.name });
      setStart(p.spec);
      setOver(null);
    },
    valueOf: (name: string) => {
      const f = find.fieldOf(name);
      return f ? readField(video, f) : "";
    },
  };
}
export type Adv = ReturnType<typeof useAdv>;
