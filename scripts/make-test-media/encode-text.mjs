// ซับ บท และแท็กของไฟล์เทสระบบ encode (BUGS ข้อ 1068) ข้อความแต่งเอง
import { FPS, SCENES, SCENE_FRAMES } from "./encode-scenes.mjs";

const SECONDS = SCENE_FRAMES / FPS;
const pad = (n, width = 2) => String(n).padStart(width, "0");
const clock = (t, dot, digits) =>
  `${pad(Math.floor(t / 3600), digits === 2 ? 1 : 2)}:${pad(Math.floor(t / 60) % 60)}:${pad(Math.floor(t) % 60)}${dot}${pad(Math.round((t % 1) * 10 ** digits), digits)}`;

const TH = [
  "ในป่ามืดนี้มีแค่ตะเกียงดวงเดียว",
  "เร็วเข้า เดี๋ยวตามไม่ทัน",
  "ฟ้าค่ำวันนี้ไม่มีเมฆสักก้อน",
  "ตัวหนังสือเล็กแค่นี้ ยังอ่านออกไหม",
  "หยุดนิ่งไว้ อย่าเพิ่งขยับ",
  "แสงจ้าจนลืมตาไม่ขึ้น",
];
const JA = [
  "この暗い森には、灯りが一つだけ。",
  "急いで、置いていかれるよ。",
  "今夜の空には雲ひとつない。",
  "こんなに小さい字、まだ読める？",
  "止まって。まだ動かないで。",
  "眩しくて目が開けられない。",
];

const ALL = SCENES.map((_, i) => i);
/** ฉากละหนึ่งประโยค ขึ้นหลังเริ่มฉากหนึ่งวินาที ค้างสี่วินาที · scenes คือฉากที่อยู่ในไฟล์นั้นเรียงตามเวลา */
const lines = (words, scenes) =>
  scenes.map((scene, i) => ({ from: i * SECONDS + 1, to: i * SECONDS + 5, text: words[scene] }));

export const srt = (scenes = ALL) =>
  lines(JA, scenes)
    .map((l, i) => `${i + 1}\n${clock(l.from, ",", 3)} --> ${clock(l.to, ",", 3)}\n${l.text}\n`)
    .join("\n");

/** บทพูดกลางล่าง กับป้ายชื่อฉากมุมซ้ายบนที่ค้างทั้งฉาก */
export const ass = (scenes = ALL) =>
  [
    "[Script Info]",
    "Title: เทสระบบ encode",
    "ScriptType: v4.00+",
    "PlayResX: 1920",
    "PlayResY: 1080",
    "ScaledBorderAndShadow: yes",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    "Style: บทพูด,Tahoma,64,&H00FFFFFF,&H000000FF,&H00101010,&H80000000,-1,0,0,0,100,100,0,0,1,4,1,2,80,80,60,222",
    "Style: ป้าย,Tahoma,40,&H0060D8FF,&H000000FF,&H00101010,&H80000000,0,-1,0,0,100,100,0,0,1,3,0,7,40,40,40,222",
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ...scenes.map(
      (scene, i) =>
        `Dialogue: 0,${clock(i * SECONDS, ".", 2)},${clock((i + 1) * SECONDS, ".", 2)},ป้าย,,0,0,0,,{\\fad(300,300)}ฉาก ${scene + 1} ${SCENES[scene]}`,
    ),
    ...lines(TH, scenes).map(
      (l) => `Dialogue: 1,${clock(l.from, ".", 2)},${clock(l.to, ".", 2)},บทพูด,,0,0,0,,${l.text}`,
    ),
    "",
  ].join("\n");

export const chapters = () =>
  SCENES.map((name, i) => `CHAPTER${pad(i + 1)}=${clock(i * SECONDS, ".", 3)}\nCHAPTER${pad(i + 1)}NAME=${name}`).join(
    "\n",
  ) + "\n";

export const tags = () => {
  const simple = Object.entries({
    TITLE: "เทสระบบ encode",
    DATE_RELEASED: "2026",
    COMMENT: "สร้างด้วย scripts/make-test-media.mjs --only=encode",
  }).map(([k, v]) => `    <Simple><Name>${k}</Name><String>${v}</String></Simple>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<Tags>\n  <Tag>\n    <Targets><TargetTypeValue>50</TargetTypeValue></Targets>\n${simple.join("\n")}\n  </Tag>\n</Tags>\n`;
};
