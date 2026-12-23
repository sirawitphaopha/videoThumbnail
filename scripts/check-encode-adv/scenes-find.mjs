// ไปให้ถึงช่อง ค้นไทยกับอังกฤษ กดชิ้นในคำสั่ง ดูเฉพาะที่แก้ สวิตช์ Show Advanced Settings คัดลอกคำสั่ง (BUGS ข้อ 1061.5 1075)
import { FIELDS } from "../check-encode/adv-data.mjs";
import { DLG, TABS, TAB_NAME, UI, WIN } from "./names.mjs";

const one = { seed: [{ file: "main" }] };

/** พิมพ์แล้วต้องพาไปช่องไหน · เจอหลายช่อง ใช้ช่องไหนก็ได้ในกลุ่มที่คำนั้นอยู่จริง */
const SEARCH = [
  { text: "bframes", to: "bframes", tab: "frame", say: "ชื่อค่าเต็ม" },
  { text: "psy-rdoq", to: "psy-rdoq", tab: "analysis", say: "ชื่อค่าที่มีขีด" },
  { text: "psyrdoq", to: "psy-rdoq", tab: "analysis", say: "ลืมใส่ขีด" },
  { text: "MAX-CLL", to: "max-cll", tab: "misc", say: "ตัวพิมพ์ใหญ่" },
  { text: "ฉากตัด", like: /ฉากตัด/, say: "คำไทยในความหมาย" },
  { text: "แม่สี", to: "colorprim", tab: "misc", say: "คำไทยตรงกับช่องเดียว" },
  { text: "ิดพฟทำห", to: "bframes", tab: "frame", say: "ลืมสลับแป้นพิมพ์" },
];

const landed = (t) =>
  t.enc(() => {
    const row = document.querySelector("[data-adv-list] [data-lit]");
    return (
      row && {
        name: row.dataset.advF ?? row.dataset.advOwn,
        ...window.__adv.state(`[data-adv-f="${row.dataset.advF}"]`),
      }
    );
  });

