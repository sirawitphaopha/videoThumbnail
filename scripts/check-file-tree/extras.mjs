// แถบเลื่อนเวลา หน้าต่างรายละเอียด และการ์ดที่มาของธีมในหน้าขอบคุณ · ส่วนหนึ่งของ check-file-tree.mjs
import { readFileSync } from "fs";
import { join } from "path";
import { linesOn } from "./data.mjs";

const num = (s) => Number(String(s).replace(/\D/g, ""));

async function time(p, { check, json, shot }) {
  const total = async () => {
    const t = await p.locator(".tree-sum").textContent();
    return [num(t.split("ไฟล์")[0]), num(t.split("ไฟล์")[1].split("บรรทัด")[0])];
  };
  const want = (day) => {
    const at = json.files.map((f) => linesOn(f[2], day)).filter((n) => n >= 0);
    return [at.length, at.reduce((a, x) => a + x, 0)];
  };
  const bar = p.locator(".tree-time .range");
  await bar.focus();
  await p.keyboard.press("Home");
  await p.waitForTimeout(250);
  const first = await total();
  check("ลากไปวันแรก เลขตรงกับไฟล์ที่มีวันนั้น", String(first) === String(want(0)), [first, want(0)]);
  await p.keyboard.press("ArrowRight");
  await p.keyboard.press("ArrowRight");
  await p.waitForTimeout(250);
  check("เลื่อนทีละวันด้วยลูกศร", String(await total()) === String(want(2)), await total());
  await shot(p, "past");
  // จดทุกวันที่ผ่าน เครื่องช้าหรือเร็วก็ต้องเดินทีละหนึ่งวัน
  await p.evaluate(() => {
    const el = document.querySelector("[data-tree-time]");
    window.__days = [Number(el.dataset.treeTime)];
    new MutationObserver(() => window.__days.push(Number(el.dataset.treeTime))).observe(el, {
      attributeFilter: ["data-tree-time"],
    });
  });
  await p.click("[data-tree-play]");
  await p.waitForFunction(() => window.__days.length > 4, null, { timeout: 15000 });
  await p.click("[data-tree-play]");
  await p.waitForTimeout(300);
  const days = await p.evaluate(() => [...window.__days]);
  await p.waitForTimeout(900);
  const held = await p.evaluate(() => window.__days.length);
  check("กดเล่นแล้วเดินทีละวัน กดหยุดแล้วนิ่ง", days.every((d, i) => !i || d - days[i - 1] === 1) && held === days.length, [
    days,
    held,
  ]);
  const w = await p.evaluate(() => document.querySelector(".tree-time .range").offsetWidth);
  await bar.focus();
  await p.keyboard.press("End");
  await p.waitForTimeout(250);
  const end = await total();
  check(
    "สุดแถบคือตอนนี้ แถบไม่หดขยายตามตัวเลข",
    (await p.locator(".tree-day").textContent()) === "ตอนนี้" &&
      end[0] === want(json.days.length)[0] &&
      Math.abs(w - (await p.evaluate(() => document.querySelector(".tree-time .range").offsetWidth))) <= 40,
    end,
  );
}

