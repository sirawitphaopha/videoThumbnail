// คำสั่งที่เหลือของ Rust จำลอง อ่านไฟล์ คาดขนาด ไดรฟ์ ถังขยะ หลับปิดเครื่อง ชุดของฉัน (BUGS ข้อ 1069) · รันในหน้าเว็บ ห้ามอ้างของข้างนอก
export function simRest(S) {
  const MINE = "enc-sim-mine";
  let mine = JSON.parse(sessionStorage.getItem(MINE) ?? "null") ?? S.mine;
  const keep = () => sessionStorage.setItem(MINE, JSON.stringify(mine));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  /** งานลองคาดขนาดที่กำลังทำ หยุดได้ด้วยเลขงาน */
  const trying = new Map();

  /** ชื่อซ้ำต่อท้าย (2) */
  const freeName = (name, id) => {
    const used = new Set(mine.filter((p) => p.id !== id).map((p) => p.name));
    let out = name;
    for (let n = 2; used.has(out); n++) out = `${name} (${n})`;
    return out;
  };
  /** ชุดของฉันไม่เก็บขอบที่ตัด */
  const withoutCrop = (spec) => {
    const copy = structuredClone(spec);
    delete copy.picture.crop;
    return copy;
  };
  const addMine = (name, spec, id) => {
    const p = {
        id: id ?? `mine-${Date.now().toString(36)}-${mine.length}`,
        name: freeName(name, id),
        spec: withoutCrop(spec),
      },
      at = mine.findIndex((x) => x.id === id);
    mine = at < 0 ? [...mine, p] : mine.map((x, i) => (i === at ? p : x));
    keep();
    return p;
  };

  /** ด่านก่อนส่งต้นฉบับลงถังขยะ คืนเหตุที่ส่งไม่ได้ */
  function trashBlock(item) {
    if (item?.trashed) return "ส่งต้นฉบับลงถังขยะไปแล้ว";
    if (item?.state !== "done" || !item.result) return "เรื่องนี้ยังแปลงไม่เสร็จ หรือยังไม่ผ่านการตรวจ";
    if (item.job.cut) return "ไฟล์ใหม่เป็นแค่ช่วงที่ตัดมา ส่วนที่เหลือของเรื่องอยู่ในต้นฉบับที่เดียว";
    const needed = S.queue.items.some((i) => ["wait", "work"].includes(i.state) && i.job.src === item.job.src);
    if (needed) return "ในคิวยังมีเรื่องที่ต้องใช้ต้นฉบับนี้";
    if (!S.disk.has(item.result.path)) return "หาไฟล์ใหม่ไม่เจอ อาจถูกย้าย เปลี่ยนชื่อ หรือไดรฟ์ถอดออกอยู่";
    return null;
  }

  Object.assign(S.commands, {
    venc_source: async ({ path }) => {
      await wait(S.readMs);
      return S.readSource(path);
    },
    venc_codecs: () => S.table,
    venc_presets: () => S.presets.map(({ id, group, name, note, spec }) => ({ id, group, name, note, spec })),
    venc_check: async ({ job }) => S.problems(job, S.readSource(job.src)),
    venc_command: ({ job }) =>
      `ffmpeg -i "${job.src}" -c:v ${S.table.codecs.find((c) => c.id === job.spec.video.encoder).lib} "${job.name}"`,
    venc_estimate: async ({ id, job }) => {
      if (trying.has(id)) throw S.fail("other", "เข้ารหัสไม่สำเร็จ", ["งานนี้กำลังทำอยู่"]);
      trying.set(id, false);
      try {
        for (let n = 1; n <= 4; n++) {
          await wait(S.estimateMs / 4);
          if (trying.get(id)) throw S.fail("cancelled", "หยุดแล้ว", ["ไฟล์ต้นฉบับไม่ถูกแตะ"]);
          window.__emit("venc-progress", {
            id,
            step: { phase: "กำลังลองคาดขนาด", pct: n * 25, eta: 4 - n, fps: null, bytes: 0 },
          });
        }
        const est = S.guess(job, S.readSource(job.src)),
          item = S.queue.items.find((i) => i.id === id);
        if (item) item.estimate = est;
        S.changed();
        return est;
      } finally {
        trying.delete(id);
      }
    },
    venc_stop: ({ id }) => {
      if (trying.has(id)) trying.set(id, true);
    },
    venc_drives: () => S.drives,
    /** จดไว้อย่างเดียว ตัวตรวจอ่านจาก window.__enc.powered */
    venc_power: ({ kind }) => {
      S.powered = kind;
    },
    venc_trash_source: ({ id }) => {
      const item = S.queue.items.find((i) => i.id === id),
        why = S.trashFail ?? trashBlock(item);
      if (why) throw S.fail("trash", "ส่งต้นฉบับลงถังขยะไม่ได้", [why]);
      item.trashed = true;
      S.trash.push(item.job.src);
      S.changed();
    },
    venc_my_presets: () => mine,
    venc_my_preset_save: ({ id, name, spec }) => addMine(name, spec, id ?? undefined),
    venc_my_preset_delete: ({ id }) => {
      mine = mine.filter((p) => p.id !== id);
      keep();
    },
    venc_my_preset_export: ({ id, path }) => {
      S.exported = { path, preset: mine.find((p) => p.id === id) };
    },
    venc_my_preset_import: ({ path }) => {
      if (/เสีย|bad/.test(path)) throw S.fail("badfile", "นำเข้าชุดไม่ได้", ["ไฟล์นี้ไม่ใช่ชุดค่าของระบบ encode ชุดเดิมยังอยู่ครบ"]);
      const { spec } = S.presets.find((p) => p.id === S.seedPreset);
      return addMine(S.nameOf(path).replace(/\.[^.]+$/, ""), spec);
    },
  });

  // ---------- ค่าตั้งช่อง encode · ช่องอื่นใช้ของระบบจำลองเดิม
  const SET = "enc-sim-settings";
  Object.assign(S.settings.encode, JSON.parse(sessionStorage.getItem(SET) ?? "{}"));
  const merged = (settings) => ({ ...settings, ...(S.tone ? { tone: S.tone } : {}), encode: S.settings.encode });
  Object.assign(S.commands, {
    get_settings: async () => {
      const r = await S.base("get_settings", {});
      return { ...r, settings: merged(r.settings) };
    },
    set_settings: async (a) => {
      const { encode, ...patch } = a.patch;
      Object.assign(S.settings.encode, encode ?? {});
      sessionStorage.setItem(SET, JSON.stringify(S.settings.encode));
      return merged(await S.base("set_settings", { ...a, patch }));
    },
  });
}
