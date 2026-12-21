// ตัวตรวจหน้าเฟรมในโปรแกรมจริง ส่วนที่ต้องใช้คลังของชั้นวาง (BUGS ข้อ 170.2 ⑧ ⑨ ⑩ · 170.8 ② ③ ⑤ ส่วนที่ทำเองได้)
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-framegrab-real2.mjs
// ตั้งโฟลเดอร์หนังชั่วคราวเป็น D:\dev\tmp\ชั้นเทสเฟรมคลัง (สำเนาหนังทดสอบ ชื่อซ้ำ .mkv กับ .mp4 และหนัง HDR10 สั้น) แล้วคืนโฟลเดอร์เดิมตอนจบ
// ไม่แตะไฟล์หนังจริง · ความดังศูนย์ · ไม่แตะคลิปบอร์ด
import { mkdirSync, copyFileSync, rmSync, readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { connect, sleep } from "./lib/cdp-client.mjs";

const SRC = "D:/movie-shelf/test-media/สร้าง/แก้ซับ";
const DIR = "D:/dev/tmp/ชั้นเทสเฟรมคลัง";
const win = (p) => p.split("/").join("\\");
const BASE = "ฉากตัด (2025)";
rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });
copyFileSync(`${SRC}/${BASE}.mkv`, `${DIR}/${BASE}.mkv`);
copyFileSync(`${SRC}/${BASE}.th.ass`, `${DIR}/${BASE}.th.ass`);
copyFileSync(`${SRC}/${BASE}.mkv`, `${DIR}/${BASE}.mp4`);
const HDR_SRC = "D:/dev/tmp/ชั้นเทสHDR/smpte2084.mkv";
if (existsSync(HDR_SRC)) copyFileSync(HDR_SRC, `${DIR}/หนัง HDR (2025).mkv`);

