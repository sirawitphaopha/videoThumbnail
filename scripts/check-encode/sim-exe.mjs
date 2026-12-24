// ตัวเข้ารหัสต้นฉบับของ Rust จำลอง venc_exe_list venc_exe_add venc_exe_remove กับข้อขัดกันของเรื่องที่เลือก exe (แผน encode ชั้น 3.2)
// รูปคำตอบกับวิธีสั่งอยู่ต้นไฟล์ test-media/ผลเทส/encode-คืนนี้/3.2-ตัวตรวจ.md · รันในหน้าเว็บหลังส่วนอื่นทุกส่วน ห้ามอ้างของข้างนอก
export function simExe(S) {
  if (!S.exeOn) return;
  const JOB = "exe",
    SET = "enc-sim-settings",
    DISK = "enc-sim-exe-disk",
    KINDS = ["x264", "x265", "svt-av1", "aom", "rav1e", "vvenc"],
    H266 = "H.266 ใช้ได้เฉพาะตัวที่แนบมากับโปรแกรม เพราะไฟล์ที่ตัวต้นฉบับเขียนไม่มีเวลาของเฟรม",
    { encode } = S.settings,
    files = S.exeFiles,
    /** ไฟล์ที่หายหรือถูกแทนด้วยอีกรุ่น { ชื่อย่อ: "gone" | "swap" } อยู่ต่อเมื่อโหลดหน้าใหม่ */
    turned = JSON.parse(sessionStorage.getItem(DISK) ?? "{}");
  const keep = () => {
    sessionStorage.setItem(SET, JSON.stringify(encode));
    sessionStorage.setItem(DISK, JSON.stringify(turned));
  };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  /** ไฟล์บนดิสก์ตอนนี้ ไม่มีคือหาย */
  const onDisk = (path) => {
    const key = Object.keys(files).find((k) => files[k].path === path),
      file = files[key];
    if (!file || turned[key] === "gone") return null;
    if (turned[key] !== "swap") return file;
    return { ...file, version: "4.4+1-0f3c1d2", bytes: file.bytes + 4096, modified: file.modified + 86_400_000 };
  };
  const recordOf = (id, { codec, path, name, version, mod, adds, bytes, modified }) => ({
    id,
    codec,
    path,
    name,
    version,
    mod,
    adds,
    bytes,
    modified,
    tried: String(Date.now()),
  });
  // เปิดครั้งแรกใช้ที่ตัวตรวจวางให้ โหลดหน้าใหม่ใช้ที่จดไว้
  encode.exes ??= (S.exes ?? []).map((key) => recordOf(key, files[key]));
  encode.exeDefault ??= S.exeDefault ?? {};

  /** สภาพของตัวที่เพิ่มไว้ ดูแค่ขนาดกับเวลาแก้ไฟล์ ไม่รัน */
  const stateOf = (exe) => {
    const now = onDisk(exe.path);
    if (!now) return { state: "gone", why: `หาไฟล์ของ ${exe.name} ไม่เจอ อาจถูกย้าย ลบ หรือไดรฟ์ถอดออกอยู่` };
    if (now.bytes !== exe.bytes || now.modified !== exe.modified)
      return { state: "changed", why: `ไฟล์ของ ${exe.name} เปลี่ยนไปหลังลองครั้งก่อน ต้องลองใหม่ก่อนใช้` };
    return { state: "ready", why: "" };
  };
  const bundled = (codec) => ({
    exe: {
      id: "",
      codec,
      path: "D:\\movie-shelf\\src-tauri\\tools\\ffmpeg.exe",
      name: "ffmpeg",
      version: "9.1",
      mod: false,
      adds: [],
      bytes: 0,
      modified: 0,
      tried: "",
    },
    state: "bundled",
    why: codec === "vvenc" ? H266 : "",
  });
  /** ตัวที่งานนี้เลือก null คือตัวที่แนบ หรือไม่อยู่ในรายชื่อแล้ว */
  S.exeOf = (job) => encode.exes.find((e) => e.id === job.spec.video.exe) ?? null;

  function exeProblems(job) {
    const { exe: id, encoder } = job.spec.video;
    if (!id) return [];
    const exe = S.exeOf(job),
      block = (text) => [{ field: "video.exe", block: true, text }];
    if (!exe) return block("ตัวเข้ารหัสที่เลือกไว้ไม่อยู่ในรายชื่อแล้ว เลือกตัวอื่นหรือเพิ่มกลับในหน้าตั้งค่า");
    if (exe.codec !== encoder) return block(`${exe.name} ใช้เข้ารหัสแบบ ${encoder} ไม่ได้`);
    const { why } = stateOf(exe);
    return why ? block(why) : [];
  }
  const plain = S.problems;
  S.problems = (job, src) => [...exeProblems(job), ...plain(job, src)];

  const full = S.fullSpec;
  S.fullSpec = (spec) => {
    const copy = full(spec);
    copy.video.exe ??= "";
    return copy;
  };
  const result = S.resultOf;
  S.resultOf = (item) => {
    const made = result(item),
      exe = S.exeOf(item.job);
    if (!exe) return made;
    const commands = [`ffmpeg -i "${item.job.src}" -f yuv4mpegpipe - | "${exe.path}" -o "${made.path}"`];
    return { ...made, encoder: `${exe.name} ${exe.version}`, commands };
  };

  let trying = null;
  const say = (phase, pct) =>
    window.__emit("venc-progress", { id: JOB, step: { phase, pct, eta: null, fps: null, bytes: 0 } });
  /** หนึ่งขั้นของการลอง กดยกเลิกได้ทุกจังหวะ */
  async function stage(turn, phase, pct, forever = false) {
    say(phase, pct);
    for (const end = Date.now() + S.exeMs; Date.now() < end || S.exeHold || forever; await wait(10))
      if (turn.stop) break;
    if (turn.stop) throw S.fail("cancelled", "หยุดแล้ว", ["ไม่ได้เพิ่มตัวเข้ารหัส รายชื่อเหมือนเดิม"]);
  }
  /** เลขของแถว ที่อยู่เดิมหรือตัวเดิมที่ย้ายที่ใช้เลขเดิม */
  const idFor = (path, file) => {
    const same = encode.exes.find((e) => e.path === path),
      moved = encode.exes.find((e) => !onDisk(e.path) && ["codec", "version", "bytes"].every((k) => e[k] === file[k]));
    if (same ?? moved) return (same ?? moved).id;
    const key = Object.keys(files).find((k) => files[k].path === path);
    return encode.exes.some((e) => e.id === key) ? `${key}-2` : key;
  };
  async function tryOut(path, turn) {
    const no = (why) => ({ exe: null, why }),
      file = onDisk(path),
      name = S.nameOf(path);
    await stage(turn, `กำลังอ่านรุ่นของ ${name}`, 10, file?.hang);
    if (!file) return no(`หาไฟล์ ${name} ไม่เจอ`);
    if (file.fail?.at === "read") return no(file.fail.why);
    for (const [bits, pct] of [
      [8, 40],
      [10, 75],
    ]) {
      await stage(turn, `กำลังลองเข้ารหัสภาพ ${bits} บิตด้วย ${file.name}`, pct);
      if (file.fail?.at === bits) return no(file.fail.why);
    }
    const exe = recordOf(idFor(path, file), file),
      at = encode.exes.findIndex((e) => e.id === exe.id);
    encode.exes = at < 0 ? [...encode.exes, exe] : encode.exes.map((e, i) => (i === at ? exe : e));
    keep();
    return { exe, why: "" };
  }

  const { venc_stop: stop, set_settings: save } = S.commands;
  const own = {
    venc_exe_list: () => [...KINDS.map(bundled), ...encode.exes.map((exe) => ({ exe, ...stateOf(exe) }))],
    venc_exe_add: async ({ path }) => {
      if (trying) throw S.fail("other", "กำลังลองตัวเข้ารหัสอยู่", ["รอให้ตัวก่อนหน้าลองเสร็จ หรือยกเลิกก่อน"]);
      trying = { stop: false };
      try {
        return await tryOut(path, trying);
      } finally {
        trying = null;
      }
    },
    venc_exe_remove: ({ id }) => {
      encode.exes = encode.exes.filter((e) => e.id !== id);
      encode.exeDefault = Object.fromEntries(Object.entries(encode.exeDefault).filter(([, v]) => v !== id));
      keep();
    },
  };
  for (const [name, run] of Object.entries(own))
    S.commands[name] = async (a = {}) => {
      if (S.fails[name]) throw S.fails[name];
      return run(a);
    };
  Object.assign(S.commands, {
    venc_stop: (a) => {
      if (a.id === JOB && trying) trying.stop = true;
      return stop(a);
    },
    /** โปรแกรมจริงเอาก้อน encode ที่ส่งมาทับทั้งก้อน ช่องที่ไม่ส่งกลับเป็นค่าตั้งต้น (app/store.rs) */
    set_settings: (a) => {
      const { encode: sent } = a.patch,
        whole = sent && { ...sent, exes: sent.exes ?? [], exeDefault: sent.exeDefault ?? {} };
      return save(whole ? { ...a, patch: { ...a.patch, encode: whole } } : a);
    },
  });

  const turn = (key, how) => {
    if (how) turned[key] = how;
    else delete turned[key];
    keep();
  };
  Object.assign(S, {
    exeGone: (key) => turn(key, "gone"),
    exeSwap: (key) => turn(key, "swap"),
    exeBack: (key) => turn(key, null),
  });
}
