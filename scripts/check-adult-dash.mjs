// หน้าแดชบอร์ดนักแสดง วัดบนโปรแกรมจริง (BUGS ข้อ 944 970)
// ตรวจ ① หน้าเปิดได้ การ์ดตัวเลข 6 ใบมีค่า รอนับขึ้นจนนิ่ง ส่วนสูงเฉลี่ยอยู่ระหว่างต่ำสุดกับสูงสุด
// ② กราฟ 11 กล่องมีกราฟทุกกล่อง ③ แผนที่ญี่ปุ่น 47 จังหวัด ล้อเมาส์ซูมเข้าแล้วซูมออกกลับเต็มแผนที่ ④ หุ่นสามมิติวาดได้
// ⑤ ตั้งลดการเคลื่อนไหว ตัวเลขขึ้นค่าจริงทันทีไม่นับขึ้น (DashKpis ข้อ 970) ⑥ เมนูซ้ายพับแล้วขยายกลับได้ (Sidebar ข้อ 970)
// ใช้: เปิด scripts/dev-app.ps1 ก่อน · หน้าต่าง 1280 × 800 · เมนูซ้ายพับแล้วขยายกลับเป็นค่าเดิม
import { connect, sleep } from "./lib/cdp-client.mjs";
const c = await connect({ guard: false });
const q = (js) => c.evaluate(`(async () => { ${js} })()`);
const results = [];
const check = (name, ok, note = "") => {
  results.push(!!ok);
  console.log(`${ok ? "✅" : "❌"} ${name}${note !== "" ? " · " + note : ""}`);
};
const nav = (t) =>
  q(
    `[...document.querySelectorAll('.side .nav')].find((b) => b.innerText.trim().startsWith(${JSON.stringify(t)}))?.click(); return 1;`,
  );
const kpis = () =>
  q(`return [...document.querySelectorAll("[data-adash-kpis] > *")].map((x) => x.innerText.replace(/\\n/g, " | "));`);
/** อ่านการ์ดซ้ำจนสองครั้งติดกันเท่ากัน ข้อมูลโหลดทีละส่วนและตัวเลขนับขึ้น 0.7 วินาที */
const stable = async () => {
  let a = await kpis();
  for (let i = 0; i < 20; i++) {
    await sleep(800);
    const b = await kpis();
    if (JSON.stringify(a) === JSON.stringify(b)) return b;
    a = b;
  }
  return a;
};
const num = (s) =>
  Number(
    String(s)
      .replace(/,/g, "")
      .match(/[\d.]+/)?.[0] ?? NaN,
  );
