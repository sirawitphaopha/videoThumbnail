// รายการในคิวของ Rust จำลอง ใส่ไฟล์ อ่านไฟล์ แก้ค่า เอาออก สลับลำดับ จดลงไฟล์ (BUGS ข้อ 1069) · รันในหน้าเว็บ ห้ามอ้างของข้างนอก
// ทำตาม src-tauri/src/vencode/queue/ intake.rs edit.rs langs.rs · ตัวเดินคิวอยู่ sim-queue.mjs
// จดคิวลง sessionStorage แทน encode-queue.json โหลดหน้าใหม่จึงเท่ากับปิดแล้วเปิดโปรแกรม
export function simItems(S) {
  const q = { items: [], running: false, pausing: false, stopping: false, after: "", broken: null };
  let reading = 0,
    told = false,
    serial = 0;
  S.queue = q;
  S.fail = (kind, title, detail = []) => ({ kind, title, detail });

  /** ส่งคิวทั้งก้อนหนึ่งครั้งต่อหนึ่งรอบ แม้เปลี่ยนหลายเรื่องพร้อมกัน */
  S.changed = () => {
    if (told) return;
    told = true;
    queueMicrotask(() => {
      told = false;
      if (!q.broken) sessionStorage.setItem("enc-sim-queue", JSON.stringify(q.items));
      window.__emit("venc-queue", structuredClone(q));
    });
  };
  /** รู้เพิ่มเรื่องเดียว ส่งเฉพาะเรื่องนั้น (queue/store.rs learn) */
  S.learned = (item) => {
    if (!q.broken) sessionStorage.setItem("enc-sim-queue", JSON.stringify(q.items));
    window.__emit("venc-queue-items", structuredClone([item]));
  };
  const byId = (id) => q.items.find((i) => i.id === id);

  function newItem(f, o) {
    return {
      id: `sim-${Date.now().toString(36)}-${++serial}`,
      job: {
        src: f.path,
        outDir: "",
        name: "",
        spec: S.fullSpec(o.spec),
        tracks: [],
        cut: f.cut ?? null,
        crop: null,
        burn: null,
        zones: [],
        segments: "auto",
      },
      preset: o.preset ?? "",
      presetName: o.presetName ?? "",
      title: f.title || S.nameOf(f.path).replace(/\.[^.]+$/, ""),
      movie: f.movie ?? null,
      adult: !!f.adult,
      state: "wait",
      source: null,
      look: null,
      bad: null,
      problem: null,
      result: null,
      estimate: null,
      trashed: false,
      added: Date.now(),
      finished: null,
      ownTracks: false,
    };
  }
  /** ชุดจำกัดขนาดเอาเสียงแทร็กแรกแทร็กเดียว ชุดอื่นเอาทุกแทร็ก · ผู้ใช้เลือกแทร็กเองแล้วไม่แตะ (queue/langs.rs auto_tracks) */
  function autoTracks(item) {
    if (item.ownTracks) return;
    const list = item.source?.audio ?? [],
      one = item.job.spec.video.rate.mode === "size" && list.length > 1;
    item.job.tracks = one ? list.map((a, i) => ({ stream: a.stream, keep: i === 0, audio: null })) : [];
  }
  /** อ่านไฟล์เบื้องหลังทีละสองไฟล์ */
  function readNext() {
    while (reading < 2) {
      const item = q.items.find((i) => !i.source && !i.bad && !i.reading);
      if (!item) return;
      Object.defineProperty(item, "reading", { value: true, configurable: true });
      reading++;
      setTimeout(() => {
        reading--;
        try {
          item.source = S.readSource(item.job.src);
          autoTracks(item);
        } catch (e) {
          item.bad = String(e);
        }
        delete item.reading;
        S.learned(item);
        readNext();
      }, S.readMs);
    }
  }

  const reset = (item) =>
    Object.assign(item, { state: "wait", problem: null, result: null, finished: null, trashed: false });
  /** เรื่องที่เลือก มีเรื่องที่กำลังทำปนมาไม่ทำเลยทั้งชุด */
  const chosen = (ids, cannot) => {
    if (q.broken) throw S.fail("broken", "อ่านไฟล์คิวไม่ได้ จึงยังแก้คิวไม่ได้", [q.broken]);
    const list = ids.map(byId).filter(Boolean),
      busy = list.find((i) => i.state === "work");
    if (busy) throw S.fail("busy", `${busy.title} กำลังทำอยู่ ${cannot}`, ["หยุดเรื่องนี้ก่อน หรือรอให้เสร็จ"]);
    return list;
  };
  /** เรื่องที่แปลงใหม่ได้ ข้ามเรื่องที่ต้นฉบับอยู่ในถังขยะ */
  const editable = (ids) => {
    const list = chosen(ids, "แก้ค่าไม่ได้"),
      usable = list.filter((i) => !(i.trashed && S.trash.includes(i.job.src)));
    if (list.length && !usable.length)
      throw S.fail("trash", "ต้นฉบับอยู่ในถังขยะ แปลงใหม่ไม่ได้", ["กู้คืนต้นฉบับจากถังขยะของ Windows ก่อน"]);
    return usable;
  };

  Object.assign(S.commands, {
    // ไฟล์คิวเสีย อ่านใหม่ยังเสียจนกว่า S.broken จะว่าง · fresh เก็บไฟล์เดิมไว้แล้วเริ่มคิวว่าง (queue/store.rs reopen)
    venc_queue_reopen: ({ fresh }) => {
      if (!q.broken) return;
      if (fresh) S.broken = null;
      q.broken = S.broken;
      S.changed();
    },
    venc_queue: async () => {
      if (S.queueMs) await new Promise((r) => setTimeout(r, S.queueMs));
      return q;
    },
    venc_queue_add: ({ files, ...o }) => {
      const ids = [];
      for (const f of files)
        for (const path of S.expand(f.path)) {
          const same = (i) =>
            i.job.src === path && String(i.job.cut) === String(f.cut ?? null) && ["wait", "work"].includes(i.state);
          if (q.items.some(same)) continue;
          const item = newItem({ ...f, path }, o);
          q.items.push(item);
          ids.push(item.id);
        }
      readNext();
      S.changed();
      return ids;
    },
    venc_queue_set: ({ ids, spec, preset, presetName, tracks, name, ...own }) => {
      for (const item of editable(ids)) {
        if (spec) item.job.spec = S.fullSpec(spec);
        if (preset !== undefined && preset !== null) item.preset = preset;
        if (presetName !== undefined && presetName !== null) item.presetName = presetName;
        // รายการว่างคือเลิกเลือกแทร็กเอง กลับไปตามชุด
        if (tracks) Object.assign(item, { ownTracks: tracks.length > 0 }).job.tracks = structuredClone(tracks);
        autoTracks(item);
        if (name !== undefined && name !== null) item.job.name = name;
        // ขอบ ซับ และช่วงเวลา เป็นของเรื่องนั้นเรื่องเดียว null คือเลิกใช้ ไม่ส่งมาคือไม่แตะ
        for (const k of ["crop", "burn", "zones"]) if (own[k] !== undefined) item.job[k] = own[k];
        if (spec || tracks || ["crop", "burn", "zones"].some((k) => own[k] !== undefined)) item.estimate = null;
        // ป้ายภาพไม่เปลี่ยนขนาดไฟล์
        if (own.view !== undefined) item.job.view = own.view;
        if (item.state === "done") reset(item);
      }
      S.changed();
    },
    venc_queue_langs: ({ ids, audio, subs }) => {
      const kept = [];
      for (const item of editable(ids)) {
        if (!item.source) continue;
        const fits = (list, t) => !list.length || list.includes(t.lang),
          voices = item.source.audio,
          silent = voices.length > 0 && !voices.some((a) => fits(audio, a));
        if (silent) kept.push(item.title);
        const old = (t) => item.job.tracks.find((p) => p.stream === t.stream)?.audio ?? null;
        item.job.tracks = [
          ...voices.map((a, i) => ({ stream: a.stream, keep: silent ? i === 0 : fits(audio, a), audio: old(a) })),
          ...(subs.length ? item.source.subs : []).map((s) => ({ stream: s.stream, keep: fits(subs, s), audio: null })),
        ];
        Object.assign(item, { ownTracks: true, estimate: null });
        if (item.state === "done") reset(item);
      }
      S.changed();
      return kept;
    },
    venc_queue_remove: ({ ids }) => {
      chosen(ids, "เอาออกไม่ได้");
      q.items = q.items.filter((i) => !ids.includes(i.id));
      S.changed();
    },
    venc_queue_move: ({ id, to }) => {
      const at = q.items.findIndex((i) => i.id === id);
      if (at < 0) return;
      const [item] = q.items.splice(at, 1);
      q.items.splice(Math.max(0, Math.min(to, q.items.length)), 0, item);
      S.changed();
    },
    venc_queue_retry: ({ ids }) => {
      for (const item of editable(ids)) Object.assign(reset(item), { bad: null });
      readNext();
      S.changed();
    },
    venc_queue_clear_done: () => {
      q.items = q.items.filter((i) => i.state !== "done");
      S.changed();
    },
  });
  Object.assign(S, { newItem, autoTracks, readNext });
}
