// ผังกับการกด สามขนาดจอ พับกาง ค้นหา เรียง ชุดไฟล์ สองฝั่งแยกกัน คีย์บอร์ด และคัดลอก · ส่วนหนึ่งของ check-file-tree.mjs
import { execFileSync } from "node:child_process";
import { linesOn } from "./data.mjs";

const LIVE = ["ui", "style", "rust", "data", "appimg"],
  CODE = ["ui", "style", "rust", "test", "check", "tool", "care", "gen", "media", "trial"];
/** รายการอยู่ในกล่องเลื่อน วาดเฉพาะแถวใกล้จอ */
const rowsOf = (p, side = "a") =>
  p.evaluate(
    (s) => [...document.querySelectorAll(`[data-tree-pane=${s}] .ft-row`)].map((e) => e.getAttribute("data-tree-row")),
    side,
  );
const num = (s) => Number(String(s).replace(/\D/g, ""));
const OPEN = { a: ["src", "src/pages"], b: ["src-tauri", "src-tauri/src"] };

async function screens({ open, check, shot }) {
  for (const [w, h, panes] of [
    [1280, 800, 1],
    [1920, 1032, 2],
    [2544, 1383, 2],
  ]) {
    const p = await open(w, h);
    const r = await p.evaluate(() => {
      const box = (e) => e.getBoundingClientRect(),
        seen = [...document.querySelectorAll("[data-tree-pane]")].filter((e) => e.offsetWidth);
      const view = document.querySelector("[data-tree-view]"),
        bar = [...document.querySelector(".tree-bar").children].filter((e) => e.offsetWidth).map(box);
      return {
        ฝั่ง: seen.length,
        เต็ม: Math.round(box(seen.at(-1)).right - box(seen[0]).left) >= Math.round(box(view).width) - 1,
        เท่ากัน: Math.max(...seen.map((e) => e.offsetWidth)) - Math.min(...seen.map((e) => e.offsetWidth)),
        ล่าง: Math.round(innerHeight - box(seen[0]).bottom),
        ล้น: document.documentElement.scrollWidth - innerWidth,
        แถวปุ่ม: Math.max(...bar.map((x) => x.bottom)) - Math.min(...bar.map((x) => x.top)),
        ซ้อน: bar.some((a, i) => bar.slice(i + 1).some((c) => a.left < c.right - 1 && c.left < a.right - 1)),
        ชื่อแคบ: Math.min(...[...document.querySelectorAll("[data-tree-pane=a] .ft-name")].map((e) => e.offsetWidth)),
        คำอธิบาย: [...document.querySelectorAll("[data-tree-pane=a] .ft-row")]
          .slice(1)
          .filter((e) => !e.querySelector(".ft-desc").textContent)
          .map((e) => e.querySelector(".ft-name").textContent.trim()),
        จุดกลาง: [...document.querySelectorAll("[data-tree-view] *")].filter(
          (e) => !e.children.length && e.textContent.includes("·"),
        ).length,
      };
    });
    r.คำอธิบาย = r.คำอธิบาย.filter((n) => tracked.has(n.replace(/ใหม่$/, "")));
    const tag = `จอ ${w}`;
    check(`${tag} เห็น ${panes} ฝั่ง กว้างเท่ากัน เต็มความกว้าง`, r.ฝั่ง === panes && r.เต็ม && r.เท่ากัน <= 1, r);
    check(`${tag} ผังจบเหนือขอบล่างหน้าต่างพอดี ไม่ล้นข้าง`, r.ล่าง >= 6 && r.ล่าง <= 40 && r.ล้น <= 0, r);
    check(`${tag} แถวปุ่มบรรทัดเดียว ไม่ซ้อนกัน`, r.แถวปุ่ม <= 44 && !r.ซ้อน, r);
    check(`${tag} ช่องชื่อกว้างพอ ทุกแถวมีคำอธิบาย ไม่มีจุดกลางบนจอ`, r.ชื่อแคบ >= 220 && !r.คำอธิบาย.length && !r.จุดกลาง, r);
    await shot(p, String(w));
    await p.context().close();
  }
}

