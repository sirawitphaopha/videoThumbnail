// กล่องรายละเอียดไฟล์ ขนาดกล่องทุกจอ ปุ่มทุกปุ่มนอกแท็บโค้ด และไฟล์ทุกแบบ · ส่วนหนึ่งของ check-file-tree.mjs (BUGS ข้อ 1225.7)
// ช่องโค้ดตรวจแยกที่ card-code.mjs
export const PADDLE = "src-tauri/src/ocr/paddle_dl.rs";

/** ค้นชื่อแล้วกดแถว เหมือนคนกด */
export async function openCard(p, path) {
  // พิมพ์ชื่อโฟลเดอร์ด้วย ชื่อที่มีหลายร้อยไฟล์อย่าง mod.rs แถวที่หาอยู่ไกลจอ ยังไม่ถูกวาด
  await p.locator(".tree-bar .search input").fill(path.split("/").slice(-2).join("/"));
  await p.waitForTimeout(250);
  await p.click(`[data-tree-pane=a] [data-tree-row='${path}']`);
  await p.waitForSelector(`[data-fcard='${path}']`);
  await p.waitForTimeout(250);
}
export const nowAt = (p) => p.locator("[data-fcard]").getAttribute("data-fcard");
export const tabTo = async (p, name) => {
  await p.locator(".fc-headtabs button", { hasText: name }).click();
  await p.waitForTimeout(200);
};
const LOOKS = ["ภาพรวม", "เส้นทาง", "ครอบครัว", "โค้ด"];

/** ของที่ล้นออกนอกกล่อง ปุ่มบนบาร์ที่ทับกัน และฝั่งซ้ายที่ต้องเลื่อน */
const measure = (p) =>
  p.evaluate(() => {
    const box = (e) => e.getBoundingClientRect(),
      d = document.querySelector(".dlg:has([data-fcard])"),
      r = box(d),
      seen = (e) => e.offsetWidth && getComputedStyle(e).visibility !== "hidden";
    const bar = [...document.querySelector(".fc-head").children]
        .filter((e) => seen(e) && e.textContent.trim())
        .map(box),
      left = document.querySelector(".fc-left");
    const out = [...d.querySelectorAll("button, dd, h5, .fc-step")].filter(
      (e) =>
        seen(e) &&
        !e.closest(".fc-codescroll, .fc-tabslot") &&
        (box(e).right > r.right + 1 || box(e).left < r.left - 1),
    );
    return {
      size: [Math.round(r.width), Math.round(r.height)],
      inside: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth,
      overlap: bar.some((a, i) => i && a.left < bar[i - 1].right - 1),
      out: out.map((e) => e.className || e.tagName).slice(0, 3),
      leftHides: left.offsetWidth ? Math.max(0, left.scrollHeight - left.clientHeight) : 0,
    };
  });

/** หกขนาดจอ ทุกหัวข้อ ไฟล์ชื่อสั้นกับชื่อยาว */
async function sizes({ open, check, shot, json }) {
  const long = json.files
    .filter((f) => f.length > 3 && f[7] >= 0 && /\.(tsx?|rs|mjs)$/.test(f[0]))
    .map((f) => f[0])
    .sort((a, b) => b.split("/").pop().length - a.split("/").pop().length)[0];
  await Promise.all(
    [
      [1024, 640],
      [1280, 800],
      [1600, 852],
      [1920, 1032],
      [2400, 1300],
      [2560, 1392],
    ].map(async ([w, h]) => {
      const p = await open(w, h),
        bad = [],
        seen = new Set();
      for (const path of [PADDLE, long]) {
        await openCard(p, path);
        for (const t of LOOKS) {
          await tabTo(p, t);
          const m = await measure(p);
          seen.add(String(m.size));
          if (!m.inside || m.overlap || m.out.length) bad.push([path, t, m]);
          if (t === "ภาพรวม" && h >= 800 && m.leftHides) bad.push(["ฝั่งซ้ายต้องเลื่อน", m.leftHides]);
          if (path === PADDLE) await shot(p, `card-${w}-${LOOKS.indexOf(t)}`);
        }
        await p.keyboard.press("Escape");
      }
      check(`กล่องที่ ${w} × ${h} อยู่ในจอ ขนาดเท่ากันทุกไฟล์ทุกหัวข้อ ไม่มีของล้นหรือทับ`, !bad.length && seen.size === 1, [
        [...seen],
        bad.slice(0, 2),
      ]);
      await p.context().close();
    }),
  );
}

