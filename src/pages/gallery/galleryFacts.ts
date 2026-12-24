/* แถวข้อมูลในหน้าต่างรายละเอียดของคลังภาพ ส่วนที่โปรแกรมรู้เอง ไม่ใช่ MediaInfo (BUGS ข้อ 203.47 · ฉากกับภาพเคลื่อนไหว BUGS ข้อ 1113) */
import { clock1, longText } from "../../lib/scene/scale";
import { clock } from "../framegrab/grabCalc";
import { formatLabel } from "./galleryInfo";
import { isCut, isGone, type GalItem, type GalScene, type GalShot } from "./galleryCalc";
import { SIDES } from "./galleryIcons";

type Row = [string, string];
const n2 = (v: number) => v.toLocaleString("en-US");
const when = (at: number | null | undefined) =>
  at ? ` เมื่อ ${new Date(at).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "medium" })}` : "";
/** แถวที่ไม่มีค่าไม่ขึ้น */
const row = (name: string, value: string | false | null | undefined): Row[] => (value ? [[name, value]] : []);

/** 3 วินาที หรือ 3.5 วินาที */
export const secondsText = (s: number) => `${Number(s.toFixed(1)).toLocaleString("en-US")} วินาที`;
export const sceneMs = (it: GalScene) => (it.scene.to - it.scene.from) * 1000;
export const sceneFrames = (it: GalScene) => it.scene.frames[1] - it.scene.frames[0] + 1;

function savedText({ saved }: GalShot): string {
  if (!saved) return "ยังไม่ได้บันทึก";
  return saved.exists ? `บันทึกแล้ว${when(saved.at)}` : "เคยบันทึก แต่ไฟล์หายไปแล้ว";
}
function shotRows(it: GalShot, size: string | null): Row[] {
  const { saved, mark } = it,
    likedAt = it.m.likes?.find((l) => l.n === it.n)?.at;
  return [
    ...row("ภาพมาจาก", mark && `${SIDES[mark.side].name} ${it.m.path}`),
    ...row("เฟรมเดียวกันมีภาพจาก", mark?.same && `${mark.same.films.length} ไฟล์`),
    ...row("เวลาในหนัง", it.ms >= 0 && clock(it.ms)),
    [it.kind === "anim" ? "เฟรมแรกในหนัง" : "เฟรม", n2(it.n)],
    ...row("ขนาดภาพของหนัง", size),
    ...(it.kind === "still" ? row("หัวใจ", it.liked ? `กดหัวใจไว้${when(likedAt)}` : "ยังไม่ได้กดหัวใจ") : []),
    ...(it.kind === "anim"
      ? [
          ...row("ชนิดไฟล์", saved && formatLabel(saved.path)),
          ...row("ความยาว", saved?.seconds != null && secondsText(saved.seconds)),
          ...row("จำนวนภาพ", saved?.frames != null && `${n2(saved.frames)} ภาพ`),
        ]
      : []),
    ["บันทึกเป็นไฟล์", savedText(it)],
    ...row("ที่อยู่ไฟล์", saved?.path),
  ];
}
function sceneRows(it: GalScene, size: string | null): Row[] {
  const s = it.scene,
    frames = sceneFrames(it);
  return [
    ["ชื่อฉาก", s.name || "ยังไม่ได้ตั้งชื่อ"],
    ["ช่วงเวลา", `${clock1(s.from * 1000)} ถึง ${clock1(s.to * 1000)}`],
    ["ความยาว", longText(frames, sceneMs(it), true)],
    ["เฟรม", `${n2(s.frames[0])} ถึง ${n2(s.frames[1])} รวม ${n2(frames)} เฟรม`],
    ...row("ขนาดภาพของหนัง", size),
    ...row("แท็ก", s.tags.join(", ")),
    ...row("ท่า", s.poses.join(", ")),
    ...row("โน้ต", s.note),
    ["หัวใจ", s.liked ? "กดหัวใจไว้" : "ยังไม่ได้กดหัวใจ"],
    ["จำฉากไว้", when(s.made).trim() || "–"],
    ["ตัดเป็นไฟล์", isCut(s) ? "ตัดแล้ว" : "ยังไม่ได้ตัด"],
    ["ไฟล์หนัง", isGone(it) ? `${it.m.path} หาไฟล์ไม่เจอ` : it.m.path],
  ];
}

/** size ขนาดภาพของหนัง ยังไม่รู้เป็น null */
export const factRows = (it: GalItem, size: string | null): Row[] => [
  ["เรื่อง", it.m.name],
  ...(it.kind === "scene" ? sceneRows(it, size) : shotRows(it, size)),
];
