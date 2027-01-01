/* เก็บช่วงเป็นท่า การกระทำ หรือเสร็จ และลบ จากแถบล่างของหน้าดูหนัง (BUGS ข้อ 1458 1473) · วิธีติดใช้ตัวกลางเดียวกับหน้าฉาก
   ช่วงที่ติดอะไรไว้เป็นฉากด้วยเสมอ หน้าฉากจึงเห็นครบ (ข้อ 1472) · ทุกครั้งบอกผลในแถวปุ่มพร้อมปุ่มเลิกทำ */
import { useEffect } from "react";
import { sceneApi, type PinHow, type PinWho, type SavedScene } from "../../lib/api";
import { dropScene, patchScene } from "../../lib/savedScenes";
import { clearLabels, pinPlan, type Plan, type Where } from "../../lib/tagging/labels";
import { fileSec, pickRange, setWatch } from "../../lib/watchJob";
import { useRangeTags } from "../tagging/useRangeTags";
import { pinsAt, type Group, type Spot } from "./quickCalc";
import { keepWhy, rangeTo, strayed } from "./sceneMarkCalc";
import { useFilmSpots } from "./useFilmSpots";
import type { SceneKeep } from "./useSceneKeep";
import type { WatchCtx } from "./useWatch";

const newId = () => crypto.randomUUID();
/** หนังออกนอกช่วงที่เลือกค้างไว้เกินเท่านี้ เลิกเลือกให้ */
const JUST_SEC = 2;

