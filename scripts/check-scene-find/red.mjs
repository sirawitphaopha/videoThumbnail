// แบบที่ทำพังเพื่อพิสูจน์ว่า check-scene-find.mjs แดงจริง (แผน encode ชั้น 2.6) · ไม่แตะไฟล์จริง
// ทำพังที่รอยต่อระหว่างหน้าจอกับ Rust จำลอง หรือด้วย css แบบเดียวกับ check-scene-join/red.mjs จึงไม่ผูกกับชื่อไฟล์ของหน้าจอ แก้โครงหน้าจอแล้วไม่ต้องตามแก้ที่นี่
import { HARBOR_FILM, SECRET } from "./sim-films.mjs";

/** ดักคำสั่งเดียว · body ใช้ a ค่าที่ส่ง กับ next(a) ส่งต่อ คืนคำตอบที่หน้าจอจะได้ */
const bridge = (cmd, body) => `(() => {
  const b = window.__TAURI_INTERNALS__, real = b.invoke;
  b.invoke = async (c, a) => {
    if (c !== ${JSON.stringify(cmd)}) return real(c, a);
    const next = (x) => real(c, x);
    ${body}
  };
})()`;
const find = (body) => bridge("scene_lines_find", body),
  /** แก้ทุกประโยคที่ตอบกลับ */
  hits = (change) => find(`const got = await next(a); return { ...got, hits: got.hits.map((h) => (${change})) };`),
  /** หน้าจอถามฉากกับแท็กไว้ตั้งแต่ก่อนทำพัง บอกให้ถามใหม่ */
  again = 'window.__emit("scenes", null);',
  /** แก้รายการฉากที่ถามทั้งคลัง ฉากของเรื่องที่เปิดอยู่ไม่แตะ */
  whole = (change) =>
    `${bridge(
      "scene_list",
      `const got = await next(a); return a.path || a.movie ? got : { ...got, items: (${change})(got.items) };`,
    )}; ${again}`,
  hide = (css) => `${css} { display: none !important; }`;

