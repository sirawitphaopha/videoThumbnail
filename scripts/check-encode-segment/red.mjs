// แบบที่ทำพังเพื่อพิสูจน์ว่า check-encode-segment.mjs แดงจริง (แผน encode ชั้น 5.1) · ไม่แตะไฟล์จริง
// พังตรงรอยต่อระหว่างหน้าจอกับ Rust จำลอง หรือด้วย css (check-lab/hurt.mjs) คำตอบที่ถูกยังอยู่ในตัวจำลอง · run รันในหน้าเว็บ ห้ามอ้างของข้างนอก
import { always } from "../check-encode-score/red-kit.mjs";
import { proveRed } from "../check-encode/red-mirror.mjs";

const ONE = "เรื่องเดียว",
  CANNOT = "แบ่งไม่ได้",
  MANY = "หลายเรื่อง",
  BAR = "แถบของท่อน",
  SIXTY = "หกสิบท่อน",
  AGAIN = "หยุดแล้วทำต่อ",
  EDGE = "ทำต่อไม่ได้",
  DROP = "ลบท่อน",
  LOOK = "หน้าตา 1280 สว่าง",
  NIGHT = "หน้าตา 1280 มืด";

/** เปลี่ยนคิวก่อนถึงหน้าจอ ทั้งที่ส่งมาเองกับที่หน้าจอขอ · fix รับทีละเรื่อง */
const everyItem = (fix) => `({ around, hear }) => {
  const fix = ${fix},
    all = (q) => (q?.items?.forEach(fix), q);
  hear["venc-queue"] = all;
  around.venc_queue = async (args, go) => all(await go());
}`;
/** เปลี่ยนท่อนที่ส่งมากับความคืบหน้า */
const everyStep = (fix) => `({ hear }) => {
  const fix = ${fix};
  hear["venc-progress"] = (p) => (p.step.segments && fix(p.step.segments), p);
}`;
/** เปลี่ยนคำตอบว่าแบ่งได้ไหม */
const everyPlan = (fix) => `({ around }) => {
  const fix = ${fix};
  around.venc_segments = async (args, go) => fix(await go());
}`;

