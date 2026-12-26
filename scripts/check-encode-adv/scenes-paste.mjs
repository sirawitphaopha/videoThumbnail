// วางคำสั่งของคนอื่นกับดึงค่าที่ฝังในไฟล์ ช่องต้องเติมครบ และบอกว่าอะไรใช้ไม่ได้เพราะอะไรก่อนกดเติม (BUGS ข้อ 1061.5 1075)
import { UI, WIN } from "./names.mjs";

const sim = { seed: [{ file: "main" }] };
/** want คือค่าที่ต้องลงงาน · left คือคำที่ต้องอยู่ในรายการใช้ไม่ได้ พร้อมเหตุผล */
const PASTES = [
  {
    say: "บรรทัด ffmpeg",
    text: 'ffmpeg -i "in 1.mkv" -vf scale=1280:-2 -c:v libx264 -preset slower -crf 17.5 -x264-params aq-mode=3:deblock=-1,-1:psy-rd=1.0,0.15:nosuch=1 -c:a copy out.mkv',
    encoder: "x264",
    crf: 17.5,
    want: { preset: "slower", "aq-mode": "3", deblock: "-1:-1", "psy-rd": "1.0:0.15" },
    left: ["scale", "nosuch", "out.mkv"],
  },
  {
    say: "บรรทัดของ x265",
    text: "x265 --crf 18 --preset slow --no-sao --aq-mode 3 --deblock -1:-1 --bframes 8 -o out.hevc in.y4m",
    encoder: "x265",
    crf: 18,
    want: { preset: "slow", sao: "0", "aq-mode": "3", deblock: "-1:-1", bframes: "8" },
    left: ["out.hevc"],
  },
  {
    say: "ค่าล้วนคั่นด้วย :",
    text: "bframes=6:ref=5:no-sao=1:psy-rdoq=1.5:ref2=1",
    encoder: "x265",
    want: { bframes: "6", ref: "5", "psy-rdoq": "1.5" },
    left: ["ref2"],
  },
  {
    say: "บรรทัดของ SVT-AV1",
    text: "SvtAv1EncApp --preset 4 --crf 24 --film-grain 8 --tune 0 -b out.ivf",
    encoder: "svt-av1",
    crf: 24,
    want: { preset: "4", "film-grain": "8", tune: "0" },
    left: ["out.ivf"],
  },
  {
    say: "ข้อความ Encoding settings ของ MediaInfo",
    text: "cabac=1 / ref=10 / deblock=1:1:1 / analyse=0x3:0x113 / me=umh / subme=8 / psy=1 / psy_rd=0.40:0.00 / mixed_ref=1 / me_range=16 / trellis=2 / 8x8dct=1 / threads=18 / bframes=5 / b_pyramid=2 / b_adapt=1 / direct=3 / weightb=1 / weightp=2 / keyint=250 / keyint_min=24 / scenecut=40 / rc_lookahead=50 / rc=crf / mbtree=1 / crf=16.0 / qcomp=0.60 / qpmin=0 / qpmax=81 / qpstep=4 / ip_ratio=1.40 / aq=3:0.80",
    encoder: "x264",
    crf: 16,
    want: { me: "umh", "aq-mode": "3", "aq-strength": "0.8" },
    left: ["threads"],
  },
];

const openPaste = async (t, text) => {
  await t.page.click(UI.paste);
  await t.page.waitForSelector(UI.pasteDlg);
  if (text !== undefined) await t.page.fill(UI.text, text);
};
const takenNames = (t) =>
  t.enc(() => [...document.querySelectorAll("[data-adv-taken]")].map((x) => x.dataset.advTaken));

