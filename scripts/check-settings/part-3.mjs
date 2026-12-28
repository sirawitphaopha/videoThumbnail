// part-3 · ส่วนหนึ่งของ check-settings.mjs เนื้อในบล็อก try บรรทัด 420 ถึง 681 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี BUGS 236.2 กับ 236.4 ปุ่มหมายเหตุสัญญา ปุ่มเปิดไฟล์สัญญา · BUGS 241.1 242.2 หัวข้อซับไตเติล ย้ายไป check-subprefs.mjs ให้รันเฉพาะส่วนนั้นได้ (BUGS ข้อ 244.3)
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { INSPIRED_CRATES, c, check, q, sleep, waitFor } from "./head.mjs";

// ---------- BUGS 236.2 กับ 236.4 ปุ่มหมายเหตุสัญญา ปุ่มเปิดไฟล์สัญญา ----------
{
  for (let i = 0; i < 3 && (await q("return !!document.querySelector('.dlg, .infotip');")); i++) {
    await c.key("Escape");
    await sleep(250);
  } // หน้าต่างที่ค้างจากข้อก่อนบังปุ่ม
  await q("document.querySelector('[data-license-note]').scrollIntoView({ block: 'center' });");
  await sleep(200);
  await c.click("[data-license-note] button");
  await sleep(300);
  const tip = await q(
    "const b = document.querySelector('.infotip'); if (!b) return null; const r = b.getBoundingClientRect(); return { title: b.innerText.split('\\n')[0].trim(), names: [...b.querySelectorAll('b')].map((x) => x.innerText.trim()), top: r.top, bottom: r.bottom, right: r.right, w: innerWidth, h: innerHeight };",
  );
  const NEED = [
    "MIT",
    "Apache-2.0",
    "BSD, BSD-2, BSD-3",
    "ISC",
    "MPL-2.0",
    "LGPL, LGPLv2.1, LGPLv3",
    "GPLv2, GPLv3",
    "GPLv2 ขึ้นไป, LGPLv2.1 ขึ้นไป",
    "OFL",
    "Public Domain, CC0",
    "Unlicense",
    "ข้อตกลง MS",
    "ฟรีใช้ส่วนตัว",
    "ตามแต่ละชุด, ตามแต่ละรูป",
    "Anthropic",
    "ไอเดีย",
    "AGPL-3.0",
    "ข้อมูล",
    "แหล่งข้อมูล",
    "MIT หรือ Apache-2.0",
    "CC BY-SA 4.0",
    "CC BY-NC 4.0",
    "Unicode-3.0",
    "ชุดสี",
    "ใช้ร่วม",
    "ใช้ทดสอบ",
    "ใน ffmpeg",
  ]; // สองป้ายหลังมากับการ์ดคลังหนังผู้ใหญ่ (เทสเต็มเครื่องบ้าน BUGS ข้อ 500)
  check(
    "ปุ่มหมายเหตุกางกล่องสัญญาอนุญาตแต่ละแบบ ครบ 27 ชื่อ อยู่ในจอ กว้างถึงขอบขวาโปรแกรม (BUGS 236.4 กับ 236.4.1)",
    tip &&
      tip.title === "สัญญาอนุญาตแต่ละแบบ" &&
      NEED.every((n) => tip.names.includes(n)) &&
      tip.top >= 0 &&
      tip.bottom <= tip.h &&
      Math.abs(tip.right - (tip.w - 8)) <= 1,
    JSON.stringify(tip),
  );
  // ทุกป้ายบนการ์ดต้องมีคำอธิบายในกล่อง (ป้ายใหม่ที่ไม่มีคำอธิบาย ข้อนี้แดง)
  const tags = await q(
    "return [...new Set([...document.querySelectorAll('[data-thanks-tag]')].flatMap((t) => t.innerText.replace(/\\s+/g, ' ').split(', ').map((x) => x.trim())))];",
  );
  const covered = (t) =>
    (tip?.names ?? []).some((n) => n.split(", ").includes(t)) || t.startsWith("ALAC") || t === "BSD-2" || t === "BSD-3";
  check(
    "ทุกชื่อสัญญาบนป้ายการ์ดมีคำอธิบายในกล่องหมายเหตุ",
    tags.length > 10 && tags.every(covered),
    JSON.stringify(tags.filter((t) => !covered(t))),
  );
  await c.key("Escape");
  await sleep(200);
  const files = await q(
    "return [...document.querySelectorAll('[data-license-open]')].map((b) => ({ f: b.getAttribute('data-license-open'), g: b.closest('[data-thanks-group]').querySelector('h4').innerText.trim(), h: Math.round(b.getBoundingClientRect().height) }));",
  );
  check(
    "ปุ่มเปิดโฟลเดอร์ licenses อยู่ทั้งสองกลุ่ม ปุ่มไฟล์รวมสัญญาสองไฟล์อยู่กลุ่มใช้สร้างโปรแกรม สูง 32 จุด (BUGS 236.2 กับ 236.2.1)",
    JSON.stringify(files.map((x) => [x.f, x.g])) ===
      JSON.stringify([
        ["", "เครื่องมือที่แนบมาทำงานจริง"],
        ["", "ใช้สร้างโปรแกรม"],
        ["THIRD-PARTY-Rust.txt", "ใช้สร้างโปรแกรม"],
        ["THIRD-PARTY-npm.txt", "ใช้สร้างโปรแกรม"],
      ]) && files.every((x) => x.h === 32),
    JSON.stringify(files),
  );
  // BUGS 236.2.1 กดไฟล์ txt แล้วเปิดอ่านในหน้าต่างของโปรแกรม ไม่เปิด Notepad
  await c.click('[data-license-open="THIRD-PARTY-Rust.txt"]');
  await waitFor("return !!document.querySelector('[data-lic-text]');", 8000);
  const lic = await q(
    "const d = document.querySelector('.dlg'); const t = document.querySelector('[data-lic-text]'); if (!d || !t) return null; const r = d.getBoundingClientRect(); return { title: d.innerText.split('\\n')[0].trim(), len: t.innerText.length, serde: t.innerText.includes('serde'), over: d.scrollWidth - d.clientWidth, top: r.top, bottom: r.bottom, h: innerHeight, np: !!d.querySelector('[data-lic-notepad]') };",
  );
  check(
    "กด THIRD-PARTY-Rust.txt แล้วหน้าต่างในโปรแกรมแสดงข้อความสัญญาเต็มไฟล์ ไม่ล้นแนวนอน อยู่ในจอ มีปุ่มเปิดใน Notepad (BUGS 236.2.1)",
    lic &&
      lic.title === "THIRD-PARTY-Rust.txt" &&
      lic.len > 20000 &&
      lic.serde &&
      lic.over <= 0 &&
      lic.top >= 0 &&
      lic.bottom <= lic.h &&
      lic.np,
    JSON.stringify(lic),
  );
  // BUGS 236.6 236.8 236.9 รายชื่อเป็นบูลเล็ตมีดาวกับคำอธิบายครบทุกตัว · ข้อความสัญญาสองคอลัมน์ ทุกก้อนมีคำแปลตามชนิด
  const lv = await q(
    "const items = document.querySelectorAll('[data-lic-item]').length, notes = [...document.querySelectorAll('[data-lic-note]')].map((n) => n.querySelector('.licstars').innerText.trim()); document.querySelector('[data-lic-tab=text]').click(); await new Promise((r) => setTimeout(r, 400)); const blocks = [...document.querySelectorAll('[data-lic-block]')]; const pair = blocks.slice(0, 3).map((b) => { const l = b.querySelector('.lictext').getBoundingClientRect(), r = b.querySelector('.licth').getBoundingClientRect(); return r.left >= l.right - 1 && Math.abs(r.top - l.top) < 2; }); return { items, notes: notes.length, starsOk: notes.every((x) => /^[★☆]{5}$/.test(x)), five: notes.filter((x) => x === '★★★★★').length, blocks: blocks.length, unknown: blocks.filter((b) => !b.dataset.licBlock).length, unknownText: blocks.filter((b) => !b.dataset.licBlock).map((b) => b.innerText.slice(0, 120)), emptyTh: blocks.filter((b) => b.querySelector('.licthtext').innerText.trim().length < 40).length, pair: pair.every(Boolean) };",
  );
  check(
    "รายชื่อห้องสมุด Rust เป็นบูลเล็ต ทุกตัวมีบรรทัดดาวห้าดวงกับคำอธิบาย มีตัวห้าดาว (BUGS 236.6 กับ 236.8)",
    lv.items >= 250 && lv.notes === lv.items && lv.starsOk && lv.five >= 5,
    JSON.stringify(lv),
  );
  check(
    "ข้อความสัญญาทุกก้อนจับชนิดได้ มีคำแปลไทยฝั่งขวาเคียงต้นฉบับ (BUGS 236.9)",
    lv.blocks > 100 && lv.unknown === 0 && lv.emptyTh === 0 && lv.pair,
    JSON.stringify(lv),
  );
  const cols = await q(
    "const g = [...document.querySelectorAll('.licusedgrid')].find((x) => x.children.length >= 20); if (!g) return null; return { n: g.children.length, cols: new Set([...g.children].map((c) => Math.round(c.getBoundingClientRect().left))).size };",
  );
  check(
    "รายชื่อใช้กับของก้อนที่มีหลายชื่อเรียงเป็นคอลัมน์ อย่างน้อย 3 คอลัมน์ (BUGS 236.9.1)",
    cols && cols.cols >= 3,
    JSON.stringify(cols),
  );
  const crOk = await q(
    "return [...document.querySelectorAll('.liccr')].every((x) => x.innerText.split('\\n').every((l) => /^(copyright|\\(c\\)|©)/i.test(l) && /\\d{4}/.test(l)));",
  );
  check("บรรทัดลิขสิทธิ์บนหัวคำแปลมีเฉพาะบรรทัด Copyright ที่มีปี ไม่หยิบประโยคในเนื้อสัญญา", crOk, String(crOk));
  // BUGS 236.10 แถบแท็บตรึงบนสุดตอนเลื่อนหน้าต่างลงไป แท็บที่เลือกเปลี่ยนสี
  const sticky = await q(
    "const d = document.querySelector('.dlg'), t = document.querySelector('[data-lic-tabs]'); d.scrollTop = 3000; await new Promise((r) => setTimeout(r, 200)); const dt = d.getBoundingClientRect().top, tt = t.getBoundingClientRect().top; const on = document.querySelector('[data-lic-tab=text]'); return { scrolled: d.scrollTop, gap: Math.round(tt - dt), on: on.getAttribute('aria-selected'), bg: getComputedStyle(on).backgroundColor };",
  );
  check(
    "แถบแท็บ รายชื่อห้องสมุด กับ ข้อความสัญญา ตรึงบนสุดของหน้าต่างตอนเลื่อนลง แท็บที่เลือกเป็นสีหลัก (BUGS 236.10)",
    sticky.scrolled > 1000 && Math.abs(sticky.gap) <= 1 && sticky.on === "true" && sticky.bg !== "rgb(255, 255, 255)",
    JSON.stringify(sticky),
  );
  await c.click('[data-lic-tab="list"]');
  await sleep(300);
  // BUGS 236.16 วันที่เริ่มใช้ทุกห้องสมุด · BUGS 236.17 ลิงก์ตรงแนวเดียวกันทุกแถว
  const col = await q(
    "const urls = [...document.querySelectorAll('[data-lic-url]')].filter((u) => u.textContent); return { libs: document.querySelectorAll('[data-lic-lib]').length, since: document.querySelectorAll('[data-lic-since]').length, xs: new Set(urls.map((u) => Math.round(u.getBoundingClientRect().left))).size, urls: urls.length };",
  );
  check(
    "ห้องสมุดทุกตัวมีวันที่เริ่มใช้ (เว้นห้องสมุดแรงบันดาลใจที่ไม่ได้คอมไพล์รวม) และลิงก์เริ่มที่แนวเดียวกันทุกแถว (BUGS 236.16 กับ 236.17)",
    col.libs > 250 && col.since === col.libs - INSPIRED_CRATES.length && col.urls > 200 && col.xs === 1,
    JSON.stringify(col),
  );
  // BUGS 236.12 กรองดาวกับเรียงในแท็บรายชื่อห้องสมุด
  await c.click('[data-lic-filter] [aria-label="5 ดาว"]');
  await sleep(250);
  const f5 = await q(
    "return { n: document.querySelectorAll('[data-lic-lib]').length, all5: [...document.querySelectorAll('[data-lic-lib]')].every((x) => x.dataset.stars === '5'), label: document.querySelector('[data-lic-shown]').innerText.trim() };",
  );
  check(
    "กรอง 5 ดาวเหลือเฉพาะห้องสมุดห้าดาว ตัวนับบอกจำนวนที่แสดง (BUGS 236.12)",
    f5.n >= 5 && f5.n < 20 && f5.all5 && f5.label === `แสดง ${f5.n} จาก ${col.libs}`,
    JSON.stringify(f5),
  );
  await c.click("[data-lic-filter] .seg button");
  await sleep(150);
  await c.click("[data-lic-filter] .seg + .small + .seg button:nth-child(2)");
  await sleep(250);
  const hi = await q(
    "const s = [...document.querySelectorAll('[data-lic-lib]')].map((x) => Number(x.dataset.stars)); return { n: s.length, sorted: s.every((v, i) => i === 0 || s[i - 1] >= v), first: s[0], last: s[s.length - 1] };",
  );
  check(
    "เรียงดาวมากก่อน ห้องสมุดครบทุกตัว ดาวเรียงจากมากไปน้อย ห้องสมุดแรงบันดาลใจไม่มีดาวอยู่ท้าย (BUGS 236.12)",
    hi.n === col.libs && hi.sorted && hi.first === 5 && hi.last === (INSPIRED_CRATES.length ? 0 : 1),
    JSON.stringify(hi),
  );
  await c.click("[data-lic-filter] .seg + .small + .seg button:nth-child(1)");
  await sleep(200);
  // BUGS 236.2.2 ลิงก์ในไฟล์สัญญากดได้ · ไม่กดจริง เบราว์เซอร์จะเด้ง · ตรวจว่าลิงก์เป็นปุ่ม ไม่มีจุดหรือวงเล็บติดท้าย และคำสั่งไม่ยอมเปิดลิงก์นอกไฟล์
  const links = await q(
    "const l = [...document.querySelectorAll('[data-lic-link]')]; return { n: l.length, bad: l.map((b) => b.getAttribute('data-lic-link')).filter((u) => !/^https:\\/\\/\\S+[^.,;:)\\]}>]$/.test(u)).slice(0, 5), serde: l.some((b) => b.getAttribute('data-lic-link') === 'https://github.com/serde-rs/serde') };",
  );
  check(
    "ลิงก์ในไฟล์รวมสัญญา Rust เป็นปุ่มกดได้ เกิน 200 ลิงก์ ไม่มีเครื่องหมายติดท้าย (BUGS 236.2.2)",
    links.n > 200 && links.bad.length === 0 && links.serde,
    JSON.stringify(links),
  );
  const denyLink = await q(
    "try { await window.__TAURI_INTERNALS__.invoke('licenses_link', { url: 'https://evil.example.com' }); return 'เปิดได้'; } catch (e) { return String(e); }",
  );
  check("คำสั่ง licenses_link ไม่ยอมเปิดลิงก์ที่ไม่อยู่ในไฟล์สัญญา", denyLink.includes("ไม่ได้อยู่ในไฟล์สัญญา"), denyLink);
  await c.key("Escape");
  await sleep(250);
  // BUGS 236.8 ลิขสิทธิ์ฟอนต์ Sarabun ทีละไฟล์เป็นบูลเล็ต ไม่ติดกันเป็นก้อน
  await c.click('[data-license-open="THIRD-PARTY-npm.txt"]');
  await waitFor("return !!document.querySelector('[data-lic-tabs]');", 8000);
  await c.click('[data-lic-tab="text"]');
  await sleep(300);
  const sar = await q(
    "const b = [...document.querySelectorAll('[data-lic-block]')].find((x) => x.querySelector('.licused').innerText.includes('sarabun')); if (!b) return null; const lines = b.querySelector('.lictext').innerText.split('\\n'); return { bullets: lines.filter((l) => /^• Sarabun-.+\\.ttf: Copyright/.test(l)).length, kind: b.dataset.licBlock };",
  );
  check(
    "ไฟล์รวมสัญญา npm ลิขสิทธิ์ฟอนต์ Sarabun แยกบูลเล็ตบรรทัดละไฟล์ และจับเป็นสัญญา OFL (BUGS 236.8)",
    sar && sar.bullets >= 15 && sar.kind === "OFL",
    JSON.stringify(sar),
  );
  await c.key("Escape");
  await sleep(250);
  // BUGS 236.3.1 ปุ่มชุดเทคโนโลยีเปิดหน้าต่าง แถวละไอคอนกับคำอธิบาย
  await c.click("[data-tech-open]");
  await sleep(350);
  const tech = await q(
    "const rows = [...document.querySelectorAll('[data-tech-row]')]; return rows.map((r) => ({ k: r.querySelector('.techtext b').innerText.trim(), img: [...r.querySelectorAll('.techicons img')].map((i) => i.naturalWidth) }));",
  );
  check(
    "หน้าต่างชุดเทคโนโลยีมี 11 แถว ทุกแถวมีไอคอน รูปโหลดขึ้นครบ (BUGS 236.3.1)",
    tech.length === 11 &&
      tech[0].k === "โครงโปรแกรม" &&
      tech[10].k === "ตัวช่วยเขียนโปรแกรม" &&
      tech
        .filter((t) => !["ฟอนต์", "แดชบอร์ดนักแสดง"].includes(t.k))
        .every((t) => t.img.length > 0 && t.img.every((w) => w > 0)),
    JSON.stringify(tech),
  );
  await c.key("Escape");
  await sleep(250);
  // BUGS 236.13 236.13.1 การ์ดห้องสมุด Rust อื่น ๆ มีปุ่มดูรายชื่อ เปิดหน้าต่างไฟล์รวมสัญญา · ป้ายสัญญาทุกใบไม่เกินสองบรรทัด
  const tagLines = await q(
    "return [...document.querySelectorAll('[data-thanks-tag]')].map((t) => Math.round(t.getBoundingClientRect().height / parseFloat(getComputedStyle(t).lineHeight))).filter((n) => n > 2).length;",
  );
  check("ป้ายสัญญาบนการ์ดทุกใบไม่เกินสองบรรทัด (BUGS 236.13.1)", tagLines === 0, String(tagLines));
  await q("document.querySelector('[data-thanks-file]').scrollIntoView({ block: 'center' });");
  await sleep(200);
  await c.click("[data-thanks-file]");
  await waitFor("return !!document.querySelector('[data-lic-tabs]');", 8000);
  // BUGS 236.10.1 ปุ่มขึ้นลง บนสุดมีแต่ปุ่มลง ล่างสุดมีแต่ปุ่มขึ้น กดลงแล้วไปถึงล่างสุด · BUGS 236.10.2 ปุ่มปิดมีไอคอน
  const j0 = await q(
    "const d = document.querySelector('.dlg'); return { title: d.querySelector('h4').innerText.trim(), up: d.querySelector('[data-jump-up]').dataset.show, down: d.querySelector('[data-jump-down]').dataset.show, closeIcon: [...d.querySelectorAll('.acts button')].some((b) => b.innerText.trim() === 'ปิด' && b.querySelector('svg')) };",
  );
  const tabLbl = await q(
    "return document.querySelector('[data-lic-tab=list]')?.innerText.replace(/\\s+/g, ' ').trim() ?? '';",
  );
  check(
    "แท็บรายชื่อของไฟล์ Rust เขียน รายชื่อ crate (ห้องสมุด Rust) (BUGS 311.1)",
    /^รายชื่อ crate \(ห้องสมุด Rust\) \d+$/.test(tabLbl),
    tabLbl,
  );
  await c.click(".dlg [data-jump-down]");
  await sleep(900);
  const j1 = await q(
    "const d = document.querySelector('.dlg'); return { atEnd: d.scrollTop >= d.scrollHeight - d.clientHeight - 4, up: d.querySelector('[data-jump-up]').dataset.show, down: d.querySelector('[data-jump-down]').dataset.show, upClick: getComputedStyle(d.querySelector('[data-jump-up]')).pointerEvents, downClick: getComputedStyle(d.querySelector('[data-jump-down]')).pointerEvents };",
  );
  check(
    "ปุ่มดูรายชื่อบนการ์ดเปิดหน้าต่าง THIRD-PARTY-Rust.txt ปุ่มปิดมีไอคอน (BUGS 236.13 กับ 236.10.2)",
    j0.title === "THIRD-PARTY-Rust.txt" && j0.closeIcon,
    JSON.stringify(j0),
  );
  check(
    "ปุ่มขึ้นลง บนสุดซ่อนปุ่มขึ้น กดลงแล้วค่อย ๆ เลื่อนถึงล่างสุด ปุ่มลงซ่อนและกดไม่ได้ (BUGS 236.10.1)",
    j0.up === "false" &&
      j0.down === "true" &&
      j1.atEnd &&
      j1.up === "true" &&
      j1.down === "false" &&
      j1.upClick === "auto" &&
      j1.downClick === "none",
    JSON.stringify({ j0, j1 }),
  );
  await c.key("Escape");
  await sleep(250);
  // ไม่กดปุ่มจริง Notepad จะเด้งขึ้นจอ · ตรวจว่าคำสั่งไม่ยอมเปิดชื่อไฟล์อื่น
  const deny = await q(
    "try { await window.__TAURI_INTERNALS__.invoke('licenses_open', { name: '..\\..\\Windows\\win.ini' }); return 'เปิดได้'; } catch (e) { return String(e); }",
  );
  check("คำสั่ง licenses_open ไม่ยอมเปิดไฟล์ที่ไม่อยู่ในรายการ", deny.includes("ไม่รู้จักไฟล์นี้"), deny);
}

// ---------- BUGS 241.1 242.2 หัวข้อซับไตเติล ย้ายไป check-subprefs.mjs ให้รันเฉพาะส่วนนั้นได้ (BUGS ข้อ 244.3) ----------