export const CASES = [
  // ---------- เลือกวิธี
  {
    name: "ตั้งเรื่องเดียวแต่แก้ทุกเรื่องในคิว",
    run: ({ S, around }) => {
      around.venc_queue_set = (args, go) => go({ ...args, ids: S.queue.items.map((i) => i.id) });
    },
    scene: ONE,
    want: "แก้เฉพาะเรื่องที่เลือก",
  },
  {
    name: "กดเปิดแล้วขนาดที่คาดหาย",
    run: everyItem("(i) => { if (i.job.segments !== 'auto') i.estimate = null; }"),
    scene: ONE,
    want: "ขนาดที่คาดยังอยู่",
  },
  {
    name: "บอกจำนวนที่ทำพร้อมกันผิด",
    run: everyPlan("(p) => ({ ...p, together: 1 })"),
    scene: ONE,
    want: "ทำพร้อมกันกี่ท่อน",
  },
  {
    name: "ไม่บอกว่าไฟล์อาจใหญ่ขึ้น",
    css: "[data-seg-grow] { display: none !important; }",
    scene: ONE,
    want: "ไฟล์อาจใหญ่ขึ้นเล็กน้อย",
  },
  {
    name: "แถวไม่ขึ้นป้าย",
    css: '[data-enc-hint="seg"] { display: none !important; }',
    scene: ONE,
    want: "แถวขึ้นป้ายแบ่งท่อน",
  },
  {
    name: "บอกเหตุผลลอย ๆ ไม่ใช่ของ Rust",
    run: everyPlan("(p) => ({ ...p, why: p.why && 'แบ่งไม่ได้' })"),
    scene: CANNOT,
    want: "บอกเหตุผลที่ Rust ให้มา",
  },
  {
    name: "แบ่งไม่ได้แต่ปุ่มเปิดยังกดได้",
    run: everyPlan("(p) => ({ ...p, can: true })"),
    scene: CANNOT,
    want: "ปุ่มเปิดกดไม่ได้และบอกเหตุ",
  },
  {
    name: "นับเรื่องที่จะแบ่งผิด",
    run: everyPlan("(p) => ({ ...p, can: true, on: true })"),
    scene: MANY,
    want: "นับเรื่องที่จะแบ่ง",
  },
  // ---------- แถบ
  { name: "สลับลำดับท่อน", run: everyStep("(s) => s.rows.reverse()"), scene: BAR, want: "ทุกช่องตรงกับที่ Rust ส่ง" },
  {
    name: "ช่องที่กำลังทำไม่ขยับ",
    run: everyStep("(s) => s.rows.forEach((r) => { if (r.state === 'run') r.at = 0; })"),
    scene: BAR,
    want: "ช่องที่กำลังทำขยับ",
  },
  {
    name: "นับท่อนที่เสร็จรวมท่อนที่กำลังทำ",
    run: everyStep("(s) => { const r = s.rows.find((r) => r.state === 'run'); if (r) r.state = 'done'; }"),
    scene: BAR,
    want: "บอกจำนวนที่เสร็จจากทั้งหมด",
  },
  {
    name: "ท่อนที่ไม่สำเร็จขึ้นเหมือนท่อนที่รอ",
    run: everyStep("(s) => s.rows.forEach((r) => { if (r.state === 'bad') r.state = 'wait'; })"),
    scene: BAR,
    want: "บอกจำนวนที่ไม่สำเร็จ",
  },
  {
    name: "เรื่องที่ไม่แบ่งขึ้นเป็นช่องด้วย",
    run: ({ hear }) => {
      hear["venc-progress"] = (p) => {
        p.step.segments ??= { together: 1, rows: [{ state: "run", frames: 10, at: 5 }] };
        return p;
      };
    },
    scene: BAR,
    want: "แถวที่ไม่แบ่งไม่มีช่อง",
  },
  { name: "ช่องติดกันเป็นแถบเดียว", css: ".segbar { gap: 0 !important; }", scene: BAR, want: "แยกเป็นช่อง" },
  { name: "ช่องแคบจนมองไม่เห็น", css: ".segcell { max-width: 3px !important; }", scene: SIXTY, want: "เห็นครบทุกช่อง" },
  {
    name: "ท่อนมากแล้วไม่รวมเป็นแถบเดียว",
    css: ".segbar { width: 3000px !important; }",
    scene: SIXTY,
    want: "รวมเป็นแถบเดียว",
  },
  // ---------- หยุดแล้วทำต่อ
  { name: "ไม่ขึ้นว่าทำต่อได้", css: "[data-seg-resume] { display: none !important; }", scene: AGAIN, want: "ขึ้นใต้แถว" },
  {
    name: "เดาเลขท่อนที่ทำต่อจากจำนวนที่เสร็จ",
    run: everyItem("(i) => { if (i.segments?.next) i.segments.next = i.segments.done + 1; }"),
    scene: AGAIN,
    want: "บอกว่าทำต่อจากท่อนไหน",
  },
  {
    name: "บอกขนาดที่เก็บไว้ผิด",
    run: everyItem("(i) => { if (i.segments) i.segments.bytes *= 1.1; }"),
    scene: AGAIN,
    want: "บอกขนาดที่เก็บไว้",
  },
  {
    name: "ยังบอกว่าไฟล์ที่ทำค้างถูกลบ",
    run: always(() => {
      for (const e of document.querySelectorAll('[data-state="stop"] [data-enc-status]'))
        if (!e.innerText.includes("ไฟล์ที่ทำค้างถูกลบ")) e.append("ไฟล์ที่ทำค้างถูกลบ");
    }),
    scene: AGAIN,
    want: "ไม่บอกว่าไฟล์ที่ทำค้างถูกลบ",
  },
  {
    name: "ทำต่อแล้วเริ่มใหม่ทุกท่อน",
    run: ({ S, around }) => {
      around.venc_queue_start = (args, go) => {
        for (const id of args.ids ?? []) S.dropParts(id);
        return go();
      };
    },
    scene: AGAIN,
    want: "ท่อนที่เสร็จแล้วไม่ทำซ้ำ",
  },
  {
    name: "ไม่บอกว่าเริ่มใหม่เพราะอะไร",
    run: everyItem("(i) => { if (i.result) i.result.notes = []; }"),
    scene: EDGE,
    want: "เสร็จแล้วบอกว่าเริ่มใหม่เพราะอะไร",
  },
  {
    name: "ไม่มีเลขท่อนแล้วเดาให้",
    run: everyItem("(i) => { if (i.segments) i.segments.next ??= i.segments.done + 1; }"),
    scene: EDGE,
    want: "ไม่เดาเลขท่อน",
  },
  // ---------- ลบท่อน
  {
    name: "ลบโดยไม่ถาม",
    run: always(() => document.querySelector("[data-seg-drop-go]")?.click()),
    scene: DROP,
    want: "ถามก่อนลบ",
  },
  {
    name: "ลบผิดเรื่อง",
    run: ({ S, around }) => {
      around.venc_segments_drop = (args, go) => go({ id: S.queue.items.at(-1).id });
    },
    scene: DROP,
    want: "แถบใต้แถวหาย เรื่องยังอยู่ในคิว",
  },
  {
    name: "ลบไม่ได้แต่บอกว่าลบแล้ว",
    run: ({ around }) => {
      around.venc_segments_drop = (args, go) => go().catch(() => null);
    },
    scene: DROP,
    want: "บอกเหตุที่ลบไม่ได้",
  },
  // ---------- หน้าตา
  { name: "บรรทัดเหตุผลไม่มีไอคอน", css: ".seg-line > svg { display: none !important; }", scene: LOOK, want: "ไอคอนครบ" },
  {
    name: "แถบใต้แถวกลืนพื้นในโทนมืด",
    css: ".seg-kept, .seg-kept * { color: transparent !important; }",
    scene: NIGHT,
    want: "อ่านออก",
  },
  { name: "ข้อความใต้แถวดันปุ่มล้น", css: ".seg-kept > span { min-width: 640px !important; }", scene: LOOK, want: "ไม่ล้น" },
];
export const redAll = () => proveRed("scripts/check-encode-segment.mjs", CASES);