async function info(p, { check, shot }) {
  await p.locator(".tree-bar .search input").fill("ShelfGrid.tsx");
  await p.waitForTimeout(250);
  await p.click("[data-tree-pane=a] [data-tree-row='src/pages/shelf/ShelfGrid.tsx']");
  await p.waitForSelector("[data-tree-info]");
  const t = await p.locator("[data-tree-info]").innerText();
  check(
    "กดไฟล์เปิดรายละเอียด บอกวันสร้าง แก้ล่าสุด จำนวนครั้ง ขนาด และไฟล์ต้นทาง",
    ["หน้าที่", "สร้าง", "22 พ.ย.", "แก้ล่าสุด", "commit", "บรรทัด", "KB", "แยกมาจาก", "ShelfPage.tsx"].every((x) =>
      t.includes(x),
    ),
    t.slice(0, 300),
  );
  const g = await p.evaluate(() => {
    const d = document.querySelector("[data-tree-info]").closest("[role=dialog]").getBoundingClientRect(),
      s = document.querySelector(".tree-grow svg").getBoundingClientRect(),
      c = document.querySelector(".tree-commit");
    return {
      กราฟ: s.width > 300 && s.height > 50,
      ในจอ: d.top >= 0 && d.bottom <= innerHeight,
      ตัด: c.scrollHeight <= c.clientHeight + 1 || getComputedStyle(c).overflow === "visible",
    };
  });
  check("กราฟความยาวรายวันขึ้น หน้าต่างอยู่ในจอ ข้อความ commit ไม่โผล่ครึ่งบรรทัด", g.กราฟ && g.ในจอ && g.ตัด, g);
  await shot(p, "info");
  await p.click(".tree-link");
  await p.waitForTimeout(400);
  const jump = await p.evaluate(() => {
    const s = document.querySelector("[data-tree-pane=a] .ft-row.sel"),
      l = document.querySelector("[data-tree-pane=a] [data-tree-list]").getBoundingClientRect(),
      r = s?.getBoundingClientRect();
    return [
      s?.getAttribute("data-tree-row"),
      !!r && r.top >= l.top && r.bottom <= l.bottom,
      document.querySelector("[data-tree-info]")?.getAttribute("data-tree-info"),
    ];
  });
  check(
    "กดไฟล์ต้นทาง ไปที่แถวของไฟล์นั้นให้เห็น",
    jump[0] === "src/pages/shelf/ShelfPage.tsx" && jump[1] && jump[2] === jump[0],
    jump,
  );
  await p.keyboard.press("Escape");
  await p.waitForTimeout(250);
  check("Esc ปิดรายละเอียด ผังยังอยู่", !(await p.$("[data-tree-info]")) && !!(await p.$("[data-tree-view]")));
}

async function thanks(p, { ROOT, check, shot }) {
  await p.click("[data-setnav=thanks]");
  // การ์ดนอกจอยังไม่วาด เลื่อนไปที่หัวข้อก่อนแล้วรอชื่อใบสุดท้ายขึ้น
  await p.waitForFunction(
    () => {
      const h = [...document.querySelectorAll("h4")].find((e) => e.textContent.trim() === "ธีมสีของผังไฟล์");
      h?.scrollIntoView({ block: "start" });
      return !!h && document.body.innerText.includes("Norton Commander");
    },
    null,
    { timeout: 20000 },
  );
  const urls = await p.evaluate(() => {
    const h = [...document.querySelectorAll("*")].find(
      (e) => !e.children.length && e.textContent.trim() === "ธีมสีของผังไฟล์",
    );
    const text = h?.closest("section, .setgroup, div")?.parentElement?.innerText ?? "";
    return { มี: !!h, text };
  });
  const src = readFileSync(join(ROOT, "src/pages/settings/thanks/themes.tsx"), "utf8"),
    links = [...src.matchAll(/url: "([^"]+)"/g)].flatMap((m) => m[1].split(", ")),
    rust = readFileSync(join(ROOT, "src-tauri/src/app/thank_links.rs"), "utf8"),
    readme = readFileSync(join(ROOT, "README.md"), "utf8"),
    names = [...src.matchAll(/name: "([^"]+)"/g)].map((m) => m[1]);
  check(
    `หน้าขอบคุณมีที่มาของธีม ${names.length} ใบ`,
    urls.มี && names.length === 12 && names.every((n) => urls.text.includes(n)),
    names,
  );
  check(
    "ลิงก์ทุกใบกดเปิดได้ มีในรายการฝั่ง Rust",
    links.every((u) => rust.includes(`"${u}"`)),
    links.filter((u) => !rust.includes(`"${u}"`)),
  );
  check(
    "README มีรายการเดียวกัน",
    names.every((n) => readme.includes(`| ${n} |`)),
    names.filter((n) => !readme.includes(`| ${n} |`)),
  );
  await shot(p, "thanks");
}

export async function extraChecks(ctx) {
  const p = await ctx.open(1280, 800, { tone: "night" });
  await time(p, ctx);
  await info(p, ctx);
  await thanks(p, ctx);
  await p.context().close();
}