const c = await connect();
const ev = (f, ...a) => c.evaluate(`(${f})(${a.map((x) => JSON.stringify(x)).join(",")})`);
const inv = (cmd, args = {}) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`);
let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) {
    pass++;
    console.log("✅ " + name);
  } else {
    fail++;
    console.log("❌ " + name + (info ? "  →  " + info : ""));
  }
};
const waitFor = async (f, ms = 20000, ...a) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (await ev(f, ...a).catch(() => false)) return true;
    await sleep(150);
  }
  return false;
};
const nav = (t) =>
  ev(
    (t) =>
      [...document.querySelectorAll("[data-navbar] button")]
        .find((x) => x.querySelector(".navtxt")?.textContent.trim() === t)
        ?.click(),
    t,
  );
const scan = async (want) => {
  await inv("scan_library");
  for (let i = 0; i < 120; i++) {
    const r = await inv("get_library");
    if (!r.scanning && want(r.movies)) return r.movies;
    await sleep(400);
  }
  return (await inv("get_library")).movies;
};
const magic = (p) => {
  const s = readFileSync(p).subarray(0, 16).toString("latin1");
  return s.slice(4, 8) === "ftyp" ? "heic" : s.charCodeAt(0) === 0x89 ? "png" : "?";
};
const keyS = async () => {
  await c.send("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "s",
    code: "KeyS",
    windowsVirtualKeyCode: 83,
    text: "s",
    unmodifiedText: "s",
  });
  await c.send("Input.dispatchKeyEvent", { type: "keyUp", key: "s", code: "KeyS", windowsVirtualKeyCode: 83 });
};
const setIn = (sel, v) =>
  ev(
    (sel, v) => {
      const el = document.querySelector(sel);
      const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      s.call(el, v);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      return el.value;
    },
    sel,
    v,
  );
const saveNow = async () => {
  await ev(() => {
    window.__lastGrabSave = null;
  });
  await c.click("[data-gvsave]");
  await waitFor(() => !!window.__lastGrabSave || !!document.querySelector("[data-clash-ask], [data-hdr-ask]"), 30000);
  return ev(() => window.__lastGrabSave?.[0] ?? null);
};
const pickFmt = async (label) => {
  await c.click("[data-gview] [data-gfmt] .dd");
  await sleep(300);
  await ev(
    (l) =>
      [...document.querySelectorAll("[role=option], .ddopt")].find((x) => x.textContent.trim().startsWith(l))?.click(),
    label,
  );
  await sleep(400);
};

const before = await inv("get_settings");
try {
  // PNG 16 บิตเก็บสี HDR ครบในตัว โปรแกรมไม่ถาม (lib/hdrAsk.ts richDecide) ปิดไว้ระหว่างตรวจหน้าต่างถาม
  await inv("set_settings", {
    patch: { folders: [win(DIR)], frameImg: { ...before.settings.frameImg, png16: false } },
  });
  const ms = await scan((ms) => ms.filter((m) => m.path.startsWith(win(DIR))).length >= 3);
  const mkv = ms.find((m) => m.path.endsWith(`${BASE}.mkv`)),
    hdr = ms.find((m) => /HDR/.test(m.path));
  check(
    "เตรียม คลังเห็นหนังทดสอบชื่อซ้ำทั้งสองไฟล์และหนัง HDR",
    !!mkv && ms.some((m) => m.path.endsWith(`${BASE}.mp4`)) && !!hdr,
    ms.map((m) => m.path).join(" | "),
  );
  await c.evaluate(
    `localStorage.setItem("watch-vol","0"); localStorage.setItem("grab-div","1"); location.reload(); true`,
  );
  await sleep(2500);
  await waitFor(() => !!document.querySelector("[data-navbar]"));

  const openGrab = async (path, id) => {
    await nav("ดูหนัง");
    await sleep(400);
    await ev((m, id) => window.__watchOpen(m, id, 2000), path, id);
    // ปุ่มต้องมีอยู่จริงก่อน แถบปุ่มไม่วาดจนตารางเฟรมโหลดเสร็จ (เดิมเช็กแค่ไม่ใช่ "true" ปุ่มยังไม่มีก็ผ่านทันที)
    await waitFor(() => {
      const b = document.querySelector("[data-wplay]");
      return !!b && b.getAttribute("aria-disabled") !== "true";
    }, 30000);
    await c.click("[data-wgrab]");
    await waitFor(() => !!document.querySelector("[data-rangedlg] [data-range-a]"), 8000);
    await setIn("[data-range-a]", "0:01");
    await setIn("[data-range-b]", "0:03");
    await sleep(300);
    await c.click("[data-rangego]");
    await sleep(400);
    await waitFor(() => !window.__grab().thumbBusy && Object.keys(window.__grab().thumbs).length > 0, 30000);
    return ev(() =>
      Object.keys(window.__grab().thumbs)
        .map(Number)
        .sort((a, b) => a - b),
    );
  };
  const view = async (n) => {
    await ev((n) => window.__setGrab({ view: n }), n);
    return waitFor(() => document.querySelector("[data-gvimg]")?.dataset.gvimg === "full", 30000);
  };

  // ---------- 170.8 ② หนังชื่อซ้ำในโฟลเดอร์เดียวกัน บันทึกไม่ได้ เปลี่ยนชื่อแล้วไฟล์กับโฟลเดอร์ frames ตาม ----------
  let keys = await openGrab(mkv.path, mkv.id);
  await view(keys[5]);
  await pickFmt("PNG");
  const s0 = await saveNow();
  const rows = await ev(() =>
    [...document.querySelectorAll("[data-clash-row]")].map(
      (x) => x.dataset.clashRow + ":" + (x.querySelector("[data-clash-rename]")?.getAttribute("aria-disabled") ?? "on"),
    ),
  );
  check(
    "170.8 ② หนังชื่อซ้ำ (.mkv กับ .mp4) กดบันทึกขึ้นหน้าต่างชื่อซ้ำ ไม่บันทึก",
    !s0 && rows.length >= 2,
    JSON.stringify({ s0, rows }),
  );
  await c.click("[data-clash-row=self] [data-clash-rename]");
  await sleep(400);
  const NEW = "ฉากตัด ชื่อใหม่ (2025)";
  await setIn("[data-rename-ask] [data-rename] input", NEW);
  await sleep(300);
  await c.click("[data-rename-ask] [data-rename] input");
  await c.key("Enter");
  await waitFor(
    () => !document.querySelector("[data-clash-ask]") && !document.querySelector("[data-rename-ask]"),
    15000,
  );
  const mv = await ev(() => window.__grab().movie);
  check(
    "170.8 ② เปลี่ยนชื่อในหน้าต่าง ไฟล์หนังบนดิสก์เปลี่ยนชื่อ หน้าเฟรมตามชื่อใหม่",
    existsSync(`${DIR}/${NEW}.mkv`) && !existsSync(`${DIR}/${BASE}.mkv`) && String(mv).endsWith(`${NEW}.mkv`),
    String(mv),
  );
  // หนังที่เปิดอยู่ในหน้าดูหนัง (เปิดที่ 2 วินาที) ต้องปิดไฟล์แล้วเปิดใหม่ด้วยชื่อใหม่ที่เวลาเดิม
  const w1 = await ev(() => {
    const w = window.__watch();
    return { movie: w.movie, pos: w.posMs, start: w.startMs, load: w.load };
  });
  check(
    "170.8 ② หลังเปลี่ยนชื่อ หน้าดูหนังเปิดไฟล์ชื่อใหม่ที่เวลาเดิม",
    String(w1.movie).endsWith(`${NEW}.mkv`) && Math.abs((w1.start || w1.pos) - 2000) < 300,
    JSON.stringify(w1),
  );
  await view(keys[5]);
  const s1 = await saveNow();
  check(
    "170.8 ② เปลี่ยนชื่อแล้วบันทึกได้ ลงโฟลเดอร์ <ชื่อใหม่> frames",
    s1?.status === "saved" && s1.path.replace(/\\/g, "/").includes(`${DIR}/${NEW} frames/`),
    JSON.stringify(s1),
  );

  // ---------- 170.2 ⑧ กับ 170.8 ③ ซับในภาพขยาย ชื่อไฟล์ sub tha และ (2) ----------
  await view(keys[30]);
  await c.click("[data-gvimg]");
  await keyS();
  await sleep(1500);
  const sub1 = await ev(() => ({
    id: window.__grab().subTrack,
    ov: (() => {
      const i = document.querySelector("[data-gvsub]");
      return i ? i.naturalWidth : -1;
    })(),
    err: document.querySelector("[data-gvsuberr]")?.textContent ?? "",
  }));
  check("170.2 ⑧ กด S เปิดซับในภาพขยาย ภาพซับขึ้นทับเฟรม", !!sub1.id && sub1.ov > 0 && !sub1.err, JSON.stringify(sub1));
  const a1 = await saveNow();
  check(
    "170.8 ③ บันทึกพร้อมซับไทย ชื่อไฟล์ต่อท้าย sub tha",
    a1?.status === "saved" && a1.path.endsWith(" sub tha.png"),
    JSON.stringify(a1),
  );
  const ids = ["f:2", "f:3", "f:4"].filter((x) => x !== sub1.id);
  let a2 = null;
  for (const id of ids) {
    await ev((id) => window.__setGrab({ subTrack: id }), id);
    await sleep(1200);
    if (await ev(() => !!document.querySelector("[data-gvsub]") && !document.querySelector("[data-gvsuberr]"))) {
      a2 = await saveNow();
      if (a2?.status === "saved") break;
    }
  }
  check(
    "170.8 ③ ซับไทยอีกแทร็ก ชื่อไฟล์เป็น sub tha (2) ไม่ทับภาพเดิม",
    a2?.status === "saved" && a2.path.endsWith(" sub tha (2).png"),
    JSON.stringify(a2),
  );
  await ev(() => window.__setGrab({ subTrack: null }));
  await sleep(300);

  // ---------- 170.2 ⑩ หัวใจ ----------
  await view(keys[12]);
  await c.click("[data-gvlike]");
  await sleep(1200);
  const lib = await inv("get_library");
  const me = lib.movies.find((m) => m.path.endsWith(`${NEW}.mkv`));
  check("170.2 ⑩ กดหัวใจแล้วคลังจดเฟรมที่ชอบของเรื่องนั้น", !!me && (me.likes?.length ?? 0) >= 1, JSON.stringify(me?.likes));
  await nav("ชั้นวางหนัง");
  await sleep(1500);
  // ป้ายหัวใจ LikeMark (shelf/common.tsx) มี data-likeb เป็นจำนวนเฟรมที่ชอบ · หาเฉพาะในการ์ดที่ชื่อเรื่องตรง
  const heart = await ev((n) => {
    const all = [...document.querySelectorAll("[data-likeb]")];
    const mine = all.filter((x) => (x.closest("[data-movie], .book, tr")?.textContent ?? "").includes(n));
    return { all: all.length, mine: mine.map((x) => x.dataset.likeb), title: mine[0]?.title ?? "" };
  }, "ชื่อใหม่");
  check(
    "170.2 ⑩ ชั้นวางขึ้นป้ายหัวใจพร้อมจำนวนที่การ์ดของเรื่องนั้น",
    heart.mine.length >= 1 && Number(heart.mine[0]) === (me?.likes?.length ?? -1),
    JSON.stringify(heart),
  );

  // ---------- 170.2 ⑨ ส่งเฟรมไปเป็นปก ----------
  keys = await openGrab(win(`${DIR}/${NEW}.mkv`), me?.id ?? null);
  await view(keys[8]);
  await c.click("[data-gvcover]");
  const crop = await waitFor(() => !!document.querySelector("[data-crop]"), 20000);
  check("170.2 ⑨ ส่งเฟรมไปเป็นปก เข้าหน้าใส่โปสเตอร์พร้อมหน้าครอป", crop);
  await c.key("Escape");
  await sleep(600);

  // ---------- 170.8 ⑤ หนัง HDR ในโปรแกรมจริง ----------
  if (hdr) {
    keys = await openGrab(hdr.path, hdr.id);
    const sat = await ev(
      (n) =>
        new Promise((ok) => {
          const u = window.__grab().thumbs[n];
          const im = new Image();
          im.onload = () => {
            const cv = document.createElement("canvas");
            cv.width = im.width;
            cv.height = im.height;
            const x = cv.getContext("2d");
            x.drawImage(im, 0, 0);
            const d = x.getImageData(0, 0, cv.width, cv.height).data;
            let s = 0,
              k = 0;
            for (let i = 0; i < d.length; i += 16) {
              const mx = Math.max(d[i], d[i + 1], d[i + 2]),
                mn = Math.min(d[i], d[i + 1], d[i + 2]);
              if (mx > 20) {
                s += (mx - mn) / mx;
                k++;
              }
            }
            ok(k ? s / k : 0);
          };
          im.src = u;
        }),
      keys[3],
    );
    check("170.8 ⑤ ภาพเล็กของหนัง HDR สีไม่ซีด (ความสดของสีเฉลี่ยมากกว่า 0.45)", sat > 0.45, sat.toFixed(3));
    await view(keys[3]);
    await pickFmt("PNG");
    const h0 = await saveNow();
    const ask = await ev(() => !!document.querySelector("[data-hdr-ask]"));
    check("170.8 ⑤ บันทึกหนัง HDR ขึ้นหน้าต่างถามว่าเปลี่ยนเป็น HEIC ไหม", ask && !h0, JSON.stringify(h0));
    await c.click("[data-hdr-heic]");
    await waitFor(() => !!window.__lastGrabSave, 30000);
    const h1 = await ev(() => window.__lastGrabSave?.[0] ?? null);
    let info = "";
    if (h1?.path && existsSync(h1.path)) {
      try {
        info = execFileSync("D:/movie-shelf/src-tauri/tools/ffprobe.exe", [
          "-v",
          "error",
          "-select_streams",
          "v:0",
          "-show_entries",
          "stream=pix_fmt,color_transfer,color_primaries",
          "-of",
          "csv=p=0",
          h1.path,
        ])
          .toString()
          .trim();
      } catch (e) {
        info = "ffprobe อ่านไม่ได้ " + String(e).slice(0, 80);
      }
    }
    console.log("   ข้อมูลไฟล์ที่บันทึก", h1?.path ?? "", "·", info, "· ความสดของสีภาพเล็ก", sat.toFixed(3));
    check(
      "170.8 ⑤ ตอบเปลี่ยนเป็น HEIC ได้ไฟล์ HEIC 10 บิตพร้อมข้อมูลสี HDR",
      h1?.status === "saved" && magic(h1.path) === "heic" && /10/.test(info) && /2084|2020/.test(info),
      JSON.stringify(h1) + " " + info,
    );
    await ev(() => {
      window.__lastGrabSave = null;
    });
  } else check("170.8 ⑤ หนัง HDR ในโปรแกรมจริง", false, "ไม่มีไฟล์ทดสอบ HDR ใน D:\\dev\\tmp\\ชั้นเทสHDR");
} finally {
  // get_settings คืนก้อน { settings, loadedFrom, recoveredFolders } โฟลเดอร์อยู่ใน settings
  await inv("set_settings", { patch: { folders: before.settings.folders, frameImg: before.settings.frameImg } });
  await scan((ms) => !ms.some((m) => m.path.startsWith(win(DIR))));
  await inv("dev_clear_parked").catch(() => {});
  await c.evaluate("location.reload(); true");
  await sleep(2000);
}
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);
