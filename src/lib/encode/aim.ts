/* วิธีตั้งคะแนนแล้วให้โปรแกรมหา crf ค่าตั้งต้น ความหมายของเลข และสภาพของการหา (แผน encode ชั้น 4.3 · รายงานข้อ 10.14.17) · ฟังก์ชันล้วน
   ตัวเข้ารหัสยังคุมด้วย crf เหมือนเดิม แค่โปรแกรมเป็นคนเลือกเลขให้ */
import type { EncodeCodec, EncodeItem, EncodeJob, EncodeRate } from "../api";
import type { CrfFound, CrfRound, ScoreAim } from "../api/aim";
import type { ScoreKind } from "../api/lab";
import { scoreName, scoreText, scoreWord } from "./labScore";
import { sameSpec } from "./same";

/** แบบวัดที่ตั้งเป้าได้กับเลขตั้งต้น · XPSNR กับ Butteraugli ไม่มีเลขที่ตกลงกันว่าดีพอ */
const FIRST: Partial<Record<ScoreKind, number>> = { ssimulacra2: 85, vmaf: 95 };
export const AIM_KINDS = Object.keys(FIRST) as ScoreKind[];
export const AIM_RANGE = { min: 30, max: 100, step: 0.5 };
/** คนละแบบวัดใช้เลขแทนกันไม่ได้ สลับแบบแล้วจึงเริ่มที่เลขตั้งต้นของแบบนั้น */
export const firstAim = (kind: ScoreKind = "ssimulacra2"): ScoreAim => ({ kind, value: FIRST[kind] ?? AIM_RANGE.max });

/** ต่ำกว่าเกณฑ์สุดท้ายของแบบวัด */
const BELOW = "เห็นความต่าง";
export const aimWord = ({ kind, value }: ScoreAim) => scoreWord(kind, value) || BELOW;
export const aimText = ({ kind, value }: ScoreAim) => `${scoreName(kind)} ${value}`;
export const gotText = (kind: ScoreKind, got: number) => `${scoreName(kind)} ${scoreText(kind, got)}`;
/** ขึ้นคู่กับคะแนนที่หาได้ทุกที่ ค่าเฉลี่ยถึงที่ตั้งแล้วฉากยากยังแตกได้ */
export const lowText = (kind: ScoreKind, low1: number) => `แย่สุด 1% ${scoreText(kind, low1)}`;

/* ---------- ค่าในงาน ---------- */
type Mode = EncodeRate["mode"];
/** วิธีที่ตัวเข้ารหัสทำจริง ตาราง rates กับ caps ของ Rust จึงไม่มี score */
export const realMode = (mode: Mode): Mode => (mode === "score" ? "crf" : mode);
/** ไม่ได้ตั้งคะแนนแล้วไม่เก็บเลขคะแนนไว้ ไม่งั้นค่าที่เท่ากับชุดเดิมทุกช่องขึ้นว่าแก้จากชุด */
export function withRate(rate: EncodeRate, patch: Partial<EncodeRate>): EncodeRate {
  const { score, ...rest } = { ...rate, ...patch };
  return rest.mode === "score" ? { ...rest, score: score ?? firstAim() } : rest;
}
/** งานเดียวกันที่ตรึง crf ไว้ ใช้ในห้องลองค่า เทียบค่าอื่นได้ต่อเมื่อ crf เท่ากันทุกระดับ · หาไว้แล้วใช้ค่าที่หาได้ */
export function holdCrf(job: EncodeJob, found: CrfFound | null | undefined): EncodeJob {
  const { spec } = job,
    { rate } = spec.video;
  if (rate.mode !== "score") return job;
  const held = withRate(rate, { mode: "crf", crf: found?.crf ?? rate.crf });
  return { ...job, spec: { ...spec, video: { ...spec.video, rate: held } } };
}
/** ตัวเข้ารหัสนี้คุมด้วย crf ไม่ได้เพราะอะไร ตั้งคะแนนก็ใช้ crf จึงเหตุเดียวกัน */
export const noCrfWhy = (codec: EncodeCodec | undefined) =>
  !codec ? "กำลังโหลดรายการตัวเข้ารหัส" : codec.rates.includes("crf") ? null : `${codec.label} ไม่มีค่า crf ให้ปรับ`;

/* ---------- สภาพของการหา ---------- */
/** หนึ่งครั้งที่หา จำคู่กับงานที่ใช้หา · found มีเมื่อหาจบ รวมที่จบแบบทำคะแนนไม่ได้ */
export type AimRun = {
  job: EncodeJob;
  state: "work" | "done" | "stop" | "fail";
  stopping: boolean;
  rounds: CrfRound[];
  found: CrfFound | null;
  /** ผลที่มีอยู่ก่อนกดหาครั้งนี้ */
  before: CrfFound | null;
  why: string;
};
export type AimView =
  | { state: "idle" | "old" }
  /** aim คะแนนที่กำลังหา · mine กดหาเอง ไม่ใช่ขั้นแรกของคิว */
  | { state: "work"; aim: ScoreAim; mine: boolean; stopping: boolean }
  | { state: "done" | "cannot"; found: CrfFound }
  | { state: "stop"; aim: ScoreAim; rounds: CrfRound[] }
  | { state: "fail"; why: string };

/** ช่องของงานที่เปลี่ยนแล้วภาพหรือขนาดเปลี่ยน ชื่อไฟล์กับโฟลเดอร์ไม่เกี่ยว */
const picture = ({ src, spec, tracks, cut, crop, burn, zones }: EncodeJob) => ({
  src,
  spec,
  tracks,
  cut,
  crop,
  burn,
  zones: zones ?? [],
});
const seen = (found: CrfFound): AimView => ({ state: found.crf === null ? "cannot" : "done", found });
const aimOf = ({ spec }: EncodeJob) => spec.video.rate.score ?? firstAim();

/** ผลที่อยู่กับเรื่องในคิวเชื่อได้เสมอ Rust ล้างให้เมื่อค่าเปลี่ยน · ไม่มีแล้วจึงดูครั้งที่หาในรอบนี้
    กดหาซ้ำแล้วเริ่มไม่ได้ ต้องเห็นว่าไม่ได้เพราะอะไร ไม่ใช่เห็นผลเดิมเหมือนไม่มีอะไรเกิดขึ้น */
export function aimView(item: EncodeItem, run: AimRun | undefined): AimView {
  if (run?.state === "work") return { state: "work", aim: aimOf(run.job), mine: true, stopping: run.stopping };
  const same = !!run && sameSpec(picture(run.job), picture(item.job)),
    failed = same && run.state === "fail" && item.found === run.before;
  if (item.found && !failed) return seen(item.found);
  if (item.state === "work") return { state: "work", aim: aimOf(item.job), mine: false, stopping: false };
  if (!run) return { state: "idle" };
  if (run.found) return same ? seen(run.found) : { state: "old" };
  if (!same) return { state: "idle" };
  return run.state === "stop"
    ? { state: "stop", aim: aimOf(run.job), rounds: run.rounds }
    : { state: "fail", why: run.why };
}

/** ห่างจากที่ตั้งเท่าไหร่ ขาดน้อยกว่าทศนิยมที่แสดงก็ยังบอกว่าขาด ไม่งั้นเลขเท่ากันแต่ขึ้นว่าไม่ถึง */
export function offText(got: number, target: number): string {
  const off = Math.abs(got - target);
  if (got < target) return `ขาด ${Math.max(0.1, off).toFixed(1)}`;
  return off < 0.05 ? "พอดี" : `เกิน ${off.toFixed(1)}`;
}
