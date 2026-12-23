// พิสูจน์ว่า check-encode.mjs แดงกับโค้ดที่พัง (BUGS ข้อ 1069) · ทำพังเฉพาะในชุดที่รวมไว้ตรวจ ไฟล์จริงไม่ถูกแตะ รันได้แม้มีคนแก้หน้าอยู่
// หนึ่งแบบคือจุดเดียวในไฟล์ from เป็น to หรือกฎ css ที่เติมท้ายสไตล์ของหน้า · scene คือฉากที่ต้องจับได้ want คือคำในข้อที่ต้องแดง
import { spawn } from "node:child_process";

const P = "src/pages/encode/",
  L = "src/lib/encode/";
export const CASES = [
  {
    name: "หน้าจอไม่ฟังคิวจาก Rust",
    file: `${L}queue.ts`,
    from: 'listen<EncodeQueue>("venc-queue"',
    to: 'listen<EncodeQueue>("venc-queue-x"',
    scene: "ใส่ไฟล์",
    want: "ขึ้นสองแถว",
  },
  {
    name: "ปุ่มเริ่มกดได้ทั้งที่มีข้อห้าม",
    file: `${P}startBlock.ts`,
    from: "if (!first) return null;",
    to: "return null;",
    scene: "คาดขนาด",
    want: "ปุ่มเริ่มกดไม่ได้",
  },
  {
    name: "ส่งต้นฉบับลงถังขยะโดยไม่ถาม",
    file: `${P}QueueList.tsx`,
    from: 'if (item) now.current.setDlg({ kind: "trash", item });',
    to: "if (item) void now.current.acts.trash(item);",
    scene: "เรื่องที่จบแล้ว",
    want: "ส่งต้นฉบับลงถังขยะ",
  },
  {
    name: "หัวข้อฝั่งตั้งค่าไม่มีไอคอน",
    file: `${P}Sec.tsx`,
    from: "          {icon}\n",
    to: "",
    scene: "หน้าตา สว่าง",
    want: "ไอคอนครบทุกจุด",
  },
  {
    name: "อ่านคิวไม่ได้แต่ขึ้นเป็นคิวว่าง",
    file: `${P}useEncodePage.ts`,
    from: 'broken ? "broken" : items.length',
    to: "items.length",
    scene: "อ่านคิวไม่ได้",
    want: "ไม่ใช่คิวว่าง",
  },
  {
    name: "พิมพ์ค่าเกินช่วงแล้วไม่ปัดเข้าช่วง",
    file: `${P}NumBox.tsx`,
    from: "Math.min(max, Math.max(min, raw + add))",
    to: "(raw + add)",
    scene: "คุณภาพ",
    want: "พิมพ์เกินช่วง",
  },
  {
    name: "ลากแถบแล้วส่งทุกจุดภาพ",
    file: `${L}queue.ts`,
    from: "void flushEdits(), HOLD_MS)",
    to: "void flushEdits(), 0)",
    scene: "คุณภาพ",
    want: "ไม่เกินสามครั้ง",
  },
  {
    name: "นับถอยหลังแค่ห้าวินาที",
    file: `${P}PowerDialog.tsx`,
    from: "const SECONDS = 60;",
    to: "const SECONDS = 5;",
    scene: "หลับหรือปิดเครื่อง",
    want: "นับถอยหลังจาก 60",
  },
  {
    name: "สูตรขนาดภาพปัดขึ้น ไม่ตรงกับ Rust",
    file: `${L}picture.ts`,
    from: "Math.floor(v / 2 + 1e-6) * 2",
    to: "Math.ceil(v / 2) * 2",
    scene: "รายการชุดตั้งต้น",
    want: "606 × 1080",
  },
  {
    name: "ชื่อยาวล้นทับปุ่ม",
    css: ".encrow-t { overflow: visible !important; max-width: none !important; }",
    scene: "หน้าตา สว่าง",
    want: "ไม่ล้น",
  },
  {
    name: "ตัวหนังสือจมพื้นในโทนมืด",
    css: ".encrow-io, .encrow-io *, .encrow-t { color: transparent !important; }",
    scene: "หน้าตา มืด",
    want: "อ่านออก",
  },
  {
    name: "แถบล่างสูงจนทับคิว",
    css: ".enc-foot { margin-top: -160px; position: relative; z-index: 5; }",
    scene: "หน้าตา สว่าง",
    want: "กดถึงทุกปุ่ม",
  },
  {
    name: "มีปุ่มใหม่ที่ไม่มีใครกด",
    file: `${P}EncodeTop.tsx`,
    from: '<div className="enc-dir">',
    to: '<button type="button" className="btn btn-sm" data-enc-forgotten>ใหม่</button><div className="enc-dir">',
    want: "กดแล้วครบทุกอย่างที่เห็น",
  },
  {
    name: "ของที่ต้นฉบับไม่มี สวิตช์ยังเปิดอยู่",
    file: `${P}OutSec.tsx`,
    from: "lacks = !!it?.source && r.old === NONE;",
    to: "lacks = false && r.old === NONE;",
    scene: "กล่องไฟล์และของที่เก็บ",
    want: "สวิตช์ปิดและกดไม่ได้ทุกอัน",
  },
  {
    name: "สวิตช์ลอยเหนือตัวหนังสือ",
    css: ".enc-keep > [data-enc-keep] { display: inline !important; }",
    scene: "หน้าตา สว่าง",
    want: "สวิตช์กลางแถว",
  },
  {
    name: "ป้ายกลืนกับแถวที่เลือก",
    css: ".encrow.on .encpill.wait { background: transparent !important; }",
    scene: "หน้าตา สว่าง",
    want: "ป้ายไม่กลืนพื้น",
  },
  {
    name: "เรื่องที่เสร็จแล้วยังขึ้นคำเตือนก่อนเริ่ม",
    file: `${P}ProblemSec.tsx`,
    from: ' && x.state !== "done"),',
    to: "),",
    scene: "เรื่องที่จบแล้ว",
    want: "เสร็จแล้วไม่ขึ้นหัวข้อควรรู้",
  },
  {
    name: "ตัวเลขกับหน่วยขาดคนละบรรทัด",
    file: `${P}OutSec.tsx`,
    from: '{r.field === "audio" ? <Phr>{r.now}</Phr> : r.now}',
    to: '{r.now.replace(/^(2 แทร็ก) (.*)$/, "$2 $1")}',
    scene: "ชุดตั้งต้นส่วนที่ 1",
    want: "หน้าไม่แตก",
  },
  {
    name: "ค่าที่แปลงเสียงโดนปุ่มบัง",
    css: ".enc-qrow[data-enc-arule] { display: flex !important; }",
    scene: "กฎภาษา",
    want: "ข้อความไม่ทับกัน",
  },
  {
    name: "แถบ HDR เหลือคำเดียวบรรทัดล่าง",
    file: `${P}PictureSec.tsx`,
    from: ': "คงสีเดิม"}',
    to: ': "ไฟล์ใหม่คงสีเดิม"}',
    scene: "หน้าตา สว่าง",
    want: "คำท้ายไม่ตกคำเดียว",
  },
  {
    name: "ค่าที่แปลงของแทร็กเห็นไม่ครบ",
    css: ".enc-track > .enc-link { max-width: 120px !important; }",
    scene: "ชุดตั้งต้นส่วนที่ 1",
    want: "หน้าไม่แตก",
  },
];

