// ตรวจชั้นกล่องดีวีดีในโปรแกรมที่เปิดอยู่ (BUGS ข้อ 1385 ถึง 1387) เรียงตามค่าย ชี้ หยิบ หมุน เปิด เปลี่ยนสี รายละเอียด เมนูคลิกขวา เก็บเข้าชั้น
// ใช้: node scripts/check-dvd-shelf-live.mjs [โฟลเดอร์เก็บภาพ] · โปรแกรมต้องเปิดผ่าน dev-app.ps1 · ภาพมีปกจริง ห้ามขึ้น git · ค่าตั้งคืนให้เองตอนจบ (settings-guard.mjs)
import { mkdirSync, writeFileSync } from "node:fs";
import { connect, sleep } from "./lib/cdp-client.mjs";

const OUT = process.argv[2];
if (OUT) mkdirSync(OUT, { recursive: true });
let bad = 0;
const ok = (pass, name, got = "") => {
  if (!pass) bad++;
  console.log(`${pass ? "✅" : "❌"} ${name}${got === "" ? "" : `  ${got}`}`);
};
const c = await connect();
const errs = [];
await c.send("Runtime.enable");
c.on("Runtime.exceptionThrown", (e) => errs.push(e.exceptionDetails?.exception?.description?.slice(0, 200) ?? "พัง"));
c.on("Runtime.consoleAPICalled", (e) => {
  if (e.type === "error")
    errs.push(
      e.args
        .map((a) => a.value ?? a.description ?? "")
        .join(" ")
        .slice(0, 200),
    );
});
/** ส่งโค้ดไปทำในหน้า ได้ค่ากลับเป็นก้อน */
const js = async (f, ...a) => {
  const r = await c.evaluate(`(async () => JSON.stringify(await (${f})(...${JSON.stringify(a)})))()`);
  return r === undefined || r === "undefined" ? undefined : JSON.parse(r);
};
const until = async (f, ms = 8000) => {
  for (const t = Date.now(); Date.now() - t < ms; await sleep(60)) if (await js(f)) return true;
  return false;
};
const press = async (x, y, button = "left") => {
  for (const type of ["mousePressed", "mouseReleased"])
    await c.send("Input.dispatchMouseEvent", { type, x, y, button, clickCount: 1 });
};
const shot = async (name) => {
  if (!OUT) return;
  const { data } = await c.send("Page.captureScreenshot", { format: "jpeg", quality: 84 });
  writeFileSync(`${OUT}/${name}.jpg`, Buffer.from(data, "base64"));
};
const set = (patch) => js((p) => window.__TAURI_INTERNALS__.invoke("set_settings", { patch: p }).then(() => 1), patch);