/** ไฟล์ที่ commit ล่าสุดเป็นวันนี้ มีป้ายวันนี้ต่อท้ายวันที่ ต้องอยู่แถวเดียว */
async function today({ open, check, cards }) {
  const p = await open(1280, 800);
  const path = cards.paths.find((q, i) => q.startsWith("src-tauri/src/vencode/") && cards.cards[i].log.length > 5);
  await openCard(p, path);
  const tall = await p.evaluate(() => {
    const row = document.querySelectorAll(".fc-facts dd")[2];
    // วันที่ตรวจอาจไม่มีไฟล์ที่แก้วันนี้ ใส่ป้ายแบบเดียวกันวัดแทน
    if (!row.querySelector(".fc-today")) row.insertAdjacentHTML("beforeend", '<span class="fc-today">วันนี้</span>');
    return row.getBoundingClientRect().height;
  });
  check("จอเล็ก วันที่ รุ่น และป้ายวันนี้อยู่แถวเดียวกัน", tall < 30, tall);
  await p.context().close();
}

/** ไปมาระหว่างไฟล์ เส้นทาง ครอบครัว โฟลเดอร์ */
async function walk({ open, check, cards }) {
  const p = await open(1280, 800);
  await openCard(p, PADDLE);
  const mine = cards.cards[cards.paths.indexOf(PADDLE)];
  const facts = (await p.locator(".fc-facts").innerText()).replace(/\s+/g, " ");
  check(
    "บอกชนิด วันสร้าง วันแก้ จำนวน commit และขนาด",
    ["Rust", "17 พ.ย.", "2569", "22:17", `${mine.log.length} commit`, "บรรทัด", "KB"].every((x) => facts.includes(x)),
    facts,
  );
  await p.click("[data-fc-golog]");
  const rows = () => p.locator(".fc-log .fc-step").count();
  check("กดจำนวน commit ไปหน้าเส้นทาง มีครบทุก commit", (await rows()) === mine.log.length, await rows());
  await p.click("[data-fc-pick=edit]");
  const edits = mine.log.filter((x) => x[1] === "edit").length,
    picked = await rows();
  await p.click("[data-fc-pick=edit]");
  check("กดป้ายแล้วเหลือเฉพาะแบบนั้น กดซ้ำกลับมาครบ", picked === edits && (await rows()) === mine.log.length, picked);
  await p.click("[data-fc-jump]");
  await p.waitForTimeout(250);
  check("ไอคอนในแถวที่แบ่งไฟล์ พาไปไฟล์ที่แบ่งออก", (await nowAt(p)) === PADDLE.replace(".rs", "_tests.rs"), await nowAt(p));
  await p.click("[data-fc-back]");
  await p.waitForTimeout(200);
  check("ปุ่มกลับพาไปไฟล์เดิม แล้วกดต่อไม่ได้", (await nowAt(p)) === PADDLE && (await p.locator("[data-fc-back]").isDisabled()));
  await p.click("[data-fc-next]");
  const next = await nowAt(p);
  await p.click("[data-fc-prev]");
  check("ถัดไปกับก่อนหน้าไปคนละทางและกลับมาที่เดิม", next !== PADDLE && (await nowAt(p)) === PADDLE, next);
  await tabTo(p, "ครอบครัว");
  const kin = await p.locator(".fc-tab").innerText(),
    names = (list) => list.map((i) => cards.paths[i].split("/").pop());
  check(
    "ครอบครัวบอกไฟล์ที่ใช้ครบ",
    names(mine.use).every((n) => kin.includes(n)),
    names(mine.use),
  );
  // กดโฟลเดอร์ในที่อยู่ เลือกไฟล์ในนั้น
  await p.click("[data-fc-crumb='src-tauri/src/ocr/']");
  await p.waitForSelector(".fc-dirbox [data-fc-dirfile]");
  await p.waitForTimeout(200);
  const list = await p.evaluate(() => {
    const r = document.querySelector(".fc-dirbox").getBoundingClientRect();
    return [
      r.bottom <= innerHeight && r.right <= innerWidth,
      !!document.querySelector(".fc-dirbox [aria-current=true]"),
    ];
  });
  await p.click("[data-fc-dirfile='src-tauri/src/ocr/paddle.rs']");
  await p.waitForTimeout(250);
  check(
    "กดโฟลเดอร์ในที่อยู่ เห็นไฟล์ในชั้นนั้น เลือกแล้วไปไฟล์นั้น",
    list.every(Boolean) && (await nowAt(p)) === "src-tauri/src/ocr/paddle.rs",
    [list, await nowAt(p)],
  );
  await p.click("[data-fc-close]");
  await p.waitForTimeout(400);
  const sel = await p.evaluate(() => {
    const s = document.querySelector("[data-tree-pane=a] .ft-row.sel"),
      r = s?.getBoundingClientRect(),
      l = document.querySelector("[data-tree-pane=a] [data-tree-list]").getBoundingClientRect();
    return [s?.dataset.treeRow, !!r && r.top >= l.top && r.bottom <= l.bottom];
  });
  check("ปิดกล่องแล้วผังไปอยู่ที่ไฟล์สุดท้ายที่ดู", sel[0] === "src-tauri/src/ocr/paddle.rs" && sel[1], sel);
  // เปิดด้วยแป้นพิมพ์จากผัง แล้วกดถัดไปรัว ๆ
  await p.locator("[data-tree-pane=a] [data-tree-list]").focus();
  await p.keyboard.press("Enter");
  await p.waitForSelector("[data-fcard='src-tauri/src/ocr/paddle.rs']");
  await p.evaluate(() => {
    for (let i = 0; i < 40; i++) document.querySelector("[data-fc-next]").click();
  });
  await p.waitForTimeout(300);
  const far = await nowAt(p),
    shown = await p.locator(".fc-title b").innerText();
  check("Enter ในผังเปิดกล่อง กดถัดไปรัวสี่สิบครั้งยังตรงกับชื่อที่ขึ้น", far.endsWith(`/${shown}`) && !far.endsWith("paddle.rs"), far);
  await p.context().close();
}