export function useQuickTags(pg: WatchCtx, scenes: SavedScene[] | null, { say }: Pick<SceneKeep, "say">) {
  const { w, fr, frame } = pg,
    { tags, why, edit, undoLast, labelsOf, menuFor } = useRangeTags(w.movie ?? "", w.id),
    { groups } = useFilmSpots(w, scenes),
    sec = (n: number) => (fr ? fileSec(w.table, fr.timeAt(n)) : 0),
    now = sec(frame),
    kept = rangeTo(w, frame),
    /** ช่วงที่จะเก็บ */
    range: Where | null = kept && { frames: [kept.a, kept.b], from: sec(kept.a), to: sec(kept.b + 1) },
    has = range ? labelsOf(range) : null,
    near = !tags ? [] : has ? has.pins : pinsAt(tags.pins, now),
    /** ช่วงนี้เก็บเป็นฉากไว้แล้ว */
    sceneOn = (r: Where) => scenes?.find((s) => s.frames[0] === r.frames[0] && s.frames[1] === r.frames[1]);

  const gone = !!fr && strayed(w, frame, JUST_SEC * fr.value);
  useEffect(() => {
    if (gone) setWatch({ picked: null });
  }, [gone]);

  const failed = (e: unknown) => say({ kind: "bad", text: "บันทึกไม่สำเร็จ คืนค่าเดิมให้แล้ว", detail: String(e) });
  /** จำช่วงนี้เป็นฉากถ้ายังไม่ได้จำ คืนวิธีเลิกจำ */
  const sceneFor = async (r: Where) => {
    if (sceneOn(r) || !w.movie) return null;
    const asked = Date.now(),
      { frames, from, to } = r,
      s = await sceneApi.add({ path: w.movie, movie: w.id, frames, from, to });
    if (s.made < asked) return null;
    return async () => {
      await sceneApi.remove([s.id]);
      dropScene(s.id);
    };
  };
  /** back คืนส่วนที่อยู่นอกแท็ก */
  const apply = async (p: Plan, r: Where | null, back?: (() => Promise<unknown>) | null) => {
    try {
      const unkeep = r && p.adds ? await sceneFor(r) : back,
        done = await edit(p.label, p.to);
      if (done.end === "stale" || done.end === "failed") {
        await unkeep?.();
        if (done.end === "failed") return failed(done.why);
        return say({
          kind: "bad",
          text: "แท็กของเรื่องนี้ถูกแก้จากหน้าอื่นไปแล้ว",
          detail: "เปิดชุดล่าสุดมาให้แล้ว กดใหม่อีกครั้งได้เลย",
        });
      }
      if (r) pickRange({ a: r.frames[0], b: r.frames[1] });
      const undo = async () => {
        try {
          if (done.end === "ok") await undoLast();
          await unkeep?.();
          say({ kind: "ok", text: "เลิกทำแล้ว" });
        } catch (e) {
          failed(e);
        }
      };
      say({ kind: "ok", text: p.good, detail: p.detail?.() ?? undefined, undo: () => void undo() });
    } catch (e) {
      failed(e);
    }
  };

  /** คำสั่งของเมนูกลางสำหรับช่วงนี้ */
  const menu = (r: Where) => menuFor(r, (p) => void apply(p, r));
  /** ปักที่เฟรม at หรือทั้งช่วง full */
  const finish = (who: PinWho, how: PinHow | null, at: number, full: Where | null) => {
    if (full) return menu(full).pin(who, how);
    void apply(
      pinPlan(tags ? pinsAt(tags.pins, sec(at)) : [], { who, how, at: sec(at), frame: at, end: null }, newId()),
      null,
    );
  };

  /** ลบฉาก คืนวิธีเอากลับ */
  const dropSaved = async (s: SavedScene) => {
    const lost = await sceneApi.remove([s.id]);
    dropScene(s.id);
    return () => sceneApi.restore(lost.items);
  };
  /** ลบทั้งช่วง ฉากกับทุกอย่างที่ติดไว้ เลิกทำครั้งเดียวคืนครบ */
  const drop = async (g: Group) => {
    const saved = g.items.find((s) => s.kind === "scene"),
      first = g.items[0]!,
      frames: Where["frames"] =
        first.kind === "pin" ? [-1, -1] : first.kind === "scene" ? first.scene.frames : first.span.frames,
      ids = new Set(g.items.map((s) => s.id));
    try {
      const back = saved?.kind === "scene" ? await dropSaved(saved.scene) : null;
      await apply(
        {
          label: "ลบช่วง",
          good: "ลบแล้ว",
          adds: false,
          to: (b) => {
            const left = clearLabels(b, { frames, from: g.from, to: g.to }),
              pins = left.pins.filter((p) => !ids.has(p.id));
            return left.spans.length === b.spans.length && pins.length === b.pins.length ? b : { ...left, pins };
          },
        },
        null,
        back,
      );
    } catch (e) {
      failed(e);
    }
  };
  /** เอาป้ายเดียวออก */
  const dropOne = (s: Spot) => {
    const gone = { label: `เอา ${s.name} ออก`, good: `เอา ${s.name} ออกแล้ว`, adds: false };
    void apply(
      {
        ...gone,
        to: (b) => ({ ...b, spans: b.spans.filter((x) => x.id !== s.id), pins: b.pins.filter((x) => x.id !== s.id) }),
      },
      null,
    );
  };
  /** ท่าที่ใส่ไว้กับฉากจากหน้าฉากรุ่นก่อน */
  const dropPose = async (s: SavedScene, pose: string) => {
    try {
      const put = async (poses: string[]) => patchScene(await sceneApi.set(s.id, { poses }));
      await put(s.poses.filter((p) => p !== pose));
      say({ kind: "ok", text: `เอา ${pose} ออกแล้ว`, undo: () => void put(s.poses).catch(failed) });
    } catch (e) {
      failed(e);
    }
  };

  return {
    why,
    keepWhy: why ?? keepWhy(w, frame),
    groups,
    saved: !!range && !!sceneOn(range),
    range,
    has,
    near,
    now,
    menu,
    labelsOf,
    finish,
    drop: (g: Group) => void drop(g),
    dropOne,
    dropPose: (s: SavedScene, pose: string) => void dropPose(s, pose),
  };
}
export type QuickTags = ReturnType<typeof useQuickTags>;
