// ฉากวัดหน้าตาทุกสภาพ ที่ 1280 × 800 กับ 2560 × 1440 ทั้งโทนสว่างและมืด ของที่กาง และสีตอนชี้ปุ่ม (BUGS ข้อ 1069)
import { MENU, PAGE } from "./kit.mjs";

const SIZES = [
  [1280, 800],
  [2560, 1440],
];
const many = (n) =>
  Array.from({ length: n }, (_, i) => ({
    file: ["main", "hdr10", "vertical", "long"][i % 4],
    title: `ตอนที่ ${i + 1} ${i % 4 === 3 ? "とても長いタイトルの映画 The Extremely Long Movie Title That Never Ends" : "ทะเลใต้"}`,
  }));
/** สภาพของหน้า · pick คือแถวที่เลือก */
const LOOKS = {
  ว่าง: { seed: [] },
  ทุกสถานะ: {
    seed: [
      { file: "vertical", state: "work" },
      { file: "main" },
      { file: "hdr10", state: "done" },
      { file: "broken", state: "fail" },
      { file: "hurt", state: "done" },
      { file: "unreadable" },
      { file: "main", state: "stop" },
      { file: "english", state: "done", trashed: true },
    ],
  },
  ชื่อยาวเลือกอยู่: {
    seed: [
      { file: "long" },
      { file: "long", state: "work" },
      { file: "long", state: "done" },
      { file: "long", state: "fail" },
    ],
    pick: 0,
  },
  เรื่องเดียวเลือกอยู่: { seed: [{ file: "main" }], pick: 0 },
  มีข้อห้าม: { seed: [{ file: "hdr10", preset: "devices-blu-ray" }], pick: 0 },
  ร้อยห้าสิบเรื่อง: { seed: many(150) },
};

