// ค่าที่ตั้งในหน้าต่างตั้งค่าละเอียดไปถึงไฟล์จริงไหม ในโปรแกรมจริง (BUGS ข้อ 1061.5 1075 · แผน encode ชั้น 1.4)
// ใช้: node scripts/check-encode-adv-live.mjs จากแท็บ Terminal · เปิดโปรแกรมโหมดพัฒนาก่อน (scripts/dev-app.ps1) ราวสองนาที
// แก้ห้าค่าบนจอต่อตัวเข้ารหัส กดเริ่มกับไฟล์เทส 1 นาที แล้วอ่านค่าที่ x264 กับ x265 ฝังไว้ในไฟล์มาเทียบ · ตัวที่ไม่ฝังค่าเทียบจากคำสั่งที่รันจริง
// อ่านค่าที่ฝังจากไบต์ของไฟล์ตรง ๆ ไม่ผ่านโค้ด Rust ของโปรแกรม · ข้อมูลจริงของพี่กันจำไว้ทุกไบต์แล้วคืนให้ (check-encode-live/guard.mjs)
import { closeSync, copyFileSync, existsSync, mkdirSync, openSync, readSync } from "node:fs";
import { join, resolve } from "node:path";
import { codecOf, fieldsOf } from "./check-encode/adv-data.mjs";
import { UI, WIN } from "./check-encode-adv/names.mjs";
import { bytes, dropNote, guard, putBack } from "./check-encode-live/guard.mjs";
import { hash, kit } from "./check-encode-live/kit.mjs";
import { PORT, connect } from "./lib/cdp-client.mjs";
import { checkRun, describeRun, readFrames } from "./lib/frame-code.mjs";
import { embedded } from "./make-encode-fields/embedded.mjs";
import { encodeMedia } from "./make-test-media/encode-files.mjs";
import { probe } from "./make-test-media/encode-tools.mjs";

const SHOTS = "test-media/ผลเทส/encode-คืนนี้/ภาพ-1.4",
  TEMP = resolve(`test-media/ผลเทส/encode-adv-live-${process.pid}`),
  OUT = join(TEMP, "ไฟล์ที่แปลง");
/** ห้าค่าต่อตัวเข้ารหัส เลือกที่ต่างจากค่าตั้งต้นและตัวเข้ารหัสไม่ปรับเองทีหลัง · speed ให้เสร็จเร็ว ไม่นับในห้าค่า */
const RUNS = [
  {
    id: "x264",
    speed: ["preset", "veryfast"],
    set: { bframes: "6", ref: "5", deblock: "-2:-1", "aq-strength": "0.7", qcomp: "0.7" },
  },
  {
    id: "x265",
    // superfast ปิด AQ แล้วฝัง aq-strength เป็นศูนย์
    speed: ["preset", "veryfast"],
    set: { bframes: "6", ref: "4", "aq-strength": "0.8", "psy-rd": "1.5", deblock: "-1:-2" },
  },
  {
    id: "svt-av1",
    speed: ["preset", "12"],
    set: {
      keyint: "120",
      "film-grain": "6",
      sharpness: "1",
      "qm-min": "4",
      "enable-qm": "1",
      "force-key-frames": "0,3.5",
    },
    // พิมพ์ผิดต้องบอกตรงช่องก่อนเริ่ม ไม่ใช่รู้ตอนล้ม (AUDIT encode ข้อ 65)
    wrong: ["force-key-frames", "expr:gte(t,1)", "วินาที"],
    // 3.5 วินาทีของไฟล์ 24 เฟรม
    keyAt: 84,
  },
  {
    id: "hevc_nvenc",
    speed: ["preset", "p1"],
    // การ์ดรุ่นเก่าใช้ B-frame กับ H.265 ไม่ได้ จึงไม่เลือก bf
    set: { g: "120", nonref_p: "1", "spatial-aq": "1", "aq-strength": "6", "rc-lookahead": "16" },
  },
];

let pass = 0,
  fail = 0;
