// ตัวตรวจว่าหน้าขึ้นจอแล้วไม่ขยับต่อ (BUGS ข้อ 713) ในระบบจำลอง ไม่ต้องเปิดโปรแกรม · หาต้นเหตุในโปรแกรมจริงด้วย scripts/measure-menu.mjs --why
//   สีไอคอนถูกตั้งแต่ขึ้นจอ · ชื่อยาวจางท้ายทันที · บันทึกค่าหนึ่งช่อง ช่องอื่นเป็นชิ้นเดิม · โปรแกรมเลื่อนให้เอง แถบเลื่อนไม่โผล่
// node scripts/check-menu-settle.mjs · ใช้เซิร์ฟเวอร์ 1420 ที่เปิดอยู่ ไม่มีก็เปิด vite เองแล้วปิดตอนจบ
import { spawn } from "child_process";
import { existsSync } from "fs";
import { createRequire } from "module";
if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const URL = "http://127.0.0.1:1420/docs/mockups/theme-live-app.html",
  up = async () => {
    try {
      return (await fetch(URL)).ok;
    } catch {
      return false;
    }
  };
let vite = null;
if (!(await up())) {
  vite = spawn(
    process.execPath,
    ["node_modules/vite/bin/vite.js", "--port", "1420", "--strictPort", "--host", "127.0.0.1"],
    { stdio: "ignore" },
  );
  for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
}
const { chromium } = createRequire(import.meta.url)("playwright"),
  b = await chromium.launch();
let pass = 0,
  fail = 0;
const check = (name, ok, got = "") => {
  if (ok) pass++;
  else fail++;
  console.log(
    `${ok ? "✅" : "❌"} ${name}${got === "" ? "" : `  ${typeof got === "string" ? got : JSON.stringify(got)}`}`,
  );
};

// ① ตัวเทียบข้อมูลชุดใหม่กับชุดเดิม
if (existsSync(new globalThis.URL("../src/lib/keepSame.ts", import.meta.url))) {
  const { keepSame } = await import("../src/lib/keepSame.ts");
  const a = { x: 1, list: ["ก", { n: 1 }], map: { p: 1, q: [2] }, none: null },
    copy = () => structuredClone(a);
  check("ข้อมูลเหมือนเดิมทั้งก้อน ได้ชิ้นเดิม", keepSame(a, copy()) === a);
  const n = keepSame(a, { ...copy(), x: 2 });
  check("เปลี่ยนช่องเดียว ช่องอื่นชิ้นเดิม", n !== a && n.x === 2 && n.list === a.list && n.map === a.map);
  const cases = [
    [
      [1, 2, 3],
      [1, 2],
    ],
    [[1], [1, 2]],
    [{ a: 1, b: 2 }, { a: 1 }],
    [{ a: 1 }, { a: 1, b: undefined }],
    [
      { a: 1, b: 2 },
      { b: 2, a: 1 },
    ],
    [[1], { 0: 1 }],
    [{ a: [1, { b: null }] }, { a: [1, { b: 0 }] }],
    [null, {}],
    [{}, null],
    [undefined, []],
  ];
  const bad = cases.filter(([o, x]) => {
    const r = keepSame(o, structuredClone(x));
    return (
      r === o || JSON.stringify(r) !== JSON.stringify(x) || Object.keys(r ?? {}).length !== Object.keys(x ?? {}).length
    );
  });
  check("ของต่างกัน สิบแบบ ได้ค่าใหม่ครบทุกแบบ", bad.length === 0, bad);
} else check("มีตัวเทียบข้อมูลชุดใหม่กับชุดเดิม", false);

const p = await b.newPage({ viewport: { width: 1600, height: 1000 } });
p.setDefaultTimeout(8000);
const errs = [];
p.on("pageerror", (e) => errs.push(e.message));
await p.addInitScript(() => {
  const AF = Object.getPrototypeOf(async function () {}).constructor;
  window.__fxOver = {};
  window.__fxOverBase = new Proxy(
    {},
    {
      get: (_, c) => (x) => {
        const o = window.__fxOver;
        window.__fxOver = undefined;
        const r = window.__TAURI_INTERNALS__.invoke(c, x);
        window.__fxOver = o;
        return r;
      },
    },
  );
  window.__fxOver.get_library = new AF(
    "a",
    "const r = structuredClone(await window.__fxOverBase.get_library(a)); const b = r.movies.filter((m) => !m.missing && !m.error); r.movies = Array.from({ length: 90 }, (_, i) => ({ ...structuredClone(b[i % b.length]), id: 'big' + i, name: 'เรื่องที่ ' + String(i).padStart(4, '0') + ' ชื่อยาวมากจนล้นช่องใต้ปกแน่นอนไม่ว่าปกขนาดไหน' })); return r;",
  );
});
await p.goto(URL);
await p.waitForSelector("[data-navbar]");
await p.waitForTimeout(1500);

