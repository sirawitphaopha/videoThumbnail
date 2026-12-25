// แบบที่ทำพังเพื่อพิสูจน์ว่า check-encode-shelf.mjs แดงจริง (BUGS ข้อ 1105) · ไฟล์จริงไม่ถูกแตะ วิธีทำพังอยู่ check-encode/red-mirror.mjs
// css เติมท้ายสไตล์ของหน้า · hurt คือสคริปต์ที่ลงในหน้าก่อนเข้าชั้นไฟล์ที่แปลง ไม่ผูกกับข้อความในโค้ด หน้าจอเขียนใหม่แล้วยังพิสูจน์ได้ · file from to แก้จุดเดียวในชุดที่รวม
// scene คือฉากที่ต้องจับได้ want คือคำในข้อที่ต้องแดง
import { proveRed } from "../check-encode/red-mirror.mjs";

/** แก้ค่าที่หน้าจอส่งก่อนถึง Rust จำลอง */
const sends = (cmd, change) =>
  `{ const { commands } = window.__enc, was = commands.${cmd}; commands.${cmd} = (a) => { (${change})(a); return was(a); }; }`;
/** แก้คำตอบของ Rust จำลองก่อนถึงหน้าจอ เหมือนหน้าจออ่านช่องผิด */
const hears = (cmd, change) =>
  `{ const { commands } = window.__enc, was = commands.${cmd}; commands.${cmd} = async (a) => { const r = structuredClone(await was(a)); (${change})(r); return r; }; }`;
/** ทำบางอย่างทุกครั้งที่หน้าเปลี่ยน */
const always = (run) =>
  `new MutationObserver(() => { ${run} }).observe(document, { childList: true, subtree: true, characterData: true, attributes: true });`;
/** กดปุ่มนี้แล้วสั่ง Rust ทันที ไม่ถามก่อน */
const rushes = (css, cmd, args) =>
  `addEventListener("click", (e) => { if (e.target.closest(${JSON.stringify(css)})) window.__TAURI_INTERNALS__.invoke("${cmd}", ${args}); }, true);`;

const IMG =
  "[data-es-card] .cover img { position: absolute !important; inset: 0; width: 100% !important; height: 100% !important;";

