// part-2 · ส่วนหนึ่งของ check-link.mjs บรรทัด 327 ถึง 652 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import {
  DL,
  IMG,
  MOV,
  SRC,
  c,
  check,
  clickIn,
  existsSync,
  hashes,
  imgHash0,
  inv,
  join,
  mineRows,
  movieHash0,
  moviePoster,
  nav,
  q,
  readdirSync,
  rowSel,
  sha,
  shot,
  sleep,
  stateNow,
  statusOf,
  waitFor,
  writeFileSync,
} from "./part-1.mjs";

check(
  "ยกเลิกแล้วคลังไม่เหลือปกจับคู่",
  ((await inv("get_library")).movies.find((m) => m.path.includes("ดาวเหนือ.2023")).linked ?? []).length === 0,
);

/* ---------- ชื่อชน ---------- */
// รูปต้นทาง Harbor เป็น PNG · ไฟล์ข้างหนังจึงเป็น -poster.png (ชนิดไฟล์ตามต้นทาง)
const harbor = join(MOV, "Harbor.Lights.2021.2160p.WEB-DL-poster.png");
writeFileSync(harbor, "ไฟล์ของคนอื่น");
const harborSha = sha(harbor);
await clickIn("Harbor Lights (2021)", "[data-link-confirm]");
await waitFor(`return !!${rowSel("Harbor Lights (2021)")}?.querySelector('[data-link-error]')`);
check(
  "ชื่อชน ไม่เขียนทับ แถวบอกเหตุผล",
  sha(harbor) === harborSha &&
    (await q(
      `return ${rowSel("Harbor Lights (2021)")}.querySelector('[data-link-error]').textContent.includes('ไม่เขียนทับ')`,
    )),
);
await shot(
  "3-ชื่อชน.png",
  `[data-link-row="${(await stateNow()).rows.find((r) => r.title === "Harbor Lights (2021)").id.replace(/["\\]/g, "\\$&")}"]`,
);
await clickIn("Harbor Lights (2021)", "[data-link-toapp]");
await waitFor(`return !${rowSel("Harbor Lights (2021)")}?.querySelector('[data-link-error]')`);
await clickIn("Harbor Lights (2021)", "[data-link-confirm]");
await waitFor(`return ${rowSel("Harbor Lights (2021)")}?.dataset.linkStatus === 'saved'`);
const hm = (await inv("get_library")).movies.find((m) => m.path.includes("Harbor.Lights"));
check(
  "กดเก็บในโปรแกรมแทน สำเร็จ ไฟล์คนอื่นยังเหมือนเดิม",
  hm.linked[0].store === "app" && existsSync(hm.linked[0].file) && sha(harbor) === harborSha,
);

/* ---------- ยืนยันทั้งหมด ---------- */
await c.evaluate("document.querySelector('[data-link-confirm-all]').click()");
await waitFor(
  "return !document.querySelector('[data-link-progress]') && /รอยืนยัน 0 คู่/.test(document.querySelector('[data-link-count]')?.innerText)",
  60000,
);
const st = await stateNow();
const by = (s) =>
  mineRows(st)
    .filter((r) => r.status === s)
    .map((r) => r.title);