/** รันตัวตรวจกับแบบหนึ่ง คืนข้อที่แดง */
const run = (i) =>
  new Promise((done) => {
    const { scene } = CASES[i],
      args = ["scripts/check-encode.mjs", `--case=${i}`, ...(scene ? [`--only=${scene}`] : [])];
    const child = spawn(process.execPath, args, { windowsHide: true });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("close", () => done({ red: out.split("\n").filter((l) => l.startsWith("✗")), out }));
  });

/** คืนจำนวนแบบที่ตัวตรวจจับไม่ได้ */
export async function redAll() {
  const queue = CASES.map((_, i) => i);
  let missed = 0;
  const worker = async () => {
    while (queue.length) {
      const i = queue.shift(),
        { name, want } = CASES[i],
        { red, out } = await run(i),
        ok = red.some((l) => l.includes(want));
      if (!ok) missed++;
      const said = red[0] ?? out.trim().split("\n").at(-1) ?? "";
      console.log(
        `${ok ? "✓" : "✗"} ${name} · แดง ${red.length} ข้อ${ok ? "" : ` ไม่มีข้อที่คาด "${want}" ได้ ${said.slice(0, 200)}`}`,
      );
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  console.log(
    missed
      ? `\nตัวตรวจจับไม่ได้ ${missed} จาก ${CASES.length} แบบ`
      : `\nทำพัง ${CASES.length} แบบ แดงครบทุกแบบ ไม่ได้แตะไฟล์จริง`,
  );
  return missed;
}
