// หน้าตั้งค่า หัวข้อคลังหนังผู้ใหญ่ วัดบนโปรแกรมจริง (BUGS ข้อ 571.1.1 ถึง 571.1.4 · ข้อ 520)
// ตรวจ ① แถวตัวสะกดชื่อนักแสดงอักษรโรมันมีปุ่ม ⓘ และกล่องมีหัวข้อเฮปเบิร์นกับคุนเร
// ② ช่องเลือกชื่อนักแสดง ช่องเลือกตัวสะกด ช่องพร็อกซี ช่องรูปแบบชื่อไฟล์ ปุ่มล้างแคช ปุ่มล้างคุกกี้ ขอบซ้ายขวาตรงกัน กว้างเท่ากัน
// ③ หัวข้อในหัวข้อนี้ไม่มีจุดกลางคั่น ④ คำอธิบายแถวตัวสะกดไม่มีจุดกลางคั่น
// ใช้: เปิด scripts/dev-app.ps1 ก่อน · หน้าต่าง 1280 × 800 · ไม่เปลี่ยนค่าตั้ง ไม่กดปุ่มล้าง
import { connect, sleep } from "./lib/cdp-client.mjs";
const c = await connect();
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
await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
try {
  await nav("ตั้งค่า");
  await sleep(600);
  await c.setNav("adult");
  await sleep(1200);

  // ② ขอบของช่องฝั่งขวา (ตัวสุดท้ายของแถว) ทั้ง 6 แถว
  const rows = await q(`
    const want = ["ชื่อนักแสดงที่แสดงบนชั้นวาง", "ตัวสะกดชื่อนักแสดงอักษรโรมัน", "Proxy", "แพตเทิร์นตั้งชื่อไฟล์ตั้งต้น", "แคชข้อมูลและรูปปกในเครื่อง", "เซสชันหน้าต่างเว็บ"];
    const all = [...document.querySelectorAll(".setrow")];
    return want.map((w) => {
      const r = all.find((e) => (e.querySelector(".lbl span")?.textContent || "").trim().startsWith(w));
      if (!r) return { w, miss: true };
      const b = r.lastElementChild.getBoundingClientRect();
      return { w, l: Math.round(b.left), r: Math.round(b.right) };
    });`);
  const miss = rows.filter((x) => x.miss).map((x) => x.w);
  check("แถวครบ 6 แถว (ชื่อนักแสดง ตัวสะกด พร็อกซี รูปแบบชื่อไฟล์ แคช คุกกี้)", miss.length === 0, miss.join(" "));
  const ok = rows.filter((x) => !x.miss);
  const lefts = [...new Set(ok.map((x) => x.l))],
    rights = [...new Set(ok.map((x) => x.r))];
  check("ขอบซ้ายของช่องกับปุ่มฝั่งขวาตรงกันทุกแถว", lefts.length === 1, ok.map((x) => `${x.w.slice(0, 8)} ${x.l}`).join(" | "));
  check("ขอบขวาตรงกันทุกแถว", rights.length === 1, rights.join(" "));
  check(
    "กว้าง 240 จุดเท่ากันทุกแถว",
    ok.every((x) => x.r - x.l === 240),
    ok.map((x) => x.r - x.l).join(" "),
  );

  // ① ปุ่ม ⓘ กับกล่องของแถวตัวสะกด
  const info = await q(`
    const r = [...document.querySelectorAll(".setrow")].find((e) => e.textContent.includes("ตัวสะกดชื่อนักแสดงอักษรโรมัน"));
    const b = r?.querySelector("button.infob");
    if (!b) return { btn: false };
    b.click(); await new Promise((ok) => setTimeout(ok, 400));
    const t = document.querySelector(".infotip");
    const txt = t ? t.textContent : "";
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    return { btn: true, hep: txt.includes("เฮปเบิร์น"), kun: txt.includes("คุนเร"), small: (r.querySelector(".small")?.textContent || "") };`);
  check("แถวตัวสะกดมีปุ่ม ⓘ", info.btn);
  check("กล่อง ⓘ มีหัวข้อเฮปเบิร์นกับคุนเร", info.hep && info.kun, JSON.stringify(info));
  check("คำอธิบายแถวตัวสะกดไม่มีจุดกลางคั่น", info.btn && !info.small.includes("·"), info.small);

  // ③ หัวข้อของหัวข้อคลังหนังผู้ใหญ่ไม่มีจุดกลาง
  const heads = await q(
    `return [...document.querySelectorAll("h3")].map((h) => (h.querySelector("[data-adult-tabs]") ? h.firstElementChild : h).textContent.trim()).filter((t) => t);`,
  );
  const dotted = heads.filter((h) => h.includes("·"));
  check("หัวข้อไม่มีจุดกลางคั่น", dotted.length === 0, dotted.join(" | "));
  check("หัวข้อโฟลเดอร์ใช้ชื่อ โฟลเดอร์คลังหนังผู้ใหญ่", heads.includes("โฟลเดอร์คลังหนังผู้ใหญ่"), heads.slice(0, 4).join(" | "));

  // ⑤ การ์ดชื่อนักแสดงที่สลับลำดับ (BUGS ข้อ 518) ชิปแต่ละคู่มีปุ่มแยก หรือขึ้นข้อความว่าไม่มี
  const sw = await q(`const c = document.querySelector("[data-jav-swapped]"); if (!c) return null;
    const chips = [...c.querySelectorAll("[data-swap-key]")];
    return { chips: chips.length, btns: chips.filter((x) => x.querySelector("button.javchip-txt")).length, empty: c.textContent.includes("ไม่มีชื่อที่ต้องรวมในคลัง") };`);
  check("การ์ดชื่อนักแสดงที่สลับลำดับอยู่ในหัวข้อ", !!sw, JSON.stringify(sw));
  check("ชิปชื่อสลับทุกคู่มีปุ่มแยก หรือขึ้นข้อความว่าไม่มี", !!sw && (sw.chips ? sw.btns === sw.chips : sw.empty), JSON.stringify(sw));
} finally {
  await c.send("Emulation.clearDeviceMetricsOverride").catch(() => {});
  c.close();
}
const bad = results.filter((x) => !x).length;
console.log(`\nผ่าน ${results.length - bad} จาก ${results.length} ข้อ`);
process.exit(bad ? 1 : 0);
