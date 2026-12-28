/* ค่ากับงานของหน้าต่างตัดฉาก (BUGS ข้อ 1112 · รายงานข้อ 14.8) · ถามก่อนเสมอว่าไฟล์ที่ได้จะเริ่มตรงไหนและมีกี่เฟรม
   ยังไม่รู้คำตอบกดตัดแบบไม่เข้ารหัสใหม่ไม่ได้ · แบบเข้ารหัสใหม่ตรงเฟรมเสมอ ไม่ต้องรอ */
import { useEffect, useState } from "react";
import { sceneApi, type CutPlan, type EncodeJob, type SavedScene, type SceneFile } from "../../../lib/api";
import { firstName } from "../../../lib/scene/animSpec";
import { framesIn } from "../../../lib/scene/joinCalc";
import { useClipDir } from "../make/useClipDir";
import { useSources } from "../make/useSources";
import { useSpecPick } from "../make/useSpecPick";
import { useWork, whyOf } from "../make/useWork";

export type How = "copy" | "encode";

/** plan null คือกำลังดูไฟล์ · failed ดูไม่สำเร็จเพราะอะไร */
function usePlan(id: string) {
  const [plan, setPlan] = useState<CutPlan | null>(null),
    [failed, setFailed] = useState<string | null>(null),
    [round, setRound] = useState(0);
  useEffect(() => {
    let live = true;
    sceneApi.cutPlan([id]).then(
      ([got]) => live && setPlan(got ?? null),
      (e: unknown) => live && setFailed(whyOf(e)),
    );
    return () => {
      live = false;
    };
  }, [id, round]);
  return {
    plan,
    failed,
    again: () => {
      setFailed(null);
      setRound((n) => n + 1);
    },
  };
}

export function useCut(s: SavedScene, title: string) {
  const { plan, failed, again } = usePlan(s.id),
    [asked, setAsked] = useState<How>("copy"),
    /** ตัดแบบไม่เข้ารหัสใหม่ไม่ได้เพราะอะไร */
    noCopy = plan && !plan.ok ? plan.why : null,
    how: How = noCopy ? "encode" : asked,
    copy = how === "copy",
    work = useWork<SceneFile>(s.id),
    pick = useSpecPick(work.forget),
    source = useSources([s.file.path])(s.file.path),
    dir = useClipDir(s.file.path);
  const job: EncodeJob = {
    src: s.file.path,
    outDir: dir,
    name: firstName(title, s.from, s.name, dir),
    spec: pick.chosen.spec,
    tracks: [],
    cut: [s.from, s.to],
    zones: pick.zones,
  };
  const finished = work.state.at === "made" || work.state.at === "queued";
  /** กดตัดไม่ได้เพราะอะไร */
  const why = work.busy
    ? "กำลังตัดอยู่"
    : finished
      ? "ทำแล้ว เปลี่ยนวิธีหรือชุดค่าก่อนจึงทำซ้ำได้"
      : copy && failed
        ? "ดูไฟล์หนังไม่สำเร็จ ลองอีกครั้งหรือเลือกเข้ารหัสใหม่"
        : copy && !plan
          ? "กำลังดูว่าไฟล์จะเริ่มตรงไหน"
          : null;
  return {
    s,
    title,
    plan,
    failed,
    again,
    noCopy,
    how,
    copy,
    choose: (v: How) => {
      if (work.busy) return;
      work.forget();
      setAsked(v);
    },
    /** เฟรมที่จะอยู่ในไฟล์ ยังไม่รู้เป็น null */
    frames: copy ? (plan?.frames ?? null) : framesIn(s),
    pick,
    job,
    source,
    dir,
    work,
    why,
    go: () => {
      if (!why) void work.run(() => sceneApi.cut(s.id, copy, copy ? null : job));
    },
  };
}
export type CutPg = ReturnType<typeof useCut>;
