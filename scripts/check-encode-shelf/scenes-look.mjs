// ฉากหน้าตาของชั้นไฟล์ที่แปลง ปกไม่ถูกตัดหรือบีบ คอลัมน์ตรง สองขนาดจอ สว่างกับมืด ของที่กาง สีตอนชี้ (BUGS ข้อ 1105 694 1073)
import { MENU } from "../check-encode/kit.mjs";
import { ES, SLOTS } from "./names.mjs";

const SIZES = [
  [1280, 800],
  [2560, 1440],
];
const resize = async (t, width, height) => {
  await t.page.setViewportSize({ width, height });
  await t.drawn();
  await t.drawn();
};

/** ปกทุกใบที่เลื่อนผ่าน เห็นเต็มใบ ช่องตามสัดส่วนที่กำหนด */
async function coversOf(t, name, adult) {
  const all = new Map(),
    wants = SLOTS[adult ? "adult" : "normal"],
    top = await t.enc(() => window.__shelf.scroller()?.scrollHeight ?? 0);
  for (let y = 0; y <= top; y += 500) {
    await t.enc((y) => (window.__shelf.scroller().scrollTop = y), y);
    await t.drawn();
    await t.until(() => window.__shelf.cards().every((c) => [...c.querySelectorAll("img")].every((i) => i.complete)));
    for (const c of await t.enc(() => window.__shelf.covers())) all.set(c.id, c);
  }
  await t.enc(() => (window.__shelf.scroller().scrollTop = 0));
  const list = [...all.values()],
    bad = (f) => list.filter(f).map((c) => JSON.stringify(c));
  t.check(`${name} มีปกให้วัดอย่างน้อยสิบใบ`, list.length >= 10, list.length);
  t.same(
    `${name} ไม่มีปกถูกตัดขอบ`,
    bad((c) => c.cut > 1),
    [],
  );
  t.same(
    `${name} ไม่มีปกถูกบีบ`,
    bad((c) => c.squash > 1),
    [],
  );
  t.same(
    `${name} ไม่มีปกล้นช่อง`,
    bad((c) => c.over > 0),
    [],
  );
  t.same(
    `${name} ช่องปกตามสัดส่วนที่กำหนด`,
    bad((c) => !wants.some((w) => Math.abs(c.slot - w) < 0.012)),
    [],
  );
}
async function columns(t, name) {
  const rows = (await t.enc(() => window.__shelf.rows())).filter((r) => r.length),
    even = rows.filter((r) => r.every((c) => Math.abs(c.w - r[0].w) < 0.6)),
    first = even[0] ?? [],
    off = even.flatMap((r) => r.filter((c, i) => first[i] && Math.abs(first[i].x - c.x) > 0.6));
  t.check(`${name} คอลัมน์ตรงทุกแถว`, even.length > 0 && !off.length, { แถว: rows.map((r) => r.length), ไม่ตรง: off });
}

