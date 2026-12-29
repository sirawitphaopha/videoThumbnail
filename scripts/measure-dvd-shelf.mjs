// วัดความลื่นของชั้นกล่องดีวีดีในโปรแกรมที่เปิดอยู่ (BUGS ข้อ 1390 · แผนชั้นกล่องดีวีดีสามมิติ ขั้น 7)
// เลื่อนชั้นสามขนาดทั้งจอปกติและจอ 2K เวลาจากครบชี้ค้างถึงกล่องขยับ และหน่วยความจำหลังเข้าออกหลายรอบ
// ใช้: node scripts/measure-dvd-shelf.mjs [scroll|hover|pull|memory] · ไม่ใส่คือวัดครบ · ปิดงานหนักอื่นก่อน ไม่งั้นเลขเป็นของเครื่องไม่ใช่ของชั้น
import { connect, sleep } from "./lib/cdp-client.mjs";

const what = process.argv[2] ?? "all",
  ROUNDS = 20,
  SCREENS = [
    ["หน้าต่างตอนนี้", null],
    ["จอ 2K", { width: 2560, height: 1380 }],
  ];
const c = await connect();
const js = async (f, ...a) => {
  const r = await c.evaluate(`(async () => JSON.stringify(await (${f})(...${JSON.stringify(a)})))()`);
  return r === undefined || r === "undefined" ? undefined : JSON.parse(r);
};
const until = async (f, ms = 15000) => {
  for (const t = Date.now(); Date.now() - t < ms; await sleep(50)) if (await js(f)) return true;
  return false;
};
const seg = (text) =>
  js((t) => {
    const b = [...document.querySelectorAll(".shelfhead .seg button")].filter((x) => x.offsetParent);
    b.find((x) => x.textContent.trim() === t)?.click();
  }, text);
const spine = async () => {
  await seg("สันกล่อง");
  if (!(await until(() => !!document.querySelector('[data-dvdshelf="ready"]')))) throw new Error("ชั้นไม่ขึ้น");
};

/** เลื่อนด้วยความเร็วคงที่จากบนลงล่างแล้วกลับ จดช่วงห่างของทุกเฟรม */
const scroll = () =>
  js(async () => {
    const box = document.querySelector(".dvd-shelf").closest(".shelfwrap"),
      end = box.scrollHeight - box.clientHeight,
      gaps = [];
    box.scrollTop = 0;
    await new Promise((r) => setTimeout(r, 400));
    let last = 0,
      dir = 1;
    const from = performance.now();
    await new Promise((done) => {
      const step = (now) => {
        if (last) {
          const dt = now - last;
          gaps.push(dt);
          // จอละราวครึ่งวินาที เร็วกว่าคนเลื่อนล้อเมาส์ปกติ
          box.scrollTop += (dir * dt * box.clientHeight) / 500;
          if (box.scrollTop >= end - 1) dir = -1;
          else if (box.scrollTop <= 0) dir = 1;
        }
        last = now;
        if (now - from < 3200) requestAnimationFrame(step);
        else done();
      };
      requestAnimationFrame(step);
    });
    gaps.sort((a, b) => a - b);
    const at = (k) => +gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * k))].toFixed(1);
    return {
      เฟรม: gaps.length,
      กลาง: at(0.5),
      "95%": at(0.95),
      ช้าสุด: at(1),
      "ไม่เกิน 17.5 ms": Math.round((gaps.filter((g) => g <= 17.5).length / gaps.length) * 100) + "%",
    };
  });

await js(() => {
  const b = [...document.querySelectorAll("[data-navbar] button")];
  b.find((x) => x.textContent.includes("คลังหนังผู้ใหญ่"))?.click();
});
await until(() => [...document.querySelectorAll(".shelfhead .seg button")].some((b) => b.offsetParent));
await spine();
await sleep(3000);
const idle = await js(async () => {
  const g = [];
  let last = 0;
  await new Promise((done) => {
    const f = (n) => {
      if (last) g.push(n - last);
      last = n;
      if (g.length < 60) requestAnimationFrame(f);
      else done();
    };
    requestAnimationFrame(f);
  });
  return +g.sort((a, b) => a - b)[30].toFixed(1);
});
console.log(`จอนี้เฟรมละ ${idle} ms`);

