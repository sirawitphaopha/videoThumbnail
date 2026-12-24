// แบบที่ทำพังเพื่อพิสูจน์ว่า check-encode-dynamic.mjs แดงจริง (แผน encode ชั้น 5.2) · ไม่แตะไฟล์จริง
// พังตรงรอยต่อระหว่างหน้าจอกับ Rust จำลอง หรือด้วย css คำตอบที่ถูกยังอยู่ในตัวจำลอง · run รันในหน้าเว็บ ห้ามอ้างของข้างนอก
import { proveRed } from "../check-encode/red-mirror.mjs";

const ROWS = "ป้ายในแถว",
  PANE = "ใต้ตัวเลือก HDR",
  GRAPH = "อ่านแล้วดูกราฟ",
  LOOK = "หน้าตา 1280 สว่าง";
const rows = (fix) => `({ around }) => {
  const fix = ${fix};
  around.venc_dynamic = async (args, go) => fix(await go());
}`;
const light = (fix) => `({ around }) => {
  const fix = ${fix};
  around.venc_light = async (args, go) => fix(structuredClone(await go()));
}`;
export const CASES = [
  {
    name: "แผ่นบอกว่าเก็บเดิม",
    run: rows("(r) => r.map((x) => ({ ...x, fate: x.fate === 'convert81' ? 'keep' : x.fate }))"),
    scene: ROWS,
    want: "แผ่น ป้ายในแถวตรงกับที่ Rust ตอบ",
  },
  {
    name: "ข้อมูลหายแล้วบอกว่าเก็บ",
    run: rows("(r) => r.map((x) => ({ ...x, fate: 'keep' }))"),
    scene: ROWS,
    want: "ใช้ x264 ป้ายในแถวตรงกับที่ Rust ตอบ",
  },
  { name: "ไม่บอกเหตุผล", run: rows("(r) => r.map((x) => ({ ...x, why: '' }))"), scene: ROWS, want: "ชื่อเต็มกับเหตุผล" },
  {
    name: "ป้ายไม่ขึ้น",
    css: '[data-enc-hint="dv"], [data-enc-hint="plus"] { display: none !important; }',
    scene: ROWS,
    want: "แผ่นขึ้นสองป้าย",
  },
  {
    name: "HDR10+ ตกหล่น",
    run: rows("(r) => r.filter((x) => x.kind === 'dv')"),
    scene: PANE,
    want: "เก็บ HDR10+ ทุกเฟรม",
  },
  {
    name: "ไม่บอกว่าเสียชั้นเสริม",
    run: rows("(r) => r.map((x) => ({ ...x, why: 'แปลงแล้ว' }))"),
    scene: PANE,
    want: "แปลงเป็นอะไรและเสียอะไร",
  },
  {
    name: "กดเหลือ HDR10 แล้วค่าไม่ไปถึง Rust",
    run: ({ around }) => {
      around.venc_queue_set = (args, go) => {
        if (args.spec?.video.hdr === "hdr10") args.spec.video.hdr = "keep";
        return go(args);
      };
    },
    scene: PANE,
    want: "บรรทัดบอกว่าไม่ไปด้วยเพราะอะไร",
  },
  {
    name: "จุดสว่างสุดผิดเวลา",
    run: light("(l) => (l.curves.forEach((c) => (c.peakAt /= 2)), l)"),
    scene: GRAPH,
    want: "ถูกเวลา",
  },
  { name: "จุดสว่างสุดผิดความสูง", css: ".light-peak { margin-top: 30px !important; }", scene: GRAPH, want: "ถูกความสูง" },
  {
    name: "ตัวเลขบนแกนทับกัน",
    css: ".light-tick i { font-size: 40px !important; line-height: 40px !important; }",
    scene: GRAPH,
    want: "ไม่ทับกัน",
  },
  {
    name: "ตัวเลขบนแกนทับเส้นกราฟ",
    css: ".light-tick i { left: auto !important; right: 4px !important; }",
    scene: GRAPH,
    want: "อยู่นอกเส้นกราฟ",
  },
  {
    name: "เวลาของฉากเลื่อน",
    run: light("(l) => (l.curves.forEach((c) => c.points.forEach((p) => (p.at = Math.max(0, p.at - 300)))), l)"),
    scene: GRAPH,
    want: "ได้ค่าของฉากนั้น",
  },
  {
    name: "ป้ายที่ชี้ล้นกราฟ",
    css: ".light-seen.flip i { right: auto !important; left: 6px !important; }",
    scene: GRAPH,
    want: "ไม่ล้นกราฟ",
  },
  {
    name: "บรรทัดไปอยู่กลางแผง",
    css: ".enc-out .dyn-say { align-items: center !important; }",
    scene: LOOK,
    want: "ชิดซ้ายเท่ากัน",
  },
  { name: "บรรทัดไม่มีไอคอน", css: ".dyn-line > svg { display: none !important; }", scene: LOOK, want: "ไอคอนครบ" },
  {
    name: "บรรทัดล้นแผง",
    css: ".dyn-line > span { white-space: nowrap !important; min-width: 900px; }",
    scene: LOOK,
    want: "ไม่ล้น",
  },
];
export const redAll = () => proveRed("scripts/check-encode-dynamic.mjs", CASES);
