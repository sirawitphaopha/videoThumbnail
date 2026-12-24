// ฉากตั้งเวลา จุดพัก เฝ้าโฟลเดอร์ คำสั่งเมื่อเสร็จ ชื่อไฟล์ บรรทัดคำสั่ง และหน้าตา (แผน encode ชั้น 5.4)
import { AUTO } from "./names.mjs";

const PAGE = "[data-encodepage]",
  IN = "D:\\เข้าใหม่",
  TOOL = "D:\\เครื่องมือ\\ส่งไฟล์.exe",
  three = [{ file: "main" }, { file: "main" }, { file: "main" }],
  row = (n) => `[data-enc-row]:nth-of-type(${n})`;

/** ของในแถบล่างอยู่ในจอครบ และยอดรวมไม่ถูกบีบจนอ่านไม่ออก */
const footFits = async (t, when) => {
  const seen = await t.page.evaluate(() => {
    const cut = (e) => e.scrollWidth > e.clientWidth + 1,
      start = document.querySelector("[data-enc-start]").getBoundingClientRect(),
      total = document.querySelector("[data-enc-total]");
    return {
      over: Math.round(start.right - innerWidth),
      cut: total ? [...total.children].filter(cut).map((e) => e.innerText) : [],
    };
  });
  t.check(`${when} ปุ่มเริ่มอยู่ในจอ`, seen.over <= 0, seen);
  t.same(`${when} ยอดรวมกับที่ว่างอ่านได้เต็ม`, seen.cut, []);
};

const timer = {
  name: "ตั้งเวลา",
  weight: 20,
  sim: { seed: three },
  async run(t) {
    await t.part("ตั้งแล้วยกเลิก", async () => {
      await t.tap(AUTO.atOpen);
      await t.poke("ช่องตั้งเวลา", AUTO.atPop);
      await t.type(`${AUTO.atPop} [data-enc-at-h]`, "0");
      await t.page.keyboard.press("Tab");
      t.check("เวลาที่ผ่านไปแล้วบอกว่าเป็นพรุ่งนี้", await t.says(AUTO.atWhen, "พรุ่งนี้"));
      await t.shot("ตั้งเวลา");
      await t.page.keyboard.press("Escape");
      t.check("กด Esc แล้วปิดเฉพาะช่องตั้งเวลา", (await t.gone(AUTO.atPop)) && (await t.has(PAGE)));
      await t.tap(AUTO.atOpen);
      const from = await t.mark();
      await t.tap(AUTO.atGo);
      const { args } = await t.sent("venc_queue_at", from);
      t.check("เวลาที่ส่งอยู่ข้างหน้าไม่เกินหนึ่งวัน", args.at > Date.now() && args.at <= Date.now() + 86_400_000, args);
      t.check("ตั้งแล้วแถบล่างบอกเวลา", await t.says(AUTO.at, ":"));
      await footFits(t, "ตั้งเวลาแล้ว");
      await t.shot("ตั้งเวลาแล้ว");
      await t.tap(AUTO.at);
      t.check("กดอีกครั้งยกเลิก", (await t.has(AUTO.atOpen)) && (await t.enc(() => window.__enc.queue.startAt)) === null);
    });
    await t.part("ถึงเวลา", async () => {
      await t.enc(() => window.__enc.due());
      t.check("ถึงเวลาแล้วเริ่มเอง", await t.until(() => window.__enc.queue.running));
    });
    await t.part("ถึงเวลาแล้วเริ่มไม่ได้", async () => {
      await t.load(three);
      await t.enc(() => {
        window.__enc.queue.missed = { kind: "space", title: "ที่ว่างไม่พอ", detail: ["ไดรฟ์ D เหลือ 1 GB"] };
        window.__enc.changed();
      });
      t.check("ค้างไว้ให้อ่านพร้อมเหตุ", /ที่ว่างไม่พอ/.test(await t.page.getAttribute(AUTO.missed, "title")));
      await footFits(t, "เริ่มเองไม่ได้");
      await t.shot("เริ่มไม่ได้");
      await t.tap(AUTO.missed);
      t.check("กดแล้วรับทราบ", await t.gone(AUTO.missed));
    });
    await t.part("ไม่มีเรื่องที่รอ", async () => {
      await t.load([]);
      t.same("ตั้งเวลาไม่ได้และบอกเหตุ", await t.page.getAttribute(AUTO.atOpen, "title"), "ไม่มีเรื่องที่รอทำ");
    });
  },
};

