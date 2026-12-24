// เครื่องมือของฉากเลือกตัวเข้ารหัสต้นฉบับ เปิดหน้าตั้งค่า เพิ่มตัว สลับตัว หาแถวของค่า (แผน encode ชั้น 3.2) · ต่อจาก check-encode-adv/kit.mjs
// คำตอบที่ถูกอ่านจาก Rust จำลองตรง ๆ ไม่ผ่านหน้าจอ แล้วเทียบกับที่ตาเห็น
import { mkdirSync } from "node:fs";
import { openAdv } from "../check-encode-adv/kit.mjs";
import { MENU } from "../check-encode/kit.mjs";
import { missingIcons } from "../lib/icon-check.mjs";
import { EX, KINDS } from "./names.mjs";

export { EX, KINDS, MENU };
export { UI, WIN } from "../check-encode-adv/names.mjs";
/** ภาพของหน้าตัวแทนแยกโฟลเดอร์ ไม่งั้นปนกับภาพของหน้าจริง */
export const SHOTS = `test-media/ผลเทส/encode-คืนนี้/ภาพ-3.2${process.env.EXE_STAND_IN === "1" ? "-ตัวแทน" : ""}`;
mkdirSync(SHOTS, { recursive: true });
/** รอบที่ตั้งใจทำพังไม่เก็บภาพ */
const BROKEN = process.argv.some((a) => a.startsWith("--case="));

/** ทำหน้าพังโดยไม่แตะไฟล์จริง ลงหลังตัวจำลองพร้อมและก่อนโค้ดของหน้าเริ่ม · around ครอบคำสั่งที่หน้าจอส่ง คำตอบที่ถูกยังอยู่ในตัวจำลอง */
function breakPage(css, run) {
  document.addEventListener("readystatechange", () => {
    if (document.readyState !== "interactive") return;
    if (css) document.head.append(Object.assign(document.createElement("style"), { textContent: css }));
    const S = window.__enc,
      bridge = window.__TAURI_INTERNALS__,
      inner = bridge.invoke,
      around = {};
    bridge.invoke = (cmd, args = {}) =>
      around[cmd] ? around[cmd](args, (changed = args) => inner(cmd, changed)) : inner(cmd, args);
    run?.({ S, around, inner });
  });
}

/** ในหน้า ชื่อไฟล์ท้ายที่อยู่เห็นครบไหม และต้นที่อยู่ยังเห็นไดรฟ์ไหม */
function pathShown([css, path]) {
  const box = document.querySelector(css),
    file = path.split("\\").pop(),
    text = [],
    walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
  while (walk.nextNode())
    for (let i = 0; i < walk.currentNode.length; i++)
      if (!/[\u200b\u2060\u00ad]/.test(walk.currentNode.data[i])) text.push([walk.currentNode, i]);
  const whole = text.map(([n, i]) => n.data[i]).join(""),
    from = whole.lastIndexOf(file);
  if (from < 0) return `ไม่มีชื่อไฟล์ ${file} ในข้อความ`;
  /** ตัวอักษรนี้อยู่ในช่องที่มองเห็นของทุกกล่องที่ครอบอยู่ */
  const seen = ([node, i]) => {
    const r = document.createRange();
    r.setStart(node, i);
    r.setEnd(node, i + 1);
    const a = r.getBoundingClientRect(),
      b = window.__see.windowOf(node.parentElement, true);
    return a.width > 0 && a.left >= b.left - 1 && a.right <= b.right + 1;
  };
  if (!text.slice(from, from + file.length).every(seen)) return `ชื่อไฟล์ ${file} โดนตัด`;
  if (!text.slice(0, 3).every(seen) || !whole.startsWith(path.slice(0, 3))) return "ไม่เห็นว่าอยู่ไดรฟ์ไหน";
  const told = box.closest("[title], [data-htitle]") ?? box.querySelector("[title], [data-htitle]");
  return whole.includes(path) || (told?.title || told?.dataset.htitle || "").includes(path) ? "" : "ชี้แล้วไม่เห็นที่อยู่เต็ม";
}