// กดแล้วจดว่าหลังภาพแรกขึ้นจอ มีสีไหนเปลี่ยน และป้ายชื่อยาวมาช้าสุดเมื่อไหร่
const press = (find, ms = 600) =>
  p.evaluate(
    async ([code, ms]) => {
      const el = new Function("return " + code)();
      if (!el) return null;
      const L = [];
      let shown = false;
      const t0 = performance.now();
      const live = (n) => {
        const s = n.closest("[data-pageslot]");
        return !s || s.style.display !== "none";
      };
      const onScreen = (n) => {
        const r = n.getBoundingClientRect();
        return r.bottom > 0 && r.top < innerHeight;
      };
      // สีที่ปัดเศษต่างกันไม่กี่ระดับ (#b07a90 กับ #b07a8f) ตามองไม่ออก ไม่นับ (BUGS ข้อ 1278.6)
      const rgb = (c) => /^#[\da-f]{6}$/i.test(c ?? "") && [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
      const far = (o, n) => {
        const x = rgb(o),
          y = rgb(n);
        return x && y ? x.some((v, i) => Math.abs(v - y[i]) > 4) : o !== n;
      };
      const mo = new MutationObserver((l) => {
        for (const m of l)
          if (shown && live(m.target))
            L.push([
              m.attributeName,
              Math.round(performance.now() - t0),
              m.oldValue,
              m.target.getAttribute(m.attributeName),
              onScreen(m.target),
            ]);
      });
      mo.observe(document.body, {
        subtree: true,
        attributes: true,
        attributeOldValue: true,
        attributeFilter: ["stroke", "fill", "data-ov"],
      });
      el.click();
      await new Promise((r) =>
        requestAnimationFrame(() => {
          const h = new MessageChannel();
          h.port1.onmessage = r;
          h.port2.postMessage(0);
        }),
      );
      shown = true;
      const at = performance.now() - t0;
      await new Promise((r) => setTimeout(r, ms));
      mo.disconnect();
      return {
        // การ์ดที่เตรียมไว้ใต้จอได้สีหลังขึ้นจอได้ ไม่มีใครเห็น นับเฉพาะชิ้นที่อยู่บนจอ (BUGS ข้อ 1012.3)
        สี: L.filter(([a, , o, n, on]) => a !== "data-ov" && on && far(o, n)).length,
        ป้าย: Math.max(0, ...L.filter(([a]) => a === "data-ov").map(([, t]) => Math.round(t - at))),
        จำนวนป้าย: L.filter(([a]) => a === "data-ov").length,
      };
    },
    [find, ms],
  );
const navTo = (n) =>
  `[...document.querySelectorAll("[data-navlist] button.nav")].find((y) => y.querySelector(".navtxt")?.textContent.trim() === ${JSON.stringify(n)})`;

