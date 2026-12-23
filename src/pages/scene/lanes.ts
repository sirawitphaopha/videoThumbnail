/* ที่เก็บภาพของหน้าฉาก ช่องบนเส้นซูมกับภาพใหญ่ตอนลาก (BUGS ข้อ 1112) · อยู่ระดับไฟล์ ไปหน้าอื่นแล้วกลับมาไม่ต้องขอใหม่ */
import { useSyncExternalStore } from "react";
import type { VidTable } from "../../lib/api";
import { picLane, type Need, type PicLane } from "../../lib/scene/pics";
import type { Framerate } from "../../lib/vidFrames";
import { fileSec } from "../../lib/watchJob";

export const filmLane = picLane("film", { height: 108, slots: 3, batch: 4, keep: 900 });
export const stageLane = picLane("stage", { height: 480, slots: 1, batch: 1, keep: 160, patient: true });

/** วาดใหม่เมื่อมีภาพเพิ่ม */
export const useLane = (lane: PicLane) => useSyncExternalStore(lane.subscribe, lane.version);

export const needOf = (frame: number, fr: Framerate, table: VidTable | null): Need => ({
  frame,
  t: fileSec(table, fr.timeAt(frame)),
});
