// หน้าเทียบข้อมูลจากเว็บบนโปรแกรมจริงกับคลังจริง (BUGS ข้อ 987.7) อ่านอย่างเดียว ไม่กดบันทึก ไม่ดึงเว็บ
// ต้องเปิดโปรแกรมโหมดพัฒนาไว้ และเอาข้อมูลแยกเว็บเข้าแล้ว (import-test-library.mjs sites) · ภาพมีชื่อหนัง 18+ ลงโฟลเดอร์ที่ส่งมาทาง SHOT เท่านั้น
// ตรวจ จำนวนในตัวกรองตรงกับคลัง · ทุกช่องข้อมูลไม่ล้น เลื่อนแล้วไม่มีแถวว่าง · หน้าต่างเทียบ หน้าเว็บที่เก็บไว้ของทุกเว็บเปิดได้และไม่มีสคริปต์
import { connect } from "./lib/cdp-client.mjs";
const c = await connect({ guard: false });
let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✓" : "✗"} ${name}${info === "" ? "" : "  " + JSON.stringify(info)}`);
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const E = (f, ...a) => c.evaluate(`(${f})(${a.map((x) => JSON.stringify(x)).join(",")})`);
const until = async (f, ms = 15000, ...a) => {
  for (const end = Date.now() + ms; Date.now() < end; await wait(60)) if (await E(f, ...a)) return true;
  return false;
};
const shot = (n, sel) => (process.env.SHOT ? c.shot(`${process.env.SHOT}/${n}.png`, sel) : null);
// คลังจริงใหญ่หลาย MB ส่งผ่านพอร์ตดีบักทีเดียวแล้วสายขาด สรุปในหน้าโปรแกรมก่อนส่งออกมา
const library = () =>
  E(async () => {
    const l = await window.__TAURI_INTERNALS__.invoke("jav_meta_list");
    const raw = new TextEncoder().encode(JSON.stringify(l));
    const sum = new Uint8Array(await crypto.subtle.digest("SHA-256", raw));
    return {
      sum: Array.from(sum).join(),
      codes: [...new Set(l.map((m) => m.code.trim().toUpperCase()).filter(Boolean))],
    };
  });
const before = await library();
const codes = new Set(before.codes);
const books = await E(async () =>
  (await window.__TAURI_INTERNALS__.invoke("jav_site_list")).map((b) => ({
    code: b.code,
    all: Object.keys(b.sites),
    sites: Object.keys(b.sites).filter((s) => b.sites[s].pageBytes > 0),
  })),
);
// เว็บเดียวกันเขียนชื่อต่างตัวพิมพ์ ตารางขึ้นสองคอลัมน์และดึงใหม่ไม่ทับของเดิม (BUGS ข้อ 987.9)
const twin = books.filter((b) => new Set(b.all.map((s) => s.toLowerCase())).size !== b.all.length).map((b) => b.code);
check("เว็บหนึ่งมีชื่อเดียวทุกเรื่อง", twin.length === 0, twin);
check("มีข้อมูลแยกเว็บของคลังจริง", books.length > 0 && codes.size > 0, [books.length, codes.size]);

await c.click('button.nav[aria-label="ตั้งค่า"]');
await wait(300);
await c.click('[data-setnav="sites"]');
check("ตารางขึ้น", await until(() => !!document.querySelector("[data-site-row]")));
await c.click('[data-site-view="all"]');
await c.click('[data-site-keep="all"]');
await wait(500);
const total = await E(() =>
  Number(
    document
      .querySelector('[data-site-keep="all"]')
      .textContent.match(/\(([\d,]+)\)/)[1]
      .replace(",", ""),
  ),
);
check("จำนวนเรื่องตรงกับคลัง", total === codes.size, [total, codes.size]);

// ทุกช่องข้อมูล ความกว้างพอดี เลื่อนไปห้าจุดแล้วแถวที่เห็นมีของครบ
const views = await E(() => [...document.querySelectorAll("[data-site-view]")].map((x) => x.dataset.siteView));
for (const v of views) {
  await c.click(`[data-site-view="${v}"]`);
  await until((v) => !!document.querySelector(`[data-sites-table="${v}"] [data-site-row]`), 5000, v);
  await wait(250);
  const r = await E(async () => {
    const w = document.querySelector("[data-sites-table]"),
      s = document.querySelector("[data-settingsscroll]");
    let blank = 0;
    for (const at of [0.2, 0.45, 0.7, 1, 0]) {
      w.scrollTop = (w.scrollHeight - w.clientHeight) * at;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const b = w.getBoundingClientRect();
      for (const row of w.querySelectorAll("tbody tr")) {
        const k = row.getBoundingClientRect();
        if (k.bottom > b.top + 40 && k.top < b.bottom && !row.textContent.trim()) blank++;
      }
    }
    return { wide: w.scrollWidth - w.clientWidth, page: s.scrollHeight - s.clientHeight, blank };
  });
  check(`ช่อง ${v} ไม่ล้น ไม่มีแถวว่าง`, r.wide <= 0 && r.page <= 0 && r.blank === 0, r);
}
await c.click('[data-site-view="actresses"]');
await c.click('[data-site-keep="diff"]');
await wait(500);
await shot("จริง-2-นักแสดงไม่ตรง");

