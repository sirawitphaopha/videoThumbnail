/* รายการท่ากับแท็กตั้งต้นของคลังหนังผู้ใหญ่ (BUGS ข้อ 1112) · ข้อมูลอยู่ adultTags.json ทำจากที่พี่กันเคาะใน docs/PLAN-2026-12-23-แท็กฉาก.md ข้อ 1.11 1.16 1.31 กับตารางท่า
   หนังปกติไม่มีรายการตั้งต้น พิมพ์เอง · ท่าแยกจากแท็ก กรองได้ทั้งสองอย่าง
   ท่าในฉากเก็บเป็นคำต่อกันด้วย / ท่าหลักก่อน แล้วแบบย่อย แล้วชนิด เช่น Cowgirl · Cowgirl/Anal · Cowgirl/Leaning Cowgirl/Anal */
import list from "./adultTags.json";

type Word = { name: string; means: string };
/** forms แบบย่อยของท่า เลือกแค่ท่าหลักก็ได้ */
export type Pose = Word & { forms?: Word[] };
/** of null ใช้ได้กับทุกท่า */
export type PoseKind = { name: string; of: string[] | null };

export const POSES: Pose[] = list.poses;
export const POSE_KINDS: PoseKind[] = list.kinds;
/** การกระทำในฉาก แบ่งกลุ่มไว้ให้หาง่าย ติดเป็นแท็กธรรมดา */
export const ACTIONS: { group: string; tags: string[] }[] = list.actions;

export const poseOf = (main: string, form?: string, kind?: string) => [main, form, kind].filter(Boolean).join("/");
/** ท่าหลักของคำที่เก็บ นับแดชบอร์ดกับกรองรวมทุกแบบย่อย */
export const mainPose = (pose: string) => pose.split("/")[0]!;
/** ชื่อที่อ่านรู้เรื่อง Lotus/Anal เป็น Lotus Anal · แบบย่อยมีชื่อท่าอยู่ในตัว ไม่ซ้ำชื่อท่า · shown ชื่อท่าหลักที่ตั้งเอง */
export function poseWords(pose: string, shown?: string): string {
  const [main = "", ...rest] = pose.split("/"),
    forms = POSES.find((p) => p.name === main)?.forms;
  return (rest.some((r) => forms?.some((f) => f.name === r)) ? rest : [shown ?? main, ...rest]).join(" ");
}

/** ท่าหลัก แบบย่อย และชนิดของชื่อที่เก็บ */
export function partsOf(name: string) {
  const [main = "", ...rest] = name.split("/"),
    forms = POSES.find((p) => p.name === main)?.forms ?? [];
  return {
    main,
    form: rest.find((x) => forms.some((f) => f.name === x)),
    kind: rest.find((x) => POSE_KINDS.some((k) => k.name === x)),
  };
}