async function folding(p, { check }) {
  const before = await rowsOf(p);
  await p.click("[data-tree-pane=a] [data-tree-row='src/lib']");
  await p.waitForTimeout(150);
  const opened = await rowsOf(p);
  check(
    "กดโฟลเดอร์แล้วกาง ลูกขึ้นใต้แถวนั้น",
    opened[opened.indexOf("src/lib") + 1]?.startsWith("src/lib/"),
    opened.slice(0, 12),
  );
  await p.click("[data-tree-pane=a] [data-tree-row='src/lib']");
  await p.waitForTimeout(150);
  check("กดซ้ำพับกลับเหมือนเดิม", JSON.stringify(await rowsOf(p)) === JSON.stringify(before));
  // สองฝั่งแยกกัน พี่กันสั่ง "เลื่อนลงฝั่งนึง อีกฝั่งไม่เลื่อน"
  const right = await rowsOf(p, "b");
  await p.click("[data-tree-pane=a] [data-tree-openall]");
  await p.waitForTimeout(400);
  const s = await p.evaluate(() => {
    const [a, b] = ["a", "b"].map((x) => document.querySelector(`[data-tree-pane=${x}] [data-tree-list]`));
    a.scrollTop = 4000;
    return [a.scrollTop, b.scrollTop];
  });
  await p.waitForTimeout(200);
  check("เลื่อนฝั่งซ้าย ฝั่งขวาไม่ขยับ", s[0] === 4000 && s[1] === 0, s);
  check("กางฝั่งซ้าย ฝั่งขวาไม่เปลี่ยน", JSON.stringify(await rowsOf(p, "b")) === JSON.stringify(right));
  const big = await p.evaluate(() => {
    const l = document.querySelector("[data-tree-pane=a] [data-tree-list]"),
      r = l.getBoundingClientRect(),
      rows = [...l.querySelectorAll(".ft-row")].map((e) => e.getBoundingClientRect());
    return {
      แถว: rows.length,
      ทั้งหมด: Math.round(l.scrollHeight / 25),
      เต็มจอ: rows.some((x) => x.top <= r.top + 1) && rows.some((x) => x.bottom >= r.bottom - 1),
    };
  });
  check("กางทั้งหมดหลายพันแถว วาดเฉพาะใกล้จอ เลื่อนแล้วไม่มีช่องว่าง", big.ทั้งหมด > 3500 && big.แถว < 160 && big.เต็มจอ, big);
  await p.click("[data-tree-pane=a] [data-tree-closeall]");
  await p.waitForTimeout(200);
  const shut = await rowsOf(p);
  check("พับทั้งหมด เหลือเฉพาะชั้นบนสุด กลับขึ้นบน", shut.length > 8 && shut.length < 40 && shut[0] === "/", shut.length);
}

async function finding(p, { check, json }) {
  const box = p.locator(".tree-bar .search input");
  await box.fill("LineChart.tsx");
  await p.waitForTimeout(250);
  const hit = await rowsOf(p),
    marks = await p.locator("[data-tree-pane=a] .ft-row mark").allTextContents();
  check(
    "ค้นชื่อไฟล์ กิ่งกางให้เอง และไฮไลต์คำ",
    hit.at(-1) === "src/pages/settings/lines/LineChart.tsx" && marks[0] === "LineChart.tsx",
    { hit, marks },
  );
  await box.fill("=yho;k'");
  await p.waitForTimeout(250);
  const swap = await p
    .locator(".tree-bar .swap")
    .textContent()
    .catch(() => "");
  check("ลืมสลับแป้น ค้นให้ถูกภาษาและบอกคำที่ใช้", swap.includes("ชั้นวาง") && (await rowsOf(p)).length > 3, swap);
  await box.fill("ไม่มีคำนี้แน่นอน");
  await p.waitForTimeout(250);
  check("ค้นไม่เจอ บอกว่าไม่เจอ", (await p.locator("[data-tree-pane=a] .ft-none").count()) === 1);
  await box.fill("");
  await p.waitForTimeout(250);
  // ชุดไฟล์ เลขเทียบกับที่คิดเอง
  const day = json.days.length,
    total = (roles) =>
      json.files.filter((f) => linesOn(f[2], day) >= 0 && (!roles || roles.includes(json.roles[f[1]]))).length;
  for (const [name, roles] of [
    ["เฉพาะ Code", CODE],
    ["ใช้งานจริง", LIVE],
    ["ทั้งหมด", null],
  ]) {
    await p.locator(".tree-bar .seg button", { hasText: new RegExp(`^${name}$`) }).click();
    await p.waitForTimeout(250);
    const got = num((await p.locator("[data-tree-pane=a] .tree-tools > .small").textContent()).split("ไฟล์")[0]);
    check(`ชุด ${name} ได้ ${total(roles)} ไฟล์`, got === total(roles), got);
  }
}

async function sorting(p, { check }) {
  const kids = (col) =>
    p.evaluate(
      (c) =>
        [...document.querySelectorAll("[data-tree-pane=a] .ft-row")]
          .filter((e) => e.getAttribute("aria-level") === "2" && e.hasAttribute("aria-expanded"))
          .map((e) => (c === 0 ? e.getAttribute("data-tree-row") : e.children[c].textContent)),
      col,
    );
  const press = async (t) => {
    await p.locator(".tree-pick .seg button", { hasText: new RegExp(`^${t}$`) }).click();
    await p.waitForTimeout(250);
  };
  await press("บรรทัด");
  const lines = (await kids(3)).map(num);
  check("เรียงตามบรรทัด มากไปน้อย", lines.length > 6 && lines.every((x, i) => !i || lines[i - 1] >= x), lines);
  await press("ชื่อ");
  const names = await kids(0);
  check(
    "เรียงตามชื่อ",
    JSON.stringify(names) === JSON.stringify([...names].sort((a, b) => a.localeCompare(b, "th", { numeric: true }))),
    names,
  );
  await press("วันที่สร้าง");
  await p.locator(".tree-bar .search input").fill("src/pages/settings/lines/line");
  await p.waitForTimeout(300);
  const born = await p.evaluate(() =>
    [...document.querySelectorAll("[data-tree-pane=a] .ft-row:not([aria-expanded])")].map((e) => ({
      วัน: e.children[4].textContent,
      ใหม่: !!e.querySelector(".ft-new"),
    })),
  );
  const M = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."],
    key = (s) => M.indexOf(s.split(" ")[1]) * 40 + num(s.split(" ")[0]);
  const keys = born.map((x) => key(x.วัน));
  check("เรียงตามวันที่สร้าง ใหม่ขึ้นก่อน", keys.length > 5 && keys.every((x, i) => !i || keys[i - 1] >= x), born);
  check("ป้ายใหม่อยู่ที่ไฟล์ที่เกิดหลังสุดเท่านั้น", !born.some((x, i) => x.ใหม่ && i && !born[i - 1].ใหม่), born);
  await p.locator(".tree-bar .search input").fill("");
  await press("ชื่อ");
}

