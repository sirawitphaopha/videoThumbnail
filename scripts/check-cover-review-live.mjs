// ตัวตรวจหน้าตรวจทานปกหนังผู้ใหญ่กับสีปุ่ม ในโปรแกรมจริง อ่านอย่างเดียว ไม่แก้ปก ไม่บันทึก (BUGS ข้อ 856 ถึง 864)
// เปิดโปรแกรมก่อน แล้วรัน node scripts/check-cover-review-live.mjs
//   866 รหัสหนังทุกจุดบนจอใช้ Roboto ไล่สี
//   857 การ์ดปกจากทุกเว็บสูงตามเนื้อหา   860 หน้าต่างครอปขึ้นขนาดจริงตั้งแต่เฟรมแรก
//   861 รูปขึ้นเรียงจากบนลงล่าง         862.8 เลื่อนเมาส์ข้ามเมนูแล้วไม่กระพริบ   863 ปุ่มเข้มไล่โทน ตัวหนังสืออ่านชัดครบเจ็ดโทน
import { connect, sleep } from "./lib/cdp-client.mjs";

const c = await connect();
let pass = 0,
  fail = 0;
const check = (name, ok, got = "") => {
  console.log(`${ok ? "✅" : "❌"} ${name}  ${typeof got === "string" ? got : JSON.stringify(got)}`);
  if (ok) pass++;
  else fail++;
};
const js = (s) => c.evaluate(s);
const goto = async (label) => {
  await js(`[...document.querySelectorAll(".nav")].find((x) => x.innerText.includes("ตั้งค่า"))?.click()`);
  await sleep(600);
  return js(
    `(() => { const b = [...document.querySelectorAll(".setnav-b")].find((x) => x.innerText.trim() === ${JSON.stringify(label)}); b?.click(); return !!b; })()`,
  );
};
const tone0 = (await js("localStorage.getItem('ms.tone')")) ?? "quartz";
const setTone = (id) => js(`import("/src/lib/tones.ts").then((m) => m.applyTone(${JSON.stringify(id)}))`);
try {
  // 861 จดลำดับที่การ์ดขึ้น ตั้งแต่กดเปิดหน้า
  await goto("ชั้นวาง");
  await sleep(400);
  const seen = await js(`(async () => {
    const out = []; [...document.querySelectorAll(".setnav-b")].find((x) => x.innerText.trim() === "ปกหนังผู้ใหญ่").click();
    for (const t0 = performance.now(); performance.now() - t0 < 4000; ) { await new Promise(requestAnimationFrame); const s = [...document.querySelectorAll(".jcov-grid > .jcov-card")].map((x) => (x.dataset.ready === undefined ? 0 : 1)).join(""); if (s && out.at(-1) !== s) out.push(s); }
    return out;
  })()`);
  const cards = seen.at(-1)?.length ?? 0;
  if (!cards) {
    console.log("ℹ️ ไม่มีปกให้ตรวจ ข้าม");
    process.exit(0);
  }
  check(
    "861 การ์ดขึ้นเรียงจากบนลงล่าง ไม่มีใบล่างขึ้นก่อนใบบน",
    seen.every((s) => !s.includes("01")) && !seen.at(-1).includes("0"),
    `${cards} ใบ ${seen.length} จังหวะ`,
  );

  const cand = await js(
    `[...document.querySelectorAll(".jcov-card")].map((k) => { const all = [...k.querySelectorAll(".jcov-cand")]; const gap = all.map((x) => Math.max(0, ...[...x.children].slice(1).map((e, i) => Math.round(e.getBoundingClientRect().top - x.children[i].getBoundingClientRect().bottom)))); return { h: Math.max(0, ...all.map((x) => x.offsetHeight)), n: all.length, gap: Math.max(0, ...gap) }; }).filter((x) => x.n)`,
  );
  check(
    "857 การ์ดปกจากทุกเว็บแถวเดียวไม่ยืดยาว ที่ว่างในการ์ดไม่เกิน 60",
    cand.every((x) => x.n > 3 || x.h <= 330) && cand.every((x) => x.gap <= 60),
    { สูงสุด: Math.max(...cand.map((x) => x.h)), ว่างสุด: Math.max(...cand.map((x) => x.gap)) },
  );
  // 858 866 กวาดทุกข้อความที่ตาเห็นบนจอ รหัสหนังต้องเป็น Roboto สีธีม ไล่สีที่ตัวหนังสือ (ช่องกรอกใช้สีทึบ)
  const scan = () =>
    js(`(() => {
    const RE = /(?<![A-Za-z0-9])(?!ISO-)(?:FC2-PPV-\\d{5,8}|\\d{0,3}[A-Z]{2,6}-\\d{3,5})(?![A-Za-z0-9])/, w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), bad = new Set(); let n = 0;
    for (let t; (t = w.nextNode()); ) { const e = t.parentElement; if (!RE.test(t.data) || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue; n++; const g = e.closest(".jcode"), s = getComputedStyle(e); if (!s.fontFamily.startsWith("Roboto") || !(e.closest(".jcode-in") || (g && getComputedStyle(g).backgroundImage.includes("gradient")))) bad.add(e.closest("[class]")?.className ?? e.tagName); }
    return { n, bad: [...bad] }; })()`);
  const page = async (t) => {
    await js(`[...document.querySelectorAll(".nav")].find((x) => x.innerText.includes(${JSON.stringify(t)}))?.click()`);
    await sleep(1500);
  };
  const codes = async (name) => {
    const r = await scan();
    check(`866 รหัสหนังทุกตัวบนจอใช้ Roboto ไล่สี ${name}`, r.bad.length === 0, r);
  };
  await codes("หน้าตรวจทานปก");
  for (const t of ["คลังหนังผู้ใหญ่", "ดึงล่าสุด"]) {
    await page(t);
    await codes(`หน้า${t}`);
  }
  await page("คลังหนังผู้ใหญ่");
  await js(`document.querySelector("[data-pageslot=adult] .book")?.click()`);
  await sleep(600);
  await codes("แผงรายละเอียด");
  await goto("ปกหนังผู้ใหญ่");
  await sleep(1500);

  // 860 ขนาดหน้าต่างทุกเฟรมที่ตาเห็น ต้องเท่ากับขนาดสุดท้าย
  for (const label of ["ครอปละเอียด", "ครอป/แปลงรูป"]) {
    const sizes = await js(`(async () => {
      const b = [...document.querySelectorAll(".jcov-card .btn")].find((x) => x.innerText.trim() === ${JSON.stringify(label)}); b.scrollIntoView({ block: "center" }); b.click(); const out = [];
      for (const t0 = performance.now(); performance.now() - t0 < 1800; ) { await new Promise(requestAnimationFrame); const d = [...document.querySelectorAll(".dlg")].at(-1); if (!d || Number(getComputedStyle(d).opacity) < 0.05) continue; const s = d.offsetWidth + " × " + d.offsetHeight; if (out.at(-1) !== s) out.push(s); }
      return out;
    })()`);
    check(`860 ${label} ขึ้นขนาดเดียวตั้งแต่เห็น ไม่ขยายทีหลัง`, sizes.length === 1, sizes);
    if (label === "ครอป/แปลงรูป")
      for (const [w, h] of [
        [0, 0],
        [1280, 800],
        [1280, 640],
      ]) {
        if (w) {
          await c.send("Emulation.setDeviceMetricsOverride", {
            width: w,
            height: h,
            deviceScaleFactor: 1,
            mobile: false,
          });
          await sleep(700);
        }
        const r = await js(
          `(() => { const q = document.querySelector("[data-crop]"), d = q?.closest(".dlg"); if (!d) return null; return { tilt: !!d.querySelector("[data-tilt]"), over: d.scrollHeight - d.clientHeight, room: Math.round(d.querySelector(".acts").getBoundingClientRect().top - [...q.children[0].children].at(-1).getBoundingClientRect().bottom) }; })()`,
        );
        check(
          `856 หน้าครอปจอ ${w ? `${w} × ${h}` : "จริง"} มีแถบเอียง ไม่ล้น ไม่ทับปุ่มล่าง`,
          !!r && r.tilt && r.over <= 0 && r.room >= 0,
          r,
        );
      }
    await c.send("Emulation.clearDeviceMetricsOverride");
    await c.key("Escape");
    await sleep(600);
  }

  // 862.8 สีพื้นใต้โทนต้องโปร่ง ทั้งตอนชี้และตอนเมาส์ออก
  for (const [a, b] of [
    ["[data-setnav=tone]", "[data-setnav=folders]"],
    [".nav:nth-of-type(3)", ".nav:nth-of-type(5)"],
  ]) {
    await c.hover(a);
    await sleep(350);
    const run = js(
      `(async () => { const e = document.querySelector(${JSON.stringify(a)}), out = new Set(); for (const t0 = performance.now(); performance.now() - t0 < 500; ) { await new Promise(requestAnimationFrame); out.add(getComputedStyle(e).backgroundColor); } return [...out]; })()`,
    );
    await sleep(60);
    await c.hover(b);
    const bg = await run;
    check(`862.8 เลื่อนเมาส์ออกจากเมนู ${a} ไม่กระพริบ`, bg.length === 1 && bg[0] === "rgba(0, 0, 0, 0)", bg);
  }

  // 863 864 ครบเจ็ดโทน ตัวหนังสือบนปุ่มเข้ม และคำใต้ไอคอนของเมนูที่เลือก อ่านชัด 4.5 : 1
  const lum = `const cv = document.createElement("canvas").getContext("2d", { willReadFrequently: true }); const L = (x) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = x; cv.fillRect(0, 0, 1, 1); const f = [...cv.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; }; const R = (a, b) => { const p = L(a), q = L(b); return (Math.max(p, q) + 0.05) / (Math.min(p, q) + 0.05); };`;
  for (const id of ["quartz", "wine", "night", "sage", "mauve", "teal", "ocean"]) {
    await setTone(id);
    await sleep(450);
    const r = await js(
      `(() => { ${lum} const b = document.createElement("button"); b.className = "btn btn-main"; document.querySelector("[data-jcov-review]").append(b); const s = getComputedStyle(b), i = document.createElement("i"); document.body.append(i); const v = (x) => { i.style.color = x; return getComputedStyle(i).color; }; const main = ["--btn-a", "--btn-b"].map((k) => R(s.color, v("var(" + k + ")"))); const grad = s.backgroundImage.includes("gradient"); const n = document.querySelector(".nav.on"), t = getComputedStyle(n.querySelector(".naven")).color; const soft = ["var(--win)", "var(--accent-soft)"].flatMap((b) => ["var(--btn-a)", "color-mix(in oklab, var(--btn-b) 85%, var(--btn-a))"].map((k) => +R(v(b), v(k)).toFixed(1))); const edge = R(t, v("var(--btn-b)")), mid = R(t, v("var(--btn-a)")); b.remove(); i.remove(); return { grad, code: Math.min(...soft), main: main.map((x) => +x.toFixed(1)), nav: [+mid.toFixed(1), +edge.toFixed(1)] }; })()`,
    );
    check(
      `863 โทน ${id} ปุ่มเข้มไล่โทนและอ่านชัด เมนูที่เลือกกับรหัสหนังอ่านชัด`,
      r.grad && Math.min(...r.main) >= 4.5 && r.nav[0] >= 4.5 && r.nav[1] >= 3 && r.code >= 3,
      r,
    );
  }
} catch (e) {
  console.log("❌ ตัวตรวจทำไม่จบ", String(e).slice(0, 300));
  fail++;
} finally {
  await c.send("Emulation.clearDeviceMetricsOverride").catch(() => {});
  await setTone(tone0).catch(() => {});
  console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail}`);
  c.close();
  if (fail) process.exitCode = 1;
}
