// ฉากของ check-gallery-two.mjs คลังภาพสองคลัง (BUGS ข้อ 1113 · ข้อตกลง 2.4)
import { animSim } from "../check-anim/sim.mjs";
import { APP, sceneSim } from "../check-scene/sim.mjs";
import { still } from "../lib/still.mjs";
import { FILES, HIDDEN, KIN, familyScenes, familySim } from "./family.mjs";
import { SECRET, gallerySim, madeSim, sceneList } from "./sim.mjs";

const GAL = {
  kind: (k) => `[data-gal-kind="${k}"]`,
  item: (k) => (k ? `[data-gal-item][data-kind="${k}"]` : "[data-gal-item]"),
  tag: (w) => `[data-gal-tag="${w}"]`,
};
const NAV = { false: "gallery", true: "galleryadult" };

/** เฝ้าทุกภาพที่จอวาด คลังปกติเปิดอยู่แล้วมีของคลังผู้ใหญ่โผล่ในข้อความ ชื่อ หรือที่อยู่ภาพไหม แม้เฟรมเดียว
 * คลังผู้ใหญ่ต้องเห็นคำเดียวกัน ไม่งั้นแปลว่าตัวเฝ้าหาหน้าไม่เจอ · กล่องของช่องหน้าเป็น display contents ใช้ offsetParent ดูไม่ได้ */