if (what === "all" || what === "scroll")
  for (const [name, screen] of SCREENS) {
    if (screen) await c.send("Emulation.setDeviceMetricsOverride", { ...screen, deviceScaleFactor: 1, mobile: false });
    for (const size of ["เล็ก", "กลาง", "ใหญ่"]) {
      await seg(size);
      await sleep(900);
      console.log(`เลื่อน ${name} ขนาด${size}`, JSON.stringify(await scroll()));
    }
    if (screen) await c.send("Emulation.clearDeviceMetricsOverride");
  }

if (what === "all" || what === "hover") {
  await sleep(800);
  const waits = [];
  for (let i = 0; i < 6; i++) {
    const p = await js((n) => {
      const w = document.querySelector(".dvd-shelf").closest(".shelfwrap").getBoundingClientRect();
      const list = [...document.querySelectorAll(".dvd-hit")].filter((e) => {
        const r = e.getBoundingClientRect();
        return r.top > w.top && r.bottom < w.bottom;
      });
      const r = list[5 + n * 7].getBoundingClientRect();
      // จับเวลาในหน้าเอง ไม่รวมเวลาส่งคำสั่ง
      window.__seen = 0;
      const o = new MutationObserver(() => {
        if (document.querySelector("[data-dvdcover]")) {
          window.__seen = performance.now();
          o.disconnect();
        }
      });
      addEventListener("pointermove", () => (window.__moved = performance.now()), { once: true, capture: true });
      o.observe(document.querySelector(".dvd-shelf"), { childList: true });
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, i);
    await c.move(p.x, p.y);
    await until(() => window.__seen > 0, 3000);
    waits.push(Math.round(await js(() => window.__seen - window.__moved)));
    await c.move(5, 5);
    await sleep(900);
  }
  console.log("ชี้ถึงกล่องขยับ รวมเวลาชี้ค้าง 150 ms", waits.join(" "), "ms");
}

// ระหว่างกล่องเด้งออกมาลื่นไหม · เดิมวัดแค่เริ่มขยับเร็ว จึงไม่รู้ว่ากระตุกตอนขยับ (BUGS ข้อ 1399.5)
if (what === "all" || what === "pull") {
  await sleep(800);
  const rows = [];
  for (let i = 0; i < 6; i++) {
    const p = await js((n) => {
      const w = document.querySelector(".dvd-shelf").closest(".shelfwrap").getBoundingClientRect(),
        list = [...document.querySelectorAll(".dvd-hit")].filter((e) => {
          const r = e.getBoundingClientRect();
          return r.top > w.top && r.bottom < w.bottom;
        }),
        r = list[Math.floor(((n + 0.5) * list.length) / 6)].getBoundingClientRect();
      window.__gaps = [];
      let last = 0;
      const end = performance.now() + 1300,
        f = (t) => {
          if (last) window.__gaps.push(t - last);
          last = t;
          if (t < end) requestAnimationFrame(f);
        };
      requestAnimationFrame(f);
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, i);
    await c.move(p.x, p.y);
    await sleep(1450);
    rows.push(await js(() => [window.__gaps.filter((g) => g > 20).length, Math.round(Math.max(...window.__gaps))]));
  }
  await c.move(5, 5);
  console.log("กล่องเด้งออก แต่ละใบ [เฟรมที่ช้ากว่า 20 ms, ช้าสุด ms]", JSON.stringify(rows));
}

if (what === "all" || what === "memory") {
  await c.send("HeapProfiler.enable");
  const heap = async () => {
    await c.send("HeapProfiler.collectGarbage");
    await sleep(300);
    const { usedSize } = await c.send("Runtime.getHeapUsage");
    return Math.round(usedSize / 1e5) / 10;
  };
  const trail = [];
  for (let i = 0; i <= ROUNDS; i++) {
    await seg("ภาพปก");
    await until(() => !document.querySelector(".dvd-shelf"));
    if (i % 5 === 0) trail.push(await heap());
    if (i < ROUNDS) {
      await spine();
      await sleep(500);
    }
  }
  console.log(`หน่วยความจำของหน้าจอทุก 5 รอบ ${trail.join(" → ")} MB`);
}
c.close();
process.exit(0);