const seamCases = [
  {
    name: "ประโยคช้าไปหนึ่งวินาที",
    script: hits("{ ...h, from: h.from + 1 }"),
    scene: "ค้น เรื่องนี้",
    want: "ภาพไปตรงประโยค",
  },
  {
    name: "เลือกเรื่องนี้แต่ค้นทั้งคลัง",
    script: find("return next({ ...a, scope: null });"),
    scene: "ค้น เรื่องนี้",
    want: "คำไทย เรื่องนี้ ขึ้นครบ",
  },
  {
    name: "ไม่ไฮไลต์คำที่เจอ",
    script: hits("{ ...h, parts: h.parts.map((p) => ({ ...p, hit: false })) }"),
    scene: "ค้น เรื่องนี้",
    want: "ไฮไลต์คำที่เจอ",
  },
  {
    name: "ผลของคลังผู้ใหญ่ปนมาในคลังทั่วไป",
    script: find(
      "const [x, y] = [await next(a), await next({ ...a, adult: true })]; return { ...x, hits: [...x.hits, ...y.hits] };",
    ),
    scene: "ค้น สองคลัง",
    want: "ไม่มีของคลังผู้ใหญ่บนจอ",
  },
  {
    name: "เปลี่ยนคลังแล้วยังถามคลังเดิม",
    script: find("return next({ ...a, adult: false });"),
    scene: "ค้น สองคลัง",
    want: "ผลเป็นของคลังผู้ใหญ่ทั้งหมด",
  },
  {
    name: "ผลเก่ามาทีหลังทับผลใหม่",
    script: find(
      `if (a.q !== "ดาว") return next(a);
    return next({ ...a, q: "ทะเล" });`,
    ),
    scene: "ค้น พิมพ์เร็ว",
    want: "คำที่พิมพ์ทีหลัง",
  },
  {
    name: "แปลงแป้นให้แล้วไม่บอก",
    css: hide("[data-sf-used]"),
    scene: "ค้น ลืมสลับแป้น",
    want: "บอกคำที่ใช้ค้นจริง",
  },
  {
    name: "อ่านไม่ครบแต่บอกว่าไม่พบ",
    script: find('return { ...(await next(a)), state: "ready", waiting: 0 };'),
    scene: "ดัชนี ยังไม่ครบ",
    want: "ไม่มีป้ายไม่พบ",
  },
  {
    name: "นับรวมเรื่องของอีกคลัง",
    // ตัวเลขมาได้สองทาง ถามเอง กับมากับเหตุการณ์
    script: `${bridge(
      "scene_lines_state",
      "const got = await next(a); return { ...got, regular: { ...got.regular, total: got.regular.total + got.adult.total } };",
    )};
    const emit = window.__emit;
    window.__emit = (event, p) => emit(event, event === "scene-lines" ? { ...p, total: p.total + 3 } : p);
    window.__emit("scene-lines", { adult: false, path: null, done: 3, total: 5 });`,
    scene: "ดัชนี ยังไม่ครบ",
    want: "บอกว่าอ่านแล้วกี่เรื่องจากกี่เรื่อง",
  },
  {
    name: "ไฟล์ซับเปลี่ยนแล้วผลค้างของเดิม",
    script: 'const emit = window.__emit; window.__emit = (event, p) => event !== "scene-lines" && emit(event, p);',
    scene: "ดัชนี ไฟล์ซับเปลี่ยน",
    want: "ประโยคเก่าหายทันที",
  },
  {
    name: "ซับภาพแล้วไม่มีทางไปหน้า OCR",
    css: hide("[data-sf-ocr]"),
    scene: "ดัชนี เรื่องที่ค้นไม่ได้",
    want: "ทำไม่จบ",
  },
  {
    name: "เรื่องไม่มีซับบอกแค่ว่าไม่พบ",
    script: find('const got = await next(a); return got.state === "none" ? { ...got, state: "ready" } : got;'),
    scene: "ดัชนี เรื่องที่ค้นไม่ได้",
    want: "บอกถูกว่าค้นไม่ได้เพราะอะไร",
  },
  {
    name: "ฉากหายไปเฟรมสุดท้ายของประโยค",
    script: bridge("scene_add", "return next({ ...a, frames: [a.frames[0], a.frames[1] - 1] });"),
    scene: "ฉาก ตั้งจากประโยค",
    want: "ฉากเริ่มกับจบตรงประโยค",
  },
  {
    name: "ติ๊กขยายแล้วไม่ขยาย",
    script: `addEventListener("click", (e) => { if (e.target.closest("[data-sf-snap]")) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
      document.addEventListener("change", (e) => e.target.matches?.("[data-sf-snap]") && e.stopImmediatePropagation(), true);`,
    scene: "ฉาก ขยายไปจุดเปลี่ยนฉาก",
    want: "ขยายไปจุดเปลี่ยนฉากใกล้สุด",
  },
  {
    name: "เล่นแค่ฉากของเรื่องแรก",
    script: whole("(items) => items.filter((s) => s.file.path === items[0].file.path)"),
    scene: "แท็ก เล่นครบ",
    want: "ครบทุกฉาก ไม่ซ้ำ",
  },
  {
    name: "ฉากที่กดหัวใจของเรื่องหนึ่งเล่นซ้ำ",
    script: whole("(items) => [...items, ...items.filter((s) => s.liked)]"),
    scene: "แท็ก หัวใจ",
    want: "เล่นรอบเดียว",
  },
  {
    name: "แท็กของคลังผู้ใหญ่ขึ้นในคลังทั่วไป",
    // หน้าจอนับแท็กจากฉากเองก็ได้ ถาม scene_tags ก็ได้ ทำพังทั้งสองทาง
    script: `${bridge(
      "scene_tags",
      `const got = await next(a); return { ...got, tags: [...got.tags, { name: ${JSON.stringify(`${SECRET}แท็ก`)}, used: 1 }] };`,
    )}; ${whole(`(items) => items.map((s) => (s.id === "n1" ? { ...s, tags: [...s.tags, ${JSON.stringify(`${SECRET}แท็ก`)}] } : s))`)}`,
    scene: "แท็ก เล่นครบ",
    want: "มีแต่ของคลังนี้",
  },
  {
    name: "เปิดเรื่องถัดไปแล้วภาพไปผิดที่",
    script: bridge("mpv_watch_open", "return next({ ...a, req: { ...a.req, t0: a.req.t0 + 50 } });"),
    scene: "แท็ก เล่นครบ",
    want: "ภาพอยู่ในฉากจริง",
  },
  {
    name: "ข้ามหนังที่หายแล้วไม่บอก",
    css: hide("[data-sf-lost]"),
    scene: "แท็ก หัวใจ",
    want: "บอกว่าข้ามกี่ฉาก",
  },
  {
    name: "กดสุ่มแล้วลำดับเดิม",
    script: "Math.random = () => 0.999999;",
    scene: "แท็ก ข้ามและสุ่ม",
    want: "สุ่มแล้วลำดับเปลี่ยน",
  },
  {
    name: "ปิดแล้วตัวเล่นค้างที่เรื่องอื่น",
    script: `addEventListener("click", (e) => e.target.closest("[data-sf-stop]") && setInterval(() => window.__watchOpen(${JSON.stringify(HARBOR_FILM.path)}, null, 9000), 20), true);`,
    scene: "แท็ก ปิดและเก็บ",
    want: "ตัวเล่นกลับเรื่องเดิมเวลาเดิม",
  },
  {
    name: "ป้ายภาษาไม่มีไอคอน",
    css: hide("[data-sf-lang] svg"),
    scene: "หน้าตา ค้น 1280",
    want: "เจอ ไอคอนครบ",
  },
  {
    name: "ช่องค้นไม่มีแว่นขยาย",
    css: hide("[data-sf-lines] :has(> [data-sf-q]) svg, [data-sf-lines] :has([data-sf-q]) > svg"),
    scene: "หน้าตา ค้น 1280",
    want: "ช่องค้นมีแว่นขยาย",
  },
  {
    name: "โทนมืด ประโยคใช้สีเข้มตายตัว",
    // รหัสสีล้วนโดนตัวแปลงโทนกลับให้เอง ต้องเป็นสีผสม
    css: "[data-sf-hit], [data-sf-hit] * { color: color-mix(in srgb, #000 75%, var(--win)) !important; }",
    scene: "หน้าตา ค้น 1280 มืด",
    want: "ตัวหนังสืออ่านออก",
  },
  {
    // ยังอยู่ในแผงขวาแต่หลุดจากแถบ ข้อวัดกลางจับไม่ได้ จึงเพิ่มข้อวัดในตัวตรวจนี้เอง
    name: "ปุ่มของแถบตอนเล่นหลุดจากแถบ",
    css: "[data-sf-player] [data-sf-stop] { position: relative; top: 60px; }",
    scene: "หน้าตา แท็ก 1280",
    want: "กำลังเล่น ทุกชิ้นอยู่ในกรอบ",
  },
];