const watchLeak = (secret) => {
  window.__leaks = [];
  window.__met = 0;
  const words = (root) => [
    root.innerText,
    ...[...root.querySelectorAll("[title], [alt], [aria-label], img")].flatMap((e) => [
      e.title,
      e.alt,
      e.getAttribute("aria-label"),
      decodeURIComponent(e.src ?? ""),
    ]),
  ];
  const look = () => {
    const page = [...document.querySelectorAll("[data-gallery]")].find((e) => e.getClientRects().length),
      // ชื่อเรื่องที่เลือกขึ้นไปอยู่บนแถบชื่อโปรแกรม นอกตัวหน้า
      bars = [...document.querySelectorAll("[data-gal-bar]")].filter((e) => e.getClientRects().length),
      found = page && [page, ...bars].flatMap(words).find((s) => s?.includes(secret));
    if (found && page.dataset.adult) window.__met++;
    else if (found) window.__leaks.push(found.slice(0, 80));
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
};
async function open(page, { url = APP, gal, start = false, tone, family }) {
  await page.addInitScript({ content: `(${watchLeak})(${JSON.stringify(SECRET)})` });
  await (family ? familySim : gallerySim)(page, gal);
  await animSim(page);
  await madeSim(page);
  await sceneSim(page, { scenes: family ? familyScenes() : sceneList(), tone });
  await page.goto(url);
  await still(page);
  await page.click(`[data-nav="${NAV[start]}"]`);
}
const go = (t, adult) => t.one(`[data-nav="${NAV[adult]}"]`).click();
const number = (s) => Number((/\d[\d,]*/.exec(s)?.[0] ?? "").replace(/,/g, "") || NaN);
const want = (t, adult) => t.eva((a) => window.__gal.want(a), adult);
/** จำนวนบนปุ่มทุกชนิด รอจนอ่านครบ */
async function numbers(t, adult) {
  const need = await want(t, adult);
  // ตัวเลขบนปุ่มนับเฉพาะเรื่องที่เลือก เลือกทุกเรื่องก่อนเทียบทั้งคลัง (BUGS ข้อ 1481)
  await t.one('[data-gal-item=""]').click();
  const read = async () =>
    Object.fromEntries(
      await Promise.all(["still", "anim", "scene", "all"].map(async (k) => [k, number(await t.text(GAL.kind(k)))])),
    );
  for (let i = 0; i < 60 && JSON.stringify(await read()) !== JSON.stringify(need); i++) await t.page.waitForTimeout(60);
  return { got: await read(), need };
}
const leaks = (t) => t.eva(() => [...new Set(window.__leaks)].slice(0, 5));

async function counts(t) {
  for (const adult of [false, true]) {
    await go(t, adult);
    const { got, need } = await numbers(t, adult);
    t.same(`${adult ? "คลังผู้ใหญ่" : "คลังปกติ"} จำนวนบนปุ่มครบทุกชนิด`, got, need);
    await t.shot(adult ? "คลังผู้ใหญ่" : "คลังปกติ");
  }
  t.check("ตัวเฝ้ามองเห็นชื่อเรื่องในคลังผู้ใหญ่", await t.until(() => window.__met > 0));
  await go(t, false);
  t.same("คลังปกติไม่มีของคลังผู้ใหญ่โผล่แม้เฟรมเดียว", await leaks(t), []);
}

/** ค่าตั้งกับรายการภาพมาช้า ยังไม่รู้ว่าเรื่องไหนคลังไหน ห้ามวาดไปก่อน */
async function loading(t) {
  await numbers(t, false);
  t.same("ระหว่างโหลดช้า ไม่มีของคลังผู้ใหญ่โผล่", await leaks(t), []);
}

/** ทำภาพเคลื่อนไหวจากฉากในคลังภาพ เสร็จแล้วกลับมาดู แล้วทำของอีกเรื่อง หน้าต่างต้องเป็นของเรื่องหลัง (BUGS ข้อ 1140) */
async function making(t) {
  await numbers(t, false);
  await t.one(GAL.kind("scene")).click();
  // ชื่อฉากขึ้นต้นด้วยชื่อเรื่อง
  const titles = [
    ...new Set(
      sceneList()
        .filter((s) => !s.adult)
        .map((s) => s.title),
    ),
  ];
  const start = async (title) => {
    await t.page
      .locator(`${GAL.item("scene")}:visible`, { hasText: title })
      .first()
      .click({ button: "right" });
    await t.page.locator(".ctx:visible, [role=menu]:visible").getByText("ทำภาพเคลื่อนไหว").first().click();
    await t.page.waitForSelector("[data-anim]", { state: "visible" });
    return t.text(".dlg:has([data-anim]) h4");
  };
  /** บันทึกแล้วกดดูในคลังภาพ คลังภาพไปที่ภาพของเรื่องนี้แล้วกะพริบบอก */
  const save = async (title) => {
    await t.until(() => !document.querySelector("[data-an-busy]"), null, 6000);
    await t.one("[data-an-save]").click();
    await t.one("[data-an-gallery]").click();
    const lit = await t.until(
      (name) => {
        const cell = document.querySelector("[data-gal-flash]");
        return cell?.getClientRects().length && cell.dataset.galItem.startsWith(`D:\\หนัง\\${name}.mkv|`);
      },
      title,
      5000,
    );
    t.check(`กดดูในคลังภาพของ ${title} พาไปที่ภาพที่เพิ่งทำ`, lit);
  };
  const [one, two] = titles;
  t.check("ทำภาพเคลื่อนไหวจากคลังภาพ หน้าต่างเป็นของเรื่องที่กด", (await start(one)).includes(one));
  await save(one);
  // หน้าที่ซ่อนอยู่ไม่วาดหน้าต่าง ต้องกลับไปหน้าฉากจริงจึงรู้ว่าค้างไหม
  await t.one('[data-nav="scene"]').click();
  await t.page.waitForSelector("[data-scenepage]", { state: "visible" });
  await t.page.waitForTimeout(300);
  t.same("กลับมาหน้าฉาก หน้าต่างที่เสร็จแล้วไม่ค้างอยู่ในหน้าฉาก", await t.count("[data-anim]"), 0);
  await go(t, false);
  // ไปหาภาพที่เพิ่งทำแล้วคลังภาพเลือกเรื่องนั้นไว้
  await t.one('[data-gal-item=""]').click();
  await t.one(GAL.kind("scene")).click();
  const head = await start(two);
  t.check("ทำของอีกเรื่อง หน้าต่างเป็นของเรื่องหลัง", head.includes(two) && !head.includes(one), head);
  await save(two);
  await t.shot("พาไปที่ภาพที่เพิ่งทำ");
}

async function hopping(t) {
  await numbers(t, false);
  for (let i = 0; i < 12; i++) {
    await go(t, i % 2 === 0);
    await t.page.waitForTimeout(25);
  }
  await go(t, false);
  await numbers(t, false);
  t.same("สลับสองเมนูเร็ว ๆ ไม่มีของคลังผู้ใหญ่โผล่ในคลังปกติ", await leaks(t), []);
}

async function searching(t) {
  await numbers(t, false);
  // ช่องค้นหาของคลังภาพอยู่บนแถบชื่อโปรแกรม นอกช่องของหน้า
  await t.page.locator('input[aria-label="ค้นชื่อเรื่อง"]:visible').fill(SECRET);
  await t.page.waitForTimeout(400);
  t.same("ค้นชื่อเรื่องของคลังผู้ใหญ่ในคลังปกติ ไม่เจอ", await t.count(GAL.item()), 0);
  await t.shot("ค้นข้ามคลัง");
}

/** ค่าที่เลือกของสองคลังไม่ปนกัน */
async function apart(t) {
  await numbers(t, false);
  await t.one(GAL.kind("scene")).click();
  await go(t, true);
  await numbers(t, true);
  await t.one(GAL.kind("anim")).click();
  await go(t, false);
  await t.drawn();
  t.check(
    "กลับมาคลังปกติ ยังกรองฉากอยู่",
    (await t.count(GAL.item("scene"))) > 0 && (await t.count(GAL.item("still"))) === 0,
  );
  await go(t, true);
  await t.drawn();
  t.check(
    "คลังผู้ใหญ่ยังกรองภาพเคลื่อนไหวอยู่",
    (await t.count(GAL.item("anim"))) > 0 && (await t.count(GAL.item("scene"))) === 0,
  );
}

async function tagging(t) {
  await numbers(t, false);
  await t.one(GAL.kind("scene")).click();
  await t.one(GAL.tag("ทะเล")).click();
  await t.drawn();
  t.same("ดูทุกเรื่องอยู่ กดแท็กแล้วเห็นฉากจากทุกเรื่อง", await t.count(GAL.item("scene")), 4);
  await t.one(GAL.tag("แรก")).click();
  await t.drawn();
  t.same("สองแท็กพร้อมกัน เหลือฉากที่มีครบ", await t.count(GAL.item("scene")), 1);
  await t.shot("กรองแท็ก");
  t.same("ไม่มีเฟรมไหนเก็บจากหลายไฟล์ ไม่มีปุ่มเฟรมละภาพเดียว", await t.count("[data-gal-one]"), 0);
  await t.one("[data-gal-tag-clear]").click();
  await t.drawn();
  t.same("ล้างแท็กแล้วกลับมาครบ", await t.count(GAL.item("scene")), 4);
}

async function playing(t) {
  await numbers(t, false);
  await t.one(GAL.kind("anim")).click();
  await t.drawn();
  const on = () => t.eva(() => document.querySelectorAll("[data-gal-item][data-playing]").length),
    spots = await t.eva(
      (css) =>
        [...document.querySelectorAll(css)].slice(0, 2).map((e) => {
          const r = e.getBoundingClientRect();
          return [r.x + r.width / 2, r.y + r.height / 2];
        }),
      GAL.item("anim"),
    );
  t.same("ยังไม่ชี้ ไม่เล่น", await on(), 0);
  for (const [i, [x, y]] of spots.entries()) {
    await t.page.mouse.move(x, y);
    t.check(
      `ชี้ช่องที่ ${i + 1} แล้วเล่นช่องเดียว`,
      await t.until(() => document.querySelectorAll("[data-gal-item][data-playing]").length === 1),
    );
  }
  await t.shot("กำลังเล่น");
  await t.page.mouse.move(5, 5);
  t.check("เอาเมาส์ออกแล้วหยุด", await t.until(() => !document.querySelector("[data-gal-item][data-playing]")));
}

/** ภาพของเฟรมเดียวกันจากสามไฟล์ ป้าย ลำดับ ปุ่มเหลือภาพเดียว และเปิดเทียบเฟรม (BUGS ข้อ 1150) */
async function family(t) {
  for (const { adult, source, encoded, cut } of KIN) {
    const at = adult ? "คลังผู้ใหญ่" : "คลังปกติ";
    await go(t, adult);
    await numbers(t, adult);
    await t.one(GAL.kind("still")).click();
    await t.page.locator("[data-gal-list] button:visible", { hasText: source }).first().click();
    // ภาพที่บันทึกโดยไม่ได้กดหัวใจ ต้องรอตารางเฟรมจึงรู้ว่าอยู่วินาทีไหน
    const pictures = HIDDEN + HIDDEN / (FILES - 1);
    t.check(
      `${at} ป้ายจำนวนไฟล์ขึ้นครบ`,
      await t.until(
        // อีกคลังที่ซ่อนอยู่ไม่นับ
        (n) => [...document.querySelectorAll("[data-gal-same]")].filter((e) => e.getClientRects().length).length === n,
        pictures,
      ),
    );
    const cells = () =>
        t.eva(() =>
          [...document.querySelectorAll("[data-gal-cell]")]
            .filter((e) => e.getClientRects().length)
            .map((e) => ({
              file: e.dataset.galCell.split("|")[0].split("\\").at(-1).replace(".mkv", ""),
              side: e.querySelector("[data-gal-side]")?.dataset.galSide ?? "",
              same: Number(e.querySelector("[data-gal-same]")?.dataset.galSame ?? 0),
            })),
        ),
      all = await cells(),
      trio = all.filter((c) => c.same);
    t.same(
      `${at} ภาพของทุกไฟล์อยู่ในกลุ่มของต้นฉบับ`,
      [...new Set(all.map((c) => c.file))].sort(),
      [cut, encoded, source].sort(),
    );
    t.same(`${at} ทุกเฟรมที่เก็บจากหลายไฟล์บอกว่ากี่ไฟล์`, [trio.length, trio[0]?.same], [pictures, FILES]);
    t.check(
      `${at} เฟรมเดียวกันอยู่ติดกัน ต้นฉบับ ไฟล์ที่แปลง ฉากที่ตัด`,
      trio.every((c, i) => c.side === ["original", "encoded", "cut"][i % FILES]),
      trio.map((c) => c.side),
    );
    t.same(
      `${at} เฟรมที่มีจากไฟล์เดียวบอกที่มา แต่ไม่บอกจำนวน`,
      all.filter((c) => !c.same).map((c) => c.side),
      ["encoded"],
    );
    await t.shot(`หลายไฟล์ ${at}${t.tone ? "-มืด" : ""}-${t.width}`);
    const before = number(await t.text(GAL.kind("still")));
    await t.one("[data-gal-one]").click();
    await t.drawn();
    const left = await cells();
    t.same(`${at} เฟรมละภาพเดียว เหลือของต้นฉบับ`, [...new Set(left.filter((c) => c.same).map((c) => c.file))], [source]);
    t.same(`${at} ไม่มีเฟรมไหนหายไปทั้งเฟรม`, left.length, all.length - HIDDEN);
    t.check(
      `${at} บอกว่าซ่อนไปกี่ภาพ`,
      (await t.text("[data-gal-one]")).includes(`ซ่อนไป ${HIDDEN} ภาพ`),
      await t.text("[data-gal-one]"),
    );
    t.same(`${at} เลขบนปุ่มภาพนิ่งเท่าที่เห็น`, number(await t.text(GAL.kind("still"))), before - HIDDEN);
    await t.shot(`เฟรมละภาพเดียว ${at}${t.tone ? "-มืด" : ""}-${t.width}`);
    await t.one("[data-gal-one]").click();
    await t.drawn();
    t.same(`${at} กดซ้ำแล้วกลับมาครบ`, (await cells()).length, all.length);
  }
  await go(t, false);
  t.same("ไฟล์ที่ทำจากเรื่องของคลังผู้ใหญ่ ไม่มีชื่อต้นฉบับโผล่ในคลังปกติ", await leaks(t), []);
  await t.page
    .locator("[data-gal-cell]:visible", { has: t.page.locator('[data-gal-side="cut"]') })
    .first()
    .click({ button: "right" });
  await t.shot("เมนูเทียบเฟรม");
  await t.page.locator(".ctx:visible, [role=menu]:visible").getByText("เทียบเฟรม").first().click();
  const { paths } = await t.sent("cmp_open");
  t.same(
    "เทียบเฟรมเปิดทุกไฟล์ของเฟรมนั้น ต้นฉบับก่อน",
    paths.map((p) => p.split("\\").at(-1)),
    [KIN[0].source, KIN[0].encoded, KIN[0].cut].map((n) => `${n}.mkv`),
  );
}

async function layout(t) {
  await numbers(t, false);
  const out = await t.eva(() => {
    // กรอบของช่องหน้าเป็นศูนย์ (display: contents) วัดจากตัวหน้า
    const page = document.querySelector('[data-pageslot="gallery"] [data-gallery]'),
      f = page.getBoundingClientRect();
    return [...page.querySelectorAll("button, input")]
      .filter(
        (e) =>
          e.offsetParent &&
          (e.getBoundingClientRect().right > f.right + 1 || e.getBoundingClientRect().left < f.left - 1),
      )
      .map((e) => e.title || e.textContent.slice(0, 20));
  });
  t.same("ไม่มีปุ่มเลยขอบหน้า", out, []);
  await t.shot(`หน้าตา-${t.width}${t.tone ? "-มืด" : ""}`);
}

const icons = { root: "[data-gallery]", need: "[data-gal-kind], .dd, .opt", skip: "[data-gal-item]" };

export const galleryScenes = [
  { name: "จำนวน", run: counts },
  { name: "โหลดช้า", sim: { gal: { settingsMs: 700, savedMs: 160 } }, run: loading },
  { name: "ทำแล้วไปดูแล้วกลับ", sim: { gal: { savedMs: 150 } }, run: making },
  { name: "สลับเร็ว", sim: { gal: { savedMs: 60 } }, run: hopping },
  { name: "ค้นข้ามคลัง", run: searching },
  { name: "ค่าแยกกัน", run: apart },
  { name: "แท็ก", run: tagging },
  { name: "เล่นในช่อง", run: playing },
  { name: "หลายไฟล์", sim: { family: true }, run: family },
  { name: "หลายไฟล์ มืด", tone: "night", size: [2560, 1440], sim: { family: true }, run: family },
  { name: "หน้าตา 1280", run: layout },
  { name: "หน้าตา 1280 มืด", tone: "night", run: layout },
  { name: "หน้าตา 2560", size: [2560, 1440], run: layout },
  { name: "หน้าตา 2560 มืด", tone: "night", size: [2560, 1440], run: layout },
].map((s) => ({ open, icons, ...s }));