check(
  "ยืนยันทั้งหมด แถวที่มีรูปบันทึกหมด เหลือแถวไม่แน่ใจกับหาไม่เจอ",
  by("unsure").join() === "Iron Tide (2010)" && by("none").join() === "Paper Kites (2012)",
  JSON.stringify({ saved: by("saved").length, unsure: by("unsure"), none: by("none") }),
);
check("ที่ติ๊กออกก็ถูกยืนยัน เพราะกดยืนยันทั้งหมด", by("saved").includes("Tidal (2021)"));
check(
  "ได้ไฟล์ -poster ข้างหนังหลายเรื่อง",
  ["ดาวเหนือ.2023.1080p.BluRay.x265", "Iron Tide (2024)", "Tidal.2021.1080p", "Night.Bus.2020"].every((s) =>
    existsSync(moviePoster(s)),
  ),
);
// พี่กันเคาะ 10 พ.ย. 2569 รูปแนวนอนเป็นปกนอนอย่างเดียว ไม่ครอปเป็นปกตั้ง
check(
  "รูปแนวนอน ได้แค่ -landscape ไม่มี -poster",
  !existsSync(moviePoster("Silent.Orbit.2018")) && existsSync(join(MOV, "Silent.Orbit.2018-landscape.jpg")),
);
check(
  "ลากสองรูป ได้ทั้ง -poster และ -landscape",
  existsSync(moviePoster("Copper.Sky.2014")) && existsSync(join(MOV, "Copper.Sky.2014-landscape.jpg")),
);
check(
  "รูปข้างหนังชื่อถูกอยู่แล้ว ไม่คัดลอกซ้ำ",
  !existsSync(join(MOV, "Ember (2022)-poster (2).jpg")) &&
    sha(join(MOV, "Ember (2022)-poster.jpg")) === sha(join(SRC, "หนัง", "Ember (2022)-poster.jpg")),
);
const em = (await inv("get_library")).movies.find((m) => m.path.includes("Ember (2022)"));
check("รูปข้างหนังชื่อถูก ไม่นับเป็นของโปรแกรม", em.linked[0].owned === false);
const movieNow = Object.fromEntries(Object.keys(movieHash0).map((p) => [p, sha(p)]));
check("ไฟล์หนังทุกเรื่องเท่าเดิมทุกไบต์", JSON.stringify(movieNow) === JSON.stringify(movieHash0));
check("รูปต้นฉบับทุกรูปเท่าเดิมทุกไบต์", JSON.stringify(hashes(IMG)) === JSON.stringify(imgHash0));
check("ไม่มีไฟล์ชั่วคราวค้างข้างหนัง", !readdirSync(MOV).some((n) => /partial|\.old$/.test(n)));
// ดูแค่ว่าไม่มีตัวเลข · เมนูพับอยู่มีคำอังกฤษใต้ไอคอนด้วย (BUGS ข้อ 116) เทียบคำตรงตัวแล้วตกทั้งที่ไม่มีเลข (เจอ 15 พ.ย. 2569 หลัง check-stage1 ทิ้งเมนูพับไว้)
const navText = await q(
  "return [...document.querySelectorAll('.side .nav')].find(b => b.innerText.includes('จับคู่ปก'))?.innerText ?? ''",
);
check("เมนูซ้ายไม่มีเลขรอแล้ว", !!navText && !/\d/.test(navText), JSON.stringify(navText));
await shot("4-ยืนยันแล้ว.png", "[data-link-table]", 1100);

/* ---------- ปิดเปิดหน้าใหม่ แถวที่รอยังอยู่ ---------- */
await inv("link_pair", {
  id: st.rows.find((r) => r.title === "Paper Kites (2012)").id,
  paths: [join(IMG, "tidal_alt.jpg")],
  via: "board",
});
await c.evaluate("location.reload()");
await waitFor("return !!document.querySelector('.side .nav')");
await sleep(500);
await nav("จับคู่ปก");
await waitFor("return !!document.querySelector('[data-link-table]')");
check("เปิดหน้าใหม่ เจอตารางเลย คู่ที่รอยังอยู่", (await statusOf("Paper Kites (2012)")) === "manual");
check(
  "เปิดหน้าใหม่ แถวรูปข้างไฟล์หนังยังมีภาพเล็ก",
  (await stateNow()).rows.find((r) => r.title === "ฝนสุดท้ายของฤดู (2019)")?.tall?.thumb,
);
// หน้าต่างเล็กสุดของโปรแกรม ปุ่มต้องไม่ตกขอบ
await c.send("Emulation.setDeviceMetricsOverride", { width: 1024, height: 640, deviceScaleFactor: 1, mobile: false });
await sleep(400);
const clipped = await q(
  "const box = document.querySelector('[data-link-rows]').getBoundingClientRect(); return [...document.querySelectorAll('[data-link-row]')].slice(0, 6).flatMap(r => [...r.querySelectorAll('button')]).filter(b => b.getBoundingClientRect().right > box.right + 0.5).length",
);
check("หน้าต่างเล็กสุด 1024 ปุ่มในแถวไม่ตกขอบ", clipped === 0, clipped);
await c.send("Emulation.clearDeviceMetricsOverride");

