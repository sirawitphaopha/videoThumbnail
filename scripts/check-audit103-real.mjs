// ตัวตรวจ AUDIT ข้อ 103 ในโปรแกรมจริง หน้าความถี่เฉลี่ยตรวจเสียงหึ่งจากทุกเส้นในแบบที่เลือก ไม่ใช่แค่เส้นแรก
// ใช้: เปิดโปรแกรมก่อน แล้ว node scripts/check-audit103-real.mjs
// ไฟล์ D:\dev\tmp\ชั้นเทสกราฟ\หึ่ง 5.1.flac เสียงชมพูทุกช่อง เสียงหึ่ง 50 กับ 100 Hz เฉพาะช่องกลาง (FC) สร้างด้วย ffmpeg · คืนรายการเปิดล่าสุดเดิม
import { connect, sleep } from "./lib/cdp-client.mjs";

const F = "D:\\dev\\tmp\\ชั้นเทสกราฟ\\หึ่ง 5.1.flac",
  NAME = "หึ่ง 5.1.flac";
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
const recent0 = await c.evaluate(`localStorage.getItem("graph-recent")`);
try {
  await c.evaluate(
    `localStorage.setItem("graph-recent", ${JSON.stringify(JSON.stringify([{ path: F, name: NAME, size: 1, duration: 60, audioOnly: true, layout: "5.1", at: Date.now() }]))}); localStorage.removeItem("graph-prefs"); location.reload(); true`,
  );
  await sleep(2500);
  await waitFor(() => !!document.querySelector("[data-navbar]"), 30000);
  await ev(() =>
    [...document.querySelectorAll("[data-navbar] button")]
      .find((x) => x.querySelector(".navtxt")?.textContent.trim() === "กราฟเสียง")
      ?.click(),
  );
  await sleep(600);
  if (!(await ev(() => !!document.querySelector("[data-graphrecent]")))) await c.click("[data-graphhome]");
  await waitFor((n) => !!document.querySelector(`[data-graphrecentpick="${n}"]`), 10000);
  await c.click(`[data-graphrecentpick="${NAME}"]`);
  await waitFor(() => {
    const b = document.querySelector("[data-graphsave]");
    return !!b && b.getAttribute("aria-disabled") !== "true";
  }, 120000);
  await c.click("[data-view=psd]");
  await sleep(1500);
  const opts = await ev(() =>
    [...document.querySelectorAll("[data-psdch]")].map((b) => ({ k: b.dataset.psdch, t: b.innerText.trim() })),
  );
  console.log("   ตัวเลือกช่อง", JSON.stringify(opts));
  const look = async (k) => {
    await ev((k) => document.querySelector(`[data-psdch="${k}"]`)?.click(), k);
    await sleep(400);
    await waitFor(() => !!document.querySelector("[data-psdchecks]"), 30000);
    await sleep(1500);
    return ev(() =>
      [...document.querySelectorAll("[data-psdcheck]")].map(
        (x) => x.dataset.psdcheck + ":" + x.innerText.replace(/\s+/g, " ").slice(0, 60),
      ),
    );
  };
  const res = {};
  for (const o of opts) res[o.t] = await look(o.k);
  console.log("   ผลตรวจแต่ละแบบ", JSON.stringify(res).slice(0, 700));
  const multi = opts.filter((o) => !/^(รวม|L|R|FL|ซ้าย)/.test(o.t));
  const hit = multi.some((o) => res[o.t].some((x) => x.startsWith("hum:")));
  check(
    "AUDIT 103 แบบดูหลายเส้น เสียงหึ่งที่อยู่ช่องกลางอย่างเดียวถูกตรวจเจอ (ไม่ได้ดูแค่เส้นแรก)",
    hit,
    multi.map((o) => o.t).join(", "),
  );
} finally {
  await c.evaluate(
    `${recent0 == null ? `localStorage.removeItem("graph-recent")` : `localStorage.setItem("graph-recent", ${JSON.stringify(recent0)})`}; true`,
  );
}
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);
