/* ค่ากับงานของแผงรวมฉาก (BUGS ข้อ 1112 · รายงานข้อ 14.13.4 14.16.4) · ลำดับกับรายการอยู่ useJoinList.ts ของหน้า
   ต่อตรง ๆ ไม่ได้เลือกเข้ารหัสใหม่ให้พร้อมบอกเหตุ ไม่เข้ารหัสใหม่ให้เงียบ ๆ */
import { useEffect, useState } from "react";
import { sceneApi, type EncodeJob, type SceneJoined, type SceneSeam } from "../../../lib/api";
import { safeName } from "../../../lib/scene/animSpec";
import { framesAt, framesIn, seamCap } from "../../../lib/scene/joinCalc";
import type { How } from "../cut/useCut";
import { useSources } from "../make/useSources";
import { useSpecPick } from "../make/useSpecPick";
import { useWork } from "../make/useWork";
import type { ScenePg } from "../useScenePage";
import { FIRST_SHAPE, outOf, shaped, type JoinShape } from "./joinShape";
import { useJoinPlan } from "./useJoinPlan";

export function useJoin(pg: ScenePg) {
  const { join, row } = pg,
    { scenes, ids, seams, name } = join,
    { plan, cuts, failed, fresh, again } = useJoinPlan(scenes, join.open),
    [asked, setAsked] = useState<How>("copy"),
    [shape, setShape] = useState<JoinShape>(FIRST_SHAPE),
    work = useWork<SceneJoined>(null),
    { forget } = work,
    pick = useSpecPick(forget),
    sourceOf = useSources(scenes.map((s) => s.file.path)),
    lost = scenes.filter((s) => !s.here),
    // หนังหายไม่ใช่เรื่องของวิธีรวม บอกแยกไว้ที่แถวของฉากนั้น
    odd = plan?.why.filter(({ id }) => !lost.some((s) => s.id === id)) ?? [],
    noCopy = odd.length > 0,
    how: How = noCopy ? "encode" : asked,
    copy = how === "copy",
    first = scenes[0] ? sourceOf(scenes[0].file.path) : undefined,
    spec = shaped(pick.chosen.spec, shape),
    out = first ? outOf(spec, first) : null;

  // แก้ลำดับ รอยต่อ หรือชื่อแล้ว ผลรอบก่อนไม่ใช่ของชุดนี้ · บันทึกรายการแล้วได้ของชุดเดิม ผลยังอยู่
  const made = JSON.stringify([scenes.map((s) => [s.id, s.frames]), seams, name]);
  useEffect(() => forget(), [made]); // eslint-disable-line react-hooks/exhaustive-deps

  /** เฟรมกับความยาวของไฟล์ที่จะได้ ยังไม่รู้เป็น null */
  const parts = scenes.map((s) => ({
      frames: framesIn(s),
      seconds: s.to - s.from,
      fps: sourceOf(s.file.path)?.video.fps ?? 0,
    })),
    coded = out && parts.every((p) => p.fps) ? framesAt(parts, out.fps) : null,
    gain = copy
      ? plan && { frames: plan.frames, seconds: plan.seconds, exact: true }
      : coded && { ...coded, seconds: parts.reduce((n, p) => n + p.seconds, 0) };

  const job: EncodeJob = {
    src: scenes[0]?.file.path ?? "",
    outDir: "",
    name: safeName(name),
    spec,
    tracks: [],
    cut: null,
  };
  const { at } = work.state,
    stopped = failed && copy ? "ดูไฟล์หนังไม่สำเร็จ ลองอีกครั้งหรือเลือกเข้ารหัสใหม่" : null;
  /** กดรวมไม่ได้เพราะอะไร */
  const why =
    at === "busy"
      ? "กำลังรวมอยู่"
      : at === "made" || at === "queued"
        ? "ทำแล้ว แก้ลำดับหรือค่าก่อนจึงทำซ้ำได้"
        : scenes.length < 2
          ? "เลือกอย่างน้อย 2 ฉากก่อน"
          : lost.length
            ? `หาไฟล์หนังไม่เจอ ${lost.length} ฉาก เอาฉากนั้นออกก่อนจึงรวมได้`
            : (stopped ?? (copy && !fresh ? "กำลังดูว่าต่อกันตรง ๆ ได้ไหม" : !safeName(name) ? "ตั้งชื่อไฟล์ก่อนจึงรวมได้" : null));

  /** เพดานของแต่ละรอย · ตั้งทีเดียวทุกรอย รอยไหนยาวได้ไม่ถึงได้เท่าที่ยาวได้ */
  const caps = seams.map((_, i) => seamCap(scenes[i]!, scenes[i + 1]!)),
    held = (seam: SceneSeam, i: number) => ({ ...seam, fade: Math.min(seam.fade, caps[i]!) });
  return {
    pg,
    join,
    row,
    work,
    plan,
    cuts,
    failed,
    again,
    fresh,
    odd,
    lost,
    noCopy,
    how,
    copy,
    choose: (v: How) => {
      if (work.busy) return;
      forget();
      setAsked(v);
    },
    pick,
    shape,
    setShape: (patch: Partial<JoinShape>) => {
      forget();
      setShape({ ...shape, ...patch });
    },
    first,
    out,
    gain,
    job,
    caps,
    setSeam: (i: number, patch: Partial<SceneSeam>) =>
      join.edit({ seams: seams.map((s, n) => (n === i ? held({ ...s, ...patch }, n) : s)) }),
    setSeams: (patch: Partial<SceneSeam>) => join.edit({ seams: seams.map((s, n) => held({ ...s, ...patch }, n)) }),
    why,
    go: () => {
      if (why) return;
      row.stop();
      void work.run(() =>
        sceneApi.join({
          ids,
          copy,
          job: copy ? null : job,
          joins: copy ? seams.map((s) => ({ ...s, fade: 0 })) : seams,
          name: safeName(name),
        }),
      );
    },
  };
}
export type JoinPg = ReturnType<typeof useJoin>;
