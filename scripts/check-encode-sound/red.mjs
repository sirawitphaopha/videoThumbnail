// แบบที่ทำพังเพื่อพิสูจน์ว่า check-encode-sound.mjs แดงจริง (แผน encode ชั้น 5.5) · ไม่แตะไฟล์จริง · run รันในหน้าเว็บ ห้ามอ้างของข้างนอก
import { proveRed } from "../check-encode/red-mirror.mjs";

const tracks = (change) => `({ around }) => {
  around.venc_queue_set = async (args, go) => {
    const all = args.tracks ?? [];
    for (const p of all) { ${change} }
    return go(args);
  };
}`;
export const CASES = [
  {
    name: "ค่าแต่งเสียงหายระหว่างทาง",
    run: tracks("if (p.audio?.spec) delete p.audio.spec.polish;"),
    scene: "แต่งเสียง",
    want: "ค่าที่แต่งไปถึงคิวครบ",
  },
  { name: "ระยะเลื่อนหาย", run: tracks("delete p.delay;"), scene: "เลื่อนเวลา", want: "บวกสองครั้งกับกด Shift" },
  { name: "ป้าย Forced ไม่ถึงคิว", run: tracks("delete p.forced;"), scene: "ป้าย Forced", want: "กดแล้วติดป้าย" },
];
export const redAll = () => proveRed("scripts/check-encode-sound.mjs", CASES);
