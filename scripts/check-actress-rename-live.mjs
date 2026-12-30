// หน้าต่างแก้ชื่อนักแสดงในโปรแกรมจริง กดและพิมพ์แบบผู้ใช้ (BUGS ข้อ 1437)
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-actress-rename-live.mjs [ไฟล์.json] · SHOT=<โฟลเดอร์> เก็บภาพ
// ไม่ใส่ไฟล์ ลองช่องกรอกกับคนแรกในหน้าแล้วยกเลิก ไม่บันทึก · ใส่ไฟล์ [["ชื่อเดิม","ชื่อโรมัน","ชื่อญี่ปุ่น","คำอ่าน"], …] แก้และบันทึกจริงทีละคน ชื่อโรมันคือชื่อที่ต้องได้หลังกดแปลง
import { readFileSync } from "node:fs";
import { connect, sleep } from "./lib/cdp-client.mjs";

const file = process.argv[2],
  SHOT = process.env.SHOT;
const c = await connect();
let bad = 0;
const check = (name, ok, got = "") => {
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}${got === "" ? "" : "  " + JSON.stringify(got)}`);
};
const press = (text) =>
  c.evaluate(
    `(() => { const e = [...document.querySelectorAll("button, [role=button], a")].find((x) => x.offsetParent && x.textContent.trim().startsWith(${JSON.stringify(text)})); e?.click(); return !!e; })()`,
  );
const until = async (js, ms = 8000) => {
  for (const t = Date.now(); Date.now() - t < ms; await sleep(100))
    if (await c.evaluate(js).catch(() => false)) return true;
  return false;
};
const click = (sel) =>
  c.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e?.click(); return !!e; })()`);
const box = (k) => `[data-jav-rename-in="${k}"]`;
/** คลิกช่อง เลือกทั้งหมด แล้วพิมพ์ทับ */
const type = async (k, text) => {
  const el = `document.querySelector(${JSON.stringify(box(k))})`;
  // ช่องวางขีดท้ายคำเองหลังได้โฟกัส ต้องรอก่อนค่อยเลือกทั้งหมด ไม่งั้นพิมพ์ต่อท้ายของเดิม
  await c.evaluate(`${el}.focus()`);
  await sleep(150);
  await c.evaluate(`${el}.select()`);
  await c.send("Input.insertText", { text });
  await sleep(120);
  const got = await c.evaluate(`${el}.value`);
  if (got !== text) throw new Error(`พิมพ์ ${text} แต่ในช่องเป็น ${got}`);
};
const look = () =>
  c.evaluate(`(() => { const r = document.querySelector("[data-jav-rename-read]"); return { ผล: r.dataset.javRenameRead, โรมัน: document.querySelector('[data-jav-rename-in="roman"]').value, บอก: r.textContent, สูง: Math.round(r.closest("[role=dialog]").getBoundingClientRect().height),
    กดได้: !document.querySelector("[data-jav-rename-save]").ariaDisabled, เหตุผล: document.querySelector("[data-jav-rename-save]").title, ผิด: [...document.querySelectorAll(".jren-bad")].map((x) => x.textContent) }; })()`);
const metas = () => c.evaluate(`window.__TAURI_INTERNALS__.invoke("jav_meta_list")`);
const openList = async () => {
  await press("กลับหน้านักแสดงทั้งหมด");
  await until(`document.querySelectorAll(".javact-card").length > 0`);
};
const openWho = async (name) => {
  await openList();
  await c.evaluate(
    `[...document.querySelectorAll(".javact-card")].find((x) => x.querySelector(".javact-name").textContent === ${JSON.stringify(name)})?.click()`,
  );
  await until(`document.querySelector("[data-jav-act-dname]")?.textContent.startsWith(${JSON.stringify(name)})`);
  await click("[data-jav-rename-open]");
  const open = await until(`!!document.querySelector("[data-jav-rename]")`);
  await sleep(600);
  return open;
};

