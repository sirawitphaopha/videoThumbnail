// แบ่งท่อนของ Rust จำลอง venc_segments venc_segments_drop ช่อง segments ใน venc-progress กับในเรื่องของคิว (แผน encode ชั้น 5.1 · ข้อตกลง 5.1 หัวข้อ 4.1)
// ต่อท้ายทุกส่วนใน sim.mjs · รันในหน้าเว็บ ห้ามอ้างของข้างนอก · จดท่อนลง sessionStorage แทน segments.json โหลดหน้าใหม่จึงเท่ากับปิดแล้วเปิดโปรแกรม
// สั่งจากหน้าเว็บทาง window.__enc
//   segment เปิดให้แบ่งจริง ไม่เปิดตอบว่าไม่แบ่งทุกเรื่อง ตัวตรวจอื่นได้คิวแบบเดิม · segTogether ทำพร้อมกันกี่ท่อน · segCount = { [ที่อยู่ไฟล์]: 60 } จำนวนท่อน
//   segNo = { [ที่อยู่ไฟล์]: "เหตุผล" } เรื่องนี้แบ่งไม่ได้ · segFail = "เหตุผล" ถามไม่สำเร็จ · segMs หน่วงคำตอบ · segAsks งานที่ถามมาทั้งหมด
//   segBad = { [เลขเรื่อง]: 5 } ท่อนนี้ไม่สำเร็จ · segNext = false ไม่บอกท่อนแรกที่ยังไม่เสร็จ · dropFail = { kind, title, detail } ลบไม่ได้
//   parts ท่อนที่เก็บบนดิสก์ { [เลขเรื่อง]: { key, total, done: [0, 2], bytes } } · segRows(id) ท่อนตามที่ส่งล่าสุด · segOld(id) ทำให้ท่อนที่เก็บไว้ไม่ตรงกับต้นฉบับ
export const SEGMENT_DEFAULTS = {
  segment: false,
  segTogether: 3,
  segCount: {},
  segNo: {},
  segFail: null,
  segMs: 5,
  segBad: {},
  segNext: true,
  dropFail: null,
};

/** จะแบ่งไหม ประโยคเดียวกับ vencode/segment/able.rs · ไฟล์เทสสั้นทุกไฟล์ จึงไม่ดูว่าเรื่องสั้นเกินกว่าจะแบ่ง */
export function simSegmentPlan(S) {
  const HOUR = 3600;
  const noWhy = (job, src) => {
    const { video } = job.spec,
      codec = S.table.codecs.find((c) => c.id === video.encoder),
      f = S.filtersOf(job.spec);
    if (S.segNo[job.src]) return S.segNo[job.src];
    const why = [
      [codec.hardware, "การเข้ารหัสด้วยการ์ดจอแบ่งท่อนไม่ได้"],
      [video.exe, "ตัวเข้ารหัสที่เพิ่มเองยังไม่ได้ลองแบ่งท่อน"],
      [["bitrate", "size"].includes(video.rate.mode), "การตั้งบิตเรตหรือขนาดไฟล์ต้องแบ่งบิตจากทั้งเรื่อง"],
      [src.video.vfr, "ต้นฉบับเฟรมเรตไม่คงที่"],
      [f.scan === "deint", "การแก้ภาพสลับเส้นต้องเห็นเฟรมข้างเคียง"],
      [f.scan, "การคืนฟิล์มต้องเห็นเฟรมข้างเคียง"],
      [f.noise.kind === "hqdn3d", "การลดนอยส์แบบ hqdn3d ต้องเห็นเฟรมข้างเคียง"],
      [f.deshake, "การกันภาพสั่นต้องเห็นเฟรมข้างเคียง"],
    ].find(([on]) => on)?.[1];
    return why ? `${why} จึงทำรวดเดียว` : "";
  };
  S.segmentPlan = (job) => {
    const mode = job.segments ?? "auto",
      why = noWhy(job, S.readSource(job.src)),
      no = (can, why) => ({ can, on: false, why, together: 1 });
    if (why) return no(false, why);
    if (mode === "off") return no(true, "");
    if (mode === "on" && S.segment) return { can: true, on: true, why: "", together: S.segTogether };
    if (S.segment && S.queue.items.some((i) => i.job.src === job.src && i.segments))
      return { can: true, on: true, why: "", together: S.segTogether };
    const seconds = S.queue.items.find((i) => i.job.src === job.src && i.estimate)?.estimate.seconds;
    if (seconds === undefined && S.segment) return no(true, "ยังไม่ได้คาดเวลา โปรแกรมดูให้ตอนเริ่มว่าควรแบ่งไหม");
    if (!S.segment || seconds <= HOUR) return no(true, "งานนี้คาดว่าใช้เวลาไม่ถึงหนึ่งชั่วโมง จึงทำรวดเดียว");
    return { can: true, on: true, why: "", together: S.segTogether };
  };
}

