// ฉากของ check-encode-use-live.mjs เรียงตามข้อในรายงานตรวจ encode (BUGS ข้อ 1238)
import { linkSync, statSync } from "node:fs";
import { join } from "node:path";
import { DATA, sleep } from "../check-encode-live/guard.mjs";
import { probe, row } from "../check-encode-live/kit.mjs";
import { memory } from "./memory.mjs";

const sdr = (s) => {
  s.video.hdr = "sdr";
};
/** ใส่โปสเตอร์ในไฟล์นี้ด้วยคำสั่งชุดเดียวกับหน้าใส่โปสเตอร์ */
async function poster(t, film, image) {
  const { crop } = await t.invoke("poster_open", { path: image }),
    [x, y, w, h] = crop;
  await t.invoke("poster_render", {
    req: {
      geo: { rotate: 0, flip: false, mode: "crop", x, y, w, h, pad: "#ffffff" },
      format: "jpg",
      quality: 90,
      choose: true,
      sizes: false,
    },
  });
  return t.invoke("poster_apply", {
    req: { path: film, output: "mkv", checkSource: false, checkOutput: false, original: "keep" },
  });
}

/** ข้อ 17 ใส่โปสเตอร์ให้หนังที่รออยู่ในคิว แล้วค่อยแปลง */
async function queued({ t, check, add, spec, films, ours }) {
  const film = films.plain("รอในคิว.mkv"),
    { id } = await add(film, spec()),
    size = statSync(film).size;
  // โปรแกรมเปิดไฟล์ที่เพิ่งใส่คิวหาขอบดำกับทำภาพเล็ก ใส่โปสเตอร์ตอนนั้นไม่ได้ ต้องปล่อยเองในไม่กี่วินาที
  const image = films.jpg("ปก.jpg"),
    from = Date.now();
  let held = "";
  const put = () =>
    poster(t, film, image).then(
      () => true,
      (e) => ((held = String(e?.message ?? e)), false),
    );
  check("โปรแกรมปล่อยไฟล์ในคิวให้ใส่โปสเตอร์ได้", await t.until(put, 20_000, 500), {
    รอเป็นวินาที: (Date.now() - from) / 1000,
    ที่บอกครั้งสุดท้าย: held.slice(0, 160),
  });
  check("ใส่โปสเตอร์แล้วไฟล์เปลี่ยนจริง", statSync(film).size !== size);
  await t.until(async () => !!(await ours())[0].source, 20_000);
  await t.invoke("venc_queue_start", { ids: [id] });
  const ended = async () => !["wait", "work"].includes((await ours())[0].state);
  await t.until(ended, 60_000);
  const [item] = await ours();
  check("ข้อ 17 หนังที่ใส่โปสเตอร์ระหว่างรอ แปลงเสร็จ", item.state === "done", item.problem ?? item.state);
}

/** ข้อ 18 19 เฝ้าโฟลเดอร์ แล้วทำกับหนังเก่าในนั้น */
async function watched({ t, check, spec, films, ours, TEMP, fs, shot, c }) {
  const dir = join(TEMP, "เฝ้า"),
    old = films.plain("เฝ้า\\หนังเก่า.mkv"),
    folder = { id: "", dir, sub: true, out: "", preset: "", presetName: "ลอง", added: 0, on: true, start: false };
  films.plain("เฝ้า\\อีกเรื่อง.mkv");
  await t.invoke("venc_auto_folder", { folder: { ...folder, spec: spec() }, old: false });
  // ตัวเฝ้าต้องเห็นของเดิมและจำเลขประจำไฟล์ก่อน
  await sleep(4000);
  await poster(t, old, films.jpg("ปกเก่า.jpg"));
  fs.renameSync(join(dir, "อีกเรื่อง.mkv"), join(dir, "เปลี่ยนชื่อแล้ว.mkv"));
  const fresh = films.plain("ของใหม่.mkv");
  fs.copyFileSync(fresh, join(dir, "มาใหม่.mkv"));
  // ไฟล์ใหม่เข้าคิวแล้ว แปลว่าตัวเฝ้าเดินครบรอบ ของเก่าถ้าจะเข้าก็ต้องเข้าในเวลาใกล้กัน
  const came = async () => (await ours()).some((i) => i.job.src.endsWith("มาใหม่.mkv"));
  check("ไฟล์ใหม่ในโฟลเดอร์เข้าคิว", await t.until(came, 60_000, 500));
  await sleep(18_000);
  const names = (await ours()).map((i) => i.job.src.split("\\").pop());
  check("ข้อ 18 ใส่โปสเตอร์หรือเปลี่ยนชื่อหนังเก่า ไม่เข้าคิวเอง", names.join() === "มาใหม่.mkv", names);

  const system = "C:\\Windows\\System32\\",
    ask = (tool, args) =>
      t.invoke("venc_auto_shown", { command: { on: true, tool: system + tool, args, when: "each" } }),
    shell = "WindowsPowerShell\\v1.0\\powershell.exe";
  check("ข้อ 19 cmd เติมชื่อหนังไม่ได้", /cmd/.test((await ask("cmd.exe", ["/c", "copy", "{file}"])).problem ?? ""));
  const bad = (await ask(shell, ["-Command", "Copy-Item {file} E:"])).problem ?? "";
  check("ข้อ 19 PowerShell แบบ -Command ไม่ได้ และบอกวิธีที่ใช้ได้", /-File/.test(bad), bad);
  check("ข้อ 19 PowerShell แบบ -File ใช้ได้", !(await ask(shell, ["-File", "a.ps1", "{file}"])).problem);
  await shot("เฝ้าโฟลเดอร์");
  await c.key("Escape");
}

