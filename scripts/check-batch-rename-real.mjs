// ตั้งชื่อไฟล์ทั้งชุดในโปรแกรมจริง เรื่องหนึ่งชื่อชน เรื่องที่เหลือต้องเปลี่ยนได้ ซับตามไป จอบอกครบ และกดย้อนได้ (BUGS ข้อ 1526)
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-batch-rename-real.mjs [โฟลเดอร์เก็บภาพ]
// 🔴 หน้าต่างนี้เปลี่ยนชื่อไฟล์จริง จึงกดยืนยันเฉพาะเมื่อทุกแถวเป็นหนังทดสอบ · จบแล้วคืนค่าตั้งและเช็กว่าคลังจริงเท่าเดิม ไม่ออกเน็ต
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { connect, sleep } from "./lib/cdp-client.mjs";
import { realClip } from "./lib/real-film.mjs";

const DIR = "D:\\dev\\tmp\\ชั้นเทสตั้งชื่อทั้งชุด",
  CODES = ["ZZTS-911", "ZZTS-912", "ZZTS-913"],
  shots = process.argv[2];
rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });
const film = (code) => join(DIR, `${code} ก่อน.mkv`);
CODES.forEach((code, i) => {
  realClip(film(code), { secs: 3 + i, fps: 24, gop: 24 });
  writeFileSync(join(DIR, `${code} ก่อน.th.srt`), "1\n00:00:01,000 --> 00:00:02,000\nซับทดสอบ\n");
});

const c = await connect();
const inv = (cmd, a = {}) =>
  c.evaluate(
    `window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(a)}).catch((e) => ({ error: JSON.stringify(e) }))`,
  );