export const findScenes = [
  {
    name: "ค้นหาแล้วไปถึงช่อง",
    weight: 40,
    sim: one,
    async run(t) {
      await t.open(0);
      await t.full(true);
      for (const { text, to, tab, like, say } of SEARCH)
        await t.part(`ค้น ${text}`, async () => {
          await t.page.fill(UI.search, text);
          await t.until(() => {
            const row = document.querySelector("[data-adv-list] [data-lit]");
            return (
              row && !row.hasAttribute("data-far") && window.__adv.state(`[data-adv-f="${row.dataset.advF}"]`)?.inView
            );
          });
          const at = await landed(t);
          if (to) t.same(`${say} “${text}” พาไปที่ ${to}`, at?.name, to);
          else {
            const f = FIELDS.x265.fields.find((x) => x.name === at?.name);
            t.check(`${say} “${text}” พาไปช่องที่มีคำนี้`, like.test([f?.what, f?.tip, f?.group].join(" ")), at?.name);
          }
          t.check(`${say} แถวอยู่ในกล่องที่มองเห็นและเน้นไว้`, at?.inView && at.lit, at);
          if (tab) t.check(`${say} แท็บเปลี่ยนเป็น ${TAB_NAME[tab]}`, await t.count(`${UI.tab(tab)}[aria-selected=true]`));
          t.check(`${say} แป้นยังอยู่ในช่องค้นหา`, await t.enc((css) => document.activeElement?.matches(css), UI.search));
        });
      await t.shot("ค้นหา", DLG);
      await t.part("ไล่ทีละช่องที่เจอ", async () => {
        await t.page.fill(UI.search, "qp");
        const first =
          (await t.until(() => document.querySelector("[data-adv-list] [data-lit]"))) && (await landed(t))?.name;
        await t.page.press(UI.search, "Enter");
        await t.until((was) => document.querySelector("[data-adv-list] [data-lit]")?.dataset.advF !== was, first);
        const second = (await landed(t))?.name;
        t.check("Enter ไปช่องถัดไป", second && second !== first, { first, second });
        await t.page.press(UI.search, "Shift+Enter");
        t.check(
          "Shift+Enter ย้อนกลับ",
          await t.until((was) => document.querySelector("[data-adv-list] [data-lit]")?.dataset.advF === was, first),
        );
        await t.page.click(UI.step(1));
        t.check(
          "ปุ่มถัดไปไปช่องเดียวกับ Enter",
          await t.until((was) => document.querySelector("[data-adv-list] [data-lit]")?.dataset.advF === was, second),
        );
        await t.page.click(UI.step(-1));
        t.check("บอกว่าอยู่ช่องที่เท่าไหร่จากกี่ช่อง", /1 จาก \d+/.test(await t.text(UI.find)), await t.text(UI.find));
      });
      await t.part("ค้นไม่เจอ", async () => {
        await t.page.fill(UI.search, "ไม่มีคำนี้แน่นอน");
        t.check("บอกว่าไม่เจอ", await t.reads(UI.find, /ไม่เจอ|ไม่พบ/, 2000), await t.text(UI.find));
        await t.page.fill(UI.search, "");
      });
      await t.cancel();
    },
  },
  {
    name: "สวิตช์แสดงทุกค่า",
    weight: 20,
    sim: one,
    async run(t) {
      await t.open(0);
      t.same("เปิดครั้งแรก สวิตช์ปิดอยู่", await t.page.getAttribute(UI.full, "aria-checked"), "false");
      t.same(
        "ปิดสวิตช์เห็นแค่แท็บ Main",
        await t.enc(() => [...document.querySelectorAll("[data-adv-tab]")].map((x) => x.dataset.advTab)),
        ["main"],
      );
      await t.shot("ปิดสวิตช์", DLG);
      await t.full(true);
      t.same(
        "เปิดแล้วครบห้าแท็บชื่อเดิมของ MeGUI",
        await t.enc(() => [...document.querySelectorAll("[data-adv-tab]")].map((x) => x.dataset.advTab)),
        TABS,
      );
      const words = await t.text("[data-adv-tab]");
      t.check(
        "ชื่อแท็บเป็นภาษาอังกฤษตามเดิม",
        TABS.every((x) => words.includes(TAB_NAME[x])),
        words,
      );
      await t.cancel();
      await t.open(0);
      t.same("ปิดเปิดหน้าต่างแล้วสวิตช์ยังจำ", await t.page.getAttribute(UI.full, "aria-checked"), "true");
      await t.cancel();
      await t.reopen();
      await t.open(0);
      t.same("ปิดเปิดโปรแกรมแล้วสวิตช์ยังจำ", await t.page.getAttribute(UI.full, "aria-checked"), "true");
      await t.full(false);
      await t.part("ค้นช่องที่ซ่อนอยู่", async () => {
        await t.page.fill(UI.search, "bframes");
        t.check(
          "ช่องอยู่แท็บที่ซ่อน เปิดสวิตช์แล้วพาไปให้",
          await t.until(() => window.__adv.state('[data-adv-f="bframes"]')?.inView),
        );
        await t.page.fill(UI.search, "");
      });
      await t.cancel();
    },
  },
  {
    name: "ดูเฉพาะค่าที่แก้",
    weight: 20,
    sim: one,
    async run(t) {
      await t.open(0);
      await t.full(true);
      await t.tab("frame");
      await t.type(UI.row("bframes"), "8");
      await t.type(UI.row("ref"), "5");
      await t.tab("analysis");
      await t.set(t.field("x265", "rect"), { value: "0" });
      await t.settled();
      const names = () =>
        t.enc(() => [...document.querySelectorAll("[data-adv-list] [data-adv-f]")].map((r) => r.dataset.advF).sort());
      await t.page.click(UI.only);
      await t.page.waitForSelector(`${UI.only}[aria-pressed=true]`);
      const shown = await names();
      t.check("เหลือเฉพาะช่องที่แก้", shown.includes("rect") && !shown.includes("amp"), shown);
      await t.tab("frame");
      t.same("แท็บ Frame-Type เหลือสองช่องที่แก้", await names(), ["bframes", "ref"]);
      t.same(
        "ตัวเลขบนแท็บ",
        [await t.enc(() => window.__adv.count("frame")), await t.enc(() => window.__adv.count("analysis"))],
        [2, 1],
      );
      await t.shot("ดูเฉพาะที่แก้", DLG);
      await t.tab("misc");
      t.check("แท็บที่ไม่ได้แก้บอกว่าไม่มี ไม่ใช่หน้าเปล่า", /[ก-๙]/.test(await t.text(UI.list)), await t.text(UI.list));
      await t.page.click(`${UI.list} button`);
      t.check("ปุ่มในหน้าว่างพาไปแท็บที่แก้ไว้", (await t.count(`${UI.tab("frame")}[aria-selected=true]`)) === 1);
      await t.page.click(UI.only);
      t.check("กดอีกครั้งกลับมาครบ", (await names()).length > 30);
      await t.page.click(UI.resetAll);
      await t.settled();
      t.same(
        "คืนทั้งหมดแล้วไม่มีช่องไหนนับว่าแก้",
        await t.enc((tabs) => tabs.map((x) => window.__adv.count(x)), TABS),
        [0, 0, 0, 0, 0],
      );
      await t.cancel();
    },
  },
  {
    name: "คำสั่งด้านล่าง",
    weight: 40,
    sim: one,
    async run(t) {
      await t.enc(() => {
        Object.defineProperty(navigator, "clipboard", {
          configurable: true,
          value: { writeText: async (x) => void (window.__copied = x) },
        });
      });
      await t.open(0);
      const first = await t.settled(),
        job = await t.lastJob(),
        item = (await t.items())[0];
      t.same("เปิดแล้วไม่แตะอะไร งานเหมือนในคิวทุกช่อง", job, item.job);
      t.same(
        "เปิดแล้วไม่แตะอะไร คำสั่งตรงกับ venc_command",
        first,
        await t.enc((job) => window.__TAURI_INTERNALS__.invoke("venc_command", { job }), item.job),
      );
      await t.full(true);
      await t.tab("analysis");
      await t.type(UI.row("subme"), "5");
      await t.tab("rate");
      await t.type(UI.row("qcomp"), "0.7");
      await t.settled();
      for (const [chip, row, tab] of [
        ["subme", UI.row("subme"), "analysis"],
        ["qcomp", UI.row("qcomp"), "rate"],
        ["crf", UI.row("crf"), "main"],
        ["bits", UI.row("output-depth"), "main"],
        ["preset", UI.row("preset"), "main"],
        ["aq-mode", UI.row("aq-mode"), "rate"],
      ])
        await t.part(`กดชิ้น ${chip}`, async () => {
          await t.tab("misc");
          await t.page.click(UI.chip(chip));
          const ok = await t.until((css) => window.__adv.state(css)?.inView && window.__adv.state(css).lit, row, 4000);
          t.check(
            `กด ${chip} ในคำสั่งแล้วไปถึงช่องในแท็บ ${TAB_NAME[tab]}`,
            ok && (await t.count(`${UI.tab(tab)}[aria-selected=true]`)) === 1,
          );
        });
      await t.shot("กดชิ้นในคำสั่ง", DLG);
      await t.part("กดชิ้นตัวเข้ารหัส", async () => {
        await t.page.click(UI.chip("encoder"));
        t.check(
          "กด -c:v แล้วไปที่ช่องเลือกตัวเข้ารหัส",
          await t.enc((css) => !!document.activeElement?.closest(css), UI.codec),
        );
        await t.page.keyboard.press("Escape");
        if (!(await t.count(WIN)) || (await t.count(UI.leaveStay))) await t.page.click(UI.leaveStay).catch(() => {});
      });
      await t.part("คัดลอก", async () => {
        await t.page.click(UI.copy);
        t.check("บอกว่าคัดลอกแล้ว", await t.reads(UI.copy, /แล้ว/, 2000), await t.text(UI.copy));
        t.same("ข้อความที่คัดลอกตรงกับคำสั่ง", await t.enc(() => window.__copied), await t.settled());
      });
      await t.part("คำสั่งยาวเลื่อนในกรอบตัวเอง", async () => {
        await t.page.fill(UI.extra, `-metadata ก=${"ยาว".repeat(400)}`);
        await t.settled();
        const [box, dlg] = await t.enc(
          ([a, b]) => [a, b].map((css) => document.querySelector(css).getBoundingClientRect().height),
          [UI.cmd, WIN],
        );
        t.check("กรอบคำสั่งไม่ดันหน้าต่าง", box < 200 && dlg <= 800, { box, dlg });
        await t.page.fill(UI.extra, "");
        await t.settled();
      });
      await t.cancel();
    },
  },
  {
    name: "คำสั่งมาช้าและผิดพลาด",
    weight: 20,
    sim: one,
    async run(t) {
      await t.open(0);
      await t.full(true);
      await t.tab("frame");
      await t.part("คำตอบเก่ามาทีหลัง", async () => {
        await t.enc(() => (window.__enc.partsWaits = [1500, 20]));
        await t.type(UI.row("ref"), "4");
        await t.until(() => !window.__enc.partsWaits.includes(1500));
        await t.type(UI.row("ref"), "6");
        await t.page.waitForTimeout(2000);
        t.check("คำสั่งบนจอเป็นของค่าล่าสุด", (await t.settled()).includes("ref=6"), await t.text(UI.chip("ref")));
      });
      await t.part("พิมพ์รัว", async () => {
        const at = await t.mark();
        await t.reach(UI.row("bframes"));
        await t.page.locator(`${UI.row("bframes")} input`).pressSequentially("1", { delay: 20 });
        for (const n of ["2", "3", "4", "5", "6", "7"]) await t.type(UI.row("bframes"), n);
        await t.settled();
        const asked = (await t.calls("venc_command_parts", at)).length;
        t.check("พิมพ์รัวเจ็ดครั้ง ถามคำสั่งไม่เกินสามครั้ง", asked <= 3, asked);
      });
      await t.part("ต่อคำสั่งไม่ได้", async () => {
        await t.enc(() => (window.__enc.fails = { venc_command_parts: "อ่านไฟล์ต้นฉบับไม่ได้" }));
        await t.type(UI.row("ref"), "5");
        t.check(
          "บอกเหตุผลในกรอบคำสั่ง ไม่ค้างคำสั่งเก่า",
          await t.reads(UI.cmd, /อ่านไฟล์ต้นฉบับไม่ได้/, 4000),
          await t.text(UI.cmd),
        );
        await t.enc(() => (window.__enc.fails = {}));
        await t.type(UI.row("ref"), "3");
        t.check("ใช้ได้แล้วคำสั่งกลับมา", (await t.settled()).includes("ref=3"));
      });
      await t.cancel();
    },
  },
];
