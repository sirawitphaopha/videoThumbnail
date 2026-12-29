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
    return { x: r.left + r.width / 2, y: r.top + r.height * 0.4, w: r.width };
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
  await press(mid.x + mid.w * 0.14, mid.y + 60);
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

  /* ---------- สีกล่องในแผงการแสดงผล ---------- */
  await js(() => {
    const b = [...document.querySelectorAll('button[aria-label="การแสดงผล"]')];
    b.find((x) => x.offsetParent)?.click();
  });
  ok(await until(() => !!document.querySelector(".dvd-caserow [data-dvdcase]"), 3000), "แผงการแสดงผลมีแถวสีกล่อง");
  const row = await js(() => {
    const l = document.querySelector(".dvd-caserow .lbl"),
      p = l.closest('[role="dialog"]').getBoundingClientRect(),
      one = parseFloat(getComputedStyle(l).lineHeight) || parseFloat(getComputedStyle(l).fontSize) * 1.6;
    return {
      lines: Math.round(l.getBoundingClientRect().height / one),
      out: [...document.querySelectorAll(".dvd-caserow [data-dvdcase]")].some(
        (b) => b.getBoundingClientRect().right > p.right,
      ),
    };
  });
  ok(row.lines === 1 && !row.out, "ชื่อแถวอยู่บรรทัดเดียว ปุ่มสีไม่ล้นแผง", JSON.stringify(row));
  await shot("10-แผง");
  await js(() => document.querySelector('.dvd-caserow [data-dvdcase="blue"]').click());
  await sleep(700);
  ok(
    (await js(() => window.__TAURI_INTERNALS__.invoke("get_settings").then((r) => r.settings.dvdCase))) === "blue",
    "เลือกสีจากแผงแล้วโปรแกรมจำ",
  );
  await c.key("Escape");
  await sleep(300);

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