try {
  /* ---------- เปิดชั้น ---------- */
  await js(() => {
    const b = [...document.querySelectorAll("[data-navbar] button")];
    b.find((x) => x.textContent.includes("คลังหนังผู้ใหญ่"))?.click();
  });
  await until(() => [...document.querySelectorAll(".shelfhead .seg button")].some((b) => b.offsetParent));
  await js(() => {
    const b = [...document.querySelectorAll(".shelfhead .seg button")].filter((x) => x.offsetParent);
    b.find((x) => x.textContent.includes("สันกล่อง"))?.click();
    b.find((x) => x.textContent.trim() === "กลาง")?.click();
  });
  ok(await until(() => !!document.querySelector('[data-dvdshelf="ready"]'), 20000), "ชั้นสามมิติขึ้น");
  await sleep(2500);
  const head = await js(() => {
    const seg = [...document.querySelectorAll(".shelfhead > *")].filter((e) => e.offsetParent);
    const r = seg.map((e) => e.getBoundingClientRect());
    return {
      // ของข้างในแต่ละช่องไม่ล้นไปทับช่องข้าง ๆ
      clash: seg.some((e, i) =>
        [...e.querySelectorAll("button")].some((b) => {
          const q = b.getBoundingClientRect();
          return q.width && (q.right > (r[i + 1]?.left ?? 1e9) + 1 || q.left < (r[i - 1]?.right ?? 0) - 1);
        }),
      ),
      sort: document.querySelector("[data-shelfsort]")?.textContent,
    };
  });
  ok(!head.clash, "ปุ่มบนหัวชั้นไม่ทับกัน");
  ok(head.sort?.includes("ค่าย"), "เปิดมาเรียงตามค่าย", head.sort);
  await shot("1-ชั้น");

  /* ---------- เรียงและป้าย ---------- */
  const order = await js(async () => {
    const list = await window.__TAURI_INTERNALS__.invoke("jav_meta_list"),
      names = await window.__TAURI_INTERNALS__.invoke("jav_studio_names"),
      by = new Map(list.map((m) => [m.movieId, m.studio])),
      box = document.querySelector(".dvd-shelf").closest(".shelfwrap"),
      seen = [];
    for (let y = 0; y <= box.scrollHeight; y += box.clientHeight * 0.7) {
      box.scrollTop = y;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      for (const h of document.querySelectorAll(".dvd-hit"))
        if (!seen.includes(h.dataset.mid)) seen.push(h.dataset.mid);
    }
    box.scrollTop = 0;
    const one = (s) => {
      const g = names.find((x) => x.names.includes(s));
      return g ? g.en || g.ja : (s ?? "");
    };
    const runs = [];
    for (const id of seen) {
      const s = one(by.get(id));
      if (runs.at(-1)?.[0] !== s) runs.push([s, 0]);
      runs.at(-1)[1]++;
    }
    const big = runs.filter((r) => r[1] > 2).map((r) => r[0]);
    return {
      shown: seen.length,
      big: big.length,
      twice: big.filter((s, i) => big.indexOf(s) !== i),
      pairs: names.length,
    };
  });
  ok(order.twice.length === 0 && order.big > 3, "ค่ายเดียวกันอยู่ติดกันทั้งหมด ไม่แยกสองกลุ่ม", JSON.stringify(order));
  await sleep(500);

  /* ---------- จอ 2K ---------- */
  const wide = () =>
    js(() => {
      const [a, b] = [".dvd-shelf", ".dvd-shelf-cv canvas"].map((q) =>
        document.querySelector(q).getBoundingClientRect(),
      );
      return [Math.round(a.width), Math.round(b.width)];
    });
  await c.send("Emulation.setDeviceMetricsOverride", {
    width: 2560,
    height: 1380,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await sleep(1500);
  const w2k = await wide();
  await shot("1-ชั้น-2k");
  const spill = await js(() =>
    [...document.querySelectorAll(".javbar button")]
      .filter((b) => b.offsetParent && b.getBoundingClientRect().right > innerWidth - 4)
      .map((b) => b.textContent),
  );
  ok(spill.length === 0, "จอ 2K ปุ่มบนแถบกรองไม่ตกขอบขวา", spill.join(" "));
  await c.send("Emulation.clearDeviceMetricsOverride");
  await sleep(1300);
  const w1 = await wide();
  ok(w2k[0] === w2k[1] && w1[0] === w1[1] && w2k[0] > w1[0], "ผืนภาพกว้างเท่าชั้นทั้งจอเล็กและจอ 2K", `${w1} ${w2k}`);

  /* ---------- ชี้ ---------- */
  const at = await js(() => {
    const e = [...document.querySelectorAll(".dvd-hit")].filter((h) => {
        const r = h.getBoundingClientRect(),
          w = h.closest(".shelfwrap").getBoundingClientRect();
        return r.top > w.top && r.bottom < w.bottom && r.left > w.left + w.width * 0.3;
      })[4],
      r = e.getBoundingClientRect();
    return { id: e.dataset.mid, x: r.left + r.width / 2, y: r.top + r.height * 0.6 };
  });
  await c.move(at.x - 60, at.y - 200);
  await c.move(at.x, at.y);
  const t0 = Date.now(),
    came = await until(() => !!document.querySelector("[data-dvdcover]"), 3000);
  ok(came, "ชี้ค้างแล้วกล่องเลื่อนออก", `${Date.now() - t0} ms รวมเวลาชี้ค้าง`);
  await sleep(900);
  ok(await js((id) => document.querySelector("[data-dvdcover]")?.dataset.mid === id, at.id), "ใบที่เลื่อนออกคือใบที่ชี้");
  await shot("2-ชี้");
  // นิ่งแล้วไม่วาดต่อ · เครื่องที่กำลังทำงานอื่นอยู่ ท่าเลื่อนใช้เวลานานขึ้น รอให้จบก่อน
  await sleep(1800);
  const calm = await js(async () => {
    let n = 0;
    const P = WebGL2RenderingContext.prototype,
      was = P.clear;
    P.clear = function (...a) {
      n++;
      return was.apply(this, a);
    };
    await new Promise((r) => setTimeout(r, 700));
    P.clear = was;
    return n;
  });
  ok(calm === 0, "ชั้นนิ่งแล้วไม่วาดเฟรมใหม่", `${calm} ครั้งใน 0.7 วินาที`);

  /* ---------- หยิบ ---------- */
  await press(at.x, at.y);
  ok(await until(() => !!document.querySelector(".dvd-out.on"), 3000), "กดแล้วกล่องลอยมากลางจอ");
  ok(await js((id) => document.querySelector(".dvd-out")?.dataset.dvdout === id, at.id), "เป็นเรื่องที่กด");
  await sleep(1200);
  await shot("3-หยิบ");
  const mid = await js(() => {
    const r = document.querySelector(".dvd-out-cv canvas").getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height * 0.4, w: r.width, h: r.height };
  });
  await c.drag(mid.x, mid.y, mid.x - 260, mid.y, { steps: 12 });
  await sleep(700);
  await shot("4-หมุน");
  ok(await js(() => !!document.querySelector(".dvd-out.on")), "ลากหมุนแล้วกล่องยังอยู่ ไม่ถูกนับเป็นกด");
  await js(() => document.querySelector('[data-dvd="open"]').click());
  ok(
    await until(() => document.querySelector('[data-dvd="open"]').textContent.includes("ปิดกล่อง"), 2000),
    "ปุ่มเปิดกล่องสลับเป็นปิดกล่อง",
  );
  await sleep(1500);
  await shot("5-เปิด");

  /* ---------- เล่นจากแผ่น ---------- */
  // จุดบนแผ่นคิดตามความสูงของผืน หน้าต่างเต็มจอแผ่นใหญ่ขึ้น ระยะตายตัวตกลงรูกลางแผ่น
  await press(mid.x + Math.min(mid.w * 0.14, mid.h * 0.24), mid.y + mid.h * 0.08);
  const at2 = () => document.querySelector("[data-app-page]")?.dataset.appPage === "watch";
  ok(await until(at2, 6000), "กดแผ่นแล้วไปหน้าดูหนัง");
  await sleep(1200);
  await js(() => document.querySelector("[data-wclose]")?.click());
  ok(
    await until(
      () =>
        document.querySelector("[data-app-page]")?.dataset.appPage === "adult" &&
        !!document.querySelector(".dvd-out.on"),
      6000,
    ),
    "ปิดหนังแล้วกลับมาที่กล่องเดิม",
  );
  await sleep(900);

  /* ---------- สีกล่อง ---------- */
  const colors = await js(() =>
    [...document.querySelectorAll(".dvd-out [data-dvdcase]")].map((b) => b.dataset.dvdcase),
  );
  ok(colors.length >= 8, "มีปุ่มเลือกสีครบ", colors.join(" "));
  for (const id of colors) {
    await js((x) => document.querySelector(`.dvd-out [data-dvdcase="${x}"]`).click(), id);
    await sleep(350);
    await shot(`6-สี-${id}`);
  }
  const kept = await js(() => window.__TAURI_INTERNALS__.invoke("get_settings").then((r) => r.settings.dvdCase));
  ok(kept === colors.at(-1), "โปรแกรมจำสีที่เลือกล่าสุด", kept);

  /* ---------- รายละเอียด เมนู เก็บ ---------- */
  await js(() => document.querySelector('[data-dvd="detail"]').click());
  ok(await until(() => !!document.querySelector(".content > .detail"), 3000), "ปุ่มรายละเอียดเปิดแผงขวา");
  await sleep(900);
  ok(
    await js(() => {
      const d = document.querySelector(".content > .detail").getBoundingClientRect(),
        b = [...document.querySelectorAll(".dvd-out-acts > *")].map((e) => e.getBoundingClientRect());
      return b.every((r) => r.right <= d.left) && b.length > 4;
    }),
    "แผงขวาไม่บังปุ่มใต้กล่อง",
  );
  await shot("7-รายละเอียด");
  await js(() => document.querySelector('[data-dvd="detail"]').click());
  await sleep(500);
  await press(mid.x, mid.y, "right");
  ok(await until(() => !!document.querySelector(".ctxmenu, [data-ctxmenu]"), 2000), "คลิกขวาที่กล่องได้เมนูเดิม");
  await shot("8-เมนู");
  await c.key("Escape");
  await sleep(400);
  ok(await js(() => !!document.querySelector(".dvd-out.on")), "Esc ครั้งแรกปิดเมนู กล่องยังอยู่");
  await c.key("Escape");
  ok(await until(() => !document.querySelector(".dvd-out.busy"), 5000), "Esc ครั้งที่สองเก็บกล่องเข้าชั้น");
  await sleep(900);
  await shot("9-เก็บ");
  ok(await js((id) => document.activeElement?.dataset.mid === id, at.id), "ตัวชี้คีย์บอร์ดกลับมาที่กล่องเดิม");

  /* ---------- ลากออกจากชั้น กับเปลี่ยนเรื่องที่กลางจอ (BUGS ข้อ 1403 1400) ---------- */
  const mouse = (type, x, y, buttons = 0) =>
    c.send("Input.dispatchMouseEvent", { type, x, y, buttons, button: buttons ? "left" : "none", clickCount: 1 });
  const outNow = () => js(() => document.querySelector(".dvd-out.on")?.dataset.dvdout ?? "");
  const drag = async (far) => {
    await mouse("mouseMoved", at.x, at.y);
    await c.send("Input.dispatchMouseEvent", {
      type: "mousePressed",
      x: at.x,
      y: at.y,
      button: "left",
      buttons: 1,
      clickCount: 1,
    });
    for (let i = 1; i <= 10; i++) {
      await mouse("mouseMoved", at.x + (far * i) / 10, at.y + (far * i) / 20, 1);
      await sleep(40);
    }
    await sleep(500);
    const id = await outNow();
    await c.send("Input.dispatchMouseEvent", {
      type: "mouseReleased",
      x: at.x + far,
      y: at.y + far / 2,
      button: "left",
      clickCount: 1,
    });
    await sleep(900);
    return id;
  };
  ok((await drag(70)) === "" && (await outNow()) === "", "ลากนิดเดียวแล้วปล่อย กล่องกลับเข้าชั้น ไม่นับเป็นกด");
  ok((await drag(190)) === at.id && (await outNow()) === at.id, "ลากพ้นระยะ กล่องขยายไปกลางจอ ปล่อยมือแล้วยังอยู่");
  const onShelf = await js(() => [...document.querySelectorAll(".dvd-hit")].map((e) => e.dataset.mid)),
    base = onShelf.indexOf(at.id);
  await js(() => document.querySelector('[data-dvd="next"]').click());
  await sleep(1300);
  ok((await outNow()) === onShelf[base + 1], "ปุ่มขวาได้เรื่องถัดไปบนชั้น");
  await c.key("ArrowLeft");
  await sleep(1300);
  ok((await outNow()) === at.id, "ลูกศรซ้ายกลับมาเรื่องเดิม");
  for (let i = 0; i < 4; i++) {
    await c.key("ArrowRight");
    await sleep(110);
  }
  await sleep(1800);
  ok((await outNow()) === onShelf[base + 4], "กดรัวสี่ครั้งไปสี่เรื่องพอดี");
  await c.key("Escape");
  ok(await until(() => !document.querySelector(".dvd-out.busy"), 5000), "เปลี่ยนเรื่องแล้วยังเก็บเข้าชั้นได้");

  /* ---------- ชื่อเรื่องไม่บังปกที่ดึงออกมา (BUGS ข้อ 1399.9) ---------- */
  await mouse("mouseMoved", 5, 5);
  await sleep(500);
  await mouse("mouseMoved", at.x, at.y);
  await sleep(700);
  await mouse("mouseMoved", at.x + 1, at.y);
  await sleep(1500);
  const clear = await js(() => {
    const a = document.querySelector("[data-dvdcover]")?.getBoundingClientRect(),
      b = document.querySelector("[data-htip]:not([hidden])")?.getBoundingClientRect();
    return a && b ? a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom : null;
  });
  ok(clear === true, "กล่องชื่อเรื่องขึ้นและไม่ทับหน้าปก", String(clear));
  await mouse("mouseMoved", 5, 5);
  await sleep(700);

  /* ---------- กล่องชื่อเรื่องตอนเมาส์จอดนิ่ง ---------- */
  const tip = await js(async () => {
    const hit = [...document.querySelectorAll(".dvd-hit")].find((e) => e.getBoundingClientRect().top > 300),
      r = hit.getBoundingClientRect(),
      at = { clientX: r.left + 4, clientY: r.top + 30 };
    // ของเลื่อนมาอยู่ใต้เมาส์ที่จอดนิ่ง เบราว์เซอร์ส่ง mouseover โดยไม่มี mousemove
    document.dispatchEvent(new MouseEvent("mousemove", { clientX: 0, clientY: 0, bubbles: true }));
    hit.dispatchEvent(new MouseEvent("mouseover", { ...at, bubbles: true }));
    await new Promise((f) => setTimeout(f, 750));
    const t = document.querySelector("[data-htip]").getBoundingClientRect();
    document.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    return { dx: Math.min(Math.abs(t.left - at.clientX), Math.abs(t.right - at.clientX)), dy: t.top - at.clientY };
  });
  ok(tip.dx < 40 && Math.abs(tip.dy) < 220, "กล่องชื่อเรื่องขึ้นข้างเมาส์แม้เมาส์จอดนิ่ง", JSON.stringify(tip));

  /* ---------- สีกล่องกับหน้าตาชั้นบนแถบปุ่ม ---------- */
  // ปุ่มย้ายจากแผงการแสดงผลมาอยู่บนแถบ จอเล็กแถบกรอง จอใหญ่แถวปุ่มมุมมอง (BUGS ข้อ 1390 1409)
  const tools = () =>
    js(() => {
      const all = [...document.querySelectorAll(".dvd-looks button, .dvd-cases [data-dvdcase]")].filter(
          (b) => b.offsetParent && !b.closest(".dvd-out"),
        ),
        hit = all.filter((b) => {
          const r = b.getBoundingClientRect();
          return (
            r.left >= 0 &&
            r.right <= innerWidth &&
            b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
          );
        });
      return {
        looks: all.filter((b) => b.dataset.dvdlook).length,
        cases: all.filter((b) => b.dataset.dvdcase).length,
        hit: hit.length,
        cut: all.filter((b) => b.scrollWidth > b.clientWidth + 1).length,
        icon: all.filter((b) => b.dataset.dvdlook).every((b) => b.querySelector("svg")),
      };
    });
  for (const [name, size] of [
    ["จอเล็ก", [1280, 800]],
    ["จอ 2K", [2560, 1380]],
  ]) {
    await c.send("Emulation.setDeviceMetricsOverride", {
      width: size[0],
      height: size[1],
      deviceScaleFactor: 1,
      mobile: false,
    });
    await sleep(1300);
    const t = await tools();
    ok(
      t.looks === 3 && t.cases >= 8 && t.hit === t.looks + t.cases && !t.cut && t.icon,
      `${name} ปุ่มหน้าตาชั้นกับสีกล่องครบ กดโดนทุกปุ่ม ไม่โดนตัด`,
      JSON.stringify(t),
    );
    await shot(`10-แถบ-${size[0]}`);
  }
  await c.send("Emulation.clearDeviceMetricsOverride");
  await sleep(1300);
  await js(() => [...document.querySelectorAll('[data-dvdcase="blue"]')].find((b) => b.offsetParent).click());
  await sleep(700);
  ok(
    (await js(() => window.__TAURI_INTERNALS__.invoke("get_settings").then((r) => r.settings.dvdCase))) === "blue",
    "เลือกสีจากแถบปุ่มแล้วโปรแกรมจำ",
  );

  /* ---------- ป้ายค่ายภาษาญี่ปุ่น ---------- */
  // ตัวที่มีเส้นนอนเส้นเดียวบางจนหายตอนย่อลงบนชั้น アタッカーズ ขึ้นเป็น アタッカ ズ (BUGS ข้อ 1391.3) · โปรแกรมที่สร้างจริงเรียกไฟล์โค้ดตรง ๆ ไม่ได้ จึงวัดเฉพาะโหมดพัฒนา
  const thick = await js(async () => {
    const m = await import("/src/pages/shelf/dvd/dvdSign.ts").catch(() => null);
    if (!m) return null;
    const font = getComputedStyle(document.documentElement).getPropertyValue("--font").trim(),
      tone = { board: "#fff", divider: "#fff", paper: "#ffffff", ink: "#000000", font },
      cv = m.signFace({ label: " ", sub: "ー", count: "", width: 20 }, tone, 17).material.map.image,
      d = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data;
    // เส้นนอนเส้นเดียว นับจุดเข้มจากบนลงล่างในคอลัมน์ที่หนาที่สุด รวมขอบที่จางเป็นเศษส่วน
    let best = 0;
    for (let x = 0; x < cv.width; x++) {
      let ink = 0;
      for (let y = 0; y < cv.height; y++) ink += (255 - d[(y * cv.width + x) * 4]) / 255;
      best = Math.max(best, ink);
    }
    return +best.toFixed(1);
  });
  // ป้าย 48 จุดต่อเซนติเมตร ชั้นขนาดเล็กย่อเหลือ 8.5 เส้นบางกว่า 3 จุดเหลือราวครึ่งจุดบนจอแล้วจางหาย
  if (thick !== null) ok(thick >= 3, "ป้ายค่าย เส้นของตัวญี่ปุ่นหนาพอเห็นบนชั้น", `${thick} จุด`);

  /* ---------- หน้าตาชั้น ---------- */
  /** สีเฉลี่ยของขอบแผ่นชั้น จุดกลางเสาซ้ายของชั้น อ่านจากภาพที่ขึ้นจอจริง */
  const board = async () => {
    const at = await js(() => {
      const r = document.querySelector(".dvd-shelf").getBoundingClientRect(),
        w = document.querySelector(".dvd-shelf").closest(".shelfwrap").getBoundingClientRect();
      return { x: r.left + 9, y: Math.max(r.top + 90, w.top + 90), width: 6, height: 40, scale: 1 };
    });
    const { data } = await c.send("Page.captureScreenshot", { format: "png", clip: at });
    return js(async (d) => {
      const im = new Image();
      im.src = "data:image/png;base64," + d;
      await im.decode();
      const cv = document.createElement("canvas"),
        g = cv.getContext("2d");
      [cv.width, cv.height] = [im.width, im.height];
      g.drawImage(im, 0, 0);
      const p = g.getImageData(0, 0, cv.width, cv.height).data;
      return [0, 1, 2].map((k) => Math.round(p.reduce((s, v, i) => (i % 4 === k ? s + v : s), 0) / (p.length / 4)));
    }, data);
  };
  const looks = {};
  for (const [id, name] of [
    ["steel", "เหล็กดำ"],
    ["plain", "เรียบตามธีม"],
    ["wood", "ไม้ร้านเช่า"],
  ]) {
    // กดด้วยเมาส์ตรงจุดที่ปุ่มขึ้นจอ ปุ่มที่ถูกตัดหรือถูกบังจะกดไม่โดน (BUGS ข้อ 1390)
    const at = `[data-dvdlook="${id}"]`,
      seen = await js((q) => {
        const b = document.querySelector(q),
          r = b.getBoundingClientRect();
        return b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
      }, at);
    ok(seen, `ปุ่ม${name}มองเห็นและกดโดน`);
    await js(() => (document.querySelector(".dvd-shelf-cv canvas").dataset.same = "1"));
    await c.click(at);
    const up = await until(() => !!document.querySelector('[data-dvdshelf="ready"]'));
    await sleep(900);
    looks[id] = await board();
    ok(
      up && (await js((x) => document.querySelector(".dvd-shelf").dataset.look === x, id)),
      `เปลี่ยนเป็นชั้น${name}`,
      `สีเสา ${looks[id]}`,
    );
    // สร้างชั้นใหม่ทุกครั้งที่กด ภาพกระตุก (BUGS ข้อ 1411.1)
    ok(await js(() => document.querySelector(".dvd-shelf-cv canvas").dataset.same === "1"), `${name}ใช้ผืนเดิม ไม่สร้างใหม่`);
    await shot(`11-ชั้น-${id}`);
  }
  const far = (a, b) => Math.max(...a.map((v, k) => Math.abs(v - b[k])));
  ok(
    far(looks.steel, looks.wood) > 40 && far(looks.plain, looks.wood) > 25 && far(looks.plain, looks.steel) > 40,
    "สามแบบสีต่างกันจริงบนจอ",
  );

  /* ---------- เปลี่ยนมุมมองแล้วของเก่าถูกคืน ---------- */
  const gone = await js(async () => {
    const b = () => [...document.querySelectorAll(".shelfhead .seg button")].filter((x) => x.offsetParent);
    b()
      .find((x) => x.textContent.includes("ภาพปก"))
      ?.click();
    await new Promise((r) => setTimeout(r, 900));
    return document.querySelectorAll(".dvd-shelf-cv canvas, .dvd-out-cv canvas").length;
  });
  ok(gone === 0, "กลับไปภาพปก ผืนสามมิติถูกคืนหมด");
  ok(errs.length === 0, "ไม่มีข้อผิดพลาดในหน้าจอ", [...new Set(errs)].slice(0, 3).join(" | "));
} finally {
  await set({}).catch(() => {});
  c.close();
}
console.log(bad ? `ตก ${bad} ข้อ` : "ผ่านทุกข้อ");
process.exitCode = bad ? 1 : 0;
