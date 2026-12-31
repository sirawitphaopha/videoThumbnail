// ตรวจแผงเพิ่มเติมบนแถบกรองคลังหนังผู้ใหญ่ในโปรแกรมจริง (BUGS ข้อ 1404 1404.3)
// กางทุกช่องกรองในแผง ทั้งจอเล็กและจอ 2K รายการต้องติดช่อง ไม่โดนแผงตัด ไม่ล้นจอ และกดตัวเลือกได้จริง
import { connect, sleep } from "./lib/cdp-client.mjs";

const c = await connect();
let bad = 0;
const check = (name, ok, got) => {
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : ` ได้ ${JSON.stringify(got)}`}`);
};
const act = (js) => c.evaluate(js);
await act(`document.querySelector('button.nav[aria-label="คลังหนังผู้ใหญ่"]').click()`);
await sleep(1500);
try {
  for (const [width, height] of [
    [1280, 800],
    [2560, 1380],
  ]) {
    await c.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
    await sleep(1000);
    const top = await act(`(() => {
      const A = document.querySelector('[data-pageslot="adult"]'),
        b = [...document.querySelectorAll("[data-shelfttl] button"), ...A.querySelectorAll(".shelfhead button, .javbar button")]
          .map((e) => [e.innerText || e.ariaLabel, e.getBoundingClientRect(), e.scrollWidth - e.clientWidth]).filter((x) => x[1].width);
      const bad = b.flatMap(([n, p, cut], i) => [
        ...(cut > 1 || p.right > innerWidth ? [n + " ล้น"] : []),
        ...b.slice(i + 1).filter(([, q]) => p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1).map(([m]) => n + " ทับ " + m),
      ]);
      const rows = [...A.querySelectorAll(".shelfhead, .javbar:not(.inline)")].length;
      const head = A.querySelector(".shelfhead").getBoundingClientRect().height, title = document.querySelector(".titlebar").getBoundingClientRect().height;
      return { bad, rows, head, title };
    })()`);
    check(`จอ ${width} ปุ่มข้างบนไม่ทับกัน ไม่ล้น`, !top.bad.length, top.bad);
    check(
      `จอ ${width} ${width > 2000 ? "ใต้แถบชื่อเหลือแถวเดียว" : "ตัวกรองแยกแถว"}`,
      top.rows === (width > 2000 ? 1 : 2),
      top.rows,
    );
    if (width > 2000) check(`จอ ${width} แถวล่างสูงเท่าแถบชื่อ`, top.head === top.title, top);
    // ของที่กางกว้างเท่าปุ่มที่กด (BUGS ข้อ 1402.1 1412)
    const gap = await act(`(async () => {
      const wait = (ms) => new Promise((f) => setTimeout(f, ms)), wide = (e) => Math.round(e.getBoundingClientRect().width),
        name = [...document.querySelectorAll('[data-jav-bar] button.dd[aria-label^="กรองนักแสดง"]')].find((e) => e.offsetParent),
        sort = [...document.querySelectorAll("[data-shelfsort]")].find((e) => e.offsetParent), out = {};
      name.click(); await wait(400);
      out.นักแสดง = [wide(name), wide(document.querySelector("[data-jav-bar] [role=listbox], .menu[role=listbox]"))];
      name.click(); await wait(250);
      sort.click(); await wait(400);
      out.เรียง = [wide(sort), wide(document.querySelector("[data-shelfsortmenu]"))];
      sort.click(); await wait(250);
      return out;
    })()`);
    check(
      `จอ ${width} รายชื่อกับเมนูเรียงกว้างเท่าปุ่ม`,
      Object.values(gap).every(([a, b]) => Math.abs(a - b) <= 1),
      gap,
    );
    if (width > 2000) {
      // ช่องโฟลเดอร์เริ่มตรงช่องแรก จบตรงเส้นคั่นก่อนตัวกรอง (BUGS ข้อ 1406.2 1406.3)
      const edge = await act(`(() => {
        const A = document.querySelector('[data-pageslot="adult"]'), box = (e) => e.getBoundingClientRect(),
          f = box(document.querySelector("[data-shelfttl] .shelffolder")), t = A.querySelector(".shelfhead .shelffilterbox button");
        return [f.left - box(t).left, f.right - box(A.querySelector(".javbar.inline")).left].map(Math.round);
      })()`);
      check(
        `จอ ${width} ช่องโฟลเดอร์ตรงขอบซ้ายกับเส้นคั่นของแถวล่าง`,
        edge.every((x) => Math.abs(x) <= 2),
        edge,
      );
    }
    await act(`document.querySelector("[data-jav-more]").click()`);
    await sleep(500);
    check(
      `จอ ${width} แผงไม่มีขีดบนสุด`,
      (await act('getComputedStyle(document.querySelector(".jav-more-box .setrow")).borderTopWidth')) === "0px",
    );
    const names = await act(
      `[...document.querySelectorAll(".jav-more-box .dd")].map((b) => b.ariaLabel.split(":")[0])`,
    );
    const sides = await act(
      `[...document.querySelectorAll(".jav-more-box .dd")].map((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)].join(); })`,
    );
    check(`จอ ${width} มีช่องกรองสี่ช่อง ขอบซ้ายขวาตรงกันทุกช่อง`, names.length === 4 && new Set(sides).size === 1, sides);
    for (const name of names) {
      const got = await act(`(async () => {
        const b = document.querySelector('.jav-more-box .dd[aria-label^="${name}"]'), r = b.getBoundingClientRect();
        b.click();
        await new Promise((f) => setTimeout(f, 450));
        const m = document.querySelector(".jav-more-box [role=listbox]"), q = m.getBoundingClientRect(),
          rows = [...m.querySelectorAll("[role=option]")].map((o) => o.getBoundingClientRect()).filter((o) => o.top >= q.top && o.bottom <= q.bottom),
          hit = rows.filter((o) => m.contains(document.elementFromPoint(o.left + 20, (o.top + o.bottom) / 2))).length;
        const near = Math.min(Math.abs(q.top - r.bottom), Math.abs(r.top - q.bottom));
        const out = { เห็น: rows.length, กดได้: hit, ทั้งหมด: m.querySelectorAll("[role=option]").length, มีช่องค้น: !!m.querySelector(".ddsearch"), ห่างช่อง: Math.round(near),
          ล้นจอ: q.bottom > innerHeight || q.right > innerWidth || q.top < 0, สูง: Math.round(q.height) };
        b.click();
        await new Promise((f) => setTimeout(f, 200));
        return out;
      })()`);
      const ok =
        got.กดได้ === got.เห็น &&
        got.เห็น >= Math.min(got.ทั้งหมด, 5) &&
        got.ห่างช่อง <= 10 &&
        !got.ล้นจอ &&
        (!got.มีช่องค้น || got.สูง <= 442); // รายการสั้นที่ไม่มีช่องค้น เช่น ปี กางได้เท่าที่จอมี (BUGS ข้อ 1442)
      check(`จอ ${width} ${name} รายการกางครบ กดได้`, ok, got);
    }
    // กดด้วยเมาส์จริง ต้องกรองจริงและแผงยังเปิดอยู่
    for (const name of names) {
      const box = (sel) =>
        act(`(() => { const r = ${sel}.getBoundingClientRect(); return [r.left + 24, (r.top + r.bottom) / 2]; })()`);
      const press = async ([x, y]) => {
        for (const type of ["mousePressed", "mouseReleased"])
          await c.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
        await sleep(450);
      };
      const btn = `document.querySelector('.jav-more-box .dd[aria-label^="${name}"]')`,
        was = await act(`${btn}.ariaLabel`);
      await press(await box(btn));
      await press(await box('document.querySelectorAll(".jav-more-box [role=option]")[1]'));
      const now = await act(`${btn}?.ariaLabel ?? "แผงปิด"`),
        used = await act('document.querySelector("[data-jav-more]").textContent');
      check(`จอ ${width} ${name} กดเลือกแล้วกรองจริง ปุ่มขึ้นเลข`, now !== was && now !== "แผงปิด" && used.includes("(1)"), [
        was,
        now,
        used,
      ]);
      // กรองอยู่ ปุ่มล้างต้องสีต่างจากตอนไม่ได้กรอง (BUGS ข้อ 1409.6)
      const look = () =>
        act(
          `(() => { const g = getComputedStyle(document.querySelector("[data-jav-clear-filter]")); return g.color + g.backgroundColor; })()`,
        );
      const lit = await look();
      await act('document.querySelector("[data-jav-clear-filter]").click()');
      await sleep(400);
      const calm = await look();
      check(`จอ ${width} ${name} กรองอยู่ปุ่มล้างตัวกรองเปลี่ยนสี`, lit !== calm, [lit, calm]);
    }
    await act(`document.querySelector("[data-jav-more]").click()`);
    await sleep(200);
  }
} finally {
  await c.send("Emulation.clearDeviceMetricsOverride");
}
console.log(bad ? `ตก ${bad} ข้อ` : "ผ่านทุกข้อ");
process.exit(bad ? 1 : 0);