const looks = (adult, tone) => async (t) => {
  const page = ES.page(adult),
    key = adult ? "a" : "n",
    who = `${adult ? "ผู้ใหญ่" : "ทั่วไป"} ${tone}`;
  for (const [w, h] of SIZES)
    await t.part(`ชั้นปก ${who} ${w}`, async () => {
      await resize(t, w, h);
      await t.view("grid");
      await t.until(() => window.__shelf.rows().some((r) => r.length > 2));
      await t.layout(`ชั้นปก ${who} ${w}`, page);
      t.same(`ชั้นปก ${who} ${w} การ์ดจางยังอ่านออก`, await t.enc(() => window.__shelf.faded()), []);
      await columns(t, `ชั้นปก ${who} ${w}`);
      await t.shot(`ชั้นปก-${who}-${w}`);
      await coversOf(t, `ชั้นปก ${who} ${w}`, adult);
      await t.enc(() => {
        const s = window.__shelf.scroller();
        s.scrollTop = s.scrollHeight;
      });
      await t.drawn();
      await t.layout(`ชั้นปก ${who} ${w} เลื่อนลงสุด`, page);
      t.same(`ชั้นปก ${who} ${w} เลื่อนลงสุด การ์ดจางยังอ่านออก`, await t.enc(() => window.__shelf.faded()), []);
      await t.shot(`ชั้นปก-${who}-${w}-ล่าง`);
      await t.enc(() => (window.__shelf.scroller().scrollTop = 0));
    });
  for (const [w, h] of SIZES)
    await t.part(`ตาราง ${who} ${w}`, async () => {
      await resize(t, w, h);
      await t.view("table");
      await t.until(() => window.__shelf.rows().every((r) => r.length === 1));
      await t.layout(`ตาราง ${who} ${w}`, page);
      t.same(`ตาราง ${who} ${w} แถวจางยังอ่านออก`, await t.enc(() => window.__shelf.faded()), []);
      await t.shot(`ตาราง-${who}-${w}`);
      await t.view("grid");
    });
  for (const [w, h] of SIZES)
    await t.part(`แผง ${who} ${w}`, async () => {
      await resize(t, w, h);
      for (const kind of ["tall", "wide", "lost"]) {
        await t.open(`enc-${key}-${kind}`);
        await t.drawn();
        await t.layout(`แผง ${kind} ${who} ${w}`, ES.detail);
        await t.poke(`แผง ${kind} ${who} ${w}`, ES.detail);
        const art = await t.enc((css) => {
          const i = [...document.querySelectorAll(`${css} img`)].find(
            (x) => window.__see.seen(x) && x.naturalWidth > 20,
          );
          return (
            i && {
              เพี้ยน: Math.abs(i.offsetWidth / i.offsetHeight / (i.naturalWidth / i.naturalHeight) - 1),
              fit: getComputedStyle(i).objectFit,
            }
          );
        }, ES.detail);
        t.check(`แผง ${kind} ${who} ${w} ปกในแผงไม่ถูกตัดหรือบีบ`, !!art && (art.เพี้ยน < 0.02 || art.fit === "contain"), art);
        await t.shot(`แผง-${kind}-${who}-${w}`);
      }
      await t.clear();
    });
  await resize(t, 1280, 800);
};

/** ดรอปดาวน์ ⓘ และเมนูคลิกขวาริมจอ */
async function popups(t) {
  for (const css of [ES.sort, ES.filter])
    await t.part(`รายการ ${css}`, async () => {
      if (
        !(await t.page
          .locator(`${css}:visible`)
          .first()
          .evaluate((e) => !!(e.matches(".dd") || e.querySelector(".dd"))))
      )
        return;
      await t.page.locator(`${css}:visible :is(.dd), ${css}.dd:visible`).first().click();
      await t.page.waitForSelector(MENU);
      await t.poke(`รายการ ${css}`, MENU);
      await t.layout(`รายการ ${css}`, MENU);
      await t.shot(`กาง-${css.slice(9, -1)}`);
      await t.page.keyboard.press("Escape");
      t.check(`รายการ ${css} กด Esc แล้วปิด`, await t.until((css) => !document.querySelector(css), MENU));
    });
  await t.part("กล่อง ⓘ", async () => {
    await t.open("enc-n-tall");
    const tips = await t.page.locator(`:is(${ES.page(false)}, ${ES.detail}) .infob:visible`).all();
    for (const tip of tips) {
      const name = await tip.getAttribute("data-info");
      await tip.click();
      await t.page.waitForSelector(".infotip");
      await t.poke(`กล่อง ⓘ ${name}`, ".infotip");
      await t.page.keyboard.press("Escape");
      await t.until(() => !document.querySelector(".infotip"));
    }
    await t.clear();
  });
  await t.part("คลิกขวาริมจอ", async () => {
    for (const [name, at] of [
      [
        "ใบขวาสุดของแถวล่าง",
        (all) => {
          const low = Math.max(...all.map((c) => c.getBoundingClientRect().top).filter((y) => y < innerHeight - 60));
          return all.filter((c) => Math.abs(c.getBoundingClientRect().top - low) < 4).at(-1);
        },
      ],
      ["ใบแรก", (all) => all[0]],
    ]) {
      const spot = await t.enc((src) => {
        const r = new Function(`return (${src})`)()(window.__shelf.cards()).getBoundingClientRect();
        return { x: r.right - 8, y: Math.min(r.bottom - 8, innerHeight - 40) };
      }, String(at));
      await t.page.mouse.click(spot.x, spot.y, { button: "right" });
      await t.page.waitForSelector(ES.menu);
      await t.poke(`เมนู ${name}`, ES.menu);
      await t.layout(`เมนู ${name}`, ES.menu);
      await t.shot(`คลิกขวา-${name}`);
      await t.clear();
    }
  });
}

