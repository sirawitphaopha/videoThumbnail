// ข้อตรวจหน้าจอของหัวข้อบรรทัดโค้ดในหน้าตั้งค่า (BUGS ข้อ 160) เรียกจาก node scripts/check-line-stats.mjs --ui
// เปิดหน้าจอจริงในระบบจำลองหน้าโปรแกรมบนเว็บ (docs/mockups/theme-live-app.html) ด้วย Playwright ไม่ต้องเปิดโปรแกรม ไม่ขึ้นจอ
// ใช้เซิร์ฟเวอร์ 1420 ที่เปิดอยู่ ไม่มีก็เปิด vite เองแล้วปิดตอนจบ · คืนตัวกรองที่จำในเครื่องเป็นค่าตั้งต้นตอนจบ
import { spawn } from "child_process";
import { createRequire } from "module";
import { readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const BASE = "http://127.0.0.1:1420", URL = `${BASE}/docs/mockups/theme-live-app.html`;
const up = async () => { try { return (await fetch(URL)).ok; } catch { return false; } };
const n = (s) => Number(String(s).replace(/[^\d−-]/g, "").replace("−", "-"));
const DARK = ["#338ced", "#e76624", "#00a888", "#8c8c8c", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"];

export async function uiChecks(check) {
  let vite = null;
  if (!(await up())) {
    vite = spawn(process.platform === "win32" ? "npx.cmd" : "npx", ["vite", "--port", "1420", "--strictPort"], { stdio: "ignore", shell: process.platform === "win32" });
    for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
  }
  const { chromium } = createRequire(import.meta.url)("playwright");
  const b = await chromium.launch();
  try {
    for (const [W, H] of [[1280, 800], [1920, 1032]]) {
      const p = await b.newPage({ viewport: { width: W, height: H } });
      const errs = []; p.on("pageerror", (e) => errs.push(e.message));
      const open = async (tone) => {
        await p.goto(URL); await p.waitForTimeout(2200);
        await p.evaluate(() => { try { localStorage.removeItem("lines-filter"); } catch { /* */ } });
        if (tone) await p.evaluate((t) => window.__applyTone(t), tone);
        await p.evaluate(() => [...document.querySelectorAll("[data-navbar] button")].find((x) => x.querySelector(".navtxt")?.textContent.trim() === "ตั้งค่า").click());
        await p.waitForSelector("[data-setnav=lines]"); await p.click("[data-setnav=lines]"); await p.waitForSelector("[data-lines-chart] > svg");
        await p.waitForTimeout(300);
      };
      await open();
      const tag = `${W}×${H}`;
      const st = await p.evaluate(() => {
        const card = document.querySelector("[data-setcard=lines]");
        const now = document.querySelector("[data-lines-row=now]"), cells = now ? [...now.cells].map((c) => c.innerText) : [];
        return {
          inAbout: [...document.querySelectorAll(".setnav-g")].find((g) => g.querySelector("[data-setnav=lines]"))?.querySelector(".setnav-t")?.textContent,
          visible: card && !card.hidden, total: document.querySelector("[data-lines-total] .lst-count")?.dataset.v, since: document.querySelector("[data-lines-since] .lst-count")?.dataset.v,
          rowTotal: cells[2], rowDelta: cells[3], rows: document.querySelectorAll("[data-lines-table] tbody tr").length, marks: document.querySelectorAll("[data-lines-mark]").length,
          areas: document.querySelectorAll("[data-lines-area]").length, overflow: card.scrollWidth - card.clientWidth,
          descLines: Math.round(card.querySelector("[data-lines-desc]").getBoundingClientRect().height / parseFloat(getComputedStyle(card.querySelector("[data-lines-desc]")).lineHeight)),
          tiles: [...document.querySelectorAll(".lst-tile")].map((t) => Math.round(t.getBoundingClientRect().height)),
          dots: (card.innerText.match(/·/g) ?? []).length,
          chips: [...document.querySelectorAll(".lst-chip")].map((c) => { const r = c.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }),
          labels: [...document.querySelectorAll(".lst-mlab")].map((t) => { const r = t.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }),
        };
      });
      const hit = (a, c) => a[0] < c[2] - 0.5 && c[0] < a[2] - 0.5 && a[1] < c[3] - 0.5 && c[1] < a[3] - 0.5;
      const pairs = (L) => L.some((a, i) => L.slice(i + 1).some((c) => hit(a, c)));
      check(`${tag} หัวข้อบรรทัดโค้ดอยู่กลุ่มเกี่ยวกับ เปิดแล้วเห็นการ์ด กราฟ ไม่มีข้อผิดพลาดในหน้า`, st.inAbout === "เกี่ยวกับ" && st.visible && st.areas === 9 && !errs.length, errs.join(" | "));
      check(`${tag} ตัวเลขสรุปตรงกับแถว ตอนนี้ ในตาราง`, n(st.total) === n(st.rowTotal) && n(st.since) === n(st.rowDelta) && n(st.total) > 50000, `${st.total} ${st.rowTotal} ${st.since} ${st.rowDelta}`);
      check(`${tag} ตารางมีแถวตอนนี้ ทุกรุ่น และ commit แรก หมุดรุ่นครบในกราฟ`, st.rows >= 15 && st.marks >= 13, `${st.rows} แถว ${st.marks} หมุด`);
      check(`${tag} ไม่ล้นแนวนอน ปุ่มกรองไม่ซ้อนกัน ป้ายรุ่นไม่ซ้อนกัน ตัวเลขสามช่องสูงเท่ากัน`, st.overflow <= 0 && !pairs(st.chips) && !pairs(st.labels) && new Set(st.tiles).size === 1, JSON.stringify({ o: st.overflow, t: st.tiles }));
      // 481 รุ่นเด่น 0.13.10 กับหลักไมล์ตัวโปรแกรมครบแสนบรรทัด (นับกลุ่ม live ทุกชนิดบรรทัด commit แรกที่ถึง)
      const js481 = JSON.parse(readFileSync(join(ROOT, "src/generated/lineStats.json"), "utf8").replace(/\r\n/g, "\n"));
      const live481 = js481.groups.filter((g) => g.live).map((g) => g.id);
      const exp481 = js481.points.findIndex((q) => live481.reduce((a, g) => a + (q.n[g] ? q.n[g][0] + q.n[g][1] + q.n[g][2] : 0), 0) >= 100000);
      const hot = await p.evaluate(() => {
        const ln = document.querySelector("[data-lines-mark='0.13.10']"), lb = document.querySelector(".lst-mlab.hot"), cs = ln && getComputedStyle(ln);
        const other = document.querySelector(".lst-mark:not(.hot)"), oc = other && getComputedStyle(other);
        const ms = document.querySelector("[data-lines-milestone='100000']"), mt = ms?.querySelector("text"), md = ms?.querySelector("circle");
        const svg = document.querySelector("[data-lines-chart] > svg").getBoundingClientRect(), r = mt?.getBoundingClientRect();
        const box = (e) => { const q = e.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom]; };
        return {
          hotN: document.querySelectorAll("[data-lines-hot]").length, isHot: !!ln?.classList.contains("hot"), dash: cs?.strokeDasharray, sw: parseFloat(cs?.strokeWidth ?? "0"), op: cs?.opacity,
          stroke: cs?.stroke, otherStroke: oc?.stroke, otherSw: parseFloat(oc?.strokeWidth ?? "0"), lab: lb?.textContent, labW: lb && getComputedStyle(lb).fontWeight,
          ms: !!ms, msI: Number(ms?.dataset.linesMilestoneI ?? -1), msText: mt?.textContent ?? "", dot: !!md,
          inSvg: !!r && r.left >= svg.left && r.right <= svg.right && r.top >= svg.top && r.bottom <= svg.bottom,
          mbox: mt ? box(mt) : null, labs: [...document.querySelectorAll(".lst-mlab")].map(box),
        };
      });
      check(`${tag} 481 รุ่น 0.13.10 เส้นทึบหนา 2 สีต่างจากเส้นรุ่นอื่น เลขรุ่นตัวหนาขึ้นแถวบน มีรุ่นเด่นรุ่นเดียว`, hot.hotN === 1 && hot.isHot && (hot.dash === "none" || !hot.dash) && hot.sw === 2 && hot.op === "1" && hot.stroke !== hot.otherStroke && hot.otherSw === 1 && hot.lab === "0.13.10" && Number(hot.labW) >= 800, JSON.stringify(hot));
      check(`${tag} 481 ป้ายตัวโปรแกรมครบแสนบรรทัดอยู่ commit แรกที่กลุ่มตัวโปรแกรมถึงแสน (${js481.points[exp481]?.h}) มีจุดทอง อยู่ในกรอบกราฟ ไม่ทับเลขรุ่น`, exp481 > 0 && hot.ms && hot.msI === exp481 && hot.msText === "★ ตัวโปรแกรมครบแสนบรรทัด" && hot.dot && hot.inSvg && !hot.labs.some((l) => hit(l, hot.mbox)), JSON.stringify({ exp481, ...hot, labs: hot.labs.length }));
      check(`${tag} คำอธิบายใต้หัวข้ออยู่บรรทัดเดียว และไม่มีจุดกลางในข้อความ`, st.descLines === 1 && st.dots === 0, `${st.descLines} บรรทัด จุดกลาง ${st.dots}`);

      // BUGS ข้อ 204 ถึง 204.3 การ์ดไม่ยืด ปุ่มเดียวกางแผงชิป สามคอลัมน์ ชิปไม่มีพื้นสี หัวข้อสูงเท่าแท็บแรก เลขรวมสีหลักของโทน
      const openPop = async () => { if (!(await p.$("[data-lines-filterpanel]"))) await p.click("[data-lines-filterbtn]"); await p.waitForTimeout(150); };
      const fb = await p.evaluate(() => { const b = document.querySelector("[data-lines-filterbtn]"); return { t: b.textContent.trim(), partial: b.classList.contains("partial"), ic: !!b.querySelector("svg") }; });
      check(`${tag} 204.1 205.4.1 205.4.2 208 ปิดแผงอยู่ไม่เห็นชิป ปุ่มเดียวชื่อ ส่วนที่นับ มีไอคอน นับครบไม่มีจุดสี`, st.chips.length === 0 && fb.t === "ส่วนที่นับ" && !fb.partial && fb.ic, JSON.stringify({ chips: st.chips.length, ...fb }));
      await openPop();
      const pop = await p.evaluate(() => {
        const pn = document.querySelector("[data-lines-filterpanel]"), r = pn.getBoundingClientRect();
        const gl = [...pn.querySelectorAll("[data-lines-group]")].map((c) => Math.round(c.getBoundingClientRect().left));
        const kl = [...pn.querySelectorAll("[data-lines-kind]")].map((c) => Math.round(c.getBoundingClientRect().left));
        const on = getComputedStyle(pn.querySelector(".lst-chip.on")); const vars = getComputedStyle(document.documentElement);
       
        const chips = [...pn.querySelectorAll(".lst-chip")].map((c) => { const q = c.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom]; });
        return { inView: r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, cols: [...new Set(gl)].length, kcols: [...new Set(kl)].length, sameCols: kl.every((x) => gl.includes(x)), bg: on.backgroundColor, bd: on.borderTopColor, win2: vars.getPropertyValue("--win2").trim(), soft: vars.getPropertyValue("--accent-soft").trim(), heads: [...pn.querySelectorAll(".lst-fhead")].map((h) => h.firstChild.textContent.trim()), chips, segW: Math.round(pn.querySelector(".seg[aria-label='เลือกกลุ่มที่นับ']").getBoundingClientRect().width), innerW: Math.round(pn.clientWidth - parseFloat(getComputedStyle(pn).paddingLeft) - parseFloat(getComputedStyle(pn).paddingRight)) };
      });
      // ชิปที่ไม่ได้เลือก กดเอาติ๊กออกจริงแล้วรอหน้าวาดใหม่ เอาเมาส์ออกก่อนวัด (ของเดิมวัดในจังหวะเดียวกับกด หน้ายังไม่วาดใหม่ ได้สีของชิปที่เลือก BUGS ข้อ 482.1)
      await p.click("[data-lines-filterpanel] [data-lines-group=style]"); await p.mouse.move(2, 2); await p.waitForTimeout(200);
      Object.assign(pop, await p.evaluate(() => { const c = getComputedStyle(document.querySelector("[data-lines-filterpanel] [data-lines-group=style]")); return { offBg: c.backgroundColor, offBd: c.borderTopColor, offOn: document.querySelector("[data-lines-filterpanel] [data-lines-group=style]").classList.contains("on") }; }));
      await p.click("[data-lines-filterpanel] [data-lines-group=style]"); await p.mouse.move(2, 2); await p.waitForTimeout(150);
      check(`${tag} 204.1.1 แผงอยู่ในจอ ชิปกลุ่มสามคอลัมน์ ชิปชนิดอยู่คอลัมน์เดียวกัน ไม่ซ้อนกัน มีหัวสองส่วน`, pop.inView && pop.cols === 3 && pop.kcols === 3 && pop.sameCols && !pairs(pop.chips) && pop.heads.join() === "ช่วงเวลา,ชุดกลุ่ม,กลุ่มที่นับ,ชนิดบรรทัด", JSON.stringify({ ...pop, chips: pop.chips.length }));
      check(`${tag} 205.3 205.3.2 ปุ่มชุดกลุ่มอยู่บนสุดของแผง กว้างเต็มแผง ไม่เว้นที่ฝั่งขวา`, Math.abs(pop.segW - pop.innerW) <= 1, `${pop.segW} กับ ${pop.innerW}`);
      // 216 ปุ่มล้างทั้งหมดเอาติ๊กออกทุกกลุ่ม บอกว่ายังไม่ได้เลือก ชิปขนาดเท่าเดิม แล้วกดชุดทั้งหมดคืน · 217 ชื่อกลุ่มทับศัพท์เป็นภาษาอังกฤษ
      const before216 = await p.evaluate(() => [...document.querySelectorAll("[data-lines-filterpanel] .lst-chip")].map((c) => Math.round(c.getBoundingClientRect().width) + "x" + Math.round(c.getBoundingClientRect().height)).join());
      const names217 = await p.evaluate(() => [...document.querySelectorAll("[data-lines-filterpanel] [data-lines-group]")].map((c) => c.childNodes[1]?.textContent ?? "").join());
      await p.click("[data-lines-clear]"); await p.waitForTimeout(150);
      const c216 = await p.evaluate(() => ({ on: document.querySelectorAll("[data-lines-filterpanel] .lst-chip.on[data-lines-group]").length, note: !!document.querySelector("[data-lines-nogroup]"), dis: document.querySelector("[data-lines-clear]").disabled, sizes: [...document.querySelectorAll("[data-lines-filterpanel] .lst-chip")].map((c) => Math.round(c.getBoundingClientRect().width) + "x" + Math.round(c.getBoundingClientRect().height)).join() }));
      // 231 ล้างทุกกลุ่มแล้วเลือกกลับ ตัวหนังสือแกนตั้งไม่ซ้ำ ไม่ค้างทับเลขอื่น
      const axisTxt = () => p.evaluate(() => [...document.querySelectorAll(".lst-chart svg text.lst-axis")].map((t) => t.textContent).filter((t) => /^[\d,]+$/.test(t)));
      const ax0 = await axisTxt();
      await p.locator("[data-lines-filterpanel] .seg[aria-label='เลือกกลุ่มที่นับ'] button", { hasText: "ทั้งหมด" }).click(); await p.waitForTimeout(150);
      const ax1 = await axisTxt();
      check(`${tag} 231 ล้างทุกกลุ่มแล้วขีดแกนตั้งไม่ซ้ำ เลือกกลับแล้วไม่มีตัวหนังสือแกนค้าง`, new Set(ax0).size === ax0.length && new Set(ax1).size === ax1.length && !ax1.includes("1"), JSON.stringify({ ax0, ax1 }));
      check(`${tag} 216 กดล้างทั้งหมดไม่เหลือกลุ่มที่ติ๊ก บอกว่ายังไม่ได้เลือก ปุ่มล้างกดไม่ได้ ชิปขนาดเท่าเดิม`, c216.on === 0 && c216.note && c216.dis && c216.sizes === before216, JSON.stringify(c216));
      check(`${tag} 217 ชื่อกลุ่มทับศัพท์เป็นภาษาอังกฤษ`, names217 === "หน้าจอ,Style,Rust,ข้อมูลภาษา,Rust test,ตัวตรวจ,Other scripts,Mockup,เอกสาร", names217);
      const clear = (c) => /rgba\(0, 0, 0, 0\)|transparent/.test(c);
      const hx = (c) => "#" + (c.match(/\d+/g) ?? []).slice(0, 3).map((x) => (+x).toString(16).padStart(2, "0")).join("");
      check(`${tag} 204.1.2.1 ชิปที่เลือกมีแค่กรอบ ไม่มีพื้นหลัง ชิปที่ไม่ได้เลือกโปร่งทั้งกรอบและพื้น`, !clear(pop.bd) && clear(pop.bg) && !pop.offOn && clear(pop.offBg) && clear(pop.offBd), JSON.stringify({ bg: pop.bg, bd: pop.bd, off: pop.offBg }));
      await p.keyboard.press("Escape"); await p.waitForTimeout(150);
      check(`${tag} 204.1 กด Esc แผงหุบ`, !(await p.$("[data-lines-filterpanel]")), "");
      const look = await p.evaluate(() => {
        const tw = [...document.querySelectorAll(".lst-tile")].map((t) => Math.round(t.getBoundingClientRect().width));
        const h3 = (k) => Math.round(document.querySelector(`[data-setcard=${k}] h3`).getBoundingClientRect().height);
        const lines = h3("lines");
        document.querySelector("[data-setnav=folders]")?.click();
        const tile = document.querySelector(".lst-tile"), win = getComputedStyle(document.documentElement).getPropertyValue("--win").trim();
        const fr = document.querySelector(".lst-frow");
        return { tw, lines, tb: Math.round(document.querySelector(".titlebar")?.getBoundingClientRect().height ?? 0), color: getComputedStyle(document.querySelector("[data-lines-total] b")).color, tileBg: getComputedStyle(tile).backgroundColor, win,
          copyInRow: !!fr.querySelector("[data-lines-copy]"), copyRight: Math.abs(fr.querySelector("[data-lines-copy]").getBoundingClientRect().right - fr.getBoundingClientRect().right) <= 1, rowH: Math.round(fr.getBoundingClientRect().height), sideW: Math.round(document.querySelector(".lst-side").getBoundingClientRect().width), sameTop: Math.abs(fr.querySelector("[data-lines-copy]").getBoundingClientRect().top - fr.querySelector(".lst-fpop").getBoundingClientRect().top) <= 1,
          noHead: ![...document.querySelectorAll("[data-setcard=lines] .imghead")].some((h) => h.textContent.trim() === "ทุกรุ่น"),
          stackIcons: [...fr.querySelectorAll(".seg button")].every((b) => !!b.querySelector("svg")) };
      });
      await p.waitForTimeout(150);
      const foldersH = await p.evaluate(() => Math.round(document.querySelector("[data-setcard=folders] h3").getBoundingClientRect().height));
      await p.click("[data-setnav=lines]"); await p.waitForTimeout(200);
      const hex = (c) => "#" + (c.match(/\d+/g) ?? []).slice(0, 3).map((x) => (+x).toString(16).padStart(2, "0")).join("");
      check(`${tag} 204.5 การ์ดสามใบกว้าง 156 จุดเท่ากัน ล็อกไม่ขยาย`, look.tw.length === 3 && look.tw.every((w) => w === 156), look.tw.join());
      check(`${tag} 204.2.2 แถบหัวข้อสูงเท่าแถบชื่อโปรแกรม 34 จุด และเท่าแท็บแรก`, look.lines === look.tb && look.lines === 34 && look.lines === foldersH, `${look.lines} แถบชื่อ ${look.tb} แท็บแรก ${foldersH}`);
      const rgb = (look.color.match(/[\d.]+/g) ?? []).map(Number);
      const gray = look.color.startsWith("oklch") ? Math.abs(rgb[1] ?? 1) < 0.001 : Math.max(...rgb.slice(0, 3)) - Math.min(...rgb.slice(0, 3)) <= 2;
      check(`${tag} 204.3.1 พื้นการ์ดขาว เลขรวมเทาเข้ม (ไม่มีสี)`, hex(look.tileBg) === look.win.toLowerCase() && gray, `${look.tileBg} ${look.color}`);
      // คอลัมน์ขวากว้างไม่เกิน 470 (จอ 1280) แถวตัวกรองสองบรรทัด ปุ่มคัดลอกอยู่บรรทัดแรกกับปุ่มส่วนที่นับ กว้างกว่านั้นบรรทัดเดียว (BUGS ข้อ 482.1)
      check(`${tag} 206.2 208 482.1 ปุ่มคัดลอกอยู่ขวาสุดของแถวตัวกรอง บรรทัดเดียวกับปุ่มส่วนที่นับ แถวไม่เกินสองบรรทัด (กว้างพอบรรทัดเดียว) ปุ่มซ้อนตามมีไอคอน`, look.copyInRow && look.copyRight && look.sameTop && look.rowH <= (look.sideW <= 470 ? 76 : 34) && look.stackIcons, JSON.stringify(look));
      check(`${tag} 210 ไม่มีหัวข้อทุกรุ่นเหนือตาราง`, look.noHead, "");
      // 207.1 211 ตอนเลื่อนอยู่บนสุดเห็นหัวคอลัมน์ เลื่อนลงแล้วหัวคอลัมน์ตรึงใต้แถบหัวข้อ
      const stick = await p.evaluate(async () => {
        let sc = document.querySelector(".lst-chart").parentElement; while (sc && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement;
        sc.scrollTop = 0; await new Promise((r) => setTimeout(r, 120));
        const top0 = document.querySelector("[data-lines-table] thead").getBoundingClientRect().bottom;
        // เลื่อนให้พ้นจุดที่หัวคอลัมน์เริ่มตรึง จอสูง 1032 กราฟสูงตามจอ เลื่อนแค่ 900 หัวคอลัมน์ยังไม่ถึงที่ตรึง (BUGS ข้อ 482.1)
        sc.scrollTop = Math.min(sc.scrollHeight, top0 - document.querySelector("[data-setcard=lines] h3").getBoundingClientRect().bottom + 300); await new Promise((r) => setTimeout(r, 120));
        const th = document.querySelector("[data-lines-table] thead th").getBoundingClientRect().top, h3 = document.querySelector("[data-setcard=lines] h3").getBoundingClientRect().bottom;
        sc.scrollTop = 0; return { top0: Math.round(top0), ih: innerHeight, th: Math.round(th), h3: Math.round(h3) };
      });
      check(`${tag} 207.1 211 เลื่อนบนสุดเห็นหัวคอลัมน์ในจอ เลื่อนลงหัวคอลัมน์ตรึงใต้แถบหัวข้อ`, stick.top0 <= stick.ih && Math.abs(stick.th - stick.h3) <= 1, JSON.stringify(stick));
      // 212 214 214.2 ดูทั้งหมดไม่มีเส้น commit ย่อย ซูมเข้าจน commit ห่างอย่างน้อย 8 จุดเส้นถึงขึ้น บางกว่าเส้นรุ่น มีจุดสี · แถบเลื่อนขึ้นตอนซูม ตอนไม่ซูมจองที่สูงเท่ากัน
      const full0 = await p.evaluate(() => ({ n: document.querySelectorAll("[data-lines-commit]").length, m: document.querySelectorAll("[data-lines-mark]").length, ph: Math.round(document.querySelector(".lst-tsph")?.getBoundingClientRect().height ?? -1), hint: document.querySelector(".lst-zhint")?.textContent.trim(), outOff: document.querySelector("[data-lines-zoomout]").disabled }));
      for (let t = 0; t < 8 && !(await p.$("[data-lines-commit]")); t++) { await p.click("[data-lines-zoomin]:visible"); await p.waitForTimeout(120); }
      const cl = await p.evaluate(() => {
        const cs = [...document.querySelectorAll("[data-lines-commit] line")], m = document.querySelector("[data-lines-mark] line");
        const xs = cs.map((l) => +l.getAttribute("x1")).sort((a, b) => a - b), gaps = xs.slice(1).map((x, i) => x - xs[i]);
        const sc = document.querySelector(".lst-chart [data-tscroll]");
        return { n: cs.length, dots: document.querySelectorAll("[data-lines-commit] circle").length, cw: cs[0] ? parseFloat(getComputedStyle(cs[0]).strokeWidth) : 0, mw: m ? parseFloat(getComputedStyle(m).strokeWidth) : 1, minGap: gaps.length ? Math.min(...gaps) : 0, scrollH: sc ? Math.round(sc.getBoundingClientRect().height) : -1 };
      });
      check(`${tag} 214 ดูทั้งหมดไม่มีเส้น commit ย่อย มีเส้นรุ่น ปุ่มซูมออกกดไม่ได้ ข้อความบอกวิธีใช้เมาส์`, full0.n === 0 && full0.m >= 13 && full0.outOff && full0.hint.startsWith("Ctrl หมุนล้อ"), JSON.stringify(full0));
      check(`${tag} 212 214 ซูมเข้าแล้วเส้น commit ขึ้น ห่างกันอย่างน้อย 8 จุด บางกว่าเส้นรุ่น ทุกเส้นมีจุดสี`, cl.n > 0 && cl.dots === cl.n && cl.cw < cl.mw && cl.minGap >= 7.5, JSON.stringify(cl));
      check(`${tag} 214.2 แถบเลื่อนตอนซูมสูงเท่าที่จองไว้ตอนไม่ซูม`, cl.scrollH > 0 && cl.scrollH === full0.ph, `${cl.scrollH} กับ ${full0.ph}`);
      for (let t = 0; t < 10 && !(await p.$eval("[data-lines-zoomout]", (b) => b.disabled)); t++) { await p.click("[data-lines-zoomout]:visible"); await p.waitForTimeout(80); }
      // 218 กล่องตัวเลขบอกรหัส commit 7 ตัวทุกจุด
      const tipC = await p.evaluate(async () => { const el = document.querySelector("[data-lines-hit]"), h = el.getBoundingClientRect(); el.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: h.left + h.width * 0.5, clientY: h.top + 40 })); await new Promise((r) => setTimeout(r, 120)); const t = document.querySelector("[data-lines-tip] .lst-tip-c")?.textContent ?? ""; el.dispatchEvent(new PointerEvent("pointerleave")); return t; });
      check(`${tag} 218 กล่องตัวเลขบอก commit ตามด้วยรหัส 7 ตัว`, /^commit [0-9a-f]{7}$/.test(tipC), tipC);
      // 215 คอลัมน์หน้าจอกับ Rust มีตัวเลขเพิ่มจากแถวก่อน · 217 ชื่อกลุ่มคำทับศัพท์เป็นภาษาอังกฤษ
      const gc = await p.evaluate(() => ({ heads: [...document.querySelectorAll("[data-lines-gcol]")].map((h) => h.textContent), d: document.querySelector("[data-lines-row='0.11.4'] .lst-gd")?.textContent ?? "", names: JSON.parse(JSON.stringify([...document.querySelectorAll("[data-lines-table] thead th")].map((t) => t.textContent))) }));
      check(`${tag} 215 ตารางมีคอลัมน์หน้าจอกับ Rust ตัวเลขเพิ่มจากแถวก่อนมีเครื่องหมาย`, gc.heads.join() === "หน้าจอ,Rust" && /^[+−]?[\d,]+$/.test(gc.d), JSON.stringify(gc));
      const ptsN = JSON.parse(readFileSync(join(ROOT, "src/generated/lineStats.json"), "utf8").replace(/\r\n/g, "\n")).points.length;
      check(`${tag} 217 ชนิดบรรทัดเป็น Code Comment บรรทัดว่าง ในหัวตาราง`, gc.names.includes("Code") && gc.names.includes("Comment") && gc.names.includes("บรรทัดว่าง") && ptsN > 0, gc.names.join());
      // 209 209.1 209.2 กางรุ่นดู commit ย่อย แถวย่อยมีรหัส 7 ตัวกับปุ่ม ⓘ ตรงแนวเดียว วันเวลาไม่ตกบรรทัด
      const sub = await p.evaluate(async () => {
        const b = [...document.querySelectorAll("[data-lines-open]")].find((x) => x.dataset.linesOpen !== "now"); if (!b) return null;
        b.click(); await new Promise((r) => setTimeout(r, 150));
        const rows = [...document.querySelectorAll("[data-lines-sub]")];
        const xs = rows.map((t) => Math.round(t.querySelector(".lst-hash button").getBoundingClientRect().left));
        const out = { n: rows.length, ids: rows.every((t) => /^[0-9a-f]{7}$/.test(t.querySelector(".lst-hid").textContent)), x: [...new Set(xs)].length, oneLine: rows.every((t) => t.cells[1].getBoundingClientRect().height < 40), label: b.getAttribute("aria-label") };
        b.click(); await new Promise((r) => setTimeout(r, 100)); out.closed = !document.querySelector("[data-lines-sub]"); return out;
      });
      check(`${tag} 209 กางรุ่นได้ commit ย่อยมากกว่าหนึ่งตัว แถวย่อยมีรหัส 7 ตัว ปุ่ม ⓘ ตรงแนวเดียว วันเวลาบรรทัดเดียว กดอีกครั้งหุบ`, !!sub && sub.n > 1 && sub.ids && sub.x === 1 && sub.oneLine && sub.closed, JSON.stringify(sub));

      // ปุ่มลัด ใช้งานจริง เหลือสี่กลุ่ม ยอดรวมเท่าผลรวมของสี่ปุ่ม กราฟเหลือสี่ชั้น
      await openPop();
      await p.locator("[data-lines-filterpanel] .seg[aria-label='เลือกกลุ่มที่นับ'] button", { hasText: "ใช้งานจริง" }).click(); await p.waitForTimeout(150);
      check(`${tag} 205.4.2 นับบางส่วนมีจุดสีที่ปุ่ม ชื่อปุ่มไม่ยาวขึ้น`, await p.evaluate(() => { const b = document.querySelector("[data-lines-filterbtn]"); return b.classList.contains("partial") && b.textContent.trim() === "ส่วนที่นับ"; }), "");
      const live = await p.evaluate(() => ({ on: [...document.querySelectorAll(".lst-chip.on[data-lines-group]")].map((c) => [c.dataset.linesGroup, c.querySelector("em").textContent]), total: document.querySelector("[data-lines-total] .lst-count").dataset.v, areas: document.querySelectorAll("[data-lines-area]").length }));
      const liveSum = live.on.reduce((s, [, v]) => s + n(v), 0);
      check(`${tag} ปุ่มใช้งานจริงเลือกหน้าจอ สไตล์ Rust ข้อมูลภาษา ยอดรวมเท่าผลรวมสี่กลุ่ม กราฟสี่ชั้น`, live.on.map((x) => x[0]).join() === "ui,style,rust,langs" && liveSum === n(live.total) && live.areas === 4, JSON.stringify(live));

      // ติ๊กชนิดบรรทัด เอาบรรทัดว่างออก ยอดรวมลดเท่าบรรทัดว่างของสี่กลุ่ม ตารางเหลือสองคอลัมน์ชนิด
      await p.click("[data-lines-kind='2']"); await p.waitForTimeout(150);
      const k = await p.evaluate(() => ({ total: document.querySelector("[data-lines-total] .lst-count").dataset.v, heads: [...document.querySelectorAll("[data-lines-table] th")].map((t) => t.textContent) }));
      check(`${tag} เอาบรรทัดว่างออก ยอดรวมลดลง ตารางไม่มีคอลัมน์บรรทัดว่าง`, n(k.total) < liveSum && !k.heads.includes("บรรทัดว่าง") && k.heads.includes("Code"), JSON.stringify(k));
      await p.click("[data-lines-kind='0']"); await p.click("[data-lines-kind='1']"); await p.waitForTimeout(150);
      const last = await p.evaluate(() => [...document.querySelectorAll(".lst-chip.on[data-lines-kind]")].map((c) => c.dataset.linesKind).join());
      check(`${tag} ชนิดบรรทัดเหลืออย่างน้อยหนึ่งชนิด กดตัวสุดท้ายไม่ปิด`, last === "1", last);
      await p.click("[data-lines-kind='0']"); await p.click("[data-lines-kind='2']"); await p.waitForTimeout(100);

      // กราฟซ้อนตามชนิดบรรทัด สามชั้น · ชี้ที่ปลายขวาสุด กล่องตัวเลขขึ้น รวมเท่ายอดตอนนี้ และอยู่ในกรอบกราฟ
      if (await p.$("[data-lines-filterpanel]")) { await p.keyboard.press("Escape"); await p.waitForTimeout(150); }
      await p.locator(".seg button", { hasText: "ชนิดบรรทัด" }).click(); await p.waitForTimeout(150);
      const areasK = await p.evaluate(() => [...document.querySelectorAll("[data-lines-area]")].map((a) => a.dataset.linesArea).join());
      const r = await p.locator("[data-lines-hit]").boundingBox();
      await p.mouse.move(r.x + r.width - 1, r.y + r.height / 2); await p.waitForTimeout(200);
      const tip = await p.evaluate(() => { const t = document.querySelector("[data-lines-tip]"); if (!t) return null; const a = t.getBoundingClientRect(), c = document.querySelector("[data-lines-chart]").getBoundingClientRect(); return { sum: t.querySelector(".lst-tip-t b").textContent, head: t.querySelector(".lst-tip-h").textContent, inside: a.left >= c.left - 1 && a.right <= c.right + 1 && a.bottom <= c.bottom + 4, total: document.querySelector("[data-lines-total] .lst-count").dataset.v }; });
      check(`${tag} กราฟซ้อนตามชนิดบรรทัดสามชั้น ชี้ปลายขวาขึ้นตอนนี้ ตัวเลขรวมเท่ายอดสรุป กล่องอยู่ในกรอบกราฟ`, areasK === "k0,k1,k2" && tip && tip.head.startsWith("ตอนนี้") && n(tip.sum) === n(tip.total) && tip.inside, JSON.stringify({ areasK, tip }));
      // ชี้ commit ที่ข้อความมีจุดกลาง (หาจากไฟล์ข้อมูล) กล่องต้องไม่มีจุดกลาง จุดกลางกลายเป็นจุลภาค
      const pts = JSON.parse(readFileSync(join(ROOT, "src/generated/lineStats.json"), "utf8").replace(/\r\n/g, "\n")).points;
      const di = pts.findIndex((q) => q.s.includes("·")), N = pts.length + 1;
      await p.mouse.move(r.x + (di / (N - 1)) * r.width, r.y + 10); await p.waitForTimeout(150);
      const dotTip = await p.evaluate(() => document.querySelector("[data-lines-tip] .lst-tip-s")?.textContent ?? null);
      check(`${tag} ชื่องานในกล่องตัวเลขไม่มีจุดกลาง (commit ${pts[di]?.h} ที่ข้อความมีจุดกลาง)`, di >= 0 && !!dotTip && !dotTip.includes("·") && dotTip.includes(","), dotTip ?? "ไม่มีกล่อง");
      // BUGS ข้อ 204.4 กล่องตัวเลขทุกตำแหน่งกว้างเท่ากัน บรรทัดชื่องานสูงสองบรรทัดพอดี
      const tips = [];
      for (const f of [0.3, 0.42, 0.55, 0.7]) {
        await p.mouse.move(r.x + r.width * f, r.y + 10); await p.waitForTimeout(120);
        tips.push(await p.evaluate(() => { const t = document.querySelector("[data-lines-tip]"), s = t?.querySelector(".lst-tip-s"); if (!s) return null; const lh = parseFloat(getComputedStyle(s).lineHeight); return [Math.round(t.getBoundingClientRect().width), Math.round(s.getBoundingClientRect().height), Math.round(lh * 2)]; }));
      }
      check(`${tag} 204.4 กล่องตัวเลขสี่ตำแหน่งกว้าง 280 เท่ากัน บรรทัดชื่องานสูงสองบรรทัดเท่ากันทุกกล่อง`, tips.every((t) => t && t[0] === 280 && Math.abs(t[1] - t[2]) <= 1) && new Set(tips.map((t) => t?.[1])).size === 1, JSON.stringify(tips));
      await p.mouse.move(0, 0);

      // จำตัวกรองข้ามการโหลดหน้าใหม่ แล้วคืนค่าตั้งต้น
      await p.goto(URL); await p.waitForTimeout(2200);
      await p.evaluate(() => [...document.querySelectorAll("[data-navbar] button")].find((x) => x.querySelector(".navtxt")?.textContent.trim() === "ตั้งค่า").click());
      await p.click("[data-setnav=lines]"); await p.waitForTimeout(300);
      await openPop();
      const kept = await p.evaluate(() => ({ live: document.querySelector(".seg button.on")?.textContent, stack: [...document.querySelectorAll(".seg button.on")].map((b) => b.textContent).join() }));
      check(`${tag} จำตัวกรองกับแบบกราฟไว้ในเครื่องหลังโหลดหน้าใหม่`, kept.stack.includes("ใช้งานจริง") && kept.stack.includes("ชนิดบรรทัด"), JSON.stringify(kept));

      // โทนกลางคืน สีกลุ่มเป็นชุดพื้นมืด ตัวแปลงโทนไม่เปลี่ยนสี (data-keepcolor)
      if (W === 1280) {
        await open("night");
        const fills = await p.evaluate(() => [...document.querySelectorAll("[data-lines-area]")].map((a) => a.getAttribute("fill")));
        check(`${tag} โทนกลางคืน สีกลุ่มในกราฟเป็นชุดพื้นมืด ไม่ถูกตัวแปลงโทนเปลี่ยน`, JSON.stringify(fills) === JSON.stringify(DARK), fills.join(" "));
        await p.evaluate(() => window.__applyTone("quartz"));
      }
      // หน้าต่างข้อความไว้คัดลอก (BUGS ข้อ 166) ข้อความตรงกับตัวเลขในไฟล์ข้อมูล ติ๊กแล้วเปลี่ยนทันที คัดลอกได้ข้อความเดียวกับที่เห็น
      await open();
      await p.evaluate(() => { try { localStorage.removeItem("lines-copy"); } catch { /* */ } window.__shelfClipOut = []; });
      await p.click("[data-lines-copy]"); await p.waitForSelector("[data-lines-copytext]");
      const d = JSON.parse(readFileSync(join(ROOT, "src/generated/lineStats.json"), "utf8").replace(/\r\n/g, "\n"));
      const fmt = (x) => x.toLocaleString("en-US");
      const allN = Object.values(d.now.n).reduce((t, c) => t + c[0] + c[1] + c[2], 0), allF = Object.values(d.now.n).reduce((t, c) => t + c[3], 0);
      const liveIds = d.groups.filter((g) => g.live).map((g) => g.id), liveN = liveIds.reduce((t, id) => t + (d.now.n[id] ? d.now.n[id][0] + d.now.n[id][1] + d.now.n[id][2] : 0), 0);
      const txt = () => p.evaluate(() => document.querySelector("[data-lines-copytext]").textContent);
      const t0 = await txt();
      const vCount = d.points.filter((q) => q.vm).length + 1;
      const vLines = t0.split("\n").filter((l) => /^\d+\.\d+[\d.]* \(/.test(l)).length;
      check(`${tag} 166 กดคัดลอกเป็นข้อความ เปิดหน้าต่างข้อความ ยอดรวม ${fmt(allN)} บรรทัด ${fmt(allF)} ไฟล์ กับตัวโปรแกรมจริง ${fmt(liveN)} ตรงไฟล์ข้อมูล`,
        t0.includes(`รวมทั้งโปรเจกต์ ${fmt(allN)} บรรทัด ใน ${fmt(allF)} ไฟล์`) && t0.includes(`ตัวโปรแกรมจริง ${fmt(liveN)} บรรทัด`), t0.slice(0, 200));
      check(`${tag} 166 ทุกรุ่นครบ ${vCount} แถว (รวมรุ่นเริ่มโปรเจกต์) และมีจำนวน commit ${d.points.length}`, vLines === vCount && t0.includes(`ทั้งหมด ${fmt(d.points.length)} commit`), `${vLines} แถว`);
      check(`${tag} 166 ข้อความไม่มีจุดกลางคั่นวลี`, !t0.includes("·"), "");
      await p.click("[data-lines-pick=versions]"); await p.click("[data-lines-pick=dev]"); await p.waitForTimeout(100);
      const t1 = await txt();
      check(`${tag} 166 ติ๊กทุกรุ่นกับงานเบื้องหลังออก ข้อความสองส่วนนั้นหายทันที ส่วนอื่นยังอยู่`, !t1.includes("ในแต่ละรุ่น") && !t1.includes("ไม่ได้ติดไปกับตัวโปรแกรม") && t1.includes("รวมทั้งโปรเจกต์"), t1.slice(-160));
      await p.click("[data-lines-pick=growth]"); await p.click("[data-lines-pick=versions]"); await p.waitForTimeout(100);
      check(`${tag} 166 ติ๊กเพิ่มจากรุ่นก่อน แถวรุ่นบอกจำนวนที่เพิ่ม`, (await txt()).split("\n").some((l) => / เพิ่ม [\d,-]+/.test(l)), "");
      await p.click("[data-lines-copy-ok]"); await p.waitForTimeout(200);
      const clip = await p.evaluate(() => window.__shelfClipOut.slice(-1)[0] ?? "");
      check(`${tag} 166 กดคัดลอกข้อความ ได้ข้อความเดียวกับที่เห็นในหน้าต่าง`, clip === (await txt()) && clip.length > 100, String(clip.length));
      const geo = await p.evaluate(() => { const b = document.querySelector("[data-lines-copytext]"); const dlg = b.closest("[role=dialog]"); const r = dlg.getBoundingClientRect(); return { hs: b.scrollWidth > b.clientWidth + 1, inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, picks: [...document.querySelectorAll("[data-lines-pick]")].map((x) => x.getBoundingClientRect().height) }; });
      check(`${tag} 166 หน้าต่างอยู่ในจอทั้งบาน ข้อความไม่มีแถบเลื่อนแนวนอน ช่องติ๊กสูงเท่ากัน`, geo.inside && !geo.hs && new Set(geo.picks.map(Math.round)).size === 1, JSON.stringify(geo));
      if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/166-${tag}.png` });
      const remembered = await p.evaluate(() => localStorage.getItem("lines-copy") ?? "");
      check(`${tag} 166 ที่ติ๊กไว้จำในเครื่อง`, remembered.includes('"dev":false') && remembered.includes('"growth":true'), remembered);
      await p.keyboard.press("Escape"); await p.waitForTimeout(200);
      check(`${tag} 166 กด Esc ปิดหน้าต่าง`, await p.evaluate(() => !document.querySelector("[data-lines-copytext]")), "");
      await p.evaluate(() => { try { localStorage.removeItem("lines-copy"); } catch { /* */ } });
      await p.evaluate(() => { try { localStorage.removeItem("lines-filter"); } catch { /* */ } });
      await p.close();
    }
  } finally {
    await b.close();
    vite?.kill();
  }
}