const check = (name, ok, info) => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✓" : "✗"} ${name}${ok || info === undefined ? "" : `  · ${JSON.stringify(info)}`}`);
};
const start = Date.now(),
  took = () => `${((Date.now() - start) / 1000).toFixed(0)} วินาที`;
if (!existsSync(encodeMedia("main"))) {
  console.log(`✗ ไม่มีไฟล์เทส ${encodeMedia("main")} · สร้างด้วย node scripts/make-test-media.mjs --only=encode`);
  process.exit(1);
}

const c = await connect(),
  t = kit(c);
const { note, why } = await guard(c.evaluate, TEMP, PORT);
if (!note) {
  console.log(`✗ ยังไม่เริ่ม ${why}`);
  process.exit(1);
}

const LIST = '.menu[role="listbox"]',
  js = JSON.stringify;
/** รอจนมีของชิ้นนั้น ไม่มาภายในสิบวินาทีหยุดทั้งตัวตรวจ */
const wait = async (css, gone = false) => {
  if (!(await t.until(async () => (await t.has(css)) !== gone, 10_000, 60)))
    throw new Error(`รอ ${css} ${gone ? "หายไป" : ""} ไม่ทัน`);
};
/** พาแถวมาในจอ แถวไกลจอยังไม่วาดของข้างใน */
const reach = async (css) => {
  await wait(css);
  await c.evaluate(`document.querySelector(${js(css)}).scrollIntoView({ block: "center" })`);
  await wait(`${css}:not([data-far])`);
};
/** ช่องกรอกที่ n ในกล่อง ล้างแล้วพิมพ์ผ่านคีย์บอร์ดของ Windows */
const write = async (css, n, text) => {
  await c.evaluate(`{ const i = document.querySelectorAll(${js(`${css} input`)})[${n}]; i.focus(); i.select(); }`);
  await c.send("Input.insertText", { text });
};
const pick = async (label) => {
  await wait(LIST);
  const at = await c.evaluate(
    `[...document.querySelectorAll(${js(`${LIST} [role=option]`)})].findIndex((o) => { const s = o.innerText.replace(/[\\u200b\\u2060\\u00ad]/g, "").trim(); return s === ${js(label)} || s.startsWith(${js(`${label} `)}) || s.startsWith(${js(`${label}\n`)}); })`,
  );
  if (at < 0) throw new Error(`ไม่มีตัวเลือก ${label}`);
  await c.evaluate(`document.querySelectorAll(${js(`${LIST} [role=option]`)})[${at}].click()`);
  await wait(LIST, true);
};
async function put(id, name, value) {
  const f = fieldsOf(id).get(name),
    css = `${WIN} ${UI.row(name)}`,
    box = `${css} [data-adv-in]`;
  await c.click(UI.tab(f.tab));
  await reach(css);
  if (f.kind === "choice") {
    await c.click(`${box} .dd`);
    await pick(f.choices.find((x) => x.value === value).label);
  } else if (f.kind === "switch") {
    const on = await c.evaluate(`document.querySelector(${js(`${box} [role=switch]`)}).getAttribute("aria-checked")`);
    if ((on === "true") !== (value === (f.on ?? "1"))) await c.click(`${box} [role=switch]`);
  } else if (f.kind === "parts") {
    for (const [i, v] of value.split(f.join).entries()) await write(box, i, v);
  } else await write(box, 0, value);
}