/** ข้อ 24 เสียงต้นฉบับเสีย */
async function hurt({ t, c, check, convert, spec, films, shot }) {
  const item = await convert(
    films.hurt("เสียงเสีย.mkv"),
    spec((s) => {
      s.audio.mode = "convert";
      Object.assign(s.audio.spec, { codec: "aac", encoder: "ffmpeg" });
    }),
  );
  const notes = item.result?.notes ?? [];
  check(
    "ข้อ 24 บอกว่าเสียงต้นฉบับเสียกี่จุด",
    notes.some((n) => n.includes("ของต้นฉบับมีจุดเสีย 8 จุด")),
    item.problem ?? notes,
  );
  await t.until(() => t.has(`${row(item.id)}[data-state="done"]`), 5000);
  check("ข้อ 24 หมายเหตุขึ้นใต้แถวบนจอ", /มีจุดเสีย/.test(await t.text(`${row(item.id)} [data-enc-notes]`)));
  const pill = await t.text(`${row(item.id)} .encpill`);
  check("ข้อ 24 ป้ายบอกว่าต้นฉบับมีจุดเสีย ไม่ใช่ภาพเสีย", pill.includes("ต้นฉบับมีจุดเสีย"), pill);
  check("ข้อ 24 หมายเหตุไม่มีเลขรหัสภายใน", !notes.some((n) => n.includes(" @ 0")), notes);
  check("ข้อ 24 ไม่มีปุ่มทิ้งต้นฉบับ", !(await t.has(`${row(item.id)} [data-enc-trash]`)));
  await c.key("Escape");
  await shot("เสียงเสีย");
}

/** ข้อ 25 ดึงค่าจากไฟล์ */
async function embedded({ t, check, convert, spec, films }) {
  const made = await convert(
    films.plain("ต้นค่า.mkv"),
    spec((s) => (s.video.rate.crf = 17)),
  );
  const open = spec((s) => {
    sdr(s);
    Object.assign(s.video, { encoder: "x265", keysAtChapters: true, bits: 10 });
  });
  const got = await t.invoke("venc_embedded", { path: made.result.path, spec: open }),
    { encoder, rate, hdr, keysAtChapters, bits } = got.spec.video;
  check(
    "ข้อ 25 ได้ค่าจากไฟล์ และที่เลือกไว้ไม่หาย",
    encoder === "x264" && rate.crf === 17 && hdr === "sdr" && keysAtChapters && bits === 10,
    { encoder, crf: rate.crf, hdr, keysAtChapters, bits },
  );
}

