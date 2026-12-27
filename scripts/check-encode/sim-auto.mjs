// ตั้งเวลา จุดพัก เฝ้าโฟลเดอร์ คำสั่งเมื่อเสร็จ และแม่แบบชื่อ ของ Rust จำลอง (แผน encode ชั้น 5.4 · BUGS ข้อ 1171)
// รันในหน้าเว็บหลัง simQueue ห้ามอ้างของข้างนอก
// สั่งจากหน้าเว็บทาง window.__enc
//   auto ค่าที่จำไว้ · trouble[ที่อยู่] เหตุที่เฝ้าโฟลเดอร์นั้นไม่ได้ · noDir ที่อยู่ที่ไม่มีจริง
//   due() ให้ถึงเวลาที่ตั้งไว้ทันที · arrive(ที่อยู่, ไฟล์) ไฟล์เข้าโฟลเดอร์ที่เฝ้า
export const AUTO_DEFAULTS = { auto: null, trouble: {}, noDir: [] };

export function simAuto(S) {
  const EACH = ["file", "source", "folder", "title"],
    ALL = ["done", "failed"];
  S.auto ??= { folders: [], command: { on: false, tool: "", args: ["{file}"], when: "each" } };
  Object.assign(S.queue, { startAt: S.queue.startAt ?? null, missed: S.queue.missed ?? null });
  let next = 1;
  const seen = () => ({
    ...structuredClone(S.auto),
    folders: S.auto.folders.map((f) => ({ ...structuredClone(f), trouble: S.trouble[f.dir] ?? null })),
  });
  const told = () => window.__emit("venc-auto", seen());
  const quote = (word) => (/[\s"]/.test(word) || !word ? `"${word}"` : word);
  const shown = (c) => {
    const slots = c.when === "all" ? ALL : EACH,
      wrong = c.args.flatMap((a) => [...a.matchAll(/\{(\w+)\}/g)].map((m) => m[1])).find((s) => !slots.includes(s));
    return {
      line: c.tool ? [c.tool, ...c.args].map(quote).join(" ") : "",
      problem: !c.tool
        ? "ยังไม่ได้เลือกโปรแกรม"
        : !/\.exe$/i.test(c.tool)
          ? "เลือกได้เฉพาะไฟล์ .exe"
          : wrong
            ? `ใช้ {${wrong}} กับแบบนี้ไม่ได้`
            : null,
      slots,
    };
  };
  const start = (ids) => S.commands.venc_queue_start({ ids });
  Object.assign(S.commands, {
    venc_auto: () => seen(),
    venc_auto_folder: ({ folder, old }) => {
      if (S.noDir.includes(folder.dir)) throw S.fail("folder", "ไม่เจอโฟลเดอร์นี้");
      const same = S.auto.folders.find((f) => f.dir.toLowerCase() === folder.dir.toLowerCase());
      if (same && same.id !== folder.id) throw S.fail("folder", "เฝ้าโฟลเดอร์นี้อยู่แล้ว");
      const { trouble: _, ...kept } = folder;
      if (same) Object.assign(same, kept);
      else S.auto.folders.push({ ...kept, id: `w${next++}`, added: 0, old });
      told();
    },
    venc_auto_folder_remove: ({ id }) => {
      S.auto.folders = S.auto.folders.filter((f) => f.id !== id);
      told();
    },
    venc_auto_shown: ({ command }) => shown(command),
    venc_auto_command: ({ command, seen: line }) => {
      const now = shown(command);
      if (command.on && now.problem) throw S.fail("command", now.problem);
      if (command.on && line !== now.line) throw S.fail("command", "คำสั่งเปลี่ยนไปจากที่เห็น");
      S.auto.command = command;
      told();
    },
    venc_name_check: ({ rule }) => {
      const wrong = [...rule.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
      const bad = wrong.find((s) => !["name", "title", "preset", "codec", "res", "date"].includes(s));
      if (bad) return `ไม่มีช่อง {${bad}}`;
      if (/(^|\\)\.\.(\\|$)/.test(rule) || /^[a-z]:/i.test(rule)) return "ออกไปนอกที่เก็บไฟล์ใหม่ไม่ได้";
      return null;
    },
    venc_queue_at: ({ at }) => {
      if (at !== null && at <= Date.now()) throw S.fail("time", "เวลานี้ผ่านไปแล้ว");
      Object.assign(S.queue, { startAt: at, missed: null });
      S.changed();
    },
    venc_queue_halt: ({ id, on }) => {
      const item = S.queue.items.find((i) => i.id === id);
      if (item) item.halt = on;
      S.changed();
    },
    venc_queue_write: () => {
      if (S.diskFull) throw S.fail("other", "จดไม่ได้", ["ที่ว่างหมด"]);
      S.queue.unwritten = null;
      S.changed();
    },
    venc_queue_missed_seen: () => {
      S.queue.missed = null;
      S.changed();
    },
  });
  /** จุดพัก เรื่องที่ติดไว้จบแล้วคิวพัก (queue/run.rs) */
  const ended = S.segmentsEnd;
  S.segmentsEnd = (item) => {
    ended?.(item);
    if (!item.halt) return;
    item.halt = false;
    if (S.queue.items.some((i) => i.state === "wait")) S.queue.pausing = true;
  };
  S.due = () => {
    S.queue.startAt = null;
    return start().catch((why) => {
      S.queue.missed = why;
      S.changed();
    });
  };
  S.arrive = async (dir, src) => {
    const f = S.auto.folders.find((f) => f.dir === dir && f.on);
    if (!f) return;
    const { id: _, ...recipe } = { spec: f.spec, preset: f.preset, presetName: f.presetName };
    const ids = await S.commands.venc_queue_add({ files: [{ path: src }], ...recipe });
    f.added += ids.length;
    told();
    if (f.start) await start(ids);
  };
}
