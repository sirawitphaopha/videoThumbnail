/* ทุกอย่างที่ห้องลองค่าจำระหว่างเปิดอยู่ ค่าที่จะลอง ฉาก แบบวัด และผลทีละช่อง (แผน encode ชั้น 4.2)
   ผลเป็นของรอบที่สั่งไป แก้ช่องข้างบนระหว่างทำแล้วตารางไม่เปลี่ยนตาม · ปิดห้องแล้วหยุดงานและลบไฟล์ลอง ไปหน้าเทียบไม่นับว่าปิด */
import { useEffect, useRef, useState } from "react";
import { sceneApi, type EncodeItem, type EncodeJob, type QueueProblem, type SavedScene } from "../../../lib/api";
import { labApi, type LabCell, type LabScene, type ScoreKind } from "../../../lib/api/lab";
import { holdCrf } from "../../../lib/encode/aim";
import { hearJob, newJobId, type JobStep } from "../../../lib/encode/labJob";
import { insideCut, sceneOf, type SceneSlot } from "../../../lib/encode/labScenes";
import { SCORE_KINDS } from "../../../lib/encode/labScore";
import { firstValues, valuesWrong, varyOf, type LabWhat } from "../../../lib/encode/labValues";
import { problemOf } from "../../../lib/encode/problem";

export type LabProps = {
  what: LabWhat;
  /** ค่าที่ใช้อยู่ ไม่ได้ตั้งคือค่าที่ตัวเข้ารหัสใช้เอง */
  now: string;
  /** เรื่องที่ใช้ลอง */
  item: EncodeItem;
  /** งานของเรื่องนั้นพร้อมค่าทุกช่องที่ตั้งอยู่ รวมที่ยังไม่ได้กดใช้ */
  job: EncodeJob;
};
/** หนึ่งรอบที่สั่งลอง */
export type LabRun = {
  id: string;
  state: "work" | "done" | "stop";
  scenes: LabScene[];
  scores: ScoreKind[];
  cells: LabCell[];
};

const blank = (value: string): LabCell => ({
  value,
  state: "wait",
  bytes: 0,
  whole: null,
  seconds: 0,
  fps: 0,
  scores: [],
  shots: [],
  why: "",
});
/** ช่องที่ยังไม่เสร็จของงานที่หยุดไปแล้ว */
const halted = (c: LabCell): LabCell => (c.state === "wait" || c.state === "work" ? { ...c, state: "stop" } : c);

/** ฉากของเรื่องที่เคยหาแล้ว ต้องไล่ดูภาพทั้งเรื่องจึงหาครั้งเดียว ลองค่าช่องถัดไปขึ้นทันที */
const found = new Map<string, Promise<LabScene[]>>();
function scenesOf(path: string, cut: EncodeJob["cut"]) {
  const key = JSON.stringify([path, cut]),
    asked =
      found.get(key) ??
      labApi.scenes(path, cut).catch((e: unknown) => {
        found.delete(key);
        throw e;
      });
  found.set(key, asked);
  return asked;
}