export function simSegment(S) {
  const STORE = "enc-sim-parts",
    /** ช่วงของแถบที่เป็นการเข้ารหัสภาพ ตรงกับ PHASES ใน sim-queue.mjs */
    FROM = 12,
    TO = 88,
    byId = (id) => S.queue.items.find((i) => i.id === id),
    /** เรื่องที่กำลังทำแบบแบ่งท่อน เลขเรื่องไปหา { sizes, kept, rows } */
    live = new Map(),
    notes = new Map();
  S.parts = JSON.parse(sessionStorage.getItem(STORE) ?? "{}");
  S.segAsks = [];
  const save = () => sessionStorage.setItem(STORE, JSON.stringify(S.parts));
  /** ช่องของงานที่เปลี่ยนแล้วท่อนเดิมใช้ไม่ได้ เสียงกับซับไม่เกี่ยว */
  const keyOf = ({ src, spec, cut, crop, burn, zones }) =>
    JSON.stringify([src, spec.video, spec.picture, cut, crop, burn, zones]);
  /** ประโยคเดียวกับ EDITED ใน vencode/queue/parts.rs */
  const EDITED = "แก้ค่าของภาพหลังทำค้างไว้";
  /** aside คือชุดก่อนหน้าที่ยังเก็บไว้จนไฟล์ใหม่ผ่าน */
  const summary = ({ key, total, done, bytes, aside = 0 }, item) => {
    const next = Array.from({ length: total }, (_, i) => i).find((i) => !done.includes(i));
    return {
      done: done.length,
      total,
      bytes,
      stale: item && key !== keyOf(item.job) ? EDITED : null,
      old: aside,
      ...(S.segNext && next !== undefined ? { next: next + 1 } : {}),
    };
  };

  // ---------- เดินงาน (sim-queue.mjs เรียก)
  /** แต่ละท่อนยาวไม่เท่ากัน ทำพร้อมกันแล้วท่อนหลังเสร็จก่อนท่อนหน้าได้เหมือนของจริง */
  const sizesOf = (item) => {
    const total = S.segCount[item.job.src] ?? Math.max(4, Math.ceil(item.source.duration / 210)),
      weights = Array.from({ length: total }, (_, i) => [1.25, 0.8, 1, 0.9, 1.05][i % 5]),
      each = S.outFrames(item.job, item.source) / weights.reduce((a, b) => a + b);
    return weights.map((w) => Math.round(w * each));
  };
  /** สภาพของทุกท่อนเมื่อทำไปแล้ว work เฟรมรวม null คือยังไม่ถึงขั้นภาพ · ทุกตัวที่ทำพร้อมกันเดินเร็วเท่ากัน */
  function rowsAt({ sizes, kept }, work) {
    const rows = sizes.map((frames, i) =>
        kept.includes(i) ? { state: "done", frames, at: frames } : { state: "wait", frames, at: 0 },
      ),
      line = work === null ? [] : rows.filter((r) => r.state === "wait");
    let left = work,
      hands = line.splice(0, S.segTogether);
    hands.forEach((r) => (r.state = "run"));
    while (hands.length && left > 0.5) {
      const go = Math.min(left / hands.length, ...hands.map((r) => r.frames - r.at));
      hands.forEach((r) => (r.at += go));
      left -= go * hands.length;
      for (const r of hands.filter((r) => r.frames - r.at < 0.5)) Object.assign(r, { state: "done", at: r.frames });
      const free = S.segTogether - hands.filter((r) => r.state === "run").length,
        more = line.splice(0, free);
      more.forEach((r) => (r.state = "run"));
      hands = [...hands.filter((r) => r.state === "run"), ...more];
    }
    return rows.map((r) => ({ ...r, at: Math.round(r.at) }));
  }
  const sum = (list) => list.reduce((a, b) => a + b, 0);
  S.segmentsBegin = (item) => {
    const old = S.parts[item.id],
      fits = old?.key === keyOf(item.job);
    delete item.segments;
    notes.delete(item.id);
    if (item.bad || !S.segmentPlan(item.job).on) return S.dropParts(item.id);
    if (old && !fits) {
      notes.set(item.id, "เริ่มทำใหม่ทั้งเรื่อง เพราะไฟล์ต้นฉบับเปลี่ยนไปจากตอนที่ทำค้าง");
    }
    const sizes = sizesOf(item),
      kept = fits ? old.done : [];
    live.set(item.id, { sizes, kept, rows: [] });
    S.parts[item.id] = {
      key: keyOf(item.job),
      total: sizes.length,
      done: kept,
      bytes: fits ? old.bytes : 0,
      aside: fits ? old.aside : (old?.bytes ?? 0) + (old?.aside ?? 0),
    };
    save();
    if (kept.length) S.pct.set(item.id, FROM + ((TO - FROM) * sum(kept.map((i) => sizes[i]))) / sum(sizes));
  };
  S.segmentsAt = (item, now) => {
    const run = live.get(item.id);
    if (!run) return {};
    const all = sum(run.sizes),
      share = Math.min(1, Math.max(0, (now - FROM) / (TO - FROM))),
      had = sum(run.kept.map((i) => run.sizes[i]));
    run.rows = now < FROM ? rowsAt(run, null) : rowsAt(run, share * all - had);
    const done = run.rows.flatMap((r, i) => (r.state === "done" ? [i] : [])),
      { bytes } = S.guess(item.job, item.source);
    Object.assign(S.parts[item.id], {
      done,
      bytes: Math.round((bytes * sum(done.map((i) => run.sizes[i]))) / all),
    });
    save();
    const bad = S.segBad[item.id];
    if (bad) run.rows[bad - 1].state = "bad";
    // ขั้นภาพบอกจำนวนท่อนในชื่อขั้นด้วย
    const phase =
      now > FROM && now < TO ? { phase: `กำลังเข้ารหัสภาพ เสร็จ ${done.length} จาก ${run.rows.length} ท่อน` } : {};
    return { ...phase, segments: { together: S.segTogether, rows: run.rows } };
  };
  S.segmentsEnd = (item) => {
    const mine = S.parts[item.id];
    if (!live.delete(item.id) || !mine) return;
    if (item.state === "done") {
      if (notes.has(item.id)) item.result.notes.push(notes.get(item.id));
      return S.dropParts(item.id);
    }
    if (!mine.done.length && !mine.aside) return S.dropParts(item.id);
    item.segments = summary(mine, item);
    if (item.state === "stop") item.problem.detail[0] = `เก็บท่อนที่เสร็จแล้วไว้ ${mine.done.length} จาก ${mine.total} ท่อน`;
  };
  S.dropParts = (id) => {
    delete S.parts[id];
    save();
  };
  S.segRows = (id) => live.get(id)?.rows ?? null;
  S.segOld = (id) => {
    S.parts[id].key = "ต้นฉบับคนละไฟล์";
    save();
  };

  // ---------- เปิดโปรแกรมกับวางคิวใหม่
  const { open, load } = S;
  S.open = () => {
    open();
    for (const i of S.queue.items)
      if (S.parts[i.id]?.done.length && i.state !== "done") i.segments = summary(S.parts[i.id], i);
    seedParts();
  };
  S.load = (seed) => {
    S.parts = {};
    live.clear();
    load(seed);
    seedParts();
    for (const i of S.queue.items) if (i.state === "work") S.segmentsBegin(i);
  };
  /** ตัวตรวจวาง segments มากับเรื่อง ต้องมีท่อนบนดิสก์ให้ทำต่อหรือลบได้จริง */
  function seedParts() {
    for (const { id, job, segments } of S.queue.items)
      if (segments && !S.parts[id]) {
        const skip = (segments.next ?? segments.done + 1) - 1,
          done = Array.from({ length: segments.done + 1 }, (_, i) => i).filter((i) => i !== skip);
        S.parts[id] = {
          key: keyOf(job),
          total: segments.total,
          done: done.slice(0, segments.done),
          bytes: segments.bytes,
        };
        S.segCount[job.src] = segments.total;
      }
    save();
  }

  // ---------- คำสั่ง
  const { venc_queue_set, venc_queue_remove } = S.commands;
  Object.assign(S.commands, {
    venc_segments: async ({ job }) => {
      S.segAsks.push(structuredClone(job));
      await new Promise((go) => setTimeout(go, S.segMs));
      if (S.segFail) throw S.fail("other", S.segFail);
      return S.segmentPlan(job);
    },
    venc_segments_drop: ({ id }) => {
      const item = byId(id);
      if (S.dropFail) throw S.dropFail;
      if (item?.state === "work") throw S.fail("busy", `${item.title} กำลังทำอยู่ ลบท่อนไม่ได้`, ["หยุดเรื่องนี้ก่อน"]);
      S.dropParts(id);
      if (item) delete item.segments;
      S.changed();
    },
    venc_queue_set: async (a) => {
      await venc_queue_set(a);
      const picture = ["spec", "crop", "burn", "zones"].some((k) => a[k] !== undefined);
      for (const item of a.ids.map(byId).filter(Boolean)) {
        if (a.segments) item.job.segments = a.segments;
        // ท่อนอยู่ต่อจนไฟล์ใหม่ผ่าน แก้ค่ากลับแล้วทำต่อได้อีก
        if (picture && item.segments && S.parts[item.id]) item.segments = summary(S.parts[item.id], item);
      }
      S.changed();
    },
    venc_queue_remove: (a) => {
      venc_queue_remove(a);
      a.ids.forEach(S.dropParts);
    },
  });
}