/** ข้อ 26 28 30 ก่อนเริ่มกับผลจริง */
async function boxes({ t, check, add, clear, convert, spec, films }) {
  const film = films.hdr("เอชดีอาร์.mkv"),
    avi = spec((s) => {
      s.container = "avi";
      Object.assign(s.video, { encoder: "ffv1", params: {} });
      s.video.rate.mode = "lossless";
    }),
    { id, job } = await add(film, avi),
    refused = await t.invoke("venc_queue_start", { ids: [id] }).then(
      () => "ยอมเริ่ม",
      (e) => String(e?.message ?? e),
    );
  check("ข้อ 26 HDR ลง AVI ไม่ยอมเริ่ม และบอกว่าไม่มีที่จดป้าย HDR", refused.includes("ไม่มีที่จดว่า"), refused);
  const told = await t.invoke("venc_check", { job });
  check(
    "ข้อ 26 บอกตั้งแต่ตอนตั้งค่า",
    told.some((p) => p.block && p.text.includes("ไม่มีที่จดว่า")),
  );
  await clear();

  const fixed = spec((s) => {
    s.container = "mov";
    // DNxHR ไม่รับ 4:2:0 สลับตัวเข้ารหัสบนจอแล้วได้ 4:2:2 (freshVideo ใน src/lib/encode/advFields.ts)
    Object.assign(s.video, { encoder: "dnxhr", params: {}, chroma: "422", bits: 0 });
    s.video.rate.mode = "fixed";
    s.audio.mode = "none";
  });
  const pro = await convert(films.plain("ตัดต่อ.mkv"), fixed);
  check("ข้อ 28 DNxHR ไม่ได้เลือก profile แปลงเสร็จ", pro.state === "done", pro.problem ?? pro.result?.encoder);

  const soft = spec((s) => {
    sdr(s);
    s.picture.filters.noise = { ...s.picture.filters.noise, kind: "nlmeans", level: 1 };
  });
  const calm = await convert(films.hdr("ลดนอยส์.mkv"), soft);
  const graph = calm.result?.commands?.join(" ") ?? "";
  check("ข้อ 30 ลดนอยส์อยู่หลังแปลง HDR", graph.indexOf("nlmeans") > graph.indexOf("tonemap") && graph.includes("tonemap"), {
    state: calm.state,
    problem: calm.problem,
  });
}

/** ข้อ 27 กับบั๊กเสียง WMA */
async function windowsMedia({ check, convert, spec, films }) {
  const none = await convert(
    films.wmv("ไม่เอาเสียง.wmv"),
    spec((s) => (s.audio.mode = "none")),
  );
  check("ข้อ 27 WMV ไม่เอาเสียง แปลงเสร็จ", none.state === "done", none.problem ?? none.state);
  const flac = spec((s) => {
    s.audio.mode = "convert";
    Object.assign(s.audio.spec, { codec: "flac", encoder: "native" });
  });
  const both = await convert(films.wmv("แปลงเสียงด้วย.wmv"), flac);
  check("WMV แปลงเสียงด้วย แปลงเสร็จ", both.state === "done", both.problem ?? both.state);
  if (both.result) check("ได้เสียงมาด้วย", probe(both.result.path).audio.length === 1);
}

/** ข้อ 29 แรมตอนลบเฟรมซ้ำของภาพนิ่ง 10 บิต */
async function still({ check, convert, spec, films }) {
  const film = films.still("ภาพนิ่ง.mkv", 30),
    watch = memory("ffmpeg");
  const item = await convert(
    film,
    spec((s) => {
      s.picture.filters.dedup = true;
      s.video.bits = 10;
    }),
  );
  const most = watch.stop();
  check("ข้อ 29 ภาพนิ่ง 30 วินาทีใช้แรมไม่ถึง 1.5 GB", item.state === "done" && most > 0 && most < 1.5, {
    แรมสูงสุดเป็นจีบี: most,
    state: item.state,
    problem: item.problem,
  });
}

/** ข้อ 22 สองเรื่องพร้อมกัน เรื่องเล็กไปพร้อมกัน เรื่อง 4K รอกัน */
async function together({ t, c, check, settle, add, spec, films, ours, clear, shot }) {
  await settle(2);
  /** ทำสองเรื่องจนจบ คืนจำนวนที่ทำพร้อมกันมากสุด */
  const both = async (paths, s, picture) => {
    const ids = [];
    for (const path of paths) ids.push((await add(path, s)).id);
    await t.invoke("venc_queue_start", { ids });
    let most = 0;
    const over = async () => {
      const states = (await ours()).filter((i) => ids.includes(i.id)).map((i) => i.state),
        now = states.filter((x) => x === "work").length;
      if (now > most && picture) await shot(picture);
      most = Math.max(most, now);
      return states.every((x) => !["wait", "work"].includes(x));
    };
    await t.until(over, 300_000, 150);
    return { most, states: (await ours()).map((i) => i.state).join() };
  };
  const slow = spec((s) => (s.video.params = { preset: "veryslow" }));
  const small = await both([films.plain("เล็กหนึ่ง.mkv", 60), films.plain("เล็กสอง.mkv", 60)], slow);
  check("ข้อ 22 เรื่องเล็กทำพร้อมกันสองเรื่อง", small.most === 2 && small.states === "done,done", small);
  await clear();
  const deep = spec((s) => {
    s.video.params = { preset: "slow" };
    s.video.bits = 10;
  });
  const watch = memory("ffmpeg"),
    free = memory.free(),
    big = await both([films.big("ใหญ่หนึ่ง.mkv"), films.big("ใหญ่สอง.mkv")], deep, "4K-สองเรื่อง");
  const most = watch.stop();
  // สูตรของโปรแกรม 4K 10 บิต x264 เรื่องละราว 8.5 GB เผื่อไว้ 1 GB และเรื่องแรกยังจองไม่ครบ
  const room = free > 2 * 8.5 + 1;
  check(`ข้อ 22 4K สองเรื่อง แรมว่าง ${free} GB ${room ? "ทำพร้อมกัน" : "รอกัน"}`, big.most === (room ? 2 : 1), {
    ...big,
    แรมของffmpegรวมสูงสุดเป็นจีบี: most,
  });
  check("ข้อ 22 4K เสร็จทั้งสองเรื่อง", big.states === "done,done", big);
  await settle(1);
  await c.key("Escape");
}