/** กราฟ พจนานุกรม และกล่อง ⓘ */
async function parts({ open, check, cards, shot }) {
  const p = await open(2560, 1392, { tone: "night" });
  await openCard(p, PADDLE);
  await p.waitForTimeout(900);
  await shot(p, "card-night");
  const steps = p.locator("[data-fc-dotlist] button.on .fc-subject"),
    last = await steps.innerText();
  await p.click("[data-fc-pager] button:first-child");
  await p.waitForTimeout(150);
  check("ลูกศรใต้กราฟเลื่อนทีละ commit", (await steps.innerText()) !== last);
  await p.locator(".fc-grow .dot").first().focus();
  await p.keyboard.press("Enter");
  check("กดจุดแรกด้วยแป้นพิมพ์ ได้ commit ที่สร้างไฟล์", (await p.locator("[data-fc-dotlist] .k-born").count()) === 1);
  const g = await p.locator(".fc-plot > svg").boundingBox(),
    out = [];
  for (const k of [0.02, 0.5, 0.98]) {
    await p.mouse.move(g.x + g.width * k, g.y + g.height / 2);
    await p.waitForTimeout(160);
    const b = await p.locator(".fc-onplot").boundingBox();
    if (!b || b.x < g.x - 1 || b.x + b.width > g.x + g.width + 1) out.push([k, b]);
  }
  check("ป้ายตามเมาส์อยู่ในกราฟทั้งสองขอบ", !out.length, out);
  await p.mouse.move(5, 5);
  // กล่อง ⓘ ทุกปุ่มที่เห็น ทุกหัวข้อ
  const tips = [];
  for (const t of LOOKS) {
    await tabTo(p, t);
    const all = p.locator(".dlg [data-info]");
    for (let i = 0; i < (await all.count()); i++) {
      if (!(await all.nth(i).isVisible())) continue;
      await all.nth(i).click();
      await p.waitForTimeout(90);
      const r = await p.evaluate(() => {
        const e = [...document.querySelectorAll(".infotip")].find((x) => x.offsetWidth),
          b = e?.getBoundingClientRect();
        return b ? [b.top >= 0 && b.left >= 0 && b.bottom <= innerHeight && b.right <= innerWidth, e.innerText] : null;
      });
      if (!r?.[0] || /files\.(card|role)\./.test(r[1])) tips.push([t, i, r?.[1]?.slice(0, 40)]);
      await p.keyboard.press("Escape");
    }
  }
  check("กล่อง ⓘ ทุกปุ่มกางอยู่ในจอและมีข้อความ Esc ปิดแค่กล่อง ⓘ", !tips.length && (await nowAt(p)) === PADDLE, tips);
  await tabTo(p, "ภาพรวม");
  await p.click("[data-fc-word=dl]");
  await p.waitForSelector("[data-fc-dict]");
  await p.waitForTimeout(300);
  const dl = cards.cards.filter((c) => c.words?.includes("dl")).length,
    said = await p.locator(".fc-dictfiles").innerText();
  check(
    "กดคำในชื่อไฟล์ เปิดพจนานุกรมที่คำนั้น จำนวนไฟล์ตรง",
    said.includes("download") && said.includes(`${dl} ไฟล์`),
    said.slice(0, 90),
  );
  await p.locator(".fc-dicthead input").fill("โหลด");
  await p.waitForTimeout(250);
  const hits = await p.locator(".fc-dictlist button").allInnerTexts();
  check(
    "พจนานุกรมค้นด้วยคำไทยได้",
    hits.length > 0 && hits.length < 60 && hits.every((x) => x.includes("โหลด")),
    hits.length,
  );
  await shot(p, "card-dict");
  // ช่องค้นมีคำอยู่ Esc แรกล้างคำ ครั้งที่สองปิดหน้าต่าง
  await p.keyboard.press("Escape");
  await p.waitForTimeout(150);
  const cleared = (await p.locator(".fc-dicthead input").inputValue()) === "";
  await p.keyboard.press("Escape");
  await p.waitForTimeout(150);
  check(
    "Esc ล้างคำค้นก่อน แล้วปิดแค่พจนานุกรม กล่องไฟล์ยังอยู่",
    cleared && !(await p.$("[data-fc-dict]")) && (await nowAt(p)) === PADDLE,
  );
  await p.click("[data-fc-opendict]");
  await p.waitForSelector("[data-fc-dict]");
  await p.locator(".fc-dictfiles [data-fc-link]").first().click();
  await p.waitForTimeout(250);
  check("กดไฟล์ในพจนานุกรม กลับมาที่กล่องของไฟล์นั้น", !(await p.$("[data-fc-dict]")) && !!(await nowAt(p)));
  await p.context().close();
}