export const pasteScenes = [
  {
    name: "วางคำสั่ง",
    weight: 50,
    sim,
    async run(t) {
      await t.open(0);
      await t.full(true);
      for (const p of PASTES)
        await t.part(p.say, async () => {
          await openPaste(t, p.text);
          await t.until((n) => document.querySelectorAll("[data-adv-taken]").length >= n, Object.keys(p.want).length);
          const names = await takenNames(t),
            left = await t.text(UI.left);
          t.check(
            `${p.say} แสดงก่อนใช้ว่าจะเติมอะไร`,
            Object.keys(p.want).every((n) => names.includes(n) || n === "preset"),
            names,
          );
          t.check(
            `${p.say} บอกว่าอะไรใช้ไม่ได้`,
            p.left.every((x) => left.includes(x)),
            left,
          );
          t.check(
            `${p.say} ทุกข้อที่ใช้ไม่ได้มีเหตุผล`,
            await t.enc((css) => [...document.querySelectorAll(css)].every((x) => /[ก-๙]/.test(x.innerText)), UI.left),
            left,
          );
          const bad = await t.enc((css) => window.__measure.layout(css).filter(([, list]) => list.length), UI.pasteDlg);
          t.check(`${p.say} หน้าต่างวางไม่แตก`, !bad.length, bad);
          if (p === PASTES[0]) {
            await t.shot("วางคำสั่ง");
            // เบราว์เซอร์ใส่เส้นดำหนาให้ช่องหลายบรรทัดเอง ช่องอื่นของโปรแกรมเป็นเส้นสีชมพู
            const ring = await t.enc((css) => {
              document.querySelector(css).focus();
              return getComputedStyle(document.querySelector(css)).outlineStyle;
            }, UI.text);
            t.same("ช่องวางไม่มีกรอบดำของเบราว์เซอร์", ring, "none");
          }
          await t.page.click(UI.pasteOk);
          await t.page.waitForSelector(UI.pasteDlg, { state: "detached" });
          await t.settled();
          const { video } = (await t.lastJob()).spec;
          t.same(
            `${p.say} ตัวเข้ารหัส`,
            [video.encoder, await t.page.getAttribute(WIN, "data-codec")],
            [p.encoder, p.encoder],
          );
          if (p.crf) t.same(`${p.say} crf`, video.rate.crf, p.crf);
          const wrong = Object.entries(p.want).filter(([n, v]) => video.params[n] !== v);
          t.check(`${p.say} ช่องเติมครบ ${Object.keys(p.want).length} ค่า`, !wrong.length, {
            ขาด: wrong,
            ได้: video.params,
          });
        });
      await t.part("คำสั่งไปกลับ", async () => {
        const line = await t.settled(),
          before = (await t.lastJob()).spec.video;
        await t.page.click(UI.resetAll);
        await t.settled();
        await openPaste(t, line);
        await t.until(() => document.querySelectorAll("[data-adv-taken]").length > 2);
        await t.page.click(UI.pasteOk);
        t.same("วางคำสั่งของโปรแกรมเองกลับเข้าไป ได้คำสั่งเดิม", await t.settled(), line);
        t.same("ค่าละเอียดเหมือนเดิมทุกตัว", (await t.lastJob()).spec.video.params, before.params);
      });
      await t.part("ข้อความที่ไม่ใช่คำสั่ง", async () => {
        const job = await t.lastJob();
        await openPaste(t, "สวัสดี นี่ไม่ใช่คำสั่ง");
        t.check("บอกว่าอ่านไม่ออก", await t.reads(UI.pasteDlg, /อ่านไม่ออก/, 3000), await t.text(UI.pasteDlg));
        t.check("กดเติมไม่ได้", (await t.page.getAttribute(UI.pasteOk, "aria-disabled")) === "true");
        await t.page.locator(`.dlg:has(${UI.pasteDlg}) button`, { hasText: "ยกเลิก" }).click();
        await t.page.waitForSelector(UI.pasteDlg, { state: "detached" });
        await openPaste(t, "");
        await t.page.keyboard.press("Escape");
        await t.page.waitForSelector(UI.pasteDlg, { state: "detached" });
        t.check("Esc ปิดแค่หน้าต่างวาง หน้าตั้งค่ายังอยู่", (await t.count(WIN)) === 1);
        t.same("ไม่ได้กดเติม ค่าไม่เปลี่ยน", (await t.lastJob()).spec, job.spec);
      });
      await t.part("อ่านคำสั่งล้ม", async () => {
        await t.enc(() => (window.__enc.fails = { venc_parse: "โปรแกรมอ่านคำสั่งไม่สำเร็จ" }));
        await openPaste(t, "--crf 18");
        t.check("บอกเหตุผลที่ล้ม", await t.reads(UI.pasteDlg, /อ่านคำสั่งไม่สำเร็จ/, 3000), await t.text(UI.pasteDlg));
        await t.enc(() => (window.__enc.fails = {}));
        await t.page.keyboard.press("Escape");
      });
      await t.cancel();
    },
  },
  {
    name: "ดึงค่าจากไฟล์",
    weight: 25,
    sim,
    async run(t) {
      await t.open(0);
      await t.full(true);
      const from = async (key) => {
        await t.enc((key) => (window.__encPick = [window.__enc.files[key]?.path ?? key]), key);
        await t.page.click(UI.from);
        await t.page.waitForSelector(UI.pasteDlg);
      };
      await t.part("ไฟล์จาก x264", async () => {
        await from("main");
        await t.until(() => document.querySelectorAll("[data-adv-taken]").length > 3);
        const said = await t.text(UI.pasteDlg);
        const open = (await t.lastJob()).spec.video,
          sent = (await t.calls("venc_embedded")).at(-1)?.args.spec?.video;
        // ในไฟล์ไม่ได้บอกเรื่องพวกนี้ Rust ต้องได้ชุดที่เปิดอยู่ไปเติม ไม่งั้นที่เลือกไว้หาย (BUGS ข้อ 1235)
        t.same(
          "ส่งชุดที่เปิดอยู่ไปให้เติม",
          [sent?.hdr, sent?.device, sent?.keysAtChapters, sent?.encoder],
          [open.hdr, open.device, open.keysAtChapters, open.encoder],
        );
        t.check("บอกตัวเข้ารหัสกับรุ่น", /x264/.test(said) && /165/.test(said), said.slice(0, 200));
        await t.shot("ดึงจากไฟล์");
        await t.page.click(UI.pasteOk);
        await t.settled();
        const { video } = (await t.lastJob()).spec;
        t.same(
          "ได้ตัวเข้ารหัส crf และค่าที่ฝังไว้",
          [video.encoder, video.rate.crf, video.params],
          ["x264", 17.5, { preset: "slow", tune: "animation", "aq-mode": "3", "aq-strength": "0.8" }],
        );
      });
      await t.part("ไฟล์จาก x265", async () => {
        await from("hdr10");
        await t.until(() => document.querySelectorAll("[data-adv-taken]").length > 2);
        await t.page.click(UI.pasteOk);
        await t.settled();
        const { video } = (await t.lastJob()).spec;
        t.same(
          "ได้ x265 crf 16 ปิด SAO",
          [video.encoder, video.rate.crf, video.params],
          ["x265", 16, { preset: "slow", sao: "0" }],
        );
      });
      await t.part("ไฟล์ที่ไม่มีค่าฝัง", async () => {
        const job = await t.lastJob();
        await from("vertical");
        t.check("บอกว่าไม่มีค่าฝังไว้", await t.reads(UI.pasteDlg, /ไม่มีค่าของตัวเข้ารหัส/, 3000), await t.text(UI.pasteDlg));
        t.check("กดเติมไม่ได้", (await t.page.getAttribute(UI.pasteOk, "aria-disabled")) === "true");
        await t.page.keyboard.press("Escape");
        await t.settled();
        t.same("ค่าไม่เปลี่ยน", (await t.lastJob()).spec, job.spec);
      });
      await t.cancel();
    },
  },
];
