// แบบที่ทำพังเพื่อพิสูจน์ว่า check-scene-join.mjs แดงจริง (แผน encode ชั้น 2.5) · ไม่แตะไฟล์จริง
// ทำพังที่รอยต่อระหว่างหน้าจอกับ Rust จำลอง แก้คำสั่งที่ส่งหรือคำตอบที่ได้ แล้วหน้าจอจะผิดแบบเดียวกับที่เขียนโค้ดผิด · css ใส่หลังเปิดหน้า
// จึงใช้ได้โดยไม่ผูกกับชื่อไฟล์ของหน้าจอ แก้โครงหน้าจอแล้วไม่ต้องตามแก้ที่นี่

/** ดักคำสั่งเดียว · body ใช้ a ค่าที่ส่ง กับ next(a) ส่งต่อ คืนคำตอบที่หน้าจอจะได้ */
const bridge = (cmd, body) => `(() => {
  const b = window.__TAURI_INTERNALS__, real = b.invoke;
  b.invoke = async (c, a) => {
    if (c !== ${JSON.stringify(cmd)}) return real(c, a);
    const next = (x) => real(c, x);
    ${body}
  };
})()`;
const sceneFrames = "window.__scene.list().find((s) => s.id === a.ids[i]).frames";

/** หน้าต่างตัดฉาก */
const cutting = [
  {
    name: "ไม่บอกว่าเริ่มเร็วขึ้น",
    css: "[data-sc-early] { display: none !important; }",
    scene: "ตัด เลขก่อนกด",
    want: "บอกว่าเริ่มเร็วขึ้นกี่วินาที",
  },
  {
    name: "บอกวินาทีที่เริ่มเร็วขึ้นผิด",
    script: bridge("scene_cut_plan", "return (await next(a)).map((p) => ({ ...p, early: p.early / 2 }));"),
    scene: "ตัด เลขก่อนกด",
    want: "บอกว่าเริ่มเร็วขึ้นกี่วินาที",
  },
  {
    name: "บอกเฟรมของฉาก ไม่ใช่เฟรมที่จะอยู่ในไฟล์",
    script: bridge(
      "scene_cut_plan",
      `return (await next(a)).map((p, i) => ({ ...p, frames: ${sceneFrames}[1] - ${sceneFrames}[0] + 1 }));`,
    ),
    scene: "ตัด เลขก่อนกด",
    want: "ไม่เข้ารหัสใหม่ บอกจำนวนเฟรม",
  },
  {
    name: "จบช้าลงแล้วไม่บอก",
    css: "[data-sc-late] { display: none !important; }",
    scene: "ตัด จบช้าลง",
    want: "บอกว่าจบช้าลง",
  },
  {
    name: "เลือกเข้ารหัสใหม่แต่สั่งคัดลอก",
    script: bridge("scene_cut", "return next({ ...a, copy: true });"),
    scene: "ตัด เข้ารหัสใหม่",
    want: "ส่งแบบเข้ารหัสใหม่",
  },
  {
    name: "ส่งเข้าคิวโดยไม่บอกช่วง ได้ทั้งเรื่อง",
    script: bridge("scene_cut", "return next({ ...a, job: { ...a.job, cut: null } });"),
    scene: "ตัด เข้ารหัสใหม่",
    want: "ช่วงที่ตัดคือช่วงของฉากพอดี",
  },
  {
    name: "กดหยุดแล้วงานไม่หยุด",
    script: bridge("scene_stop", "return null;"),
    scene: "ตัด หยุด",
    want: "งานหยุดจริง",
  },
  {
    name: "ทำไม่สำเร็จแล้วเงียบ",
    css: "[data-sc-error] { display: none !important; }",
    scene: "ตัด หนังหาย",
    want: "หนังหายกลางทาง บอกเหตุ",
  },
  {
    name: "ยังไม่รู้ผลก็กดตัดได้",
    script: `setInterval(() => document.querySelectorAll("[data-sc-go]").forEach((e) => { e.removeAttribute("aria-disabled"); e.disabled = false; }), 5)`,
    scene: "ตัด ยังไม่รู้ผล",
    want: "กดตัดไม่ได้และบอกเหตุ",
  },
  {
    name: "คำตอบของฉากก่อนทับฉากที่เปิดอยู่",
    script: bridge(
      "scene_cut_plan",
      `const got = await next(a); return a.ids[0] === "named" ? [window.__join.truth("tiny")] : got;`,
    ),
    scene: "ตัด ยังไม่รู้ผล",
    want: "คำตอบของฉากก่อนไม่ทับ",
  },
  {
    name: "ลบฉากแล้วส่งไฟล์ลงถังขยะเสมอ",
    script: bridge("scene_remove", "return next({ ...a, trash: true });"),
    scene: "ลบฉากที่มีไฟล์",
    want: "ไม่ติ๊ก ไม่ส่งไฟล์ลงถังขยะ",
  },
];
/** รวมฉาก และรายการเล่นต่อกัน */
const joining = [
  {
    name: "บอกเหตุผลที่ต่อไม่ได้แค่ข้อแรก",
    script: bridge("scene_join_plan", "const got = await next(a); return { ...got, why: got.why.slice(0, 1) };"),
    scene: "รวม หลายเหตุผล",
    want: "เห็นครบทุกเหตุผล",
  },
  {
    name: "บอกชื่อฉากผิดตัว",
    script: bridge(
      "scene_join_plan",
      "const got = await next(a); return { ...got, why: got.why.map((w) => ({ ...w, id: a.ids[0] })) };",
    ),
    scene: "รวม ทุกเหตุผล",
    want: "บอกว่าฉากไหน",
  },
  {
    name: "ส่งลำดับตามเวลาในเรื่อง ไม่ใช่ลำดับที่เห็น",
    script: bridge(
      "scene_join",
      "const at = (id) => window.__scene.list().find((s) => s.id === id).from; return next({ ...a, ids: [...a.ids].sort((x, y) => at(x) - at(y)) });",
    ),
    scene: "รวม สลับลำดับ",
    want: "ส่งลำดับที่เห็น",
  },
  {
    name: "เสียงรอยต่อที่ตั้งไว้ไม่ไปกับคำสั่ง",
    script: bridge("scene_join", "return next({ ...a, joins: a.joins.map((j) => ({ ...j, fade: 0 })) });"),
    scene: "รวม เสียงรอยต่อ",
    want: "ปรับรอยแรกรอยเดียว",
  },
  {
    name: "แถวเยอะแล้วปุ่มรวมตกขอบจอ",
    css: "[data-sc-join] :has([data-sc-join-row]) { overflow: visible !important; flex: none !important; height: auto !important; max-height: none !important; }",
    scene: "รวม แถวเยอะ",
    want: "ปุ่มรวมยังอยู่ในจอ",
  },
  {
    name: "รายการที่บันทึกไม่ลงไฟล์",
    script: bridge(
      "scene_list_save",
      `const got = await next(a); localStorage.removeItem("sim-scene-lists"); return got;`,
    ),
    scene: "รายการ บันทึก",
    want: "รายการยังอยู่",
  },
  {
    name: "เล่นฉากถัดไปแต่ภาพไปผิดที่",
    script: bridge("mpv_watch_seek", "return next(a.t > 30 ? { ...a, t: 100 } : a);"),
    scene: "รายการ เล่นต่อกัน",
    want: "ภาพอยู่ในฉากจริง",
  },
  {
    name: "ข้ามหนังที่หายแล้วไม่บอก",
    css: "[data-sc-skip] { display: none !important; }",
    scene: "รายการ หนังหาย",
    want: "บอกว่าข้ามฉากไหน",
  },
];
/** หน้าตา และบั๊กที่เจอระหว่างทำ */
const looks = [
  {
    name: "สลับวิธีแล้วกรอบหน้าต่างเปลี่ยนขนาด",
    css: `[role=dialog]:has([data-sc-cut] [data-sc-how="copy"]:is([aria-pressed="true"], [aria-checked="true"])) { min-height: 700px !important; }`,
    scene: "หน้าตา ตัด 1280",
    want: "กรอบไม่เปลี่ยนขนาด",
  },
  {
    // เจอจริงตอนเพิ่มบรรทัดจบช้าลง
    name: "เนื้อหาหน้าต่างตัดชิดแถบปุ่ม",
    css: "[role=dialog] :has(> [data-sc-go]) { margin-top: -14px !important; }",
    scene: "หน้าตา ตัด 1280",
    want: "เนื้อหาไม่ชิดแถบปุ่ม",
  },
  {
    name: "ปุ่มรวมล้นขอบแผง",
    css: "[data-sc-join] [data-sc-go] { position: relative; left: 260px; }",
    scene: "หน้าตา รวม 1280",
    want: "ไม่ล้น",
  },
  {
    name: "ปุ่มตัดไม่มีไอคอน",
    css: "[role=dialog]:has([data-sc-cut]) [data-sc-go] svg { display: none !important; }",
    scene: "หน้าตา ตัด 1280",
    want: "ไอคอนครบ",
  },
  {
    name: "โทนมืด ตัวหนังสือใช้สีเข้มตายตัว",
    // รหัสสีล้วนโดนตัวแปลงโทนกลับให้เอง ต้องเป็นสีผสม
    css: "[data-sc-frames], [data-sc-frames] * { color: color-mix(in srgb, #000 75%, var(--win)) !important; }",
    scene: "หน้าตา ตัด 1280 มืด",
    want: "ตัวหนังสืออ่านออก",
  },
  {
    name: "เลขกับหน่วยขาดบรรทัด",
    file: "src/pages/scene/make/Reason.tsx",
    from: 'className="nobr"',
    to: 'className=""',
    scene: "ตัวเลขไม่ขาด",
    want: "ตัวเลขกับหน่วยอยู่บรรทัดเดียวกันทุกคู่",
  },
  {
    name: "เปลี่ยนไฟล์แล้วจอว่าง",
    file: "src/pages/scene/join/usePlayRow.ts",
    from: "setCover(await coverOf(s));",
    to: "await coverOf(s);",
    scene: "เล่นข้ามเรื่อง",
    want: "มีภาพคลุมที่โหลดแล้ว",
  },
  {
    name: "เสียงรอยต่อยาวเกินฉากได้",
    file: "src/pages/scene/join/useJoin.ts",
    from: "fade: Math.min(seam.fade, caps[i]!)",
    to: "fade: seam.fade",
    scene: "รูปโค้ง",
    want: "แต่ละรอยได้เท่าที่ยาวได้",
  },
  {
    name: "แถบภาพขึ้นเฟรมนอกฉาก",
    file: "src/pages/scene/cut/CutFilm.tsx",
    from: '{ kind: "take" as const, from: s.from,',
    to: '{ kind: "take" as const, from: s.from - 0.5,',
    scene: "แถบภาพ",
    want: "ส่วนที่เป็นฉากมีแต่เฟรมในฉาก",
  },
  {
    name: "แก้รายการแล้วไม่บันทึกเอง",
    file: "src/pages/scene/join/useJoinList.ts",
    from: "if (list) keepList({ ...list, scenes: next, joins });",
    to: "if (list) setList({ ...list, scenes: next, joins });",
    scene: "ชื่อรายการ",
    want: "รอยต่อของรายการบันทึกเอง",
  },
  {
    name: "เข้ารหัสใหม่แล้วไม่บอกว่าไม่มีซับ",
    file: "src/pages/scene/join/JoinGain.tsx",
    from: "ตรงเฟรมทุกฉาก ไฟล์นี้ไม่มีซับกับบท",
    to: "ทุกฉากเริ่มและจบตรงเฟรมที่เลือก",
    scene: "รูปโค้ง",
    want: "บอกก่อนกดว่าไฟล์ไม่มีซับ",
  },
  {
    name: "เปิดเรื่องอื่นแล้วยังเล่นต่อกันอยู่",
    file: "src/pages/scene/join/usePlayRow.ts",
    from: "    if (!cur || !there) return;\n    // เปิดเรื่องอื่นเอง หรือย้อนออกไปก่อนต้นฉาก เลิกเล่นต่อกัน\n    if (w.movie !== cur.file.path || w.posMs",
    to: "    if (!cur || !there || w.movie !== cur.file.path) return;\n    if (w.posMs",
    scene: "เปิดเรื่องอื่นระหว่างเล่น",
    want: "เลิกเล่นต่อกัน",
  },
  {
    name: "ที่ติ๊กไว้ของอีกคลังยังเห็น",
    file: "src/pages/scene/join/useJoinList.ts",
    from: "  return adult ? grown : plain;",
    to: "  return plain ?? grown;",
    scene: "ติ๊กแยกสองคลัง",
    want: "ไม่มีของที่ติ๊กไว้",
  },
  {
    name: "รายการของคลังผู้ใหญ่ขึ้นตอนเปิดหนังทั่วไป",
    file: "src/pages/scene/join/SceneLists.tsx",
    from: "lists.filter((l) => isGrown(l) === side.adult)",
    to: "lists.filter((l) => isGrown(l) || !side.adult)",
    scene: "รายการของสองคลัง",
    want: "มีรายการเดียว",
  },
];
export const joinCases = [...cutting, ...joining, ...looks];