/** เปิดหน้าต่างของเรื่องหนึ่ง ตั้งค่า แล้วกดใช้ */
async function setOne(item, { id, speed, set, wrong }) {
  await t.only([item.id]);
  if (!(await t.until(() => t.has('[data-enc-target][data-kind="one"]'), 3000, 60)))
    throw new Error("เลือกเรื่องเดียวไม่ได้ จึงไม่แก้ค่า");
  await c.click(UI.open);
  await wait(`${WIN}[data-ready]`);
  if (!(await t.has(`${UI.full}[aria-checked=true]`))) await c.click(UI.full);
  if (!(await t.has(`${WIN}[data-codec="${id}"]`))) {
    await c.click(`${UI.codec} .dd`);
    await pick(codecOf(id).label);
    await wait(`${WIN}[data-codec="${id}"][data-ready]`);
  }
  if (wrong) {
    const [name, value, word] = wrong;
    await put(id, name, value);
    const told = async () => (await t.text(`${WIN} ${UI.row(name)}`))?.includes(word);
    check(`${id} ${name} พิมพ์ผิดแล้วบอกตรงช่อง`, await t.until(told, 3000, 60), await t.text(`${WIN} ${UI.row(name)}`));
    check(`${id} ${name} พิมพ์ผิดแล้วกดใช้ไม่ได้`, await t.has(`${UI.ok}[aria-disabled=true]`));
    await c.shot(`${SHOTS}/จริง-${id}-พิมพ์ผิด.png`);
  }
  for (const [name, value] of [speed, ...Object.entries(set)]) await put(id, name, value);
  await t.until(() => t.has(UI.chip(Object.keys(set).at(-1))), 5000);
  const line = await c.evaluate(
    `[...document.querySelectorAll("[data-adv-run]")].map((r) => r.textContent).join("\\n")`,
  );
  await c.shot(`${SHOTS}/จริง-${id}.png`);
  check(`${id} กดใช้ได้`, !(await t.has(`${UI.ok}[aria-disabled=true]`)), await t.text(UI.stuck));
  await c.click(UI.ok);
  await wait(WIN, true);
  // หน้าจอรวมการแก้ไว้ครู่หนึ่งก่อนส่งเข้าคิว
  let last;
  const landed = async () => {
    const { params, encoder } = (await t.ours(TEMP)).find((i) => i.id === item.id).job.spec.video;
    last = { encoder, lost: Object.entries(set).filter(([n, v]) => params[n] !== v) };
    return encoder === id && !last.lost.length;
  };
  check(`${id} ทุกค่าที่ตั้งบนจอถึงคิว`, await t.until(landed, 3000, 100), last);
  return line;
}

/** เลขเฟรมของเฟรมหลักทุกเฟรม ไฟล์เทส 24 เฟรมต่อวินาที */
const keysOf = (path) =>
  probe(path, "-show_entries", "packet=pts_time,flags")
    .packets.filter((p) => p.flags.startsWith("K"))
    .map((p) => Math.round(Number(p.pts_time) * 24));

/** ข้อความที่ตัวเข้ารหัสฝังไว้ อยู่ต้นไฟล์ก่อนภาพเฟรมแรก */
function inside(path) {
  const head = Buffer.alloc(8 << 20),
    fd = openSync(path, "r"),
    n = readSync(fd, head, 0, head.length, 0);
  closeSync(fd);
  const from = head.subarray(0, n).indexOf("options: ");
  if (from < 0) return null;
  const text = head.subarray(from + 9, from + 6000).toString("latin1");
  return text.replace(/[^\x20-\x7e][\s\S]*$/, "").trim();
}