export const CASES = [
  {
    name: "หน้าผู้ใหญ่ถามรายการของคลังทั่วไป",
    hurt: sends("venc_shelf", "(a) => { a.adult = false; }"),
    scene: "สองหน้า",
    want: "หน้าผู้ใหญ่ขึ้นเฉพาะของผู้ใหญ่",
  },
  {
    name: "กลับเข้าหน้าแล้วเด้งไปบนสุด",
    hurt: `addEventListener("click", (e) => { if (e.target.closest('[data-nav="encshelf"]')) setTimeout(() => window.__shelf.scroller()?.scrollTo(0, 0), 20); }, true);`,
    scene: "สองหน้า",
    want: "กลับมาแล้วเห็นการ์ดใบเดิม",
  },
  {
    name: "ปกถูกบีบให้เต็มช่อง",
    css: `${IMG} object-fit: fill !important; }`,
    scene: "หน้าตาทั่วไป สว่าง",
    want: "ไม่มีปกถูกบีบ",
  },
  {
    name: "ปกถูกตัดขอบ",
    css: `${IMG} object-fit: cover !important; }`,
    scene: "หน้าตาผู้ใหญ่ สว่าง",
    want: "ไม่มีปกถูกตัดขอบ",
  },
  {
    name: "คอลัมน์ของแถวที่สองเยื้อง",
    css: '[data-es-card$="-again"] { position: relative; left: 5px; }',
    scene: "หน้าตาทั่วไป สว่าง",
    want: "คอลัมน์ตรงทุกแถว",
  },
  {
    name: "การ์ดของไฟล์ที่หายจางจนอ่านไม่ออก",
    css: '[data-es-card]:not([data-here="yes"]) { opacity: 0.3 !important; }',
    scene: "หน้าตาทั่วไป สว่าง",
    want: "การ์ดจางยังอ่านออก",
  },
  {
    name: "ไฟล์ที่ใหญ่ขึ้นเขียนว่าเล็กลง",
    hurt: always(
      `for (const e of document.querySelectorAll("[data-es-size-line] *")) if (!e.children.length && e.textContent.includes("ใหญ่ขึ้น")) e.textContent = e.textContent.replace("ใหญ่ขึ้น", "เล็กลง");`,
    ),
    scene: "ใต้ปกและหัวหน้า",
    want: "บอกตรง ๆ ว่าใหญ่ขึ้น",
  },
  {
    name: "ไฟล์ที่ใหญ่ขึ้นใช้ไอคอนเส้นลง",
    file: "src/pages/encode/shelf/madeMarks.tsx",
    from: "saved < 0 ? IcGrew",
    to: "saved < 0 ? IcCap",
    scene: "แผงทุกแบบ",
    want: "ไอคอนหน้าขนาดเป็นเส้นขึ้น",
  },
  {
    name: "ประหยัดรวมนับไฟล์ที่หายไปแล้ว",
    hurt: hears("venc_shelf", '(r) => { for (const x of r.items) if (x.away === "gone") x.here = true; }'),
    scene: "ใต้ปกและหัวหน้า",
    want: "ประหยัดไป",
  },
  {
    name: "ไดรฟ์ไม่ได้ต่ออยู่เขียนว่าไฟล์หาย",
    hurt: hears("venc_shelf", '(r) => { for (const x of r.items) if (x.away === "drive") x.away = "gone"; }'),
    scene: "ใต้ปกและหัวหน้า",
    want: "บอกว่าไดรฟ์ไม่ได้ต่ออยู่ ไม่ใช่ไฟล์หาย",
  },
  {
    name: "เรียงชื่อกลับทาง",
    file: "src/lib/encode/shelf.ts",
    from: "thai.compare(a.title, b.title)",
    to: "thai.compare(b.title, a.title)",
    scene: "ค้น เรียง กรอง",
    want: "เรียง ชื่อ ก–ฮ ถูกทุกคู่",
  },
  {
    name: "อ่านรายการไม่ได้แต่ขึ้นเหมือนยังไม่เคยแปลง",
    hurt: hears("venc_shelf", "(r) => { r.broken = null; }"),
    scene: "อ่านไม่ได้",
    want: "อ่านรายการไม่ได้ broken",
  },
  {
    name: "ไฟล์หายแล้วปุ่มเปิดดูยังกดได้",
    hurt: always(
      `document.querySelectorAll('[data-es-act="play"][aria-disabled]').forEach((e) => e.removeAttribute("aria-disabled"));`,
    ),
    scene: "ปุ่มและเหตุผล",
    want: "ปุ่มที่ต้องใช้ไฟล์กดไม่ได้",
  },
  {
    name: "ปุ่มใช้ค่าชุดนี้ไม่มีไอคอน",
    css: '[data-es-act="use"] svg { display: none !important; }',
    scene: "ปุ่มและเหตุผล",
    want: "ไอคอนครบทุกจุด",
  },
  {
    name: "ส่งลงถังขยะโดยไม่ถาม",
    hurt: rushes('[data-mm="trash"]', "venc_shelf_trash", '{ ids: ["enc-n-small"] }'),
    scene: "เอาออกและทิ้ง",
    want: "ยกเลิกแล้วไม่มีอะไรถูกส่ง",
  },
  {
    name: "แปลงใหม่เอาไฟล์ที่แปลงแล้วมาแปลงซ้ำ",
    hurt: sends(
      "venc_queue_add",
      '() => { const { args } = window.__enc.calls.findLast((c) => c.cmd === "venc_queue_add"); for (const f of args.files) f.path = f.path.replace("D:\\\\หนัง\\\\", "D:\\\\Medikammer Encode\\\\"); }',
    ),
    scene: "ปุ่มที่พาไปหน้าอื่น",
    want: "ใส่ต้นฉบับ ไม่ใช่ไฟล์ที่แปลง",
  },
  {
    name: "คัดลอกคำสั่งได้แค่ครึ่งเดียว",
    hurt: "{ const c = navigator.clipboard, was = c.writeText.bind(c); c.writeText = (s) => was(s.slice(0, s.length / 2)); }",
    scene: "แผงรายละเอียด",
    want: "กดคัดลอกแล้วได้คำสั่งครบ",
  },
  {
    name: "คำตอบของเรื่องก่อนหน้ามาทับเรื่องใหม่",
    hurt: `{ const { commands } = window.__enc, was = commands.venc_shelf_more; commands.venc_shelf_more = async (a) => { const r = await was(a); setTimeout(() => { const e = document.querySelector("[data-es-cmd] p"); if (e) e.firstChild.data = r.commands[0]; }, 30); return r; }; }`,
    scene: "เปิดปิดแผง",
    want: "ไม่ทับเรื่องที่สอง",
  },
  {
    name: "ชั้นหนังไม่มีป้าย Encode",
    css: "[data-encode-tag] { display: none !important; }",
    scene: "ขึ้นชั้นและเอาลง",
    want: "ใต้ปกมีป้ายสองชิ้น",
  },
  {
    name: "ลบปกทั้งหมดโดยไม่ถาม",
    hurt: rushes("[data-fullcover-all]", "venc_covers_full_clear", "{ unused: false }"),
    scene: "ปกเต็มในตั้งค่า",
    want: "ลบทั้งหมด เลิกแล้วไม่ลบอะไร",
  },
  {
    name: "พันรายการวาดครบทุกใบ",
    file: "src/lib/nearRows.ts",
    from: "return [Math.min(range[0], count), range[1]];",
    to: "return [0, count];",
    scene: "พันรายการ วาด",
    want: "วาดเฉพาะใกล้จอ",
  },
  {
    name: "เลื่อนเร็วแล้วแถวขึ้นไม่ทัน",
    file: "src/lib/nearRows.ts",
    from: 'if (how === "now") flushSync(() => put(see));',
    to: 'if (how === "now") setTimeout(() => put(see), 400);',
    scene: "พันรายการ วาด",
    want: "ไม่มีช่องโหว่",
  },
  {
    name: "มีปุ่มใหม่ที่ไม่มีใครกด",
    hurt: always(
      `const page = document.querySelector("[data-encshelf]"); if (page && !page.querySelector("[data-es-forgotten]")) page.insertAdjacentHTML("beforeend", '<button data-es-forgotten>ใหม่</button>');`,
    ),
    want: "กดแล้วครบทุกอย่างที่เห็น",
  },
  {
    name: "ใบตรวจขึ้นว่าครบทั้งที่ซับหาย",
    hurt: hears(
      "venc_shelf_more",
      '(r) => { for (const row of r.proof) if (row.verdict === "lost") row.verdict = "whole"; }',
    ),
    scene: "ใบตรวจ",
    want: "แถวที่หายบอกทั้งสองเลข",
  },
  {
    name: "ใบตรวจไม่เตือนให้เก็บต้นฉบับ",
    css: "[data-es-short] { display: none !important; }",
    scene: "ใบตรวจ",
    want: "บอกว่าอะไรไม่ครบและให้เก็บต้นฉบับ",
  },
  {
    name: "ช่องเมนูเตี้ยลงแล้วไม่เลื่อนตาม",
    file: "src/components/Sidebar.tsx",
    from: "size.observe(box);",
    to: "",
    scene: "เมนูซ้าย",
    want: "เห็นเต็มปุ่ม",
  },
];

export const redAll = () => proveRed("scripts/check-encode-shelf.mjs", CASES);