// หน้าต่างเทียบของเรื่องแรกที่มีครบห้าเว็บ
const five = books.find((b) => codes.has(b.code) && b.sites.length >= 5);
check("มีเรื่องที่เก็บหน้าเว็บครบห้าเว็บ", !!five, five?.code);
if (five) {
  await c.click('[data-site-view="all"]');
  await c.click('[data-site-keep="all"]');
  await E((code) => {
    const i = document.querySelector('.jcmp-bar input[type="text"], .jcmp-bar input');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(i, code);
    i.dispatchEvent(new Event("input", { bubbles: true }));
  }, five.code);
  await until((code) => document.querySelector("[data-site-row]")?.dataset.siteRow === code, 5000, five.code);
  await c.click(`[data-site-row="${five.code}"]`);
  check("หน้าต่างเทียบเปิด", await until(() => !!document.querySelector("[data-site-table]")));
  await wait(400);
  await shot("จริง-3-หน้าต่างเทียบ");
  const box = () =>
    E(() => {
      const d = document.querySelector("[data-site-dialog]").getBoundingClientRect();
      const t = document.querySelector("[data-site-table]").parentElement;
      return (
        d.left >= 0 && d.top >= 0 && d.right <= innerWidth && d.bottom <= innerHeight && t.scrollWidth <= t.clientWidth
      );
    });
  check("หน้าต่างอยู่ในจอ ตารางไม่ล้น", await box());
  // ทุกเว็บที่มีลิงก์ปกได้รูปหรือบอกเหตุผล รูปที่ได้มีค่าเทียบครบ (BUGS ข้อ 998.1) · โหลดรูปลงแคชปก ไม่แตะคลัง
  const covers = () =>
    E(() =>
      [...document.querySelectorAll("[data-site-cover]:not(.none)")].map((x) => ({
        s: x.dataset.siteCover,
        img: !!x.querySelector("img")?.naturalWidth,
        near: x.querySelector("[data-site-near]")?.textContent ?? "",
        err: x.querySelector(".bad[title]")?.title ?? "",
      })),
    );
  let got = await covers();
  for (
    const end = Date.now() + 20000;
    Date.now() < end && !got.every((x) => (x.img && x.near) || x.err);
    got = await covers()
  )
    await wait(200);
  check("ปกขึ้นทุกเว็บพร้อมค่าเทียบ", got.length > 1 && got.every((x) => x.img && x.near), got);
  if (got.filter((x) => x.img).length > 1) {
    const now = () => E(() => document.querySelector("[data-ivw-switch] .on")?.textContent.split(" ")[0]);
    await c.click(`[data-site-cover-open="${got[0].s}"]`);
    await until(() => !!document.querySelector("[data-ivw-switch] .on"));
    await wait(700);
    const seen = [await now()];
    for (let i = 1; i < got.length; i++) {
      await c.key("ArrowRight");
      await wait(600);
      seen.push(await now());
    }
    check("ดูปกเต็มจอ ลูกศรเลื่อนครบทุกเว็บ", seen.join() === got.map((x) => x.s).join(), seen);
    await c.key("Escape");
    await wait(600);
  }
  for (const site of five.sites) {
    if (!(await E((s) => !!document.querySelector(`[data-site-head="${s}"]`), site))) continue;
    await c.click(`[data-site-head="${site}"]`);
    const ok = await until(
      (s) => {
        const p = document.querySelector(`[data-site-page="${s}"]`);
        return p?.dataset.ready !== undefined && !!p.querySelector("iframe,[data-site-json]");
      },
      8000,
      site,
    );
    const inside = await E((s) => {
      const p = document.querySelector(`[data-site-page="${s}"]`),
        f = p?.querySelector("iframe");
      return {
        len: (f
          ? new DOMParser().parseFromString(f.srcdoc, "text/html").body.textContent
          : (p?.textContent ?? "")
        ).trim().length,
        bad: f ? /<script|\shref=|\ssrc=|\son\w+=/i.test(f.srcdoc) : false,
        sandbox: f ? f.getAttribute("sandbox") : "",
      };
    }, site);
    check(
      `หน้าเว็บที่เก็บไว้ของ ${site} เปิดได้ ไม่มีสคริปต์`,
      ok && inside.len > 80 && !inside.bad && inside.sandbox === "",
      inside,
    );
    // ลิงก์กดได้ รูปขึ้นหรือบอกเหตุผล (BUGS ข้อ 999.1 999.2)
    if (site === "r18.dev") {
      const pics = await E(async () => {
        const x = document.querySelector("[data-site-json]");
        for (let y = 0; y <= x.scrollHeight; y += 250) {
          x.scrollTop = y;
          await new Promise((r) => setTimeout(r, 200));
        }
        for (let i = 0; i < 60 && x.querySelector("[data-site-pic][aria-busy]"); i++)
          await new Promise((r) => setTimeout(r, 250));
        const all = [...x.querySelectorAll("[data-site-pic]")];
        return {
          all: all.length,
          img: all.filter((p) => p.querySelector("img")?.naturalWidth).length,
          links: x.querySelectorAll("[data-site-link]").length,
          over: x.scrollWidth - x.clientWidth,
          bad: all.filter((p) => p.classList.contains("bad")).map((p) => p.title),
        };
      });
      check(
        "ลิงก์รูปขึ้นเป็นรูป ลิงก์กดได้ ไม่ล้นข้าง",
        pics.img > 0 && pics.img + pics.bad.length === pics.all && pics.links > 0 && pics.over <= 0,
        pics,
      );
    }
    if (site === "JavLibrary") await shot("จริง-4-หน้าเว็บที่เก็บไว้");
  }
  await c.key("Escape");
  await wait(300);
  check("Esc ปิดหน้าต่าง", await E(() => !document.querySelector("[data-site-dialog]")));
  await E(() => {
    const i = document.querySelector(".jcmp-bar input");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(i, "");
    i.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
check("ข้อมูลหนังในคลังไม่เปลี่ยน", (await library()).sum === before.sum);
console.log(`\nผ่าน ${pass} จาก ${pass + fail} ข้อ`);
process.exit(fail ? 1 : 0);