await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
const sideW = () => q(`return Math.round(document.querySelector(".side")?.getBoundingClientRect().width ?? 0);`);
const side0 = await sideW();
try {
  await nav("แดชบอร์ด");
  for (let i = 0; i < 40 && !(await q(`return !!document.querySelector("[data-adash]");`)); i++) await sleep(250);
  const has = await q(
    `return { dash: !!document.querySelector("[data-adash]"), empty: !!document.querySelector("[data-adash-empty]") };`,
  );
  check("หน้าแดชบอร์ดเปิดได้ มีข้อมูลนักแสดง", has.dash, JSON.stringify(has));

  // ① การ์ดตัวเลข
  const k = await stable();
  check("การ์ดตัวเลข 6 ใบ", k.length === 6, `${k.length} ใบ`);
  const heads = ["นักแสดง", "เรื่องในคลัง", "ส่วนสูงเฉลี่ย", "สัดส่วนเฉลี่ย", "คัพที่พบบ่อย", "อายุเฉลี่ย"];
  check(
    "หัวการ์ดเรียงตามนี้ " + heads.join(" "),
    heads.every((h, i) => k[i]?.startsWith(h)),
    k.map((x) => x.split(" | ")[0]).join(" "),
  );
  check(
    "นักแสดงกับเรื่องในคลังมากกว่าศูนย์",
    num(k[0]?.split(" | ")[1]) > 0 && num(k[1]?.split(" | ")[1]) > 0,
    `${k[0]} · ${k[1]}`,
  );
  const h = k[2]?.split(" | ") ?? [];
  const range = (h[2] ?? "").match(/ตั้งแต่ (\d+) ถึง (\d+)/);
  const hv = num(h[1]);
  check("ส่วนสูงเฉลี่ยอยู่ระหว่างต่ำสุดกับสูงสุดที่บอกใต้ตัวเลข", range && hv >= Number(range[1]) && hv <= Number(range[2]), k[2]);

  // ② กราฟ
  const charts = await q(
    `return [...document.querySelectorAll("[data-adash-chart]")].map((x) => ({ k: x.getAttribute("data-adash-chart"), g: !!x.querySelector("canvas, svg"), h: Math.round(x.getBoundingClientRect().height) }));`,
  );
  const want = ["height", "cup", "scatter", "bust", "waist", "hip", "age", "debut", "zodiac", "movies", "span"];
  const missC = want.filter((w) => !charts.some((x) => x.k === w && x.g && x.h > 200));
  check(
    "กราฟ 11 กล่องมีกราฟ สูงเกิน 200 จุดภาพทุกกล่อง",
    missC.length === 0 && charts.length === 11,
    missC.join(" ") || `${charts.length} กล่อง`,
  );

  // ③ แผนที่ ล้อเมาส์ซูม (JapanMap ตัวดักล้อเมาส์ตั้งหลังวาด ข้อ 970)
  const prefs = await q(`return document.querySelectorAll("[data-adash-map] [data-pref]").length;`);
  check("แผนที่ญี่ปุ่นมีครบ 47 จังหวัด", prefs === 47, `${prefs} จังหวัด`);
  const wheel = (dy) =>
    q(`
      const s = document.querySelector("[data-adash-map] svg");
      s.scrollIntoView({ block: "center" });
      const r = s.getBoundingClientRect();
      s.dispatchEvent(new WheelEvent("wheel", { deltaY: ${dy}, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true, cancelable: true }));
      return 1;`);
  const scale = () =>
    q(
      `return Number((document.querySelector("[data-adash-map] svg g")?.getAttribute("transform") ?? "").match(/scale\\(([\\d.]+)/)?.[1] ?? NaN);`,
    );
  const s0 = await scale();
  await wheel(-120);
  await sleep(400);
  const s1 = await scale();
  check("ล้อเมาส์ขึ้นบนแผนที่ ซูมเข้า", s1 > s0, `${s0} → ${s1}`);
  for (let i = 0; i < 6; i++) {
    await wheel(120);
    await sleep(120);
  }
  await sleep(300);
  const s2 = await scale();
  check("ล้อเมาส์ลงจนสุด กลับเต็มแผนที่", s2 === 1, `${s2}`);

  // ④ หุ่นสามมิติ
  const model = await q(
    `const cv = document.querySelector("[data-adash-model] canvas"); return cv ? cv.width * cv.height : 0;`,
  );
  check("หุ่นสามมิติวาดลงผืนภาพได้", model > 0, `${model} จุดภาพ`);

  // ⑤ ลดการเคลื่อนไหว ตัวเลขขึ้นค่าจริงทันที (DashKpis ข้อ 970)
  await c.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await nav("นักแสดง");
  await sleep(600);
  await nav("แดชบอร์ด");
  await sleep(150);
  const quick = await kpis();
  const settled = await stable();
  check(
    "ตั้งลดการเคลื่อนไหว ตัวเลขขึ้นค่าจริงทันที ไม่นับขึ้นจากศูนย์",
    quick.length === 6 && quick[2] === settled[2] && quick[5] === settled[5],
    `${quick[2]} · ${settled[2]}`,
  );
  await c.send("Emulation.setEmulatedMedia", { features: [] });

  // ⑥ เมนูซ้ายพับแล้วขยายกลับ (Sidebar ตามค่าตั้งตอนวาด ข้อ 970)
  // กดแล้วนับเฟรมจนเมนูนิ่ง 3 วินาที · เฟรมช้าสุดคือหน้าค้างนานแค่ไหน (BUGS ข้อ 971 หน้าแดชบอร์ดค้าง 1.5 ถึง 3 วินาที)
  const slide = () =>
    q(`
      const W = () => Math.round(document.querySelector(".side").getBoundingClientRect().width);
      const b = [...document.querySelectorAll(".side button")].find((b) => /Expand|Collapse|ย่อ|ขยาย/.test(b.innerText + (b.title || "") + (b.getAttribute("aria-label") || "")));
      const t0 = performance.now(); let prev = t0, worst = 0;
      b?.click();
      await new Promise((res) => { const f = (t) => { worst = Math.max(worst, t - prev); prev = t; if (t - t0 < 3000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
      return { w: W(), worst: Math.round(worst) };`);
  const open = await slide();
  const shut = await slide();
  check(
    "กดย่อขยายเมนูซ้าย ความกว้างเปลี่ยนแล้วกลับเท่าเดิม",
    open.w !== side0 && shut.w === side0,
    `${side0} → ${open.w} → ${shut.w}`,
  );
  check(
    "อยู่หน้าแดชบอร์ด กดขยายและพับเมนู หน้าไม่ค้างเกิน 200 มิลลิวินาที",
    open.worst <= 200 && shut.worst <= 200,
    `ขยายค้างนานสุด ${open.worst} ms พับ ${shut.worst} ms`,
  );
  // เมนูซ้ายเกิน 18 ปุ่มแล้วปล่อยยาว เลื่อนในตัว (พี่กันเคาะ BUGS ข้อ 1065) ต้องไม่มีแถบเลื่อนกินที่ และเลื่อนถึงปุ่มสุดท้าย ทั้งกางและพับ ตั้งแต่ความสูง 760 ถึง 1,080 · ตอนพับไอคอนห้ามทับคำอังกฤษเกิน 3 จุด (BUGS ข้อ 972 เดิมล้นตั้งแต่ 700 ถึง 1,000)
  const fits = [];
  for (let r = 0; r < 2; r++) {
    for (const hh of [760, 800, 861, 977, 1080]) {
      await c.send("Emulation.setDeviceMetricsOverride", {
        width: 1280,
        height: hh,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await sleep(200);
      fits.push(
        await q(`
        const s = document.querySelector(".side"), n = s.querySelector(".navlist"), b = n.firstElementChild;
        const ic = b.querySelector("svg")?.getBoundingClientRect();
        const en = [...b.querySelectorAll("*")].find((e) => !e.children.length && /^[A-Za-z]/.test(e.textContent.trim()) && e.offsetParent)?.getBoundingClientRect();
        const mini = s.classList.contains("mini-nav");
        n.scrollTop = n.scrollHeight;
        const z = n.lastElementChild.getBoundingClientRect(), f = n.getBoundingClientRect(), end = z.bottom <= f.bottom + 1 && z.top >= f.top - 1;
        n.scrollTop = 0;
        return { h: ${hh}, mini, bar: n.offsetWidth - n.clientWidth, end, lap: mini && ic && en ? Math.round(ic.bottom - en.top) : 0 };`),
      );
    }
    await slide();
  }
  await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  // ตอนพับ ปุ่มสูงอย่างน้อย 32 จึงพอดีตั้งแต่ 800 เตี้ยกว่านั้นเลื่อนแทนให้ไอคอนไม่ทับตัวหนังสือ (ตั้งใจ)
  const badFit = fits.filter((x) => x.bar > 0 || !x.end || x.lap > 3);
  check(
    "เมนูซ้ายสูง 760 ถึง 1,080 ไม่มีแถบเลื่อนกินที่ เลื่อนถึงปุ่มสุดท้าย ไอคอนไม่ทับคำอังกฤษ",
    badFit.length === 0,
    JSON.stringify(badFit.length ? badFit : fits.slice(0, 2)),
  );
} finally {
  await c.send("Emulation.setEmulatedMedia", { features: [] }).catch(() => {});
  await c.send("Emulation.clearDeviceMetricsOverride").catch(() => {});
}
const bad = results.filter((x) => !x).length;
console.log(`\n${bad ? "❌" : "✅"} ผ่าน ${results.length - bad} จาก ${results.length} ข้อ`);
process.exit(bad ? 1 : 0);