const halt = {
  name: "จุดพัก",
  weight: 20,
  sim: { seed: three, steps: 4, tick: 40 },
  async run(t) {
    await t.part("ติดไว้หลังเรื่องแรก", async () => {
      await t.tap(`${row(1)} ${AUTO.halt}`);
      t.check(
        "ปุ่มบอกว่าติดอยู่",
        await t.until(
          (css) => document.querySelector(css)?.getAttribute("aria-pressed") === "true",
          `${row(1)} ${AUTO.halt}`,
        ),
      );
      await t.shot("จุดพัก");
      await t.tap("[data-enc-start]");
      t.check(
        "จบเรื่องที่ติดไว้แล้วพัก",
        await t.until(() => {
          const { items, running } = window.__enc.queue;
          return !running && items[0].state === "done" && items[1].state === "wait" && items[2].state === "wait";
        }),
        (await t.items()).map((i) => i.state),
      );
      t.check("จุดพักใช้ครั้งเดียว", !(await t.items())[0].halt);
      await t.tap("[data-enc-start]");
      t.check(
        "กดเริ่มแล้วทำต่อจนครบ",
        await t.until(() => window.__enc.queue.items.every((i) => i.state === "done"), null, 15000),
      );
    });
  },
};

const folders = {
  name: "เฝ้าโฟลเดอร์",
  weight: 25,
  sim: { seed: [], noDir: ["D:\\หาย"] },
  async run(t) {
    await t.part("เพิ่ม", async () => {
      await t.tab("folders", "เฝ้าโฟลเดอร์");
      await t.choose(AUTO.add, IN);
      t.check("ถามก่อนว่าเอาไฟล์ที่มีอยู่แล้วไหม", await t.says(AUTO.ask, IN));
      await t.shot("ถามก่อนเฝ้า");
      const from = await t.mark();
      await t.tap(AUTO.newOnly);
      const { args } = await t.sent("venc_auto_folder", from);
      t.check("เริ่มจากไฟล์ที่มาใหม่", (await t.auto()).folders[0].old === false && args.old === false);
      t.check("ใช้ชุดที่ตั้งอยู่ และยังไม่เริ่มแปลงเอง", !!args.folder.spec && args.folder.start === false);
      t.check("ขึ้นแถว", await t.says(AUTO.row, IN));
    });
    await t.part("ไฟล์เข้า", async () => {
      await t.enc((dir) => window.__enc.arrive(dir, "D:\\หนัง\\main.mkv"), IN);
      t.check("นับไฟล์ที่ใส่คิว", await t.says(AUTO.row, "1 ไฟล์"));
      await t.page.locator(`${AUTO.start} [role="switch"], ${AUTO.start} button`).first().click();
      t.check("เปิดเริ่มแปลงเอง", await t.until(() => window.__enc.auto.folders[0].start === true));
    });
    await t.part("มีปัญหา", async () => {
      await t.enc((dir) => {
        window.__enc.trouble[dir] = "ไม่เจอโฟลเดอร์ ไดรฟ์อาจถูกถอด";
        window.__emit("venc-auto", {
          ...window.__enc.auto,
          folders: window.__enc.auto.folders.map((f) => ({ ...f, trouble: window.__enc.trouble[f.dir] })),
        });
      }, IN);
      t.check("บอกเหตุที่แถว", await t.says(AUTO.trouble, "ไดรฟ์อาจถูกถอด"));
      await t.shot("เฝ้าไม่ได้");
      await t.choose(AUTO.add, "D:\\หาย");
      await t.tap(AUTO.newOnly);
      t.check("โฟลเดอร์ที่ไม่มีจริงเพิ่มไม่ได้", await t.reads("body", /ไม่เจอโฟลเดอร์นี้/));
    });
    await t.part("เลิกเฝ้า", async () => {
      await t.tap(AUTO.remove);
      t.check("แถวหาย", await t.gone(AUTO.row));
    });
  },
};

const command = {
  name: "คำสั่งเมื่อเสร็จ",
  weight: 25,
  sim: { seed: [] },
  async run(t) {
    await t.part("ตั้งและยืนยัน", async () => {
      await t.tab("command", "เมื่อเสร็จ");
      t.check("ปิดไว้เป็นค่าตั้งต้น", !(await t.auto()).command.on);
      t.same("ยังไม่เลือกโปรแกรม เปิดไม่ได้", await t.page.getAttribute(AUTO.enable, "aria-disabled"), "true");
      await t.choose(AUTO.tool, TOOL);
      await t.tap(AUTO.slot("title"));
      const want = `${TOOL} {file} {title}`;
      t.check("คำสั่งเต็มตรงกับที่ตั้ง", await t.says(AUTO.line, want), await t.text(AUTO.line));
      await t.shot("ตั้งคำสั่ง");
      await t.tap(AUTO.enable);
      t.check("หน้าต่างยืนยันแสดงคำสั่งเต็ม", await t.says(AUTO.seen, want));
      t.same("ปุ่มตั้งต้นคือยกเลิก", await t.enc(() => document.activeElement?.hasAttribute("data-auto-yes")), false);
      await t.shot("ยืนยันคำสั่ง");
      await t.tap(AUTO.no);
      t.check("ยกเลิกแล้วไม่เปิด", !(await t.auto()).command.on);
      await t.tap(AUTO.enable);
      await t.tap(AUTO.yes);
      t.check("ยืนยันแล้วเปิดใช้", (await t.has(AUTO.live)) && (await t.auto()).command.on);
    });
    await t.part("แก้หลังเปิด", async () => {
      await t.tap(AUTO.slot("folder"));
      t.check("แก้แล้วต้องยืนยันใหม่", await t.says(AUTO.enable, "เปลี่ยนเป็นคำสั่งนี้"));
      await t.tap(AUTO.slot("")); // ช่องพิมพ์เอง
      await t.type(AUTO.arg(3), "{done}");
      t.check("ช่องที่ใช้กับแบบนี้ไม่ได้บอกเหตุ", await t.says(AUTO.why, "{done}"));
      await t.tap(AUTO.off);
      t.check("ปิดได้เลยไม่ต้องยืนยัน", await t.until(() => !window.__enc.auto.command.on));
    });
  },
};

