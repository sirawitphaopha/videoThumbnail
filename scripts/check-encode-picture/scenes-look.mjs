// ฉากหน้าตาของหน้าต่างปรับภาพ ทุกหมวด ปิดหมดกับเปิดหมด 1280 × 800 กับ 2560 × 1440 สว่างกับมืด ของที่กาง และไอคอนครบทุกจุด (BUGS ข้อ 1073 1074)
import { MENU, WIN } from "./kit.mjs";
import { PIC, TABS } from "./names.mjs";

const SIZES = [
  [1280, 800],
  [2560, 1440],
];
/** เปิดทุกตัวพร้อมกัน ช่องลูกของทุกช่องแม่จะขึ้นครบ ชื่อไฟล์ยาวไว้ดูการตัดคำ */
const LONG = "D:\\สีของหนังเก่า\\ชุดที่ซื้อมา\\Kodak 2383 Print Film Emulation with a Very Long Name ฉบับแก้แล้ว.cube";
const ALL_ON = {
  short: 720,
  aspect: "9:16",
  aspectFit: "crop",
  filters: {
    scan: "deint",
    double: true,
    onlyMarked: true,
    fps: { mode: "cfr", value: "24000/1001" },
    scaler: "spline",
    enlarge: true,
    noise: { kind: "nlmeans", level: 5 },
    deband: 5,
    deblock: 5,
    sharpen: { kind: "unsharp", level: 5 },
    chroma: 5,
    color: {
      brightness: -100,
      contrast: 100,
      saturation: 55,
      gamma: -35,
      temperature: 100,
      shadows: [100, -100, 100],
      mids: [-100, 100, -100],
      highs: [100, 100, -100],
      gray: false,
    },
    lut: LONG,
    rotate: 90,
    flip: "h",
    pad: { top: 1000, bottom: 1000, left: 1000, right: 1000 },
    fadeIn: 12.5,
    fadeOut: 12.5,
    dedup: true,
    deflicker: true,
    deshake: true,
    logo: { path: LONG.replace(".cube", ".png"), corner: "br", size: 100, alpha: 0.75 },
    text: { value: "ตัวอย่าง ห้ามเผยแพร่", corner: "center", size: 100, timecode: true },
    aspectX: 1,
  },
};
const OWN = {
  crop: { top: 138, bottom: 134, left: 6, right: 10 },
  burn: { kind: "file", path: LONG.replace(".cube", ".ass") },
};
const frames = (t) => t.enc(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const icons = async (t, name, css) => {
  const bad = await t.enc((css) => window.__pic.icons(css), css);
  t.check(`${name} ไอคอนครบทุกปุ่ม หัวข้อ แท็บ รายการ`, !bad.length, bad.slice(0, 8));
};

/** ทุกหมวดของสภาพหนึ่ง */
const looks = (state, tone) => async (t) => {
  await t.open(0);
  for (const id of Object.keys(TABS))
    await t.part(`${TABS[id]} ${state} ${tone}`, async () => {
      for (const [width, height] of SIZES) {
        await t.page.setViewportSize({ width, height });
        await t.tab(id);
        await t.drawn();
        await frames(t);
        const name = `${TABS[id]} ${state} ${tone} ${width}`;
        await t.layout(name, WIN);
        await icons(t, name, WIN);
        t.same(`${name} หัวหน้าต่าง แท็บ และปุ่มอยู่บรรทัดเดียว`, await t.enc((css) => window.__pic.wrapped(css), WIN), []);
        await t.poke(`${name} หน้าต่าง`, WIN);
        await t.shot(`หมวด-${TABS[id]}-${state}-${tone}-${width}`);
      }
      // เลื่อนลงสุดแล้วช่องสุดท้ายต้องกดถึง ไม่จมใต้ปุ่มล่าง
      await t.page.setViewportSize({ width: 1280, height: 800 });
      await frames(t);
      const last = await t.enc((css) => {
        const all = [...document.querySelectorAll(css)].filter(window.__see.seen),
          e = all.at(-1);
        if (!e) return "ไม่มีช่องให้ตั้งในหมวดนี้";
        e.scrollIntoView({ block: "nearest" });
        return window.__see.inView(e) ? null : `${e.getAttribute("data-pic-f")} อยู่นอกกรอบที่เลื่อนได้`;
      }, PIC.field());
      t.check(`${TABS[id]} ${state} ${tone} เลื่อนถึงช่องสุดท้าย`, !last, last);
      await t.layout(`${TABS[id]} ${state} ${tone} เลื่อนลงสุด`, WIN);
    });
};

/** ดรอปดาวน์ทุกอันกับกล่อง ⓘ ทุกอันในทุกหมวด */
async function popups(t) {
  await t.open(0);
  let tips = 0,
    menus = 0;
  for (const id of Object.keys(TABS))
    await t.part(`ของที่กาง ${TABS[id]}`, async () => {
      await t.tab(id);
      const fields = await t.enc(
        (css) =>
          [...document.querySelectorAll(css)]
            .filter((e) => window.__see.seen(e) && e.querySelector(".dd") && !e.closest("[inert]"))
            .map((e) => e.getAttribute("data-pic-f")),
        PIC.field(),
      );
      for (const path of fields) {
        await t.openMenu(PIC.field(path));
        await t.poke(`รายการ ${path}`, MENU);
        await t.layout(`รายการ ${path}`, MENU);
        await icons(t, `รายการ ${path}`, MENU);
        await t.shot(`กาง-${path}`);
        menus++;
        await t.page.keyboard.press("Escape");
        t.check(
          `รายการ ${path} กด Esc ปิดเฉพาะรายการ`,
          (await t.until((css) => !document.querySelector(css), MENU)) && (await t.count(WIN)) === 1,
        );
      }
      for (const tip of await t.page.locator(`${WIN} .infob:visible`).all()) {
        await tip.click();
        await t.page.waitForSelector(".infotip");
        const name = await tip.getAttribute("data-info");
        await t.poke(`กล่อง ⓘ ${name}`, ".infotip");
        tips++;
        await t.page.keyboard.press("Escape");
        await t.until(() => !document.querySelector(".infotip"));
      }
    });
  t.check("ดรอปดาวน์อย่างน้อยห้าอัน ⓘ อย่างน้อยแปดอัน", menus >= 5 && tips >= 8, { menus, tips });
}

/** หน้า encode ที่มีป้ายบอกว่าเจออะไร */
const badges = (tone) => async (t) => {
  for (const n of [0, 1, 2, 3])
    await t.part(`ป้ายในหน้า encode เรื่องที่ ${n + 1} ${tone}`, async () => {
      await t.page.locator("[data-enc-row] [data-enc-title]").nth(n).click();
      await t.page.waitForSelector("[data-enc-found]");
      for (const [width, height] of SIZES) {
        await t.page.setViewportSize({ width, height });
        await frames(t);
        await t.layout(`ป้ายเรื่องที่ ${n + 1} ${tone} ${width}`);
        await t.shot(`หน้า-encode-ป้าย-${n + 1}-${tone}-${width}`);
      }
      await t.page.setViewportSize({ width: 1280, height: 800 });
    });
};

const TONES = [
  ["สว่าง", {}],
  ["มืด", { tone: "night" }],
];
const off = { seed: [{ file: "edges" }] },
  on = { seed: [{ file: "long", spec: { picture: ALL_ON }, ...OWN }] },
  found = { seed: ["edges", "film", "unsure", "hdr10"].map((file) => ({ file })) };
export const lookScenes = [
  ...TONES.flatMap(([tone, sim]) => [
    { name: `หน้าตาปิดหมด ${tone}`, run: looks("ปิดหมด", tone), sim: { ...off, ...sim } },
    { name: `หน้าตาเปิดหมด ${tone}`, run: looks("เปิดหมด", tone), sim: { ...on, ...sim } },
    { name: `ป้ายหน้า encode ${tone}`, run: badges(tone), sim: { ...found, ...sim } },
  ]),
  { name: "ของที่กาง", run: popups, sim: on },
];
