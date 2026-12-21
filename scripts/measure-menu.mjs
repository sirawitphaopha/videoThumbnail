// จับเวลากดเปลี่ยนเมนูในโปรแกรมจริง ทุกคู่จากปุ่มไหนไปปุ่มไหน (BUGS ข้อ 693.1) · 🔴 ห้ามลบ ใช้วัดซ้ำหลังแก้ว่าเร็วขึ้นจริงไหม
// เตรียม  สร้างตัวจริง  node scripts/heavy-guard.mjs --full -- npm run tauri build -- --no-bundle
//         เปิดจากแผงเทอร์มินัล  powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/measure-app.ps1
// วัด     node scripts/measure-menu.mjs --label ก่อนแก้                 ครบทุกชุด 3 รอบ เก็บที่ docs/measure/menu-<ป้าย>.json
//         node scripts/measure-menu.mjs --label ลอง --only pages --rounds 1
//         node scripts/measure-menu.mjs --list                          ดูเมนูย่อยที่เจอในแต่ละหน้า ไม่จับเวลา
//         node scripts/measure-menu.mjs --label เปิดไฟล์ค้าง --only pages --open    เปิดหนังเรื่องแรกในคลังค้างไว้ห้าหน้าก่อนวัด (BUGS ข้อ 715.4)
// เทียบ   node scripts/measure-menu.mjs --compare ก่อนแก้ หลังแก้
// ตัวเลขสามตัวต่อการกดหนึ่งครั้ง หน่วยมิลลิวินาที นับจากจังหวะกด
//   sync   โค้ดทำงานจนจบ จอค้างอยู่ช่วงนี้
//   show   หน้าใหม่ขึ้นจอครั้งแรก คือที่ตาเห็นว่าเปลี่ยนแล้ว
//   done   ของในหน้านิ่ง รูปมาครบ โครงจางหายหมด (รอไม่เกิน CAP)
// แบ่งเป็นส่วนในโฟลเดอร์ measure-menu/ (BUGS ข้อ 936) part-1
import {
  DIR,
  SKIP,
  avg,
  circuit,
  dev,
  existsSync,
  fileOf,
  h,
  has,
  hit,
  inject,
  js,
  keep,
  label,
  mkdirSync,
  names,
  navBtn,
  only,
  openFiles,
  push,
  rounds,
  rows,
  sleep,
  summarize,
  w,
  writeFileSync,
} from "./measure-menu/part-1.mjs";
export { summarize } from "./measure-menu/part-1.mjs";

const reload = async () => {
  await js("location.reload()").catch(() => {});
  for (let i = 0; i < 60; i++) {
    await sleep(500);
    try {
      if (
        await js(
          "document.querySelectorAll('[data-navlist] button.nav').length > 5 && !document.querySelector('[class*=skel]')",
        )
      )
        break;
    } catch {
      /* กำลังโหลด */
    }
  }
  await sleep(2500);
  await inject();
};

