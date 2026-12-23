// ตั้งค่าในช่องของหน้าต่างปรับภาพด้วยการกดจริง แล้วอ่านค่าที่ถึง Rust จำลอง (BUGS ข้อ 1074)
// ช่องไหนใช้ตัวควบคุมแบบไหนดูจากของจริงบนจอ ไม่ต้องบอก หน้าจอเปลี่ยนจากปุ่มเรียงเป็นดรอปดาวน์แล้วฉากไม่ต้องแก้
import { MENU } from "../check-encode/kit.mjs";
import { FIELDS, PIC, dig, jobPath } from "./names.mjs";

const fieldOf = (path) => FIELDS.find((f) => f.path === path);

/** ค่าว่างบางช่องแปลว่าค่าเดียวกับค่าตั้งต้น เช่นวิธีทำสัดส่วน ว่างคือตัดข้าง */
export const sameValue = (f, got, want) => {
  const flat = (v) => f.seen?.[v] ?? v ?? null;
  return JSON.stringify(flat(got)) === JSON.stringify(flat(want));
};
export function controls(t, { lastJob, tab }) {
  const { page, enc, until } = t;
  /** หมวดที่ช่องนี้อยู่ จำไว้หลังเจอครั้งแรก */
  const home = new Map();
  const locate = async (path) => {
    const css = PIC.field(path);
    if (await t.count(css)) return true;
    const tabs = home.has(path)
      ? [home.get(path)]
      : await enc((css) => [...document.querySelectorAll(css)].map((e) => e.getAttribute("data-pic-tab")), PIC.tab());
    for (const id of tabs) {
      await tab(id);
      // แท็บติดแล้วของในหมวดขึ้นพร้อมกัน รอแค่จอวาด ไม่เดาเวลา
      const there = await enc(
        (css) =>
          new Promise((r) =>
            requestAnimationFrame(() =>
              requestAnimationFrame(() => r([...document.querySelectorAll(css)].some(window.__see.seen))),
            ),
          ),
        css,
      );
      if (there) {
        home.set(path, id);
        return true;
      }
    }
    return false;
  };
  const control = (path) => enc((css) => window.__pic.control(css), PIC.field(path));

  /** รอจนค่าของช่องนี้ในคำขอภาพล่าสุดเป็นค่าที่ต้องการ คืนค่าที่ได้จริง */
  const landed = async (path, want, timeout = 4000) => {
    await until(
      ([path, want]) => {
        const got = path.split(".").reduce((x, k) => x?.[k], window.__enc.shots.at(-1)?.job);
        return typeof want === "number"
          ? Math.abs(got - want) < 1e-6
          : JSON.stringify(got ?? null) === JSON.stringify(want);
      },
      [jobPath(path), want],
      timeout,
    );
    return dig(await lastJob(), jobPath(path));
  };

  /** ตัวเลือกของช่องแบบเลือก เป็นรายการที่กดได้ทีละตัว · go คืนว่าตัวนี้เลือกอยู่ก่อนแล้วไหม กดซ้ำค่าไม่เปลี่ยน */
  const choices = async (path) => {
    const { kinds } = await control(path),
      css = PIC.field(path);
    if (kinds.includes("menu")) {
      await t.openMenu(css);
      const list = await page.locator(`${MENU} [role="option"]`).evaluateAll((all) =>
        all.map((e) => ({
          label: e.innerText.trim(),
          off: e.getAttribute("aria-disabled") === "true" ? e.title || "ไม่บอกเหตุผล" : null,
        })),
      );
      await page.keyboard.press("Escape");
      await page.waitForSelector(MENU, { state: "detached" });
      return list.map((o, i) => ({
        ...o,
        go: async () => {
          await t.openMenu(css);
          const option = page.locator(`${MENU} [role="option"]`).nth(i),
            same = (await option.getAttribute("aria-selected")) === "true";
          await option.click();
          return same;
        },
      }));
    }
    const buttons = page.locator(`${css} button:visible, ${css}[role=group] button:visible, ${css}.seg button:visible`),
      list = await buttons.evaluateAll((all) =>
        all
          .filter((e) => !e.closest("[data-info], .infob"))
          .map((e) => ({
            label: e.innerText.trim() || e.getAttribute("aria-label"),
            off: e.getAttribute("aria-disabled") === "true" || e.disabled ? e.title || "ไม่บอกเหตุผล" : null,
            at: all.indexOf(e),
          })),
      );
    return list.map((o) => ({
      ...o,
      go: async () => {
        const same = (await buttons.nth(o.at).getAttribute("aria-pressed")) === "true";
        await buttons.nth(o.at).click();
        return same;
      },
    }));
  };
  /** กดตัวเลือกหนึ่งตัวแล้วรอจนค่าใหม่ถึง Rust คืนค่านั้น */
  const press = async (path, choice) => {
    const now = async () => dig(await lastJob(), jobPath(path)) ?? null,
      was = JSON.stringify(await now());
    if (!(await choice.go()))
      await until(
        ([path, was]) =>
          JSON.stringify(path.split(".").reduce((x, k) => x?.[k], window.__enc.shots.at(-1).job) ?? null) !== was,
        [jobPath(path), was],
        4000,
      );
    return now();
  };

  /** พิมพ์ลงช่อง ช่องไหนมีแต่แถบเลื่อนกดลูกศรแทน */
  const type = async (path, value) => {
    const { kinds } = await control(path),
      css = PIC.field(path);
    if (kinds.includes("input")) {
      const box = page
        .locator(`${css}:is(input, textarea), ${css} :is(input:not([type=checkbox]):not([type=range]), textarea)`)
        .first();
      await box.fill(String(value));
      await box.press("Enter");
      await box.blur().catch(() => {});
      return;
    }
    const slider = page
      .locator(`${css}:is([role=slider], input[type=range]), ${css} :is([role=slider], input[type=range])`)
      .first();
    await slider.focus();
    const now = () => slider.evaluate((e) => Number(e.getAttribute("aria-valuenow") ?? e.value));
    for (let i = 0, was = await now(); i < 220 && was !== value; i++) {
      await page.keyboard.press(was < value ? "ArrowRight" : "ArrowLeft");
      const next = await now();
      if (next === was) break;
      was = next;
    }
  };

  /** ตั้งค่าหนึ่งช่องด้วยการกดจริง คืนค่าที่ถึง Rust */
  const put = async (path, value) => {
    const f = fieldOf(path);
    if (!(await locate(path))) throw new Error(`หาช่อง ${f?.name ?? path} (${PIC.field(path)}) ในหน้าต่างไม่เจอ`);
    if (JSON.stringify(dig(await lastJob(), jobPath(path)) ?? null) === JSON.stringify(value)) return value;
    if (f?.type === "flag")
      await page.click(
        `${PIC.field(path)}:is([role=switch], [role=checkbox], input), ${PIC.field(path)} :is([role=switch], [role=checkbox], input)`,
      );
    else if (f?.type === "file") {
      await enc((p) => (window.__pickNext = p), value);
      await page
        .locator(`${PIC.field(path)}:is(button), ${PIC.field(path)} button:not([data-info]):not(.infob)`)
        .first()
        .click();
    } else if (f?.type === "pick") {
      for (const c of await choices(path)) {
        if (c.off) continue;
        if (sameValue(f, await press(path, c), value)) return value;
      }
    } else await type(path, value);
    return landed(path, value);
  };
  /** ตั้งช่องที่ต้องเปิดก่อนให้ครบ */
  const ready = async (f) => {
    for (const [path, value] of Object.entries(f.need ?? {})) await put(path, value);
  };
  return { locate, control, landed, choices, press, type, put, ready };
}