const naming = {
  name: "ชื่อไฟล์",
  weight: 15,
  sim: { seed: [] },
  async run(t) {
    await t.part("แม่แบบ", async () => {
      await t.tab("name", "ชื่อไฟล์");
      await t.type(AUTO.rule, "{preset}\\{title} {res}");
      t.check("ตัวอย่างเปลี่ยนตาม", await t.says(AUTO.sample, "1080p.mkv"), await t.text(AUTO.sample));
      await t.shot("แม่แบบชื่อ");
      await t.tap(AUTO.ruleSave);
      t.check(
        "บันทึกแล้วลงค่าตั้ง",
        await t.until(() => window.__enc.settings.encode.nameRule === "{preset}\\{title} {res}"),
      );
      await t.type(AUTO.rule, "..\\{name}");
      t.check("แม่แบบที่ออกนอกที่เก็บถูกบอก", await t.says(AUTO.ruleBad, "นอกที่เก็บ"));
      t.same("บันทึกไม่ได้", await t.page.getAttribute(AUTO.ruleSave, "aria-disabled"), "true");
    });
    await t.part("บรรทัดคำสั่ง", async () => {
      await t.tab("line", "บรรทัดคำสั่ง");
      t.check("มีตัวอย่างสามแบบ", (await t.count(AUTO.cmd)) === 3);
      await t.shot("บรรทัดคำสั่ง");
    });
  },
};

const look = ({ w, h, tone }) => ({
  name: `หน้าตา ${w} ${tone ? "มืด" : "สว่าง"}`,
  weight: 15,
  sim: {
    tone: tone ?? null,
    seed: three,
    auto: {
      folders: [
        {
          id: "w1",
          dir: IN,
          sub: true,
          out: "",
          preset: "",
          presetName: "Matroska H.265 HQ",
          on: true,
          start: true,
          added: 1234,
        },
        {
          id: "w2",
          dir: `${IN}\\ชื่อโฟลเดอร์ที่ยาวมากจนไม่พอหนึ่งบรรทัดของหน้าต่างนี้แน่นอน`,
          sub: false,
          out: "E:\\",
          preset: "",
          presetName: "",
          on: false,
          start: false,
          added: 0,
        },
      ],
      command: { on: true, tool: TOOL, args: ["{file}", "{title}"], when: "each" },
    },
  },
  async run(t) {
    const label = `${w}-${tone ? "มืด" : "สว่าง"}`;
    await t.page.setViewportSize({ width: w, height: h });
    await t.part("แถบบนกับแถบล่าง", async () => {
      await t.enc(() => {
        window.__enc.queue.startAt = Date.now() + 5 * 3600_000 + 180_000;
        window.__enc.changed();
      });
      await t.has(AUTO.at);
      await footFits(t, label);
      await t.layout(`หน้า encode ${label}`, PAGE);
      await t.shot(`หน้า-${label}`);
    });
    for (const [name, words] of [
      ["folders", "เฝ้าโฟลเดอร์"],
      ["command", "เมื่อเสร็จ"],
      ["name", "ชื่อไฟล์"],
      ["line", "บรรทัดคำสั่ง"],
    ])
      await t.part(words, async () => {
        await t.tab(name, words);
        if (name === "command") {
          await t.has(AUTO.line);
          const line = await t.page.innerText(AUTO.line);
          t.check("คำสั่งเต็มไม่ว่าง", line.includes("{file}"), line);
        }
        if (name === "folders") {
          const cut = await t.page.$$eval(
            "[data-auto-preset]",
            (all) => all.filter((e) => e.scrollWidth > e.clientWidth).length,
          );
          t.same("ชื่อชุดของทุกโฟลเดอร์อ่านได้เต็ม", cut, 0);
        }
        await t.layout(`${words} ${label}`, ".dlg");
        await t.shot(`${words}-${label}`);
      });
  },
});

export const scenes = [
  timer,
  halt,
  folders,
  command,
  naming,
  look({ w: 1280, h: 800 }),
  look({ w: 1280, h: 800, tone: "night" }),
  look({ w: 2560, h: 1440 }),
  look({ w: 2560, h: 1440, tone: "night" }),
];