/** ข้อ 23 ใส่ทั้งคลัง นับว่าเขียนไฟล์คิวกับส่งหน้าจอกี่ครั้ง */
async function library({ t, c, check, spec, films, ours, many, TEMP, fs, shot }) {
  const one = films.plain("ต้นแบบ.mkv", 2),
    dir = join(TEMP, "คลัง");
  fs.mkdirSync(dir, { recursive: true });
  for (let i = 0; i < many; i++) linkSync(one, join(dir, `เรื่องที่ ${String(i).padStart(4, "0")}.mkv`));
  // นับเหตุการณ์กับขนาดที่ส่งในหน้าต่างจริง
  await c.evaluate(`(() => {
    window.__sent = {};
    for (const event of ["venc-queue", "venc-queue-items"]) {
      window.__sent[event] = { n: 0, chars: 0 };
      const handler = window.__TAURI_INTERNALS__.transformCallback((e) => {
        window.__sent[event].n++;
        window.__sent[event].chars += JSON.stringify(e.payload).length;
      });
      void window.__TAURI_INTERNALS__.invoke("plugin:event|listen", { event, target: { kind: "Any" }, handler });
    }
  })()`);
  const file = join(DATA, "encode-queue.json"),
    stamp = () => statSync(file, { throwIfNoEntry: false })?.mtimeMs;
  let writes = 0,
    last = stamp();
  const tick = setInterval(() => {
    const now = stamp();
    if (now !== last) [last, writes] = [now, writes + 1];
  }, 20);
  const from = Date.now();
  await t.invoke("venc_queue_add", { files: [{ path: dir }], spec: spec(), preset: "", presetName: "ทั้งคลัง" });
  const read = async () => (await ours()).filter((i) => i.source).length === many;
  const all = await t.until(read, many * 2000, 1000),
    secs = Math.round((Date.now() - from) / 1000);
  const sent = await c.evaluate("window.__sent"),
    size = Math.round(statSync(file).size / 1024);
  clearInterval(tick);
  const about = { เรื่อง: many, วินาที: secs, เขียนไฟล์คิว: writes, ไฟล์คิวเป็นเคบี: size, ส่งหน้าจอ: sent };
  check(`ข้อ 23 อ่านครบ ${many} เรื่อง`, all, about);
  check("ข้อ 23 เขียนไฟล์คิวไม่ถี่กว่าทุกสามวินาที", writes > 0 && writes <= secs / 3 + 4, about);
  check("ข้อ 23 ส่งทั้งคิวให้หน้าจอไม่กี่ครั้ง", sent["venc-queue"].n <= 4, about);
  const shown = await c.evaluate(`document.querySelector("[data-enc-row] [data-enc-from]")?.innerText ?? ""`);
  check("ข้อ 23 แถวบนจอขึ้นข้อมูลของไฟล์", /320/.test(shown), shown);
  await shot("ทั้งคลัง");
}

export const scenes = [
  { name: "โปสเตอร์ระหว่างรอคิว", run: queued },
  { name: "เฝ้าโฟลเดอร์กับคำสั่ง", run: watched },
  { name: "เสียงเสีย", run: hurt },
  { name: "ดึงค่าจากไฟล์", run: embedded },
  { name: "กล่องกับตัวกรอง", run: boxes },
  { name: "WMV", run: windowsMedia },
  { name: "ภาพนิ่ง", run: still },
  { name: "สองเรื่องพร้อมกัน", run: together },
  { name: "ทั้งคลัง", run: library },
];