/** ผูกกับโค้ดของหน้าจอ จุดที่จะทำพังย้ายไฟล์แล้วตัวตรวจบอกเองว่าหาไม่เจอ */
const screenCases = [
  {
    name: "เปิดฉากเองระหว่างเล่นแล้วยังเล่นต่อกันอยู่",
    file: "src/pages/scene/useScenePage.ts",
    from: "row.leave();\n      arrival.open(s);",
    to: "arrival.open(s);",
    scene: "เปิดอย่างอื่นระหว่างเล่น",
    want: "กดฉากบนเส้นเวลา",
  },
  {
    name: "หยุดระหว่างเปิดเรื่องถัดไปแล้วเล่นเอง",
    file: "src/pages/scene/find/useTagPlay.ts",
    from: "watchOpen(path, id, ms, false, !ms);",
    to: "watchOpen(path, id, ms, true, !ms);",
    scene: "แท็ก ปิดและเก็บ",
    want: "กลับเรื่องเดิมเวลาเดิม",
  },
  {
    // เจอจากภาพตอนทำหน้าจอชั้น 2.6
    name: "โทนมืด คำที่เจอใช้สีกลางของโปรแกรม",
    css: ".sf-go .hl { background: #fbe9ef !important; color: #875666 !important; }",
    scene: "คำที่เจอเห็นชัด มืด",
    want: "คำที่เจอ",
  },
  {
    name: "รายการที่บันทึกของคลังผู้ใหญ่ขึ้นตอนเปิดหนังทั่วไป",
    file: "src/pages/scene/join/SceneLists.tsx",
    from: "lists.filter((l) => isGrown(l) === side.adult)",
    to: "lists.filter((l) => isGrown(l) || !side.adult)",
    scene: "สองคลัง",
    want: "รายการของคลังทั่วไป",
  },
];
export const findCases = [...seamCases, ...screenCases];
