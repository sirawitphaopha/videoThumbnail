// ของที่ตัวตรวจหน้า encode ในโปรแกรมจริงใช้ร่วมกัน ลากไฟล์เข้า รอคิว อ่านไฟล์ที่ได้ (BUGS ข้อ 1069)
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { join } from "node:path";
import { invoker, sleep } from "./guard.mjs";

export const row = (id) => `[data-enc-row="${id}"]`;
const PROBE = join("src-tauri", "tools", "ffprobe.exe");

export function kit(c) {
  const invoke = invoker(c.evaluate);
  const queue = () => invoke("venc_queue");
  /** เรื่องของตัวตรวจ คือเรื่องที่ต้นทางอยู่ในโฟลเดอร์ชั่วคราว */
  const ours = async (temp) => (await queue()).items.filter((i) => i.job.src.startsWith(temp));
  /** รอจนเงื่อนไขเป็นจริง คืนว่าทันไหม */
  const until = async (fn, ms, every = 200) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(every)) if (await fn()) return true;
    return false;
  };
  /** ลากไฟล์จาก Explorer มาวาง · ส่งเหตุการณ์ตัวเดียวกับที่ Windows ส่ง */
  const drop = async (paths) => {
    for (const event of ["enter", "drop"])
      await invoke("plugin:event|emit_to", {
        target: { kind: "Webview", label: "main" },
        event: `tauri://drag-${event}`,
        payload: { paths, position: { x: 500, y: 400 } },
      });
  };
  const text = (css) => c.evaluate(`document.querySelector(${JSON.stringify(css)})?.innerText ?? ""`);
  const has = (css) => c.evaluate(`!!document.querySelector(${JSON.stringify(css)})`);
  const page = async (id) => {
    await c.click(`[data-nav="${id}"]`);
    return until(() => has(`[data-nav="${id}"].on`), 8000, 60);
  };
  /** เลือกเฉพาะเรื่องที่ให้มา · Esc เลิกเลือกของเดิมก่อน กดแถวที่เลือกอยู่แถวเดียวซ้ำคือเลิกเลือก */
  const only = async (ids) => {
    await c.key("Escape");
    await until(() => has("[data-enc-row][data-sel]").then((on) => !on), 2000, 50);
    for (const [i, id] of ids.entries()) {
      const { x, y } = await c.box(`${row(id)} [data-enc-title]`);
      for (const type of ["mousePressed", "mouseReleased"])
        await c.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1, modifiers: i ? 2 : 0 });
    }
  };
  /**
   * เลือกชุดตั้งต้นให้เรื่องที่เลือกอยู่ count เรื่อง ชื่อชุดซ้ำข้ามกลุ่มได้ จึงเลือกด้วยลำดับ
   * 🔴 ไม่ได้เลือกแถวไว้คือตั้งทั้งคิว จะไปเปลี่ยนเรื่องของพี่กัน จำนวนไม่ตรงหยุดทันที
   */
  const preset = async (list, id, count) => {
    const target = `(({ kind, n }) => kind + " " + n)(document.querySelector("[data-enc-target]").dataset)`,
      want = `${count > 1 ? "many" : "one"} ${count}`;
    if (!(await until(async () => (await c.evaluate(target)) === want, 3000, 60)))
      throw new Error(`เลือกแถวได้ ${await c.evaluate(target)} ต้องเป็น ${want} จึงไม่แก้ค่า`);
    await c.click("[data-enc-preset] .dd");
    await until(() => has('.menu[role="listbox"] [role="option"]'), 3000, 60);
    // ชุดของฉันอยู่บนสุด ชุดของโปรแกรมนับจากท้าย
    const back = list.length - list.findIndex((p) => p.id === id);
    await c.evaluate(`[...document.querySelectorAll('.menu[role="listbox"] [role="option"]')].at(-${back}).click()`);
  };
  return { invoke, queue, ours, until, drop, page, text, has, only, preset };
}

/** แทร็กและความยาวของไฟล์ที่ได้ */
export function probe(file) {
  const r = spawnSync(PROBE, ["-v", "error", "-show_streams", "-show_format", "-show_chapters", "-of", "json", file], {
    encoding: "utf8",
    windowsHide: true,
    maxBuffer: 1e8,
  });
  if (r.status !== 0) throw new Error(`อ่านไฟล์ที่ได้ไม่ออก ${r.stderr.trim()}`);
  const { streams, chapters, format } = JSON.parse(r.stdout),
    of = (type) => streams.filter((s) => s.codec_type === type && !s.disposition.attached_pic);
  return {
    video: of("video").map((s) => s.codec_name),
    audio: of("audio").map((s) => `${s.codec_name} ${s.tags?.language}`),
    subs: of("subtitle").map((s) => `${s.codec_name} ${s.tags?.language}`),
    cover: streams.some((s) => s.disposition.attached_pic),
    chapters: chapters.length,
    seconds: Number(format.duration),
  };
}

export const hash = (file) =>
  new Promise((ok, bad) => {
    const h = createHash("sha256");
    createReadStream(file)
      .on("data", (d) => h.update(d))
      .on("end", () => ok(h.digest("hex")))
      .on("error", bad);
  });