/** ในหน้า ข้อความที่ตาเห็นจริง · innerText ของชิ้นที่ซ่อนอยู่ยังได้ข้อความเต็ม จึงต้องดูกรอบก่อน */
function shownText(css) {
  return [...document.querySelectorAll(css)]
    .filter(window.__see.seen)
    .map((e) => e.innerText)
    .join("\n")
    .replace(/[\u200b\u2060\u00ad]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export async function openExe(browser, url, scene, broken) {
  const newPage = async (o) => {
    const page = await browser.newPage(o);
    if (broken)
      await page.addInitScript({
        content: `(${breakPage})(${JSON.stringify(broken.css ?? "")}, ${broken.run ?? null});`,
      });
    return page;
  };
  const t = await openAdv({ newPage }, url, scene),
    { page, enc, check, until } = t;
  /** ข้อความที่เห็นตอนนี้ ไม่เห็นอะไรได้ข้อความว่าง */
  const shown = (css) => enc(shownText, css);
  /** รอจนตาเห็นข้อความนี้ คำต่อคำหรือตามแบบ คืนว่าทันไหม */
  const reads = async (css, want, ms = 4000) => {
    const fits = (said) => (typeof want === "string" ? said.includes(want) : want.test(said));
    for (const end = Date.now() + ms; Date.now() < end; await page.waitForTimeout(30))
      if (fits(await shown(css))) return true;
    return false;
  };

  const shot = async (name, css) => {
    if (!BROKEN) await (css ? page.locator(css).first() : page).screenshot({ path: `${SHOTS}/${name}.png` });
  };
  /** ล้มกลางช่วงนับเป็นตกหนึ่งข้อ ปิดของที่ค้างแล้วไปช่วงถัดไป */
  const part = async (name, fn) => {
    try {
      await fn();
    } catch (e) {
      check(`${name} ทำไม่จบ`, false, e.message.split("\n").slice(0, 3).join(" "));
      await shot(`ตก-${name.replaceAll("/", " ").slice(0, 40)}`).catch(() => {});
      await enc(() => (window.__enc.exeHold = false));
      for (let i = 0; i < 3; i++) await page.keyboard.press("Escape").catch(() => {});
      if (await t.count("[data-adv-leave-go]")) await t.tap("[data-adv-leave-go]").catch(() => {});
    }
  };

  /** รายชื่อที่ถูก ถามตัวจำลองตรง ๆ ไม่นับเป็นคำสั่งของหน้าจอ */
  const truth = () => enc(() => window.__enc.commands.venc_exe_list());
  const saved = () => enc(() => structuredClone(window.__enc.settings.encode));
  const fileOf = (key) => enc((key) => window.__enc.exeFiles[key], key);

  const settings = async () => {
    await t.tap(EX.nav);
    const button = `[data-setnav="${EX.section}"]`;
    if (!(await until((css) => !!document.querySelector(css), button, 4000)))
      throw new Error(`หน้าตั้งค่าไม่มีหัวข้อตัวเข้ารหัส ${button}`);
    await t.tap(button);
    await page.locator(EX.list).waitFor({ state: "visible" });
    await page.locator(EX.list).scrollIntoViewIfNeeded();
  };
  const encodePage = async () => {
    await t.tap('[data-nav="encode"]');
    await page.waitForSelector("[data-encodepage]", { state: "visible" });
  };
  /** กดเพิ่มแล้วเลือกไฟล์นี้ คืนจุดในรายการคำสั่งก่อนกด ยังไม่รอผล */
  const press = async (path) => {
    await enc((path) => (window.__pickNext = path), path);
    const at = await t.mark();
    await t.tap(EX.add);
    return at;
  };
  /** เพิ่มจนรู้ผล คืนคำตอบของ Rust */
  const add = async (path) => {
    const at = await press(path);
    await t.sent("venc_exe_add", at);
    await until((css) => !document.querySelector(css), EX.trying);
    return at;
  };
  const textOf = async (css) => (await t.text(css)).replace(/\s+/g, " ").trim();

  /** เปิดช่องเลือกตัว คืนข้อความของทุกตัวเลือก */
  const choices = async () => {
    await t.openMenu(EX.pick);
    return enc(
      (menu) =>
        [...document.querySelectorAll(`${menu} [role=option]`)].map((o) =>
          o.innerText
            .replace(/[\u200b\u2060\u00ad]/g, "")
            .replace(/\s+/g, " ")
            .trim(),
        ),
      MENU,
    );
  };
  /** เลือกตัวจากชื่อกับรุ่น */
  const pickExe = async (exe) => {
    const list = await choices(),
      n = list.findIndex((x) => x.includes(exe.name) && x.includes(exe.version));
    if (n < 0) throw new Error(`ไม่มีตัวเลือก ${exe.name} ${exe.version} มี ${list.join(" | ")}`);
    await page.locator(`${MENU} [role=option]`).nth(n).click();
    await page.waitForSelector(MENU, { state: "detached" });
    return t.settled();
  };
  /** พาไปถึงแถวของค่านี้ด้วยช่องค้นหา ไม่ต้องรู้ว่าอยู่แท็บไหน */
  const goto = async (name) => {
    const css = `[data-adv-f="${name}"]`;
    await page.fill("[data-adv-search] input", name);
    const there = () => until((css) => !!document.querySelector(css), css, 700);
    for (let i = 0; i < 12 && !(await there()); i++) await t.tap('[data-adv-find-step="1"]');
    await t.reach(css);
    return css;
  };
  const icons = async (name, root, need) => {
    const lost = await enc(missingIcons, { root, need });
    check(`${name} ไอคอนครบทุกจุด`, !lost.length, lost.slice(0, 6));
  };
  const path = async (css, full) => enc(pathShown, [css, full]);
  return {
    ...t,
    shown,
    reads,
    shot,
    part,
    truth,
    saved,
    fileOf,
    settings,
    encodePage,
    press,
    add,
    textOf,
    choices,
    pickExe,
    goto,
    icons,
    path,
  };
}