/* ---------- ขั้น 4 กระดาน ---------- */
const stPK = (await stateNow()).rows.find((r) => r.title === "Paper Kites (2012)");
await inv("link_undo", { id: stPK.id });
await c.evaluate("location.reload()");
await waitFor("return !!document.querySelector('.side .nav')");
await sleep(500);
await nav("จับคู่ปก");
await waitFor("return !!document.querySelector('[data-link-goboard]')");
await c.evaluate("document.querySelector('[data-link-goboard]').click()");
await waitFor("return !!document.querySelector('[data-link-board]')");
await waitFor(
  `return !!document.querySelector('[data-board-title="Paper Kites (2012)"]') && document.querySelectorAll('[data-board-img]').length > 0`,
);
const titlesOnBoard = () =>
  q(
    "return [...document.querySelectorAll('[data-board-movie]')].filter(m => m.querySelector('.fn')?.textContent.includes('ชั้นจับคู่')).map(m => m.dataset.boardTitle)",
  );
const MT = (t) => `document.querySelector(${JSON.stringify(`[data-board-title="${t}"]`)})`;
const IM = (n) => `document.querySelector(${JSON.stringify(`[data-board-img="${n}"]`)})`;
check(
  "กระดานขึ้นเฉพาะเรื่องที่ยังไม่มีปกและไม่มีคู่รอ",
  JSON.stringify((await titlesOnBoard()).sort()) === JSON.stringify(["Iron Tide (2010)", "Paper Kites (2012)"]),
  JSON.stringify(await titlesOnBoard()),
);
check(
  "แถวหนังบอกโฟลเดอร์ของไฟล์",
  await q(
    `return [...document.querySelectorAll('[data-board-movie] .fn')].some((e) => e.textContent.includes(${JSON.stringify(MOV)}))`,
  ),
);
check(
  "หัวแผงรูปขึ้นโฟลเดอร์ พร้อมจำนวน",
  await q(
    `const t = document.querySelector('[data-board-img-folders] .pathline').textContent; return t.includes(${JSON.stringify(IMG)}) && t.includes('15 รูป')`,
  ),
);
check(
  "หัวแผงหนังขึ้นโฟลเดอร์ พร้อมจำนวน",
  await q(
    `const t = document.querySelector('[data-board-mv-folders] .pathline').textContent; return t.includes(${JSON.stringify(MOV)}) && t.includes('14 เรื่อง')`,
  ),
);
const pane = (name) =>
  q(
    `const b = document.querySelector('[data-board-pane="${name}"]').getBoundingClientRect(); return { x: (b.left + 40) * devicePixelRatio, y: (b.top + 12) * devicePixelRatio };`,
  );
const movieBox = (title) =>
  q(
    `const m = ${MT(title)}; m.scrollIntoView({ block: 'nearest' }); const b = m.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 };`,
  );
const boardDrop = (paths, p) => c.evaluate(`window.__boardDrop(${JSON.stringify(paths)}, ${p.x}, ${p.y})`);
const boardHover = (paths, p) => c.evaluate(`window.__boardHover(${p.x}, ${p.y}, ${JSON.stringify(paths)})`);
const rowNow = async (title) => (await stateNow()).rows.find((r) => r.title === title);
const sentOf = (title) => `return ${MT(title)}?.classList.contains('sent')`;
const notSent = (title) => `return !${MT(title)}?.classList.contains('sent')`;

// เพิ่มโฟลเดอร์รูปที่สอง · แถวยาวลงมา · ไฟล์ที่ไม่ใช่รูปไม่ขึ้น
const imgBefore = await q("return document.querySelectorAll('[data-board-img]').length");
await boardDrop([DL], await pane("images"));
await waitFor("return document.querySelectorAll('[data-board-img-folders] .pathline').length === 2");
await waitFor(`return document.querySelectorAll('[data-board-img]').length === ${imgBefore + 1}`);
// โฟลเดอร์นี้มี 3 รูป · copper-tall กับ copper-wide ถูกใช้กับ Copper Sky ไปแล้ว เหลือบนกระดานรูปเดียว
check(
  "เพิ่มโฟลเดอร์รูปที่สอง แถวโฟลเดอร์เป็น 2 รูปที่ยังไม่ใช้เพิ่ม 1 ไม่นับไฟล์ที่ไม่ใช่รูป",
  await q(
    `return document.querySelectorAll('[data-board-img]').length === ${imgBefore + 1} && !!${IM("ember-poster-hd.jpg")} && ![...document.querySelectorAll('[data-board-img]')].some(i => i.dataset.boardImg.endsWith('.txt'))`,
  ),
);
check(
  "หัวแผงนับรูปของโฟลเดอร์ที่สองครบ 3 รูป",
  await q(`return document.querySelectorAll('[data-board-img-folders] .pathline')[1].textContent.includes('3 รูป')`),
);

