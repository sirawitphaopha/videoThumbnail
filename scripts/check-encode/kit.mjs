// ของที่ทุกฉากของตัวตรวจหน้า encode ใช้ร่วมกัน เปิดหน้า กด รอ เทียบ วัด ถ่ายภาพ จดว่ากดปุ่มไหนแล้ว (BUGS ข้อ 1069)
// ฉากหนึ่งใช้หน้าของตัวเอง จึงรันพร้อมกันได้หลายฉาก · หาปุ่มไม่เจอหรือรอไม่ถึงนับเป็นตก ไม่มีการข้าม
import { mkdirSync } from "node:fs";
import { installSee } from "./measure-base.mjs";
import { installFine } from "./measure-fine.mjs";
import { installMeasure } from "./measure.mjs";
import { enterEncode, openEncode } from "./sim.mjs";

export const SHOTS = "test-media/ผลเทส/encode-คืนนี้/ภาพ-1.2";
mkdirSync(SHOTS, { recursive: true });
/** รอบที่ตั้งใจทำโค้ดพัง ไม่เก็บภาพ ไม่งั้นทับภาพของจริง */
const BROKEN = process.argv.some((a) => a.startsWith("--case="));
/** รอของบนจอไม่เกินเท่านี้ ปกติตอบในไม่กี่สิบมิลลิวินาที เผื่อเครื่องที่งานอื่นใช้เต็ม */
const WAIT = 10_000;

export const PAGE = "[data-encodepage]";
/** รายการของดรอปดาวน์ที่กางอยู่ ตัวคิวเองก็เป็น listbox จึงต้องระบุคลาส */
export const MENU = '.menu[role="listbox"]';
export const row = (id) => `[data-enc-row="${id}"]`;

/** จดปุ่มที่เคยเห็นกับปุ่มที่กดแล้วของทุกฉากรวมกัน ฉากท้ายสุดเทียบว่ากดครบ */
export const known = { seen: new Set(), hit: new Set() };

/** รันในหน้าเว็บ · ชื่อปุ่มคือ data-enc-* กับค่าเมื่อค่านั้นเป็นตัวเลือก เลขเรื่องกับเลขแทร็กไม่นับเป็นคนละปุ่ม */
function watchButtons() {
  const { FOCUS, seen } = window.__see;
  const CHOICE = ["keep"],
    /** กล่องที่มีหลายปุ่ม แยกด้วยคำบนปุ่ม */
    GROUP = ["amode", "arule", "jobs", "hdr"];
  const keyOf = (e) => {
    // แผงแปลงเสียง หน้าต่างปรับภาพ หน้าต่างตั้งค่าละเอียด และห้องลองค่า มีตัวตรวจของตัวเองที่กดครบทุกปุ่มแล้ว
    if (e.closest("[data-codec-panel], .dlg:has([data-encpic], [data-encadv]), .infotip, [data-lab-open]")) return null;
    // เลือกวิธีคุมกับช่องคะแนน check-encode-score.mjs กดครบแล้ว หาเรื่องที่คุ้ม check-encode-worth.mjs กดครบแล้ว
    if (e.closest("[data-enc-by], [data-enc-score], [data-worth-open], .dlg:has([data-worth])")) return null;
    // แบ่งท่อน check-encode-segment.mjs กดครบแล้ว
    if (e.closest("[data-enc-speed], [data-seg-resume], .dlg:has([data-enc-dlg=segdrop])")) return null;
    // เปิดจากแผ่น แบ่งไฟล์ และป้ายภาพ check-encode-disc.mjs กดครบแล้ว
    if (e.closest("[data-disc-open], [data-enc-out=split], [data-enc-out=view], .dlg:has([data-enc-dlg=disc])"))
      return null;
    // คิวอัตโนมัติ ตั้งเวลา และจุดพัก check-encode-auto.mjs กดครบแล้ว เลื่อนเวลากับป้าย Forced check-encode-sound.mjs กดครบแล้ว
    if (
      e.closest(
        "[data-auto-open], [data-enc-at-open], [data-enc-halt], [data-enc-delay], [data-enc-delayrow], .enc-forced",
      )
    )
      return null;
    if (e.matches(".infob")) return `ⓘ ${e.dataset.info}`;
    for (let x = e; x && x !== document.body; x = x.parentElement)
      for (const { name, value } of x.attributes) {
        const short = name.startsWith("data-enc-") && name.slice(9);
        if (!short || ["row", "dlg", "list", "out", "tracks", "quality", "audio"].includes(short)) continue;
        if (GROUP.includes(short) && x !== e) return `${short} ${e.textContent.trim()}`;
        return CHOICE.includes(short) ? `${short}=${value}` : short;
      }
    return `ไม่มีชื่อ “${(e.getAttribute("aria-label") || e.textContent).trim().slice(0, 40)}”`;
  };
  const told = new Set();
  const tell = (kind, e) => {
    const key = keyOf(e);
    if (!key || told.has(kind + key)) return;
    told.add(kind + key);
    window.__encNote(kind, key);
  };
  const scan = () => {
    for (const e of document.querySelectorAll(`[data-encodepage] :is(${FOCUS}), .dlg :is(${FOCUS})`))
      if (seen(e) && e.getAttribute("role") !== "option") tell("seen", e);
  };
  let due = 0;
  new MutationObserver(() => (due ||= setTimeout(() => ((due = 0), scan()), 30))).observe(document, {
    childList: true,
    subtree: true,
    attributes: true,
  });
  for (const type of ["click", "input", "keydown", "pointerdown"])
    addEventListener(type, (ev) => ev.target.closest?.(FOCUS) && tell("hit", ev.target.closest(FOCUS)), true);
}

