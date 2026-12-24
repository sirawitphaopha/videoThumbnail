// แบบที่ทำพังเพื่อพิสูจน์ว่า check-encode-disc.mjs แดงจริง (แผน encode ชั้น 5.3) · ไม่แตะไฟล์จริง · run รันในหน้าเว็บ ห้ามอ้างของข้างนอก
import { proveRed } from "../check-encode/red-mirror.mjs";

const around = (cmd, body) => `({ around }) => {
  around.${cmd} = async (args, go) => ${body};
}`;
export const CASES = [
  { name: "ไม่รู้ว่าเป็นแผ่น", run: around("disc_find", "[]"), scene: "แผ่นซีรีส์", want: "ลากไฟล์ ISO มาวาง" },
  {
    name: "คัดลอกผิดเรื่อง",
    run: around("disc_copy", "go({ ...args, pick: { ...args.pick, title: 801 } })"),
    scene: "แผ่นหนัง",
    want: "ส่งเรื่อง ชื่อ และโฟลเดอร์",
  },
  {
    name: "แผ่นล็อกแล้วเปิดให้",
    run: around(
      "disc_look",
      "args.path.includes('ล็อก') ? { kind: 'bluray', name: 'ก', titles: [], short: 0 } : await go()",
    ),
    scene: "แผ่นหนัง",
    want: "บอกว่าไม่ถอดให้",
  },
  {
    name: "ล้มแล้วเงียบ",
    run: around("disc_copy", "go().catch(() => 'D:\\\\ก.mkv')"),
    scene: "แผ่นซีรีส์",
    want: "บอกว่าล้มเพราะอะไร",
  },
  { name: "กดหยุดแล้วไม่หยุด", run: around("venc_stop", "null"), scene: "หยุดกลางทาง", want: "หยุดแล้วเลือกใหม่ได้" },
  {
    name: "ป้ายไม่ลงคิว",
    run: around("venc_queue_set", "go({ ...args, view: undefined })"),
    scene: "แบ่งไฟล์กับป้ายภาพ",
    want: "ตั้งแล้วลงเรื่องที่เลือก",
  },
];
export const redAll = () => proveRed("scripts/check-encode-disc.mjs", CASES);
