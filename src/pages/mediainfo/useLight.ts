/* อ่านความสว่างรายฉากทั้งเรื่อง (venc_light · แผน encode ชั้น 5.2)
   หนังใหญ่อ่านหลายนาที เปลี่ยนหน้าหรือเปิดไฟล์อื่นแล้วงานเดินต่อ กลับมาเห็นผล · อ่านทีละไฟล์ สองไฟล์พร้อมกันแย่งดิสก์กัน */
import { useSyncExternalStore } from "react";
import { vencodeApi } from "../../lib/api";
import { dynamicApi, type Light } from "../../lib/api/dynamic";
import { hearJob, newJobId, type JobStep } from "../../lib/encode/labJob";
import { problemOf } from "../../lib/encode/problem";
import { miPeek, miPut, miStamp } from "./miKeep";

type Busy = { path: string; id: string; step: JobStep | null; stopping: boolean };
let busy: Busy | null = null;
let why: { path: string; text: string } | null = null;
/** ผลของไฟล์ที่เช็กเวลาแก้ไม่ได้ เช่นไดรฟ์ที่เพิ่งหลุด ที่จำของหน้าไม่รับ แต่อ่านมาหลายนาทีแล้วต้องเห็น */
let loose: { path: string; light: Light } | null = null;
/** เปลี่ยนทุกครั้งที่มีอะไรขยับ ผลอยู่ในที่จำของหน้า MediaInfo (miKeep.ts) */
let turn = 0;
const subs = new Set<() => void>();
const moved = () => {
  turn++;
  subs.forEach((f) => f());
};
const sub = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};

async function read(path: string) {
  if (busy) return;
  const id = newJobId("light");
  busy = { path, id, step: null, stopping: false };
  why = null;
  moved();
  const off = await hearJob(id, {
    step: (step) => {
      if (busy?.id !== id) return;
      busy = { ...busy, step };
      moved();
    },
  });
  try {
    const light: Light = await dynamicApi.light(id, path);
    const stamp = await miStamp(path);
    miPut(path, { light }, stamp);
    loose = stamp ? null : { path, light };
  } catch (e) {
    const { kind, title, detail } = problemOf(e, "อ่านความสว่างรายฉากไม่ได้");
    if (kind !== "cancelled") why = { path, text: [title, ...detail].join("  ") };
  } finally {
    off();
    busy = null;
    moved();
  }
}
function stop() {
  if (!busy || busy.stopping) return;
  busy = { ...busy, stopping: true };
  moved();
  void vencodeApi.stop(busy.id).catch(() => {});
}

export function useLight(path: string) {
  useSyncExternalStore(sub, () => turn);
  const mine = busy?.path === path ? busy : null;
  return {
    busy: mine,
    /** กำลังอ่านไฟล์อื่นอยู่ */
    other: !!busy && !mine,
    light: miPeek(path)?.light ?? (loose?.path === path ? loose.light : null),
    why: why?.path === path ? why.text : "",
    go: () => void read(path),
    stop,
  };
}