const ask = (cmd, pick) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}).then((all) => (${pick})(all))`);
let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ${JSON.stringify(info)}`}`);
};
const until = async (f, ms = 30000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) {
    const got = await f().catch(() => null);
    if (got) return got;
  }
  return null;
};
const mine = () => ask("get_library", `(l) => l.movies.filter((m) => m.path.startsWith(${JSON.stringify(DIR)}))`);
const count = () => ask("get_library", "(l) => l.movies.length");
const scan = async () => {
  await inv("scan_library");
  await sleep(400);
  await until(() => ask("get_library", "(l) => !l.scanning"), 120000);
};
const search = (text) =>
  c.evaluate(
    `(() => { const e = [...document.querySelectorAll('[aria-label="ค้นหาคลังหนังผู้ใหญ่"]')].find((x) => x.offsetParent); if (!e) return false; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(e, ${JSON.stringify(text)}); e.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`,
  );
const open = async () => {
  await c.evaluate(
    `[...document.querySelectorAll("button")].find((b) => b.offsetParent && b.textContent.trim() === "ตั้งชื่อตามรหัส").click()`,
  );
  return until(() =>
    c.evaluate(
      `(() => { const rows = [...document.querySelectorAll("[data-jav-rename-wrap] tbody tr")]; return rows.length ? rows.map((r) => r.innerText) : null; })()`,
    ),
  );
};
/** ทุกแถวต้องเป็นหนังทดสอบ ไม่ใช่แล้วห้ามกดต่อ */
const only = (rows) => rows?.length === CODES.length && rows.every((r) => CODES.some((code) => r.includes(code)));
const said = () =>
  c.evaluate(
    `[...document.querySelectorAll(".toast, .dlg-said, [role=status], [role=alert]")].map((e) => e.innerText).join(" | ")`,
  );

const before = (await inv("get_settings")).settings,
  real = await count();
const ids = new Set();
try {
  await inv("set_settings", { patch: { adultFolders: [...(before.adultFolders ?? []), DIR] } });
  await scan();
  const found = await until(async () => ((await mine()).length === 3 ? mine() : null), 90000);
  check("คลังเห็นหนังทดสอบสามเรื่อง", found?.length === 3, found?.length);
  for (const m of found) {
    ids.add(m.id);
    const code = CODES.find((x) => m.path.includes(x));
    const empty = { titleEn: "", releaseDate: "", studio: "", label: "", series: "", director: "", coverUrl: "" };
    await inv("jav_meta_save", {
      meta: {
        ...empty,
        movieId: m.id,
        code,
        titleOrig: "ชื่อใหม่",
        actresses: [],
        tags: [],
        plot: "",
        runtime: "",
        rating: "",
        source: "manual",
        updatedAt: "",
        covers: [],
        asked: [],
      },
    });
  }
  await c.evaluate("location.reload()").catch(() => {});
  await sleep(2500);
  await until(() => c.evaluate("document.querySelectorAll('[data-navbar] button').length > 0"));
  await c.evaluate(
    `[...document.querySelectorAll("[data-navbar] button")].find((b) => b.querySelector(".navtxt")?.textContent.trim() === "คลังหนังผู้ใหญ่").click()`,
  );
  await until(() => search("ZZTS-91"));
  const shown = await until(() =>
    c.evaluate(
      `(() => { const all = [...document.querySelectorAll("[data-shelf] [data-mid]")].filter((x) => x.offsetParent); return all.length === 3 ? 3 : 0; })()`,
    ),
  );
  check("ค้นแล้วเหลือสามเรื่อง", shown === 3);
  if (shown !== 3) throw new Error("ชั้นไม่ได้เหลือแค่หนังทดสอบ ไม่เปิดหน้าต่างตั้งชื่อ");
  const rows = await open();
  check("หน้าต่างมีแค่หนังทดสอบ", only(rows), rows);
  if (!only(rows)) throw new Error("มีเรื่องอื่นปน ไม่กดยืนยัน");
  const wide = await c.evaluate(
    `(() => { const w = document.querySelector("[data-jav-rename-wrap]"); return w.scrollWidth - w.clientWidth; })()`,
  );
  check("ตารางไม่ล้นออกข้าง", wide <= 0, wide);
  if (shots) await c.shot(join(shots, "ตั้งชื่อทั้งชุด.png"), "[role=dialog]", 0);
  const plan = await ask("get_library", "() => 1").then(() =>
    inv("jav_rename_preview", {
      items: found.map((m) => ({ movieId: m.id, moviePath: m.path })),
      pattern: "{code} {title}",
      nameMode: "romaji",
    }),
  );
  check("ชื่อใหม่ที่คิดให้ครบสามเรื่อง", plan.length === 3 && plan.every((r) => r.newStem && !r.conflict), plan);
  // ไฟล์ชื่อใหม่ของเรื่องกลางโผล่มาหลังเปิดหน้าต่าง เรื่องนั้นต้องไม่ถูกทับ เรื่องอื่นไปต่อ
  await c.evaluate(
    `[...document.querySelectorAll("[role=dialog] button")].find((b) => b.textContent.trim() === "{code} {title}").click()`,
  );
  await sleep(700);
  const taken = join(DIR, `${plan.find((r) => r.moviePath.includes(CODES[1])).newStem}.mkv`);
  writeFileSync(taken, "ของเดิม");
  await c.click("[data-jav-rename-confirm]");
  const done = await until(async () => {
    const text = await said();
    return /เปลี่ยนชื่อ/.test(text) ? text : null;
  });
  check("จอบอกว่าได้สองเรื่อง และเรื่องไหนไม่ได้", /2 เรื่อง/.test(done ?? "") && (done ?? "").includes(CODES[1]), done);
  // ผลสำเร็จปิดหน้าต่างเองใน 1.5 วินาที ผลที่ไม่ครบต้องอยู่ให้อ่าน
  await sleep(3000);
  const still = await c.evaluate(
    `({ said: document.querySelector("[role=dialog] [data-say]")?.innerText ?? "", rows: [...document.querySelectorAll("[data-jav-rename-wrap] tbody tr")].map((r) => r.innerText), undo: document.querySelector("[data-jav-rename-undo]")?.getAttribute("aria-disabled") ?? "" })`,
  );
  if (shots) await c.shot(join(shots, "ผลตั้งชื่อ.png"), "[role=dialog]", 0);
  check("ได้ไม่ครบ หน้าต่างกับเหตุยังอยู่", still.said.includes(CODES[1]), still);
  check("ในตารางเหลือเฉพาะเรื่องที่ยังไม่ได้", still.rows.length === 1 && still.rows[0].includes(CODES[1]), still.rows);
  check("ปุ่มย้อนกลับกดได้แล้ว", still.undo !== "true", still.undo);
  const stem = (code) => plan.find((r) => r.moviePath.includes(code)).newStem;
  const moved = [CODES[0], CODES[2]].every(
    (code) => existsSync(join(DIR, `${stem(code)}.mkv`)) && existsSync(join(DIR, `${stem(code)}.th.srt`)),
  );
  check("สองเรื่องที่เหลือเปลี่ยนชื่อพร้อมซับ", moved);
  check("เรื่องที่ชื่อชนอยู่ที่เดิม", existsSync(film(CODES[1])));
  await scan();
  const history = await inv("jav_rename_history");
  check("ประวัติจดเฉพาะที่เปลี่ยนจริง", history[0]?.files === 4, history[0]);
  const back = await inv("jav_rename_undo", { id: history[0].id });
  check("ย้อนกลับได้ทั้งหนังและซับ", back === 4 && CODES.every((code) => existsSync(film(code))), back);
} catch (e) {
  check("ไปจนจบ", false, String(e));
} finally {
  await c.key?.("Escape").catch(() => {});
  await search("").catch(() => {});
  await inv("set_settings", { patch: { adultFolders: before.adultFolders ?? [] } });
  await scan();
  for (const id of ids) await inv("jav_meta_remove", { movieId: id });
  await inv("dev_forget_parked", { under: DIR });
  check("จบแล้วคลังจริงเท่าเดิม", (await count()) === real, [real, await count()]);
  rmSync(DIR, { recursive: true, force: true });
  c.close?.();
}
console.log(`\nผ่าน ${pass} จาก ${pass + fail} ข้อ`);
process.exit(fail ? 1 : 0);