/** ไฟล์ที่ไม่ใช่โค้ด ไฟล์ที่ยังไม่ commit และไฟล์ที่ย้ายที่ */
async function kinds({ open, check, json, cards }) {
  const p = await open(1280, 800);
  const see = async (path, tab) => {
    await openCard(p, path);
    await tabTo(p, tab);
    await p.waitForTimeout(350);
    return p.locator(".dlg:has([data-fcard])").innerText();
  };
  const shut = () => p.keyboard.press("Escape");
  const pic = json.files.find((f) => f.length > 3 && f[0].endsWith("icons/icon.png"))[0];
  await see(pic, "โค้ด");
  const wide = await p
    .waitForFunction(() => document.querySelector(".fc-pic")?.naturalWidth, null, { timeout: 8000 })
    .then((x) => x.jsonValue())
    .catch(() => 0);
  check("ไฟล์รูปเปิดดูรูปได้", wide > 0, wide);
  await shut();
  const md = await see("docs/WIKI.md", "โค้ด");
  check("เอกสารบอกเหตุผลที่เปิดอ่านไม่ได้", md.includes("เอกสารยังเปิดอ่านในกล่องนี้ไม่ได้"), md.slice(0, 200));
  await shut();
  const raw = json.files.find((f) => f.length > 3 && f[6] === -1 && /\.(mjs|tsx?)$/.test(f[0]));
  if (raw) {
    const t = await see(raw[0], "เส้นทาง");
    check("ไฟล์ที่ยังไม่ commit บอกว่ายังไม่มีเส้นทาง ไม่ขึ้นวันเพี้ยน", t.includes("ยังไม่ได้ commit") && !/NaN|Invalid/.test(t));
    await shut();
  }
  // หัวไฟล์ยาวที่สุดต้องอ่านได้ครบ เลื่อนลงถึงบรรทัดสุดท้าย
  const long = json.files
    .filter((f) => f.length > 3 && /\.(mjs|tsx?|rs)$/.test(f[0]))
    .sort((a, b) => b[4].length - a[4].length)[0];
  await see(long[0], "ภาพรวม");
  const note = await p.evaluate(() => {
    const t = document.querySelector(".fc-tab");
    t.scrollTop = t.scrollHeight;
    const e = document.querySelector("[data-fc-headnote]"),
      r = e.getBoundingClientRect(),
      b = t.getBoundingClientRect();
    return [r.bottom <= b.bottom + 1, e.scrollWidth <= e.clientWidth + 1, e.scrollHeight <= e.clientHeight + 1];
  });
  check("บันทึกหัวไฟล์ที่ยาวที่สุดอ่านได้ถึงบรรทัดสุดท้าย ไม่โดนตัด", note.every(Boolean), [long[0], note]);
  await shut();
  // ไฟล์ที่เคยย้าย กราฟเริ่มวันที่สร้างจริง เดิมเริ่มวันที่ย้าย (BUGS ข้อ 1214 เจอ 81 ไฟล์)
  const moved = "src-tauri/src/audio/graphimg/mod.rs";
  if (cards.paths.includes(moved)) {
    await see(moved, "ภาพรวม");
    const first = await p.locator(".fc-grow figcaption span").first().innerText();
    check("กราฟของไฟล์ที่เคยย้ายเริ่มวันที่สร้างจริง", first === "9 พ.ย.", first);
  }
  await p.context().close();
}

/** ชุดไอคอนเดิม ทุกปุ่มต้องมีรูป */
async function classic({ open, check, shot }) {
  const p = await open(1600, 852, { icons: "classic" });
  await openCard(p, PADDLE);
  await tabTo(p, "โค้ด");
  const none = await p.evaluate(() =>
    [...document.querySelectorAll(".fc-headtabs button, .fc-codebar button")]
      .filter((e) => {
        const g = e.querySelector("svg path, svg circle, svg rect");
        return (
          !g || g.getBoundingClientRect().width + g.getBoundingClientRect().height < 4 || e.querySelector(".lucide")
        );
      })
      .map((e) => e.title || e.textContent),
  );
  check("ชุดไอคอนเดิม ทุกปุ่มมีรูปของชุดเดิม", !none.length, none);
  await shot(p, "card-classic");
  await p.context().close();
}

export async function cardChecks(ctx) {
  await Promise.all([sizes(ctx), walk(ctx), parts(ctx), kinds(ctx), classic(ctx), today(ctx)]);
}