// กดรูปแล้วกดหนัง
await c.evaluate(`${IM("IMG_2031.jpg")}.click()`);
await waitFor(`return ${IM("IMG_2031.jpg")}.classList.contains('sel')`);
check(
  "กดรูป ขึ้นกรอบชมพู หนังบอกกดเพื่อใช้รูปที่เลือก",
  await q("return document.querySelector('[data-board-movie] .mvhint')?.textContent === 'กดเพื่อใช้รูปที่เลือก'"),
);
await c.evaluate(`${MT("Paper Kites (2012)")}.click()`);
await waitFor(sentOf("Paper Kites (2012)"));
const pk1 = await rowNow("Paper Kites (2012)");
check(
  "กดรูปแล้วกดหนัง 2 คลิก คู่ไปรอที่ตาราง ยังไม่บันทึก",
  pk1?.status === "manual" &&
    pk1?.tall?.name === "IMG_2031.jpg" &&
    pk1?.reason === "จับคู่เองบนกระดาน" &&
    !existsSync(moviePoster("Paper.Kites.2012")),
);
check(
  "แถวสีฟ้าบอกส่งไปรอยืนยัน มีปุ่มย้อน",
  await q(
    `const m = ${MT("Paper Kites (2012)")}; return m.textContent.includes('ไปรอยืนยันที่ตารางแล้ว') && !!m.querySelector('[data-board-undo]')`,
  ),
);
await waitFor(`return !${IM("IMG_2031.jpg")}`);
check("รูปที่ใช้แล้วหายจากแผงรูป", await q(`return !${IM("IMG_2031.jpg")}`));
await c.evaluate(`${MT("Paper Kites (2012)")}.querySelector('[data-board-undo]').click()`);
await waitFor(`return !!${IM("IMG_2031.jpg")}`);
check("กดย้อน รูปกลับมาที่แผงรูป แถวไม่มีรูป", !(await rowNow("Paper Kites (2012)"))?.tall);

// ลากรูปไปวางบนหนังในโปรแกรม
const imgBox = await q(
  `const m = ${IM("IMG_2031.jpg")}; m.scrollIntoView({ block: 'center' }); const b = m.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 };`,
);
await sleep(150);
const target = await movieBox("Paper Kites (2012)");
await c.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: imgBox.x, y: imgBox.y });
await c.send("Input.dispatchMouseEvent", {
  type: "mousePressed",
  x: imgBox.x,
  y: imgBox.y,
  button: "left",
  clickCount: 1,
  buttons: 1,
});
await c.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: imgBox.x + 30, y: imgBox.y + 10, buttons: 1 });
await c.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: target.x, y: target.y, buttons: 1 });
await sleep(250);
check(
  "ระหว่างลาก มีรูปตามเมาส์ ช่องหนังขึ้นปล่อยเมาส์",
  await q(
    `return !!document.querySelector('[data-board-ghost]') && ${MT("Paper Kites (2012)")}.textContent.includes('ปล่อยเมาส์เพื่อใช้รูปนี้')`,
  ),
);
await c.send("Input.dispatchMouseEvent", {
  type: "mouseReleased",
  x: target.x,
  y: target.y,
  button: "left",
  clickCount: 1,
});
await waitFor(sentOf("Paper Kites (2012)"));
check("ลากรูปไปวางบนหนังได้", (await rowNow("Paper Kites (2012)"))?.tall?.name === "IMG_2031.jpg");
await shot("5-กระดาน.png", "[data-link-board]", 900);
await c.evaluate(`${MT("Paper Kites (2012)")}.querySelector('[data-board-undo]').click()`);
await waitFor(`return !!${IM("IMG_2031.jpg")}`);

