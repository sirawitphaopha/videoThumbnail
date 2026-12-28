// ธีม 22 แบบ เปิดหน้าเลือกธีมที่ใช้แถวตัวจริง ดูว่าอ่านออก พับได้ทุกธีม และกิ่งวางตรง แล้วสลับธีมในหน้าจริง · ส่วนหนึ่งของ check-file-tree.mjs
/** รันในหน้า ความต่างของสีตัวหนังสือกับพื้นของแถวเดียวกัน แบบ WCAG */
function readable() {
  const cv = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  cv.canvas.width = cv.canvas.height = 1;
  const rgb = (...layers) => {
    cv.clearRect(0, 0, 1, 1);
    for (const c of layers) {
      cv.fillStyle = c;
      cv.fillRect(0, 0, 1, 1);
    }
    return [...cv.getImageData(0, 0, 1, 1).data].slice(0, 3);
  };
  const lum = (c) =>
    c
      .map((v) => v / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const css = (e, k) => getComputedStyle(e)[k];
  return [...document.querySelectorAll("[data-mock-theme]")].map((s) => {
    const frame = s.querySelector(".ftree"),
      worst = { ชื่อ: 99, คำอธิบาย: 99, เลข: 99 };
    for (const r of s.querySelectorAll(".ft-row"))
      for (const [k, sel] of [
        ["ชื่อ", ".ft-dir, .ft-file"],
        ["คำอธิบาย", ".ft-desc"],
        ["เลข", ".ft-num:last-child"],
      ]) {
        const e = r.querySelector(sel),
          bg = rgb(css(frame, "backgroundColor"), css(r, "backgroundColor"));
        worst[k] = Math.min(worst[k], ratio(rgb(css(e, "color")), bg));
      }
    // ข้อต่อกิ่งของลูกอยู่ขวากว่าของแม่ทุกระดับ กิ่งไม่หดทับกัน (เคยหดเพราะชื่อคลาสชนกับของกลาง)
    const x = [...s.querySelectorAll(".ft-row")].slice(1).map((r) => {
      const last = r.querySelector(".ft-rails > i:last-child, .ft-text > span:last-child, .ft-text");
      return [Number(r.getAttribute("aria-level")), last.getBoundingClientRect().right];
    });
    return {
      id: s.dataset.mockTheme,
      ...worst,
      เยื้อง: x.every(([l, px]) => x.every(([m, py]) => l <= m || px > py + 12)),
      หัว: !!s.querySelector(".ft-bar"),
    };
  });
}

/** ฟอนต์ที่จอวาดจริงของชื่อไฟล์ ต่อธีม (BUGS ข้อ 1305) · ธีมตามโปรแกรมใช้ Sarabun หน้านี้ไม่ได้โหลดฟอนต์นั้น */
const FONTS = {
  "Segoe UI": "vscode monokai",
  Inter: "darcula finder",
  Tahoma: "folders",
  "Microsoft Sans Serif": "win",
  Consolas: "md mdk github dracula nord catppuccin gruvbox solarized cmd",
  "DejaVu Sans Mono": "terminal",
  "Cascadia Mono": "nvim nvimgreen nvimtree",
  "WebPlus IBM VGA 8x16": "commander",
  VT323: "crt",
};
async function drawnFonts(p) {
  const c = await p.context().newCDPSession(p),
    out = {};
  await c.send("DOM.enable");
  await c.send("CSS.enable");
  const { root } = await c.send("DOM.getDocument");
  for (const id of Object.values(FONTS).flatMap((x) => x.split(" "))) {
    const { nodeId } = await c.send("DOM.querySelector", {
      nodeId: root.nodeId,
      selector: `[data-mock-theme=${id}] .ft-file`,
    });
    out[id] = (await c.send("CSS.getPlatformFontsForNode", { nodeId })).fonts.map((x) => x.familyName).join();
  }
  return out;
}

export async function themeChecks({ browser, BASE, open, check, shot }) {
  const p = await browser.newPage({ viewport: { width: 1880, height: 1000 } });
  await p.goto(`${BASE}file-tree-themes.html`);
  await p.waitForSelector("[data-mock-theme=crt] .ft-row", { timeout: 60000 });
  await p.evaluate(() => document.fonts.ready);
  const drawn = await drawnFonts(p),
    off = Object.entries(FONTS).flatMap(([name, ids]) =>
      ids.split(" ").flatMap((id) => (drawn[id].startsWith(name) ? [] : [[id, name, drawn[id]]])),
    );
  check("ชื่อไฟล์ในทุกธีมวาดด้วยฟอนต์ของโปรแกรมต้นทาง", !off.length && Object.keys(drawn).length === 21, off);
  await p.mouse.move(1, 1);
  await p.waitForTimeout(500);
  const all = await p.evaluate(readable);
  check("มีครบ 22 ธีม", all.length === 22, all.length);
  const dim = all
    .filter((t) => t.ชื่อ < 4.5 || t.คำอธิบาย < 3.5 || t.เลข < 3.5)
    .map((t) => `${t.id} ชื่อ ${t.ชื่อ.toFixed(1)} คำอธิบาย ${t.คำอธิบาย.toFixed(1)} เลข ${t.เลข.toFixed(1)}`);
  check("ทุกธีมอ่านออก ชื่อต่างจากพื้น 4.5 เท่า คำอธิบายกับเลข 3.5 เท่า รวมแถวที่เลือก", !dim.length, dim.join(" | "));
  check(
    "ทุกธีมลูกเยื้องขวากว่าแม่ กิ่งไม่ทับกัน",
    all.every((t) => t.เยื้อง),
    all.filter((t) => !t.เยื้อง).map((t) => t.id),
  );
  const stuck = [];
  for (const { id } of all) {
    const s = p.locator(`[data-mock-theme=${id}]`),
      n = await s.locator(".ft-row").count();
    // รอจนจำนวนแถวเปลี่ยนจริง เครื่องช้าหน้าจอวาดไม่ทันกดทันที
    const until = (shut) =>
      p
        .waitForFunction(
          ([id, n, shut]) => {
            const now = document.querySelectorAll(`[data-mock-theme=${id}] .ft-row`).length;
            return shut ? now < n : now === n;
          },
          [id, n, shut],
          { timeout: 8000 },
        )
        .then(
          () => true,
          () => false,
        );
    await s.locator("[data-tree-row='src']").click();
    const shut = await until(true);
    await s.locator("[data-tree-row='src']").click();
    if (!shut || !(await until(false))) stuck.push(id);
  }
  check("ทุกธีมกดชื่อโฟลเดอร์พับกางได้", !stuck.length, stuck.join(" "));
  const heads = await p.evaluate(() => {
    const bg = (id) => getComputedStyle(document.querySelector(`[data-mock-theme=${id}] .ft-bar`));
    return {
      ไฟสามดวง: [...document.querySelectorAll("[data-mock-theme=terminal] .ft-bar > i")]
        .map((e) => getComputedStyle(e).backgroundColor)
        .join(),
      cmd: bg("cmd").backgroundColor,
      win: bg("win").backgroundImage.includes("gradient"),
      xp: bg("folders").backgroundImage.includes("gradient"),
    };
  });
  check(
    "แถบหัวของ mac CMD และ Windows มีสีของตัวเอง",
    heads.ไฟสามดวง === "rgb(255, 95, 87),rgb(254, 188, 46),rgb(40, 200, 64)" &&
      heads.cmd === "rgb(255, 255, 255)" &&
      heads.win &&
      heads.xp,
    heads,
  );
  await p.close();
  // หน้าจริง เลือกจากช่องธีม แบ่งหมวด และจำไว้
  const q = await open(1920, 1032);
  await q.click("[data-tree-themepick] .dd");
  await q.waitForTimeout(250);
  const menu = await q.evaluate(() => ({
    หมวด: [...document.querySelectorAll(".ddgroup")].map((e) => e.textContent),
    ข้อ: document.querySelectorAll("[role=option]").length,
  }));
  check("ช่องเลือกธีมแบ่ง 6 หมวด ครบ 22 แบบ", menu.หมวด.length === 6 && menu.ข้อ === 22, menu);
  await q.locator("[role=option]", { hasText: "Norton Commander" }).click();
  await q.waitForTimeout(300);
  const now = await q.evaluate(() => [
    [...document.querySelectorAll("[data-tree-theme]")].map((e) => e.getAttribute("data-tree-theme")).join(),
    JSON.parse(localStorage.getItem("files-tree")).theme,
  ]);
  check("เลือกธีมแล้วเปลี่ยนทั้งสองฝั่ง และจำไว้", now[0] === "commander,commander" && now[1] === "commander", now);
  await shot(q, "commander");
  await q.context().close();
}