try {
  mkdirSync(OUT, { recursive: true });
  const cards = await t.invoke("venc_gpu", { again: false }),
    runs = RUNS.filter((r) => !codecOf(r.id).hardware || cards.find((g) => g.id === r.id)?.ok),
    files = runs.map((r) => join(TEMP, `${r.id}.mkv`));
  for (const r of RUNS.filter((x) => !runs.includes(x))) console.log(`ข้าม ${r.id} การ์ดในเครื่องนี้ใช้ไม่ได้`);
  files.forEach((f) => copyFileSync(encodeMedia("main"), f));
  const before = await Promise.all(files.map(hash));
  await t.invoke("set_settings", { patch: { encode: { dir: OUT, jobs: 1, priority: "normal" } } });
  await c.evaluate("location.reload()").catch(() => {});
  await t.until(() => t.has("[data-navlist] .nav").catch(() => false), 15_000);
  await t.page("encode");
  await t.bring(files, TEMP);
  await t.until(async () => (await t.ours(TEMP)).filter((i) => i.source).length === files.length, 20_000);
  const items = await t.ours(TEMP),
    itemOf = (list, r) => list.find((i) => i.job.src.endsWith(`${r.id}.mkv`)),
    lines = [];
  for (const r of runs) lines.push(await setOne(itemOf(items, r), r));
  await t.only(items.map((i) => i.id));
  await c.click("[data-enc-startsel]");
  await t.until(async () => (await t.queue()).running, 8000);
  check("คิวจบเอง", await t.finish(TEMP), took());

  const done = await t.ours(TEMP);
  for (const [i, r] of runs.entries()) {
    const { state, result, problem } = itemOf(done, r);
    check(`${r.id} แปลงเสร็จ`, state === "done", problem);
    if (!result) continue;
    const ran = result.commands.join("\n"),
      missing = Object.keys(r.set).filter((n) => {
        const chip = new RegExp(`(?:^|[\\s:"])-?${n.replace(/[-_]/g, "[-_]")}[= ]\\S+`).exec(lines[i])?.[0].trim();
        return !chip || !ran.includes(chip.replace(/^[:"]/, ""));
      });
    check(`${r.id} คำสั่งที่รันจริงมีครบทุกค่าเหมือนบนจอ`, !missing.length, { missing, ran: ran.slice(0, 900) });
    const frames = checkRun(readFrames(result.path));
    check(`${r.id} ได้ 1,440 เฟรมเรียงครบ`, frames.ok, describeRun(frames));
    if (r.keyAt) {
      const keys = keysOf(result.path);
      check(`${r.id} เฟรมหลักลงตรงจุดที่พิมพ์`, keys.includes(r.keyAt), keys);
    }
    if (!["x264", "x265"].includes(r.id)) continue;
    const text = inside(result.path),
      told = text && embedded(r.id, text),
      wrong = Object.entries(r.set).filter(([n, v]) => told?.[n] !== v);
    check(`${r.id} ค่าที่ฝังในไฟล์ตรงกับที่ตั้งบนจอครบห้าค่า`, told && !wrong.length, {
      wrong: wrong.map(([n, v]) => `${n} ตั้ง ${v} ฝัง ${told?.[n]}`),
      text: text?.slice(0, 200),
    });
    const back = await t.invoke("venc_embedded", {
        path: result.path,
        spec: (await t.ours(TEMP)).find((i) => i.id === itemOf(done, r).id).job.spec,
      }),
      odd = Object.entries(r.set).filter(([n, v]) => back.spec.video.params[n] !== v);
    check(`${r.id} ดึงค่าจากไฟล์นี้กลับมาได้ค่าเดิม`, back.encoder === r.id && !odd.length, { odd, taken: back.taken });
  }
  check("ไฟล์ต้นทางไบต์เท่าเดิมทุกไฟล์", (await Promise.all(files.map(hash))).join() === before.join());
} catch (e) {
  check("ทำจนจบ", false, e.message);
  await c.shot(`${SHOTS}/จริง-ล้ม.png`).catch(() => {});
} finally {
  // หน้าต่างที่ค้างอยู่บังหน้าของพี่กัน โหลดหน้าใหม่คือปิดทุกชั้น
  await c.evaluate("location.reload()").catch(() => {});
  await t.until(() => t.has("[data-navlist] .nav").catch(() => false), 15_000);
  await putBack(c.evaluate, note);
  const now = bytes(),
    differ = Object.keys(now).filter((f) => now[f] !== note.files[f]);
  check("คืนคิว ประวัติ และชุดของพี่กันครบทุกไบต์", !differ.length, differ);
  const { settings } = await t.invoke("get_settings");
  check("คืนค่าตั้ง encode เท่าเดิม", JSON.stringify(settings.encode) === JSON.stringify(note.settings), settings.encode);
  check("ลบโฟลเดอร์ชั่วคราวแล้ว", !existsSync(TEMP));
  dropNote(PORT);
  c.close();
}
console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail} · ${took()} · ภาพ ${SHOTS}`);
process.exit(fail ? 1 : 0);
