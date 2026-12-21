// ตัวตรวจ AUDIT ข้อ 32 ในโปรแกรมจริง โทนกุหลาบกลางคืน สีที่ใส่ตรงในชิ้นไม่สลับมืดสว่างเมื่อหน้าวาดของใหม่ และกลับโทนเดิมแล้วไม่ค้างสี
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-audit32-real.mjs
// เปิดหนังทดสอบ 4K ในหน้า MediaInfo กดคิดค่า hash จริง (หน้าวาดใหม่ทุกครั้งที่ความคืบหน้าขยับ) จดสีพื้นการ์ด hash กับทุกชิ้นที่มีสีในตัวทุก 150 ms
// สลับไปหน้าอื่นแล้วกลับมาอีกรอบ แล้วกลับโทนเดิม · คืนโทนที่จำไว้ตอนจบ
import { connect, sleep } from "./lib/cdp-client.mjs";

const F = "D:\\dev\\tmp\\ชั้นเทสเฟรมพิเศษ\\หนัง 4K (2025).mkv";
const c = await connect();
const ev = (f, ...a) => c.evaluate(`(${f})(${a.map((x) => JSON.stringify(x)).join(",")})`);
let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) {
    pass++;
    console.log("✅ " + name + (info ? "  ·  " + info : ""));
  } else {
    fail++;
    console.log("❌ " + name + (info ? "  →  " + info : ""));
  }
};
const waitFor = async (f, ms = 20000) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (await ev(f).catch(() => false)) return true;
    await sleep(200);
  }
  return false;
};
const nav = (label) =>
  ev(
    (l) =>
      [...document.querySelectorAll("[data-navbar] button")]
        .find((x) => x.querySelector(".navtxt")?.textContent.trim() === l)
        ?.click(),
    label,
  );
// สีของการ์ด hash กับทุกชิ้นในหน้าที่ใส่สีไว้ใน style ของตัวเอง
const snap = () =>
  ev(() => {
    const h = document.querySelector("[data-hash]");
    const els = [...document.querySelectorAll("main [style]")].filter((e) =>
      /color|background|fill|stroke/i.test(e.getAttribute("style") ?? ""),
    );
    return {
      hash: h ? getComputedStyle(h).backgroundColor : null,
      all: els.map((e) => {
        const s = getComputedStyle(e);
        return (
          (e.dataset ? Object.keys(e.dataset).join(",") : "") +
          "|" +
          e.tagName +
          "|" +
          s.backgroundColor +
          "|" +
          s.color
        );
      }),
    };
  });
const tone0 = await c.evaluate(`localStorage.getItem("ms.tone")`);
try {
  await nav("MediaInfo");
  await sleep(600);
  await ev((p) => window.__miOpen(p), F);
  await waitFor(() => !!document.querySelector("[data-hash]"), 30000);
  await sleep(800);
  await ev(() => window.__applyTone("night"));
  await sleep(500);
  const s0 = await snap();
  console.log("   พื้นการ์ด hash โทนกลางคืน", s0.hash, "· ชิ้นที่มีสีในตัว", s0.all.length);
  // คิดค่า hash จริง หน้าวาดใหม่ทุกครั้งที่ความคืบหน้าขยับ
  await ev(() =>
    [...document.querySelectorAll("[data-hash] button")]
      .find((b) => b.classList.contains("btn-main") && !b.dataset.hashRedo)
      ?.click(),
  );
  const seen = new Set(),
    seenAll = new Set();
  let n = 0;
  for (const t0 = Date.now(); Date.now() - t0 < 8000; n++) {
    const s = await snap();
    seen.add(s.hash);
    seenAll.add(JSON.stringify(s.all.filter((x) => !x.startsWith("hash")).length));
    await sleep(150);
  }
  check(
    "AUDIT 32 ระหว่างคิดค่า hash ในโทนกลางคืน พื้นการ์ดไม่สลับสี",
    seen.size === 1 && seen.has(s0.hash),
    `${n} รอบ สีที่เห็น ${[...seen].join(" , ")}`,
  );
  // ไปหน้าอื่นแล้วกลับมา หน้าวาดของใหม่ทั้งหน้า
  await nav("ชั้นวางหนัง");
  await sleep(800);
  await nav("MediaInfo");
  await sleep(1200);
  await ev((p) => window.__miOpen(p), F);
  await waitFor(() => !!document.querySelector("[data-hash]"), 30000);
  await sleep(1000);
  const s1 = await snap();
  const diff = s1.all.filter(
    (x, i) => s0.all[i] !== undefined && x !== s0.all[i] && x.split("|")[1] === s0.all[i].split("|")[1],
  );
  check("AUDIT 32 ไปหน้าอื่นแล้วกลับมา พื้นการ์ด hash สีเดิม", s1.hash === s0.hash, `${s0.hash} → ${s1.hash}`);
  console.log("   ชิ้นที่มีสีในตัวที่สีต่างจากรอบแรก", diff.length, JSON.stringify(diff.slice(0, 4)));
  // กลับโทนโรสควอตซ์ ไม่ค้างสีมืด
  await ev(() => window.__applyTone("quartz"));
  await sleep(500);
  const s2 = await snap();
  check(
    "AUDIT 32 กลับโทนโรสควอตซ์ พื้นการ์ด hash เป็นขาว ไม่ค้างสีมืด",
    s2.hash === "rgb(255, 255, 255)" && s2.hash !== s0.hash,
    s2.hash,
  );
  const dark = s2.all.filter((x) => {
    const m = x.split("|")[2].match(/\d+/g);
    return (
      m &&
      m.length >= 3 &&
      (m.length < 4 || Number(m[3]) > 0.5) &&
      +m[0] + +m[1] + +m[2] < 120 &&
      !/rgba\(0, 0, 0, 0\)/.test(x)
    );
  });
  check("AUDIT 32 กลับโทนสว่างแล้วไม่มีชิ้นที่มีสีในตัวค้างพื้นมืด", dark.length === 0, JSON.stringify(dark.slice(0, 4)));
} finally {
  await c.evaluate(
    `window.__applyTone(${JSON.stringify(tone0 ?? "quartz")}); ${tone0 == null ? `localStorage.removeItem("ms.tone")` : `localStorage.setItem("ms.tone", ${JSON.stringify(tone0)})`}; true`,
  );
}
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);