await press("คลังหนังผู้ใหญ่");
await sleep(1500);
await press("นักแสดง");
await sleep(1500);
await openList();
const before = await metas();

if (!file) {
  const who = await c.evaluate(`document.querySelector(".javact-card .javact-name").textContent`);
  check(`เปิดหน้าต่างแก้ชื่อของ ${who}`, await openWho(who));
  const start = await look();
  check("ยังไม่ได้แก้ ปุ่มบันทึกกดไม่ได้และบอกเหตุผล", !start.กดได้ && !!start.เหตุผล, start.เหตุผล);
  await type("kanji", "早田花子");
  await type("roman", "Soda Hanako");
  await type("kana", "はやた はなこ");
  const differs = await look();
  check("ชื่อโรมันไม่ตรงกับคำอ่าน มีคำเตือน", differs.ผล === "differs", differs.บอก);
  await click("[data-jav-rename-make]");
  await sleep(200);
  const made = await look();
  check(
    "กดแปลงแล้วได้ชื่อโรมัน แบ่งนามสกุลกับชื่อ บันทึกได้",
    made.โรมัน === "Hayata Hanako" && made.ผล === "same" && made.กดได้,
    made.โรมัน,
  );
  check("หน้าต่างไม่ขยับตอนผลเทียบเปลี่ยน", new Set([start.สูง, differs.สูง, made.สูง]).size === 1, [
    start.สูง,
    differs.สูง,
    made.สูง,
  ]);
  if (SHOT) await c.shot(`${SHOT}/แก้ชื่อ-แปลงเป็นโรมัน.png`, "[role=dialog]:has([data-jav-rename])");
  // ปุ่มคัดลอกกับวาง ใช้คลิปบอร์ดจริงแล้วคืนของเดิม (ข้อ 1437.2)
  const clip = `window.__TAURI_INTERNALS__.invoke("clipboard_text")`,
    kept = await c.evaluate(`${clip}.catch(() => "")`),
    icon = (k, act) =>
      c.evaluate(
        `document.querySelector(${JSON.stringify(box(k))}).closest(".inp").querySelector('[data-field-clip="${act}"]').click()`,
      );
  await icon("kanji", "copy");
  await sleep(300);
  await icon("roman", "paste");
  await sleep(400);
  const pasted = await look();
  await c.evaluate(`navigator.clipboard.writeText(${JSON.stringify(kept)})`);
  check("คัดลอกช่องหนึ่งแล้ววางอีกช่องได้ แทนที่ของเดิม", pasted.โรมัน === "早田花子", pasted.โรมัน);
  const icons = await c.evaluate(
    `[...document.querySelectorAll("[data-jav-rename] .inp")].map((x) => { const r = x.getBoundingClientRect(); return [x.querySelectorAll("[data-field-clip]").length, Math.round(r.height), [...x.querySelectorAll("[data-field-clip]")].every((b) => b.getBoundingClientRect().right <= r.right)]; })`,
  );
  check(
    "ทุกช่องมีสองปุ่ม อยู่ในกรอบ สูงเท่ากัน",
    icons.length === 3 && icons.every((x) => x[0] === 2 && x[2]) && new Set(icons.map((x) => x[1])).size === 1,
    icons,
  );
  check(
    "บรรทัดบนสุดเป็นชื่อโรมันเดิม พิมพ์ชื่อใหม่แล้วยังไม่เปลี่ยน",
    (await c.evaluate(
      `document.querySelector("[data-jav-rename]").firstElementChild.querySelector("b").textContent`,
    )) === who,
    who,
  );
  await c.evaluate(`document.querySelector("[data-jav-rename] .jren-label button").click()`);
  await sleep(500);
  const tipBox = await c.evaluate(
    `(() => { const e = [...document.querySelectorAll("body > *")].find((x) => x.textContent.includes("ชื่อโรมันคืออะไร") && !x.querySelector("[data-jav-rename]")); if (!e) return null; const b = [...e.querySelectorAll("*")].find((x) => x.textContent.includes("เฮปเบิร์น") && getComputedStyle(x).position === "fixed") ?? e; const r = b.getBoundingClientRect(); return { ในจอ: r.top >= 0 && r.bottom <= innerHeight, สูง: Math.round(r.height) }; })()`,
  );
  check("หมายเหตุอธิบายว่าโรมันคืออะไร อยู่ในจอครบ", !!tipBox?.ในจอ, tipBox);
  if (SHOT) await c.shot(`${SHOT}/แก้ชื่อ-หมายเหตุ.png`);
  await c.evaluate(`document.querySelector("[data-jav-rename] .jren-label button").click()`);
  await type("roman", "Hayata Hanako");
  await type("kana", "早田");
  const wrong = await look();
  check("พิมพ์คันจิในช่องคำอ่าน บอกใต้ช่องและบันทึกไม่ได้", wrong.ผิด.length === 1 && !wrong.กดได้, wrong.ผิด);
  await c.evaluate(
    `[...document.querySelectorAll("[role=dialog] button")].find((x) => x.textContent.trim() === "ยกเลิก").click()`,
  );
  await sleep(400);
  check("ยกเลิกแล้วหน้าต่างปิด", await c.evaluate(`!document.querySelector("[data-jav-rename]")`));
  check("ยกเลิกแล้วข้อมูลไม่เปลี่ยน", JSON.stringify(await metas()) === JSON.stringify(before));
} else {
  for (const [old, roman, kanji, kana] of JSON.parse(readFileSync(file, "utf8"))) {
    if (!(await openWho(old))) {
      check(`เปิดหน้าต่างแก้ชื่อของ ${old}`, false);
      continue;
    }
    // ลำดับแบบผู้ใช้ คันจิ คำอ่าน แล้วกดแปลงเป็นโรมัน ไม่พิมพ์ชื่อโรมันเอง
    if (kanji) await type("kanji", kanji);
    if (kana) {
      await type("kana", kana);
      await click("[data-jav-rename-make]");
      await sleep(200);
    }
    const ready = await look();
    if (ready.โรมัน !== (roman || old)) throw new Error(`แปลงได้ ${ready.โรมัน} ไม่ใช่ ${roman}`);
    if (SHOT) await c.shot(`${SHOT}/แก้ชื่อ-${old}.png`, "[role=dialog]:has([data-jav-rename])");
    await click("[data-jav-rename-save]");
    const closed = await until(`!document.querySelector("[data-jav-rename]")`);
    const now = await metas(),
      name = roman || old,
      mine = now.flatMap((m) => m.actresses).filter((a) => a.romaji === name),
      hit = mine.filter(
        (a) => (!kanji || a.kanji === kanji) && (!kana || a.kana === kana.replace(/\s/g, "")) && a.fixed,
      );
    const shown = await until(
      `document.querySelector("[data-jav-act-dname]")?.textContent.startsWith(${JSON.stringify(name)})`,
    );
    check(
      `${old} → ${name} ${kanji ?? ""} ${kana ?? ""}`,
      closed && shown && hit.length > 0 && hit.length === mine.length,
      { เรื่อง: hit.length, เทียบ: ready.บอก },
    );
  }
  const now = new Map((await metas()).map((m) => [m.movieId, m]));
  const strip = (m) =>
    JSON.stringify({ ...m, actresses: m.actresses.map(({ thumb, aliases, dmmId }) => ({ thumb, aliases, dmmId })) });
  check(
    "ช่องอื่นของหนังทุกเรื่องไม่เปลี่ยน",
    before.length === now.size && before.every((m) => strip(m) === strip(now.get(m.movieId))),
  );
}
await openList();
console.log(bad ? `❌ ไม่ผ่าน ${bad} ข้อ` : "✅ ผ่านทุกข้อ");
process.exit(bad ? 1 : 0);