/** ชี้ทุกปุ่มในหน้าและในแผง สีต้องเปลี่ยน */
async function hover(t) {
  const face = (e) =>
    [e, ...e.querySelectorAll("*")]
      .map((x) => {
        const c = getComputedStyle(x);
        return [
          c.backgroundColor,
          c.backgroundImage,
          c.color,
          c.borderColor,
          c.boxShadow,
          c.filter,
          c.opacity,
          c.textDecorationLine,
          c.transform,
        ].join();
      })
      .join("|");
  const sweep = async (name, css) => {
    const dull = [],
      all = await t.page.locator(`${css} button:visible`).elementHandles();
    for (const b of all) {
      const info = await b.evaluate((e) => {
        e.scrollIntoView({ block: "nearest" });
        const r = e.getBoundingClientRect();
        return {
          name: e.getAttribute("aria-label") || e.textContent.trim().slice(0, 30),
          off: e.disabled || e.getAttribute("aria-disabled") === "true",
          on: e.matches(".on, [aria-pressed=true]"),
          x: r.left + r.width / 2,
          y: r.top + r.height / 2,
        };
      });
      if (info.off || info.on) continue;
      await t.page.mouse.move(2, 2);
      const before = await b.evaluate(face);
      await t.page.mouse.move(info.x, info.y);
      if ((await b.evaluate(face)) === before) dull.push(info.name);
    }
    t.check(`${name} ชี้แล้วเปลี่ยนสีทุกปุ่ม ${all.length} ปุ่ม`, all.length > 2 && !dull.length, {
      ปุ่ม: all.length,
      ไม่เปลี่ยน: [...new Set(dull)],
    });
  };
  await t.part("ชี้ปุ่ม", async () => {
    await t.open("enc-n-tall");
    await sweep("แผง", ES.detail);
    await t.clear();
    const card = t.card("enc-n-wide"),
      before = await card.evaluate(face);
    await card.hover();
    t.check("ชี้การ์ดแล้วการ์ดเปลี่ยน", (await card.evaluate(face)) !== before);
  });
}

/** ช่องเมนูเตี้ยลงทีหลัง ปุ่มของหน้าที่เปิดอยู่ยังเห็นเต็มปุ่ม ไม่โดนตัดครึ่ง (BUGS ข้อ 1154) */
async function menu(t) {
  for (const height of [760, 720, 680, 800]) {
    await resize(t, 1280, height);
    const gap = await t.enc(() => {
      const box = document.querySelector("[data-navlist]").getBoundingClientRect(),
        on = document.querySelector("[data-navlist] .nav.on").getBoundingClientRect();
      return [on.top - box.top, box.bottom - on.bottom].map(Math.round);
    });
    t.check(`หน้าต่างสูง ${height} ปุ่มของหน้าที่เปิดอยู่เห็นเต็มปุ่ม`, Math.min(...gap) >= 0, gap);
  }
}

export const lookScenes = [
  { name: "หน้าตาทั่วไป สว่าง", run: looks(false, "สว่าง"), sim: {} },
  { name: "หน้าตาทั่วไป มืด", run: looks(false, "มืด"), sim: { tone: "night" } },
  { name: "หน้าตาผู้ใหญ่ สว่าง", run: looks(true, "สว่าง"), adult: true, sim: {} },
  { name: "หน้าตาผู้ใหญ่ มืด", run: looks(true, "มืด"), adult: true, sim: { tone: "night" } },
  { name: "ของที่กาง", run: popups, sim: {} },
  { name: "สีตอนชี้", run: hover, sim: {} },
  { name: "เมนูซ้าย", run: menu, sim: {}, adult: true },
];