/** เปิดหน้าของฉากหนึ่ง คืนเครื่องมือที่ฉากใช้ · จดผลลง log */
export async function openScene(browser, url, { sim, clock }) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(WAIT);
  const log = [];
  const say = (ok, name, info) => log.push({ ok, name, info });
  page.on("pageerror", (e) => say(false, "หน้าไม่ล้มระหว่างใช้", e.message));
  await page.exposeFunction("__encNote", (kind, key) => void known[kind].add(key));
  if (clock) await page.clock.install();
  await page.addInitScript(installSee);
  await page.addInitScript(installFine);
  await page.addInitScript(installMeasure);
  await page.addInitScript(watchButtons);
  await openEncode(page, { ...sim, url });

  const check = (name, ok, info) => say(!!ok, name, ok ? undefined : info);
  const same = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), { ได้: got, ต้องได้: want });
  /** รอจนจริง คืนว่าทันไหม */
  const until = (fn, arg, timeout = WAIT) =>
    page.waitForFunction(fn, arg, { timeout, polling: 30 }).then(
      () => true,
      () => false,
    );
  /** ช่วงหนึ่งของฉาก ล้มกลางช่วงนับเป็นตกหนึ่งข้อ แล้วไปช่วงถัดไป */
  const part = async (name, fn) => {
    try {
      await fn();
    } catch (e) {
      say(false, `${name} ทำไม่จบ`, e.message.split("\n").slice(0, 3).join(" "));
      await shot(`ตก-${name.replaceAll("/", " ").slice(0, 40)}`).catch(() => {});
      await page.keyboard.press("Escape").catch(() => {});
      await page.keyboard.press("Escape").catch(() => {});
    }
  };

  const enc = (fn, arg) => page.evaluate(fn, arg);
  const items = () => enc(() => window.__enc.queue.items);
  /** คำสั่งที่หน้าจอส่งตั้งแต่จุดที่จำไว้ */
  const calls = (cmd, from = 0) =>
    enc(([cmd, from]) => window.__enc.calls.slice(from).filter((c) => c.cmd === cmd), [cmd, from]);
  const mark = () => enc(() => window.__enc.calls.length);
  /** รอจนหน้าจอส่งคำสั่งนี้หลังจุดที่จำไว้ แล้วคืนครั้งล่าสุด */
  const sent = async (cmd, from) => {
    await page.waitForFunction(
      ([cmd, from]) => window.__enc.calls.slice(from).some((c) => c.cmd === cmd && c.ok !== null),
      [cmd, from],
      { polling: 30 },
    );
    return (await calls(cmd, from)).at(-1);
  };
  /** แถวบนจอตรงกับคิวของ Rust ทั้งลำดับและสภาพ */
  const agree = async (name) => {
    const ok = await until(() => {
      const shown = [...document.querySelectorAll("[data-enc-row]")].map(
        (r) => `${r.dataset.encRow} ${r.dataset.state}`,
      );
      return shown.join() === window.__enc.queue.items.map((i) => `${i.id} ${i.state}`).join();
    });
    const shown = ok
      ? null
      : await enc(() => [...document.querySelectorAll("[data-enc-row]")].map((r) => r.dataset.state));
    check(`${name} แถวบนจอตรงกับคิว`, ok, { บนจอ: shown, คิว: ok ? null : (await items()).map((i) => i.state) });
  };
  /** วางคิวใหม่แล้วรอจนแถวของชุดใหม่ขึ้นแทนชุดเก่าครบ */
  const load = async (seed) => {
    await enc((seed) => window.__enc.load(seed), seed);
    await until(() => {
      const shown = [...document.querySelectorAll("[data-enc-row]")].map((r) => r.dataset.encRow);
      return shown.join() === window.__enc.queue.items.map((i) => i.id).join();
    });
    return items();
  };
  /** ข้อความที่ตาเห็น รอจนมีของชิ้นนั้นก่อน */
  const text = async (css) => {
    await page.locator(css).first().waitFor({ state: "visible" });
    return enc((css) => window.__see.said(css), css);
  };
  /** รอจนข้อความใน css ตรงกับแบบ คืนว่าทันไหม */
  const reads = (css, pattern, timeout) =>
    until(([css, source]) => new RegExp(source).test(window.__see.said(css)), [css, pattern.source], timeout);
  const count = (css) => page.locator(`${css}:visible`).count();
  const shot = async (name, css) => {
    if (!BROKEN) await (css ? page.locator(css).first() : page).screenshot({ path: `${SHOTS}/${name}.png` });
  };
  /** วัดหน้าตาครบทุกข้อของกล่องหนึ่ง */
  const layout = async (name, css = PAGE) => {
    for (const [what, bad] of await enc((css) => window.__measure.layout(css), css))
      check(`${name} ${what}`, !bad.length, bad.slice(0, 6));
  };
  const poke = async (name, css) => {
    const bad = await enc((css) => window.__measure.poke(css), css);
    check(`${name} อยู่ในจอทั้งแผงและไม่มีอะไรทับ`, !bad.length, bad);
  };
  /** กางดรอปดาวน์ในกล่อง css · เลื่อนให้เห็นแล้วรอจอวาดก่อน รายการปิดตัวเองเมื่อหน้าเลื่อน */
  const openMenu = async (css) => {
    await page.waitForSelector(`${css} .dd`);
    await enc((css) => {
      document.querySelector(css).scrollIntoView({ block: "nearest" });
      return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }, `${css} .dd`);
    await page.click(`${css} .dd`);
    await page.waitForSelector(MENU);
  };
  /** เลือกในดรอปดาวน์ด้วยข้อความของตัวเลือก */
  const choose = async (css, label) => {
    await openMenu(css);
    await page.locator(`${MENU} [role="option"]`, { hasText: label }).first().click();
  };
  /** ปุ่มในแถบเลือกแบบแบ่งช่อง (Seg) หาด้วยคำบนปุ่ม */
  const segment = (css, label) => page.locator(`${css} .seg`).getByRole("button", { name: label, exact: true }).click();
  /** ปิดแล้วเปิดโปรแกรม */
  const reopen = async () => {
    await page.reload();
    await enterEncode(page);
  };
  const tap = (css) => page.click(css);
  return {
    page,
    log,
    check,
    same,
    until,
    part,
    enc,
    items,
    calls,
    mark,
    sent,
    agree,
    load,
    text,
    reads,
    count,
    shot,
    layout,
    poke,
    openMenu,
    choose,
    segment,
    reopen,
    tap,
  };
}
