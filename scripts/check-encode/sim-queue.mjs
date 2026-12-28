// ตัวเดินคิวของ Rust จำลอง ตามข้อตกลง 1.2 หัวข้อ 1 (BUGS ข้อ 1069) · รันในหน้าเว็บหลัง simItems ห้ามอ้างของข้างนอก
// S.hold ค้างความคืบหน้าไว้ให้ตรวจและถ่ายภาพ
export function simQueue(S) {
  const q = S.queue,
    /** ความคืบหน้าของเรื่องที่ทำอยู่ ไม่อยู่ในคิว ส่งทาง venc-progress อย่างเดียว */
    pct = new Map();
  let only = null,
    beginStop = false,
    tally = { done: 0, failed: 0, damaged: 0, saved: 0 };
  S.pct = pct;
  const working = () => q.items.filter((i) => i.state === "work");

  const folderOf = (item) => item.job.outDir || S.settings.encode.dir;
  const freeOf = (dir) => S.drives.find((d) => dir.toUpperCase().startsWith(d.root[0].toUpperCase()))?.free ?? 0;
  /** คืนเหตุที่เริ่มไม่ได้ ไม่มีคือเริ่มได้ (queue/start.rs space.rs) */
  function refuse(list) {
    if (!list.length) return S.fail("empty", "ไม่มีเรื่องที่รอทำ");
    if (list.some((i) => !folderOf(i))) return S.fail("folder", "ยังไม่ได้เลือกโฟลเดอร์เก็บไฟล์");
    const stuck = list
      .map((i) => [i.title, i.source ? S.problems(i.job, i.source).filter((p) => p.block) : []])
      .filter(([, blocks]) => blocks.length);
    if (stuck.length === 1)
      return S.fail(
        "settings",
        `${stuck[0][0]} ค่าที่ตั้งใช้ด้วยกันไม่ได้`,
        stuck[0][1].map((p) => p.text),
      );
    if (stuck.length)
      return S.fail(
        "settings",
        `ค่าที่ตั้งใช้ด้วยกันไม่ได้ ${stuck.length} เรื่อง`,
        stuck.flatMap(([title, blocks]) => blocks.map((p) => `${title}  ${p.text}`)).slice(0, 8),
      );
    // ไฟล์ใหม่ทุกไฟล์ บวกไฟล์พักของเรื่องใหญ่สุดเท่าจำนวนที่ทำพร้อมกัน
    const dir = folderOf(list[0]),
      free = freeOf(dir),
      sources = list.reduce((n, i) => n + (i.source?.size ?? 0), 0),
      sizes = list.map((i) => (i.source ? S.guess(i.job, i.source).high : 0)).sort((a, b) => b - a),
      need = [...sizes, ...sizes.slice(0, S.settings.encode.jobs)].reduce((a, b) => a + b, 0),
      gb = (n) => `${(n / 2 ** 30).toFixed(1)} GB`;
    if (free > sources * 1.5 + 2 ** 31 || need <= free) return null;
    return S.fail("space", `ที่ว่างในไดรฟ์ ${dir[0]} ไม่พอ`, [
      `${list.length} เรื่องต้องใช้ราว ${gb(need)} มีว่าง ${gb(free)}`,
      "ลบของในไดรฟ์นี้ เลือกโฟลเดอร์ในไดรฟ์อื่น หรือเริ่มทีละน้อยเรื่อง",
    ]);
  }
  const waiting = () => q.items.filter((i) => i.state === "wait" && (i.source || i.bad) && (!only || only.has(i.id)));

  function finish(item, change) {
    Object.assign(item, change, { finished: Date.now() });
    pct.delete(item.id);
    // เรื่องที่แบ่งท่อน เก็บท่อนที่เสร็จหรือลบเมื่อครบ (sim-segment.mjs)
    S.segmentsEnd?.(item);
    if (item.state === "done") {
      tally.done++;
      // ตัดมาแค่ช่วงเดียว เทียบกับทั้งเรื่องไม่ได้
      if (!item.job.cut) tally.saved += item.result.srcSize - item.result.size;
      if (item.result.damaged) tally.damaged++;
    } else if (item.state === "fail") tally.failed++;
  }
  S.resultOf = resultOf;
  function resultOf(item) {
    const { bytes } = S.guess(item.job, item.source),
      codec = S.table.codecs.find((c) => c.id === item.job.spec.video.encoder),
      ext = S.table.containers.find((c) => c.id === item.job.spec.container).ext || codec.rawExt,
      stem = `${folderOf(item)}\\${item.job.name || S.nameOf(item.job.src).replace(/\.[^.]+$/, "")}`;
    let path = `${stem}.${ext}`;
    for (let n = 2; S.disk.has(path); n++) path = `${stem} (${n}).${ext}`;
    S.disk.add(path);
    const more = Math.round((bytes / item.source.size - 1) * 100);
    return {
      path,
      size: bytes,
      srcSize: item.source.size,
      duration: item.source.duration,
      frames: S.outFrames(item.job, item.source),
      took: 93.4,
      ram: 1_321_205_760,
      commands: [`ffmpeg -i "${item.job.src}" -c:v ${codec.lib} "${path}"`],
      encoder: codec.label,
      damaged: !!S.fileOf(item.job.src).hurt,
      notes: [...(S.fileOf(item.job.src).hurt ?? []), ...(more > 0 ? [`ไฟล์ใหม่ใหญ่กว่าต้นฉบับ ${more}%`] : [])],
    };
  }
  const PHASES = [
    [12, "กำลังแปลงเสียง 1 จาก 1 เป็น AAC"],
    [88, "กำลังเข้ารหัสภาพ"],
    [94, "กำลังรวมไฟล์"],
    [101, "กำลังตรวจไฟล์ใหม่"],
  ];
  function step(item) {
    const name = S.nameOf(item.job.src),
      file = S.fileOf(item.job.src),
      stopAt = file.fail?.at ?? Infinity,
      top = S.hold ?? Infinity,
      now = Math.max(pct.get(item.id) ?? 0, Math.min((pct.get(item.id) ?? 0) + 100 / S.steps, top));
    if (item.bad) {
      const problem = S.fail("badsource", "อ่านไฟล์นี้ไม่ได้", [item.bad, `ไฟล์ต้นฉบับ ${name} ไม่ถูกแตะ`]);
      finish(item, { state: "fail", problem });
      return S.changed();
    }
    // ขั้นที่ต้องจบก่อนเข้ารหัส เช่นหา crf จากคะแนน (sim-aim.mjs) ไม่เปิดชั้นนั้นก็ไม่มี
    const first = S.firstStep?.(item);
    if (first?.problem) {
      finish(item, { state: "fail", problem: first.problem });
      return S.changed();
    }
    if (first) return;
    if (now >= stopAt) {
      finish(item, { state: "fail", problem: file.fail.problem(name) });
      return S.changed();
    }
    if (now >= 100) {
      finish(item, { state: "done", result: S.resultOf(item), problem: null });
      return S.changed();
    }
    pct.set(item.id, now);
    const picture = now > 12 && now < 88;
    window.__emit("venc-progress", {
      id: item.id,
      step: {
        phase: PHASES.find(([to]) => now < to)[1],
        pct: now,
        eta: now > 3 ? Math.round((100 - now) * 1.7) : null,
        fps: picture ? 61.8 : null,
        bytes: picture ? Math.round(now * 412_000) : 0,
        ...S.segmentsAt?.(item, now),
      },
    });
  }
  /** เรื่องที่สั่งหยุดแล้ว เครื่องยนต์รู้ตัวรอบถัดไป */
  const asked = new Set();
  function tick() {
    if (!q.running) return;
    for (const item of working().filter((i) => asked.delete(i.id))) {
      stopOne(item);
      S.changed();
    }
    for (const item of working()) step(item);
    const quiet = q.pausing || q.stopping;
    while (!quiet && working().length < S.settings.encode.jobs && waiting().length) {
      const next = waiting()[0];
      Object.assign(next, { state: "work", problem: null });
      S.segmentsBegin?.(next);
      S.changed();
    }
    if (working().length) return;
    const natural = !quiet;
    Object.assign(q, { running: false, pausing: false, stopping: false });
    S.changed();
    if (natural) window.__emit("venc-finished", { ...tally, after: tally.done + tally.failed ? q.after : "" });
  }
  setInterval(tick, S.tick);

  const stopOne = (item) =>
    finish(item, {
      state: "stop",
      problem: S.fail("cancelled", "หยุดแล้ว", ["ไฟล์ใหม่ที่ทำค้างถูกลบแล้ว", `ไฟล์ต้นฉบับ ${S.nameOf(item.job.src)} ไม่ถูกแตะ`]),
    });

  Object.assign(S.commands, {
    venc_queue_start: async ({ ids } = {}) => {
      // ที่ว่างตึง Rust ลองคาดขนาดให้ก่อน ใช้เวลาเป็นนาที กดหยุดระหว่างนี้ได้
      beginStop = false;
      for (const end = Date.now() + S.startMs; Date.now() < end; await new Promise((r) => setTimeout(r, 20)))
        if (beginStop) throw S.fail("cancelled", "หยุดแล้ว", ["ยังไม่ได้เริ่มแปลงเรื่องไหน"]);
      const chosen = q.items.filter((i) => i.state === "wait" && (!ids?.length || ids.includes(i.id))),
        why = refuse(chosen);
      if (why) throw why;
      if (!q.running) {
        tally = { done: 0, failed: 0, damaged: 0, saved: 0 };
        only = ids?.length ? new Set(ids) : null;
      } else if (ids?.length) ids.forEach((id) => only?.add(id));
      else only = null;
      Object.assign(q, { running: true, pausing: false, stopping: false });
      S.changed();
    },
    venc_queue_pause: ({ on }) => {
      q.pausing = !!on && q.running;
      S.changed();
    },
    venc_queue_stop: ({ id } = {}) => {
      for (const item of working().filter((i) => !id || i.id === id)) asked.add(item.id);
      if (!id) {
        q.stopping = q.running;
        beginStop = true;
      }
      S.changed();
    },
    venc_queue_after: ({ kind }) => {
      q.after = kind;
      S.changed();
    },
  });
}