/** ฉากที่โปรแกรมเลือกกับฉากที่จำไว้ของเรื่องนี้ */
function useScenes({ item, job }: LabProps) {
  const [slots, setSlots] = useState<SceneSlot[] | null>(null),
    [saved, setSaved] = useState<SavedScene[]>([]),
    [failed, setFailed] = useState<QueueProblem | null>(null),
    [tries, setTries] = useState(0),
    { src, cut } = job,
    // คิวส่งงานมาใหม่ทุกครั้งที่เปลี่ยน ช่วงเดิมต้องไม่ทำให้หาฉากใหม่แล้วล้างฉากที่สลับไว้
    span = JSON.stringify(cut),
    { movie } = item;
  useEffect(() => {
    let live = true;
    const kept = JSON.parse(span) as EncodeJob["cut"];
    scenesOf(src, kept).then(
      (list) => live && setSlots(list.map((given) => ({ given, saved: null }))),
      (e: unknown) => live && setFailed(problemOf(e, "หาฉากให้ไม่ได้")),
    );
    // หาฉากที่จำไว้ไม่ได้ ยังลองกับฉากที่โปรแกรมเลือกได้
    sceneApi.list({ movie, path: src }).then(
      (r) => live && setSaved(r.items.filter((s) => insideCut(s, kept))),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [src, span, movie, tries]);
  return {
    slots,
    saved,
    failed,
    again: () => {
      setFailed(null);
      setTries((n) => n + 1);
    },
    /** id ว่างคือกลับไปใช้ฉากที่โปรแกรมเลือก */
    swap: (at: number, id: string) =>
      setSlots(
        (all) => all?.map((s, i) => (i === at ? { ...s, saved: saved.find((x) => x.id === id) ?? null } : s)) ?? null,
      ),
  };
}

export function useLab(p: LabProps) {
  const { what, now, item, job } = p,
    fps = item.source?.video.fps ?? 0,
    scenes = useScenes(p),
    [values, setValues] = useState(() => firstValues(what, now)),
    [kinds, setKinds] = useState<ScoreKind[]>(["ssimulacra2"]),
    [run, setRun] = useState<LabRun | null>(null),
    [step, setStep] = useState<JobStep | null>(null),
    [stopping, setStopping] = useState(false),
    [failed, setFailed] = useState<QueueProblem | null>(null),
    /** งานล่าสุดที่สั่งไป ไฟล์ลองของงานนี้ยังอยู่จนปิดห้อง */
    last = useRef("");
  useEffect(
    () => () => {
      if (last.current) void labApi.stop(last.current, true).catch(() => {});
    },
    [],
  );

  const work = run?.state === "work",
    /** สั่งลองไม่ได้เพราะอะไร */
    stuck = work
      ? "กำลังลองอยู่ หยุดก่อนจึงเริ่มรอบใหม่ได้"
      : scenes.failed
        ? "ยังไม่มีฉากให้ลอง"
        : !scenes.slots
          ? "กำลังหาฉากให้"
          : valuesWrong(what, values);

  const go = async () => {
    if (stuck || !scenes.slots) return;
    const id = newJobId("lab"),
      vary = varyOf(what, values),
      sent = holdCrf(job, item.found),
      used = scenes.slots.map((s) => sceneOf(s, fps)),
      mine = (change: (r: LabRun) => LabRun) => setRun((r) => (r?.id === id ? change(r) : r));
    last.current = id;
    setFailed(null);
    setStep(null);
    setStopping(false);
    setRun({
      id,
      state: "work",
      scenes: used,
      scores: kinds,
      cells: ("exe" in vary ? vary.exe : vary.values).map(blank),
    });
    const off = await hearJob(id, {
      step: setStep,
      cell: (cell) => mine((r) => ({ ...r, cells: r.cells.map((c) => (c.value === cell.value ? cell : c)) })),
    });
    try {
      const cells = await labApi.run({
        id,
        path: job.src,
        spec: sent.spec,
        vary,
        scenes: used,
        scores: kinds,
        job: sent,
      });
      mine((r) => ({ ...r, state: "done", cells }));
    } catch (e) {
      const problem = problemOf(e, "เริ่มลองไม่ได้");
      if (problem.kind === "cancelled") mine((r) => ({ ...r, state: "stop", cells: r.cells.map(halted) }));
      else {
        setRun((r) => (r?.id === id ? null : r));
        setFailed(problem);
      }
    } finally {
      off();
    }
  };

  return {
    ...p,
    fps,
    scenes,
    values,
    setValues,
    kinds,
    /** ลำดับตามที่แสดงเสมอ ไม่ใช่ตามที่กด */
    toggleKind: (kind: ScoreKind) =>
      setKinds((on) => SCORE_KINDS.filter((k) => (k === kind ? !on.includes(k) : on.includes(k)))),
    run,
    step: work ? step : null,
    failed,
    state: run?.state ?? "idle",
    stuck,
    go,
    stopping,
    stop: () => {
      if (!work || stopping) return;
      setStopping(true);
      void labApi.stop(run.id).catch(() => setStopping(false));
    },
  };
}
export type Lab = ReturnType<typeof useLab>;