async function looks(t, tone) {
  for (const [name, { seed, pick }] of Object.entries(LOOKS))
    await t.part(`${name} ${tone}`, async () => {
      await t.enc(() => (window.__enc.hold = 40));
      await t.load(seed);
      if (seed.length) await t.agree(`${name} ${tone}`);
      if (pick !== undefined) await t.page.locator("[data-enc-row] [data-enc-title]").nth(pick).click();
      if (name === "มีข้อห้าม") await t.page.waitForSelector("[data-enc-problem]");
      if (seed.some((s) => s.state === "work")) await t.reads("[data-enc-pct]", /40/);
      for (const [width, height] of SIZES) {
        await t.page.setViewportSize({ width, height });
        await t.enc(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        await t.layout(`${name} ${tone} ${width}`);
        await t.shot(`${name}-${tone}-${width}`);
      }
      await t.page.setViewportSize({ width: 1280, height: 800 });
    });
}

/** ชี้ทุกปุ่มที่เห็น สีต้องเปลี่ยน ปุ่มที่กดไม่ได้ต้องบอกเหตุผล */
async function hover(t, tone) {
  await t.part(`ชี้ปุ่ม ${tone}`, async () => {
    await t.load(LOOKS["ทุกสถานะ"].seed);
    await t.page.locator("[data-enc-row] [data-enc-title]").nth(1).click();
    const face = (e) => {
      const s = (x) => {
        const c = getComputedStyle(x);
        return [
          c.backgroundColor,
          c.color,
          c.borderColor,
          c.boxShadow,
          c.filter,
          c.opacity,
          c.textDecorationLine,
          c.backgroundImage,
        ].join();
      };
      return [e, ...e.querySelectorAll("*")].map(s).join("|");
    };
    const dull = [],
      silent = [];
    const buttons = await t.page.locator(`${PAGE} button:visible`).elementHandles();
    for (const b of buttons) {
      const { name, off, why, x, y } = await b.evaluate((e) => {
        e.scrollIntoView({ block: "nearest" });
        const r = e.getBoundingClientRect();
        return {
          name: window.__see.nameOf(e),
          off: e.disabled || e.getAttribute("aria-disabled") === "true",
          why: e.title || e.closest("[title]")?.title,
          x: r.left + r.width / 2,
          y: r.top + r.height / 2,
        };
      });
      if (off) {
        if (!why && !name.startsWith("start")) silent.push(name);
        continue;
      }
      await t.page.mouse.move(2, 2);
      const before = await b.evaluate(face);
      await t.page.mouse.move(x, y);
      if ((await b.evaluate(face)) === before) dull.push(name);
    }
    t.check(`ชี้แล้วเปลี่ยนสีทุกปุ่ม ${buttons.length} ปุ่ม ${tone}`, buttons.length > 15 && !dull.length, {
      ปุ่ม: buttons.length,
      ไม่เปลี่ยน: dull,
    });
    t.check(`ปุ่มที่กดไม่ได้บอกเหตุผลทุกปุ่ม ${tone}`, !silent.length, silent);
  });
}

/** ของที่กาง ดรอปดาวน์กับกล่อง ⓘ ทุกอันในหน้า ที่จอเล็ก */
async function popups(t) {
  await t.part("ดรอปดาวน์", async () => {
    for (const which of ["preset", "container", "after"]) {
      await t.openMenu(`[data-enc-${which}]`);
      await t.poke(`รายการ ${which}`, MENU);
      const spun = () =>
        t.page.$eval(`[data-enc-${which}] .dd`, (dd) => {
          const [face, arrow] = [dd.querySelector("svg"), dd.lastElementChild].map(
            (x) => getComputedStyle(x).transform,
          );
          return face === "none" && arrow !== "none";
        });
      await t.until(
        (css) => getComputedStyle(document.querySelector(css).lastElementChild).transform !== "none",
        `[data-enc-${which}] .dd`,
      );
      t.check(`กาง ${which} แล้วหมุนเฉพาะลูกศร ไอคอนหน้าอยู่นิ่ง`, await spun());
      await t.layout(`รายการ ${which}`, MENU);
      await t.shot(`กาง-${which}`);
      await t.page.keyboard.press("Escape");
      t.check(`รายการ ${which} กด Esc แล้วปิด`, await t.until((css) => !document.querySelector(css), MENU));
    }
  });
  await t.part("กล่อง ⓘ", async () => {
    const all = [];
    const openAll = async () => {
      const tips = await t.page.locator(`${PAGE} .infob:visible`).all();
      for (const tip of tips) {
        const name = await tip.getAttribute("data-info");
        if (all.some((x) => x.name === name)) continue;
        await tip.click();
        await t.page.waitForSelector(".infotip");
        await t.poke(`กล่อง ⓘ ${name}`, ".infotip");
        all.push({ name, text: await t.text(".infotip") });
        await t.page.keyboard.press("Escape");
        await t.until(() => !document.querySelector(".infotip"));
      }
    };
    await openAll();
    // วิธีคุมคุณภาพแต่ละแบบมีกล่องของตัวเอง
    for (const [mode, preset] of [
      ["bitrate", "general-h264-fast"],
      ["size", "web-social-25-mb"],
    ]) {
      await t.load([{ file: "main", preset }]);
      if (mode === "bitrate")
        await t.enc(() => {
          Object.assign(window.__enc.queue.items[0].job.spec.video.rate, { mode: "bitrate", kbps: 4000 });
          window.__enc.changed();
        });
      await t.page.waitForSelector(`[data-enc-quality][data-mode="${mode}"]`);
      await openAll();
    }
    t.check(
      "หน้านี้มีปุ่ม ⓘ อย่างน้อยแปดเรื่อง",
      all.length >= 8,
      all.map((x) => x.name),
    );
    t.check(
      "มี ⓘ บอกว่าเข้ารหัสซ้ำแล้วคุณภาพหายเพิ่ม",
      all.some((x) => /เข้ารหัสซ้ำ/.test(x.text)),
      all.map((x) => x.text.slice(0, 40)),
    );
    t.check(
      "มี ⓘ บอกว่า 8 บิตเป็น 10 บิตไม่ได้รายละเอียดคืน",
      all.some((x) => /8 บิต[\s\S]*10 บิต/.test(x.text)),
    );
  });
}

/** คิวยาววาดเฉพาะแถวใกล้จอ เลื่อนแล้วขึ้นครบ */
async function longQueue(t) {
  await t.part("คิวยาว", async () => {
    await t.load(many(400));
    await t.until(() => document.querySelectorAll("[data-enc-row]").length > 0);
    const drawn = await t.count("[data-enc-row]");
    const tall = await t.enc(() => {
      const l = document.querySelector("[data-enc-list]");
      return [l.scrollHeight, l.clientHeight];
    });
    t.check("คิว 400 เรื่อง เลื่อนได้และความสูงครบทุกแถว", tall[0] > 400 * 24 && tall[0] > tall[1], {
      สูง: tall,
      แถวที่วาด: drawn,
    });
    await t.enc(() => {
      const l = document.querySelector("[data-enc-list]");
      l.scrollTop = l.scrollHeight;
    });
    t.check(
      "เลื่อนลงสุดแล้วเห็นเรื่องที่ 400",
      await t.until(() => {
        const l = document.querySelector("[data-enc-list]").getBoundingClientRect();
        return [...document.querySelectorAll("[data-enc-title]")].some(
          (e) => /ตอนที่ 400/.test(e.textContent) && e.getBoundingClientRect().bottom <= l.bottom + 1,
        );
      }),
    );
    await t.shot("คิวยาว-ล่างสุด");
  });
}

/** คิวที่อ่านไฟล์ไม่ได้ ห้ามขึ้นเป็นคิวว่าง */
async function broken(t) {
  await t.part("อ่านคิวไม่ได้", async () => {
    t.same("หน้าอยู่สถานะอ่านคิวไม่ได้ ไม่ใช่คิวว่าง", await t.page.getAttribute(PAGE, "data-view"), "broken");
    t.check("บอกเหตุผลที่อ่านไม่ได้", /ไฟล์คิวเสีย บรรทัดที่ 3/.test(await t.text(PAGE)));
    await t.layout("อ่านคิวไม่ได้");
    const at = await t.mark();
    await t.tap("[data-enc-reload]");
    t.same("ปุ่มอ่านใหม่ ให้โปรแกรมอ่านไฟล์อีกครั้ง", (await t.sent("venc_queue_reopen", at)).args, { fresh: false });
    t.check("แล้วถามคิวใหม่", !!(await t.sent("venc_queue", at)));
    t.same("ยังเสียอยู่ หน้ายังบอกว่าอ่านไม่ได้", await t.page.getAttribute(PAGE, "data-view"), "broken");
    await t.shot("อ่านคิวไม่ได้");
    const from = await t.mark();
    await t.tap("[data-enc-fresh]");
    t.same("ปุ่มเริ่มคิวใหม่ เก็บไฟล์เดิมไว้", (await t.sent("venc_queue_reopen", from)).args, { fresh: true });
    t.check("เริ่มคิวใหม่แล้วเพิ่มไฟล์ได้", await t.until((css) => document.querySelector(css).dataset.view === "empty", PAGE));
  });
}
async function loading(t) {
  await t.part("กำลังโหลดคิว", async () => {
    t.same("รอคำตอบอยู่ หน้าเป็นกำลังโหลด ไม่ขึ้นว่าว่าง", await t.page.getAttribute(PAGE, "data-view"), "loading");
    await t.shot("กำลังโหลดคิว");
    t.check("ได้คำตอบแล้วขึ้นคิว", await t.until(() => document.querySelector("[data-encodepage]").dataset.view === "list"));
    t.check(
      "เรื่องที่กำลังอ่านไฟล์ มีโครงจางแทนข้อมูล",
      await t.until(() => !!document.querySelector("[data-enc-row][data-reading]")),
    );
    await t.layout("กำลังอ่านไฟล์");
    await t.shot("กำลังอ่านไฟล์");
  });
}

/** หัวข้อปรับภาพในแผงขวา · ข้างในหน้าต่างตรวจที่ check-encode-picture.mjs */
async function picture(t) {
  await t.part("หัวข้อปรับภาพ", async () => {
    const crop = () => t.enc(() => window.__enc.queue.items[0].job.crop);
    await t.page.locator("[data-enc-row] [data-enc-title]").first().click();
    await t.tap('[data-enc-fix="crop"]');
    t.check(
      "กดตัดตามที่หาให้ ขอบถึงคิว",
      await t.until(() => window.__enc.queue.items[0].job.crop?.top === 138),
      await crop(),
    );
    await t.tap('[data-enc-unfix="crop"]');
    t.check("กดเลิกใช้ คิวไม่ตัดขอบ", await t.until(() => window.__enc.queue.items[0].job.crop === null), await crop());
    await t.page.locator("[data-enc-row] [data-enc-title]").nth(1).click();
    await t.tap('[data-enc-fix="hdr"]');
    t.check("แปลง HDR แล้วหัวข้อปรับภาพบอกว่าปรับ", await t.reads("[data-enc-picsum]", /แปลง HDR/));
    await t.page.locator("[data-enc-crf] [role=slider]").focus();
    await t.page.keyboard.press("ArrowRight");
    const ring = await t.page.$eval("[data-enc-crf] [role=slider]", (e) => {
      const accent = document.createElement("i");
      accent.style.color = "var(--accent-d)";
      const want = getComputedStyle(document.body.appendChild(accent)).color;
      accent.remove();
      return [getComputedStyle(e).outlineColor, want];
    });
    t.same("แถบเลื่อนที่เลือกด้วยแป้นพิมพ์ กรอบเป็นสีของโปรแกรม", ring[0], ring[1]);
    await t.tap("[data-enc-picture]");
    t.check("กดแล้วหน้าต่างปรับภาพเปิด", await t.until(() => !!document.querySelector("[data-encpic]")));
    await t.page.keyboard.press("Escape");
    t.check("กด Esc แล้วหน้าต่างปิด", await t.until(() => !document.querySelector("[data-encpic]")));
  });
}

const both = (name, run, sim) => [
  { name: `${name} สว่าง`, run: (t) => run(t, "สว่าง"), sim },
  { name: `${name} มืด`, run: (t) => run(t, "มืด"), sim: { ...sim, tone: "night" } },
];
export const lookScenes = [
  ...both("หน้าตา", looks, {}),
  ...both("สีตอนชี้", hover, { hold: 40 }),
  { name: "ของที่กาง", run: popups, sim: { seed: [{ file: "main" }, { file: "long" }] } },
  { name: "ปรับภาพ", run: picture, sim: { seed: [{ file: "edges" }, { file: "hdr10" }] } },
  { name: "คิวยาว", run: longQueue, sim: {} },
  { name: "อ่านคิวไม่ได้", run: broken, sim: { broken: "ไฟล์คิวเสีย บรรทัดที่ 3" } },
  { name: "กำลังโหลด", run: loading, sim: { seed: [{ file: "main", reading: true }], queueMs: 1200, readMs: 2500 } },
];