try {
  for (let round = 1; round <= rounds; round++) {
    const t = Date.now();
    // ① เปิดหน้าครั้งแรกหลังเปิดโปรแกรม
    if (only.includes("first")) {
      await reload();
      let at = names[0];
      for (const n of names.slice(1)) {
        push("เปิดครั้งแรก", "เมนูซ้าย", at, n, round, await hit(navBtn(n)));
        at = n;
      }
    } else {
      for (const n of names) await hit(navBtn(n));
    }
    if (has("open") && (round === 1 || only.includes("first"))) await openFiles();
    // ② ทุกคู่ของเมนูซ้าย หน้าที่เคยเปิดแล้ว
    if (only.includes("pages")) {
      const path = circuit(names, round);
      await hit(navBtn(path[0]));
      for (let i = 1; i < path.length; i++)
        push("เมนูซ้าย", "เมนูซ้าย", path[i - 1], path[i], round, await hit(navBtn(path[i])));
    }
    // ③ ทุกคู่ของหัวข้อในหน้าตั้งค่า
    if (only.includes("settings")) {
      await hit(navBtn("ตั้งค่า"));
      const secs = await js(
          "[...document.querySelectorAll('[data-setnav]')].map((b) => [b.dataset.setnav, b.textContent.trim()])",
        ),
        nm = new Map(secs),
        b = (id) => `document.querySelector('[data-setnav="${id}"]')`;
      const path = circuit(
        secs.map((s) => s[0]),
        round,
      );
      await hit(b(path[0]));
      for (let i = 1; i < path.length; i++)
        push("หัวข้อตั้งค่า", "ตั้งค่า", nm.get(path[i - 1]), nm.get(path[i]), round, await hit(b(path[i])));
    }
    // ④ แถบเมนูย่อยในแต่ละหน้า ทุกคู่
    if (only.includes("sub"))
      for (const n of names.filter((x) => x !== "ตั้งค่า")) {
        await hit(navBtn(n));
        await sleep(300);
        for (const g of await js(
          "__groups().map((g) => ({ n: g.name, b: g.bs.map((b) => b.textContent.trim()), on: g.bs.findIndex((b) => b.classList.contains('on')) }))",
        )) {
          if (SKIP.test(g.n)) continue;
          const at = (t) =>
              `__groups().find((g) => g.name === ${JSON.stringify(g.n)})?.bs.find((b) => b.textContent.trim() === ${JSON.stringify(t)})`,
            path = circuit(g.b, round);
          try {
            await hit(at(path[0]));
            for (let i = 1; i < path.length; i++)
              push("เมนูย่อย", `${n} · ${g.n}`, path[i - 1], path[i], round, await hit(at(path[i])));
            if (g.on >= 0) await hit(at(g.b[g.on]));
          } catch (e) {
            console.log(`   ข้าม ${n} · ${g.n}  ${e.message.slice(0, 80)}`);
          }
        }
      }
    // ⑤ กดเลือกหนังบนชั้น แผงรายละเอียดขึ้น
    if (only.includes("detail"))
      for (const n of names.slice(0, 2)) {
        await hit(navBtn(n));
        await sleep(300);
        const k = Math.min(8, await js("__slot().querySelectorAll('.book[data-movie]').length"));
        for (let i = 0; i < k; i++)
          push(
            "เลือกหนัง",
            n,
            i ? `เล่มที่ ${i}` : "เริ่ม",
            `เล่มที่ ${i + 1}`,
            round,
            await hit(`__slot().querySelectorAll('.book[data-movie]')[${i}]`),
          );
      }
    // ⑥ ย่อกับขยายเมนูซ้าย
    if (only.includes("side"))
      for (const n of names) {
        await hit(navBtn(n));
        for (const t of ["ย่อหรือขยาย", "กลับ"])
          push("ย่อเมนูซ้าย", n, "เมนูซ้าย", t, round, await hit("document.querySelector('.navtoggle')"));
      }
    console.log(`รอบ ${round} เสร็จใน ${Math.round((Date.now() - t) / 1000)} วินาที รวม ${rows.length} การกด`);
    mkdirSync(DIR, { recursive: true });
    writeFileSync(
      fileOf(label),
      JSON.stringify({
        at: new Date().toISOString(),
        label,
        rounds: round,
        window: [w, h],
        build: dev ? "โหมดพัฒนา" : "ตัวจริง",
        movies: await js("window.__TAURI_INTERNALS__.invoke('get_library').then((r) => r.movies.length)"),
        rows,
      }).replaceAll('{"set"', '\n{"set"'),
    );
  }
} finally {
  await js(`window.__TAURI_INTERNALS__.invoke('set_settings', { patch: ${JSON.stringify(keep)} })`).catch(() => {});
  await js(navBtn(names[0]) + ".click()").catch(() => {});
}

const S = summarize(rows);
for (const set of [...new Set(S.map((r) => r.set))]) {
  const g = S.filter((r) => r.set === set);
  console.log(
    `\n${set}  ${g.length} การกด · ขึ้นจอเฉลี่ย ${avg(g.map((r) => r.show)).toFixed(0)} ms · นิ่งเฉลี่ย ${avg(g.map((r) => r.done)).toFixed(0)} ms`,
  );
  for (const r of g.sort((a, b) => b.show - a.show).slice(0, 6))
    console.log(
      `   ${r.where}  ${r.from} → ${r.to}  ขึ้นจอ ${r.show.toFixed(0)}  นิ่ง ${r.done.toFixed(0)} ms${r.capped ? "  (ไม่นิ่งใน 6 วินาที)" : ""}`,
    );
}
console.log("\nเก็บที่ " + (existsSync(fileOf(label)) ? fileOf(label) : "ไม่ได้เก็บ"));
process.exit(0);