async function keysAndCopy(p, { check }) {
  await p.click("[data-tree-pane=a] [data-tree-closeall]").catch(() => {});
  await p.waitForTimeout(150);
  const at = () => p.locator("[data-tree-pane=a] .ft-row.sel").getAttribute("data-tree-row");
  await p.locator("[data-tree-pane=a] [data-tree-list]").focus();
  await p.keyboard.press("Home");
  await p.keyboard.press("ArrowDown");
  const one = await at(),
    n = (await rowsOf(p)).length;
  await p.keyboard.press("ArrowRight");
  await p.waitForTimeout(150);
  const wide = (await rowsOf(p)).length;
  await p.keyboard.press("ArrowLeft");
  await p.waitForTimeout(150);
  check("ลูกศรลงเลือกแถว ขวากาง ซ้ายพับ", one !== "/" && wide > n && (await rowsOf(p)).length === n, { one, n, wide });
  await p.click("[data-tree-pane=a] [data-tree-copy]");
  await p.waitForTimeout(300);
  const text = await p.evaluate(() => navigator.clipboard.readText()),
    // คลิปบอร์ดของ Windows คืนตัวจบบรรทัดเป็น CRLF
    L = text.replace(/\r/g, "").split("\n");
  check(
    "คัดลอกได้ข้อความ Markdown ครบทุกแถวที่เปิดอยู่",
    L[0] === "```text" &&
      L.at(-1) === "```" &&
      L.length === n + 2 &&
      L[1].startsWith("Medikammer/") &&
      /^[├└]── /.test(L[2]),
    L.slice(0, 4),
  );
}

// ชื่อไฟล์กับโฟลเดอร์ทุกชั้นที่อยู่ใน git ของที่ยังไม่ commit ไม่นับว่าขาดคำอธิบาย กติกาเดียวกับ data.mjs (BUGS ข้อ 1194)
const tracked = new Set(
  execFileSync("git", ["-c", "core.quotepath=false", "ls-files"], {
    encoding: "utf8",
    windowsHide: true,
    maxBuffer: 1 << 26,
  })
    .split("\n")
    .flatMap((p) => p.split("/")),
);

export async function treeChecks(ctx) {
  const { open, check, show, shot } = ctx;
  await screens(ctx);
  const p = await open(1920, 1032, { saved: { open: OPEN } });
  const tall = await p.evaluate(() =>
    [...document.querySelectorAll(".tree-bar .search, .tree-bar .seg, .tree-bar .dd")]
      .filter((e) => e.offsetWidth)
      .map((e) => Math.round(e.getBoundingClientRect().height)),
  );
  check("แถวปุ่มผังไฟล์สูงเท่ากันทุกชิ้น", tall.length >= 4 && new Set(tall).size === 1, tall);
  await folding(p, ctx);
  await finding(p, ctx);
  await sorting(p, ctx);
  await keysAndCopy(p, ctx);
  // มุมมองกับค่าที่จำ
  await p.locator(".tree-look button", { hasText: "เลื่อนยาว" }).click();
  await p.waitForTimeout(300);
  const wide = await p.evaluate(() => {
    const v = [...document.querySelectorAll("[data-tree-pane]")].filter((e) => e.offsetWidth);
    return [v.length, v[0].offsetWidth, document.querySelector("[data-tree-view]").offsetWidth];
  });
  check("กดเลื่อนยาว เหลือผังเดียวเต็มความกว้าง", wide[0] === 1 && wide[1] === wide[2], wide);
  await shot(p, "long");
  await p.click("[data-tree-pane=a] [data-tree-row='docs']");
  await p.waitForTimeout(200);
  await p.reload();
  await p.waitForSelector("[data-navbar] .navtxt", { state: "attached", timeout: 60000 });
  await p.waitForTimeout(1500);
  await show(p);
  const again = await rowsOf(p);
  check(
    "เปิดโปรแกรมใหม่ยังอยู่หน้าผังไฟล์ จำมุมมองกับกิ่งที่กาง",
    (await p.getAttribute("[data-tree-view]", "data-tree-view")) === "long" && again.some((x) => x.startsWith("docs/")),
    again.slice(0, 6),
  );
  await p.context().close();
}