// ลากจาก Explorer มาวางบนหนัง
const pos = async (title) => {
  const b = await movieBox(title);
  const k = await q("return devicePixelRatio");
  return { x: b.x * k, y: b.y * k };
};
await boardHover([join(DL, "ember-poster-hd.jpg")], await pos("Iron Tide (2010)"));
await sleep(150);
check(
  "ลากจาก Explorer มาชี้บนหนัง ขึ้นปล่อยเมาส์พร้อมชื่อรูป",
  await q(
    `const m = ${MT("Iron Tide (2010)")}; return m.classList.contains('target') && m.textContent.includes('ember-poster-hd.jpg')`,
  ),
);
await shot("7-ลากจาก-Explorer.png", "[data-link-board]", 900);
await boardHover([join(DL, "ไม่ใช่รูป.txt")], await pos("Iron Tide (2010)"));
await sleep(150);
check(
  "ไฟล์ที่ไม่ใช่รูป ช่องขึ้นแดงว่าไม่รับ",
  await q(
    `const m = ${MT("Iron Tide (2010)")}; return m.classList.contains('bad') && m.textContent.includes('ไม่ใช่รูป ไม่รับ')`,
  ),
);
await boardDrop([join(DL, "ไม่ใช่รูป.txt")], await pos("Iron Tide (2010)"));
await waitFor("return document.querySelectorAll('.toasts .x').length > 0");
check("ปล่อยไฟล์ที่ไม่ใช่รูป ไม่รับ แถวไม่เปลี่ยน", !(await rowNow("Iron Tide (2010)"))?.tall);
await c.evaluate("document.querySelectorAll('.toasts .x').forEach(b => b.click())");
await boardDrop([join(DL, "ember-poster-hd.jpg")], await pos("Iron Tide (2010)"));
await waitFor(sentOf("Iron Tide (2010)"));
const it = await rowNow("Iron Tide (2010)");
check(
  "วางจาก Explorer บนหนัง ไม่ต้องเอาเข้ากระดานก่อน เหตุที่จับคู่บอกทางมา",
  it?.tall?.name === "ember-poster-hd.jpg" && it?.reason === "ลากจาก Explorer" && it?.status === "manual",
);
await c.evaluate(`${MT("Iron Tide (2010)")}.querySelector('[data-board-undo]').click()`);
await waitFor(notSent("Iron Tide (2010)"));
await boardDrop([join(DL, "copper-wide.jpg"), join(DL, "copper-tall.jpg")], await pos("Paper Kites (2012)"));
await waitFor(sentOf("Paper Kites (2012)"));
const pk2 = await rowNow("Paper Kites (2012)");
check(
  "ลากหลายรูปบนหนังเรื่องเดียว แนวตั้งเป็นปกตั้ง แนวนอนเป็นปกนอน",
  pk2?.tall?.name === "copper-tall.jpg" && pk2?.wide?.name === "copper-wide.jpg",
);

// คีย์บอร์ด Ctrl+Z
await c.send("Input.dispatchKeyEvent", {
  type: "keyDown",
  key: "z",
  code: "KeyZ",
  windowsVirtualKeyCode: 90,
  modifiers: 2,
});
await c.send("Input.dispatchKeyEvent", {
  type: "keyUp",
  key: "z",
  code: "KeyZ",
  windowsVirtualKeyCode: 90,
  modifiers: 2,
});
await waitFor(notSent("Paper Kites (2012)"));
check("Ctrl+Z ย้อนคู่ล่าสุด", !(await rowNow("Paper Kites (2012)"))?.tall);
// คีย์บอร์ด ลูกศร
await c.evaluate("document.querySelector('[data-board-img]').focus()");
const firstName = await q("return document.activeElement.dataset.boardImg");
await c.send("Input.dispatchKeyEvent", {
  type: "keyDown",
  key: "ArrowRight",
  code: "ArrowRight",
  windowsVirtualKeyCode: 39,
});
await c.send("Input.dispatchKeyEvent", {
  type: "keyUp",
  key: "ArrowRight",
  code: "ArrowRight",
  windowsVirtualKeyCode: 39,
});
await sleep(100);
check("ลูกศรเลื่อนไปรูปถัดไป", (await q("return document.activeElement.dataset.boardImg")) !== firstName);

export {
  harbor,
  harborSha,
  hm,
  st,
  by,
  em,
  movieNow,
  navText,
  clipped,
  stPK,
  titlesOnBoard,
  MT,
  IM,
  pane,
  movieBox,
  boardDrop,
  boardHover,
  rowNow,
  sentOf,
  notSent,
  imgBefore,
  pk1,
  imgBox,
  target,
  pos,
  it,
  pk2,
  firstName,
};