// ② เปิดทุกหน้าครั้งแรก ไอคอนต้องได้สีตามโทนตั้งแต่ภาพแรก
{
  const names = await p.evaluate(() =>
      [...document.querySelectorAll("[data-navlist] .navtxt")].map((e) => e.textContent.trim()),
    ),
    late = [],
    lateName = [];
  for (const n of names) {
    const r = await press(navTo(n), 450);
    if (!r || r.สี) late.push([n, r?.สี ?? "ไม่เจอปุ่ม"]);
    if (r?.ป้าย > 100) lateName.push([n, r.ป้าย]);
  }
  check(`เปิด ${names.length} หน้าครั้งแรก ไม่มีสีเปลี่ยนหลังขึ้นจอ`, late.length === 0, late);
  check("เปิดครั้งแรก ชื่อยาวจางท้ายภายใน 100 ms ทุกหน้า", lateName.length === 0, lateName);
}
// ③ สลับตารางกับภาพปก วาดการ์ดใหม่ทั้งชั้น
{
  await press(navTo("ชั้นวางหนัง"));
  const seg = (t) =>
    `[...document.querySelectorAll('[aria-label="มุมมอง"] button')].find((e) => e.offsetParent && e.textContent.includes(${JSON.stringify(t)}))`;
  const a = await press(seg("ตาราง")),
    c = await press(seg("ภาพปก"));
  check("สลับเป็นตารางแล้วกลับเป็นภาพปก ไม่มีสีเปลี่ยนหลังขึ้นจอ", !!a && !!c && a.สี === 0 && c.สี === 0, [a, c]);
  const ov = await p.evaluate(() =>
    [...document.querySelectorAll("[data-shelf] .bn1")]
      .filter((e) => {
        const r = e.getBoundingClientRect();
        return r.height && r.bottom < innerHeight;
      })
      .every((e) => e.dataset.ov),
  );
  check("ชื่อยาวบนการ์ดที่เห็น จางท้ายภายใน 100 ms หลังขึ้นจอ", ov && c.ป้าย <= 100, { ครบ: ov, ช้าสุด: c.ป้าย, ป้าย: c.จำนวนป้าย });
}
// ตัวแปลงสีกับตัวตัดชื่อยาวกวาดซ้ำแล้วไม่มีอะไรเปลี่ยน ต้องไม่เขียนอะไรลงหน้าจอ
{
  await press(navTo("จับคู่ปก"), 900);
  const colored = await p.evaluate(
    () =>
      [...document.querySelectorAll('[data-pageslot="link"] [style]')].filter((e) =>
        /rgb|#[0-9a-f]{6}/i.test(e.getAttribute("style")),
      ).length,
  );
  const n = await p.evaluate(async () => {
    await new Promise((r) => setTimeout(r, 600));
    const L = [];
    const mo = new MutationObserver((l) =>
      L.push(...l.map((m) => m.attributeName + " " + (m.target.getAttribute("class") ?? m.target.tagName))),
    );
    mo.observe(document.getElementById("root"), {
      subtree: true,
      attributes: true,
      attributeFilter: ["style", "stroke", "fill", "data-ov"],
    });
    const d = document.createElement("i");
    document.body.append(d);
    await new Promise((r) => setTimeout(r, 400));
    d.remove();
    mo.disconnect();
    return [L.length, [...new Set(L)].slice(0, 4)];
  });
  check("จอเปลี่ยนจุดเดียว ของอื่นไม่ถูกเขียนสไตล์ซ้ำ", colored > 0 && n[0] === 0, { มีสีในแท็ก: colored, เขียนซ้ำ: n });
  await press(navTo("ชั้นวางหนัง"));
}
// ชื่อยาวถูกแทนด้วยข้อความสั้น (รหัสที่แกะได้มาแทนชื่อไฟล์) ป้ายจางต้องหายทันที
{
  const t = await p.evaluate(async () => {
    const e = [...document.querySelectorAll("[data-shelf] .bn1")].find(
        (x) => x.dataset.ov && x.getBoundingClientRect().height && x.checkVisibility({ contentVisibilityAuto: true }),
      ),
      kids = [...e.childNodes];
    document.body.append(document.createElement("i"));
    await new Promise((r) => setTimeout(r, 30));
    const t0 = performance.now();
    e.replaceChildren("สั้น");
    while (e.dataset.ov && performance.now() - t0 < 1000) await new Promise((r) => requestAnimationFrame(r));
    const ms = Math.round(performance.now() - t0);
    e.replaceChildren(...kids);
    return ms;
  });
  check("ชื่อยาวเปลี่ยนเป็นข้อความสั้น ป้ายจางหายภายใน 60 ms", t <= 60, t);
}
// โทนมืด แปลงครั้งเดียว กวาดซ้ำสีไม่สลับไปมา · หน้าจอเปลี่ยนสีเองได้สีใหม่ตามโทน · กลับโทนเดิมสีกลับครบ (AUDIT ข้อ 32)
{
  await press(navTo("จับคู่ปก"), 600);
  const t = await p.evaluate(async (id) => {
    // ชิ้นพื้นสว่างตัวหนังสือเข้ม โทนมืดกลับด้าน แปลงซ้ำแล้วสลับกลับให้เห็น
    const x = document.createElement("b");
    x.style.cssText = "background: #fbeef2; color: #3a1d29";
    document.querySelector('[data-pageslot="link"]').append(x);
    await new Promise((r) => setTimeout(r, 150));
    const S = [...document.querySelectorAll('[data-pageslot="link"] [style], [data-pageslot="link"] svg, .side svg')],
      ink = () =>
        S.map((e) => [e.getAttribute("style"), e.getAttribute("stroke"), e.getAttribute("fill")].join("|")).join("\n");
    const poke = async () => {
      const d = document.createElement("i");
      document.body.append(d);
      await new Promise((r) => setTimeout(r, 150));
      d.remove();
      await new Promise((r) => setTimeout(r, 150));
    };
    const was = localStorage.getItem("ms.tone") ?? "quartz",
      c0 = ink();
    window.__applyTone(id);
    const d1 = ink();
    await poke();
    await poke();
    const d2 = ink();
    const v = S.find((e) => e.getAttribute("stroke")?.startsWith("#")),
      old = v?.getAttribute("stroke");
    v?.setAttribute("stroke", "#c2185b");
    await poke();
    const own = v?.getAttribute("stroke");
    v?.setAttribute("stroke", old ?? "");
    await poke();
    window.__applyTone(was);
    await poke();
    x.remove();
    return { ชิ้น: S.length, เปลี่ยนจริง: c0 !== d1, นิ่ง: d1 === d2, สีใหม่แปลงแล้ว: !v || own !== "#c2185b", โทน: was };
  }, "night");
  check("โทนมืด กวาดซ้ำแล้วสีไม่สลับ หน้าจอเปลี่ยนสีเองได้สีตามโทน", t.เปลี่ยนจริง && t.นิ่ง && t.สีใหม่แปลงแล้ว, t);
  await press(navTo("ชั้นวางหนัง"));
}
// ④ บันทึกค่าตั้งหนึ่งช่อง
{
  const r = await p.evaluate(async () => {
    // React เก็บสองกิ่งสลับกัน ชิ้นบนจอชี้ไปกิ่งเก่าก็ได้ ขึ้นไปถึงรากแล้วไล่ลงจากกิ่งที่ใช้อยู่ (BUGS ข้อ 997)
    const now = () => {
      const e = document.querySelector("[data-navlist]");
      let f = e[Object.keys(e).find((k) => k.startsWith("__reactFiber$"))];
      while (f.return) f = f.return;
      for (f = f.stateNode.current; f; f = f.child) {
        const v = f.memoizedProps?.value;
        if (v?.settings && v?.update) return v;
      }
      return null;
    };
    const v = now(),
      old = v.settings,
      size = old.coverSize;
    await v.update({ coverSize: size === "s" ? "l" : "s" });
    await new Promise((r) => setTimeout(r, 300));
    const next = now().settings;
    const same = Object.keys(old).filter((k) => old[k] && typeof old[k] === "object"),
      lost = same.filter((k) => old[k] !== next[k]);
    const changed = next !== old && next.coverSize !== size;
    await v.update({ coverSize: size });
    return { เปลี่ยนแล้ว: changed, ช่องที่เป็นก้อน: same.length, กลายเป็นชิ้นใหม่: lost };
  });
  check("บันทึกขนาดปก ค่าอื่นในค่าตั้งยังเป็นชิ้นเดิม", r.เปลี่ยนแล้ว && r.ช่องที่เป็นก้อน >= 2 && r.กลายเป็นชิ้นใหม่.length === 0, r);
}
// ⑤ ขยายเมนูซ้าย ชั้นวางเลื่อนตามเรื่องที่เลือก
{
  await p.waitForTimeout(600);
  await p.evaluate(() => {
    const w = [...document.querySelectorAll(".shelfwrap")].find((e) => e.offsetParent);
    w.scrollTop = w.scrollHeight * 0.45;
  });
  await p.waitForTimeout(400);
  const box = await p.evaluate(() => {
    const r = [...document.querySelectorAll("[data-shelf] .book")]
      .filter((e) => e.offsetParent)
      .map((e) => e.getBoundingClientRect())
      .filter((q) => q.top > 300 && q.bottom < innerHeight - 100)
      .at(-2);
    return [r.left + r.width / 2, r.top + 40];
  });
  await p.mouse.click(box[0], box[1]);
  await p.waitForTimeout(2600);
  const watch = (act) =>
    p.evaluate(async (code) => {
      const w = document.querySelector(".shelfwrap"),
        t0 = w.scrollTop;
      let max = 0,
        go = true;
      const tick = () => {
        max = Math.max(
          max,
          ...[...document.querySelectorAll(".ovthumb:not(.ovthumb-h)")].map((e) => Number(getComputedStyle(e).opacity)),
        );
        if (go) requestAnimationFrame(tick);
      };
      tick();
      new Function(code)();
      await new Promise((r) => setTimeout(r, 900));
      go = false;
      return { เลื่อน: Math.round(w.scrollTop - t0), แถบ: Math.round(max * 100) / 100 };
    }, act);
  await p.mouse.move(800, 5);
  const a = await watch("document.querySelector('.navtoggle').click()"),
    c = await watch("document.querySelector('.navtoggle').click()");
  check("ย่อขยายเมนูซ้าย ชั้นวางเลื่อนตามเอง แถบเลื่อนไม่โผล่", (a.เลื่อน !== 0 || c.เลื่อน !== 0) && a.แถบ === 0 && c.แถบ === 0, [
    a,
    c,
  ]);
  // หมุนล้อทันทีหลังย่อเมนู ยังอยู่ในช่วงที่โปรแกรมเลื่อนให้ แถบต้องโผล่เพราะคนเลื่อน
  const q = watch("document.querySelector('.navtoggle').click()");
  await p.waitForTimeout(120);
  await p.mouse.move(900, 500);
  await p.mouse.wheel(0, 300);
  const e = await q;
  check("หมุนล้อทันทีหลังย่อเมนู แถบเลื่อนโผล่", e.แถบ > 0.3, e);
  await p.evaluate(() => document.querySelector(".navtoggle").click());
  await p.waitForTimeout(2600);
  const d = await watch("document.querySelector('.shelfwrap').scrollTop += 300");
  check("คนเลื่อนเอง แถบเลื่อนยังโผล่", d.แถบ > 0.5, d);
}
// ⑤ หน้าบรรทัดโค้ด กราฟขนาดเดียวตั้งแต่เฟรมแรก ทั้งเข้าครั้งแรกและกลับเข้ามา · ซ่อนอยู่ต้องไม่หด (BUGS ข้อ 723)
{
  await p.evaluate(() =>
    [...document.querySelectorAll("[data-navlist] button.nav")]
      .find((e) => e.querySelector(".navtxt").textContent.trim() === "ตั้งค่า")
      .click(),
  );
  await p.waitForTimeout(600);
  const size = `document.querySelector("[data-lines-chart] > svg[role=img]")`,
    sizes = [];
  for (let r = 0; r < 4; r++) {
    await p.evaluate(() => document.querySelector('[data-setnav="thanks"]').click());
    await p.waitForTimeout(400);
    const hid = await p.evaluate(`${size}?.getAttribute("width") ?? null`);
    sizes.push([
      hid,
      ...(await p.evaluate(
        `(async () => { const s = new Set(); document.querySelector('[data-setnav="lines"]').click(); for (let i = 0; i < 25; i++) { await new Promise((r) => requestAnimationFrame(() => { const e = ${size}; if (e) s.add(e.getAttribute("width") + "x" + e.getAttribute("height")); r(); })); } return [...s]; })()`,
      )),
    ]);
  }
  const want = sizes.at(-1).at(-1);
  check(
    "เปิดหน้าบรรทัดโค้ด กราฟเต็มขนาดตั้งแต่เฟรมแรก ไม่เด้ง",
    sizes.every((x, i) => x.length === 2 && x[1] === want && (i === 0 || x[0] === want.split("x")[0])),
    sizes,
  );
}
check("ไม่มีข้อผิดพลาดบนหน้า", errs.length === 0, errs.slice(0, 2));
await b.close();
vite?.kill();
console.log(`\nผ่าน ${pass} ตก ${fail}`);
process.exit(fail ? 1 : 0);
