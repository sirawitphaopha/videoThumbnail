// ข้อมูลช่องของหน้าตั้งค่าละเอียด ครบทุกค่า ใช้ได้จริง และตรงกับที่ตัวสร้างสร้าง (BUGS ข้อ 1075)
// ใช้: node scripts/check-encode-fields.mjs [--fields=โฟลเดอร์ลองของพัง] · ไม่เปิดหน้าจอ ไม่กี่วินาที · ลองกับ ffmpeg จริงอยู่ check-encode-values.mjs
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { encodeTable } from "./check-encode/table.mjs";
import { okValue } from "./make-encode-fields/shape.mjs";

const DATA = "src/lib/encode/data",
  FIELDS = process.argv.find((a) => a.startsWith("--fields="))?.slice(9) ?? `${DATA}/fields`,
  TABS = ["main", "frame", "rate", "analysis", "misc"],
  KINDS = ["switch", "number", "choice", "text", "file", "parts", "matrix", "times"],
  THAI = /[ก-๙]/;
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
let pass = 0,
  fail = 0;
const none = (name, bad) => {
  if (bad.length) fail++;
  else pass++;
  console.log(
    `${bad.length ? "✗" : "✓"} ${name}${bad.length ? ` · ${bad.length} จุด ${bad.slice(0, 12).join(" ")}` : ""}`,
  );
};

const made = spawnSync(process.execPath, ["scripts/make-encode-fields.mjs", "--check"], {
  encoding: "utf8",
  windowsHide: true,
});
none("ไฟล์ตรงกับที่ตัวสร้างสร้าง", made.status ? [made.stdout.trim() || made.stderr.trim()] : []);

const files = Object.fromEntries(readdirSync(FIELDS).map((f) => [f.replace(".json", ""), read(`${FIELDS}/${f}`)]));
const every = Object.entries(files).flatMap(([id, d]) => d.fields.map((f) => ({ id, f, d, at: `${id}:${f.name}` })));
const bad = (test) => every.filter(test).map((x) => x.at);

none("ครบสิบห้าตัวเข้ารหัส", Object.keys(files).length === 15 ? [] : Object.keys(files));
none(
  "ทุกค่าของตัวเข้ารหัสซีพียูมีช่อง ไม่มีค่าไหนหาย",
  Object.entries(files).flatMap(([id, d]) => {
    const path = `${DATA}/params/${id}.json`;
    if (!existsSync(path)) return [];
    const have = new Set(d.fields.map((f) => f.name));
    return read(path)
      .items.filter((i) => !i.sub && !have.has(i.name))
      .map((i) => `${id}:${i.name}`);
  }),
);
none(
  "ไม่มีช่องซ้ำ",
  Object.entries(files).flatMap(([id, d]) => {
    const names = d.fields.map((f) => f.name);
    return names.filter((n, i) => names.indexOf(n) !== i).map((n) => `${id}:${n}`);
  }),
);
none(
  "แท็บกับชนิดรู้จักทุกช่อง",
  bad(({ f }) => !TABS.includes(f.tab) || !KINDS.includes(f.kind) || !f.group),
);
none(
  "ความหมายเป็นภาษาไทยทุกช่อง",
  bad(({ f }) => !THAI.test(f.what)),
);
none(
  "ไม่มีจุดกลางกับเครื่องหมายคำถามในข้อความบนจอ",
  bad(({ f }) => / · |\?/.test([f.what, f.tip, f.why, f.group].join(" "))),
);
none(
  "ช่องที่กดไม่ได้มีเหตุผล",
  bad(({ f }) => f.use !== "yes" && !f.why),
);
none(
  "ช่องเลขที่ปรับได้มีขั้นที่มากกว่าศูนย์ และด้านล่างไม่เกินด้านบน",
  bad(({ f }) => f.use === "yes" && f.kind === "number" && (!(f.step > 0) || f.min > f.max)),
);
none(
  "ช่องเลือกมีอย่างน้อยสองตัวเลือก ไม่ซ้ำ",
  bad(({ f }) => {
    if (f.kind !== "choice" || f.use !== "yes") return false;
    const v = f.choices.map((c) => c.value);
    return v.length < 2 || new Set(v).size !== v.length;
  }),
);
none(
  "ค่าย่อยมีช่วงครบสองด้าน",
  bad(({ f }) => f.kind === "parts" && f.parts.some((p) => !(p.min < p.max) || !p.what)),
);

none(
  "ค่าที่ตัวเข้ารหัสใช้จริงอยู่ในช่วงของช่อง ทุก preset ทุก tune",
  Object.entries(files).flatMap(([id, d]) => {
    const by = new Map(d.fields.map((f) => [f.name, f])),
      { base, speed, tune, pair } = d.defaults;
    const sets = [base, ...[speed, tune, pair].flatMap((layer) => Object.values(layer))];
    return [
      ...new Set(
        sets.flatMap((s) =>
          Object.entries(s)
            .filter(([n, v]) => !by.has(n) || !okValue(by.get(n), v))
            .map(([n, v]) => `${id}:${n}=${v}`),
        ),
      ),
    ];
  }),
);
none(
  "ค่าแม่มีจริง ไม่วน และค่าที่แปลว่าปิดเป็นค่าที่ช่องนั้นรับ",
  bad(({ f, d }) => {
    const by = new Map(d.fields.map((x) => [x.name, x])),
      seen = new Set([f.name]);
    for (let at = f; at.parent; at = by.get(at.parent.name)) {
      const up = by.get(at.parent.name);
      if (!up || seen.has(up.name)) return true;
      seen.add(up.name);
      if (!up.bind && at.parent.off.some((v) => v && !okValue(up, v))) return true;
    }
    return false;
  }),
);
none(
  "เลขต่ำสุดกับสูงสุดของช่องตรงกับช่วงที่เขียนให้คนอ่าน (ref ของ x265 เคยเขียนว่าถึง 16 ทั้งที่รับแค่ 8)",
  bad(({ f }) => {
    const said = f.kind === "number" && !f.bind && /^(-?[\d.]+) ถึง (-?[\d.]+)$/.exec(f.range);
    return said && (Number(said[1]) !== f.min || Number(said[2]) !== f.max);
  }),
);
none(
  "สวิตช์เขียนว่ารับ เปิด ปิด ไม่ใช่คำของค่าอื่นในแถวเดียวกัน",
  bad(({ f }) => f.kind === "switch" && f.range !== "เปิด ปิด"),
);
none(
  "ช่องที่รับเฉพาะจำนวนเต็ม ค่าตั้งต้น ขอบ และทีละเท่าไหร่ เป็นจำนวนเต็มครบ",
  bad(({ f, d }) => {
    const at = Number(d.defaults.base[f.name] ?? NaN);
    return (
      f.whole && [f.min ?? 0, f.max ?? 0, f.step ?? 1, Number.isNaN(at) ? 0 : at].some((n) => !Number.isInteger(n))
    );
  }),
);
none(
  "ข้อจำกัดตามค่าอื่น ชี้ไปช่องเลขที่มีจริง",
  bad(({ f, d }) => {
    const on = f.limit && d.fields.find((x) => x.name === f.limit.name);
    return f.limit && !(on?.kind === "number" && f.limit.max < on.max && okValue(f, f.limit.value));
  }),
);
none(
  "ชื่ออีกแบบชี้ไปช่องที่ปรับได้",
  bad(({ f, d }) => f.same && d.fields.find((x) => x.name === f.same)?.use !== "yes"),
);

/** ค่าที่ลองแล้วตัวเข้ารหัสล้มหรือค้าง ข้อมูลเดิมติดป้าย warn */
const banned = new Set(
  Object.keys(files)
    .filter((id) => existsSync(`${DATA}/params/${id}.json`))
    .flatMap((id) =>
      read(`${DATA}/params/${id}.json`)
        .items.filter((i) => i.ffmpeg === "warn")
        .map((i) => `${id}:${i.name}`),
    ),
);
none(
  "ค่าที่ห้ามใช้กดไม่ได้ และบอกว่าห้ามใช้",
  bad(({ f, at }) => banned.has(at) && (f.use !== "no" || !/ห้ามใช้/.test(f.why))),
);
none(
  "เหตุผลตรงกับเรื่องของช่อง",
  bad(({ f }) => /ไฟล์เข้าออก/.test(f.why ?? "") && /รายงาน|ห้ามใช้|สลับ/.test(`${f.what} ${f.why}`)),
);
none(
  "ช่องที่ปรับได้ไม่เล่าว่าเป็นเรื่องที่โปรแกรมทำให้",
  bad(({ f }) => f.use === "yes" && (f.group === "โปรแกรมจัดการให้" || /ไฟล์เข้าออก|ffmpeg ทำให้/.test(f.what + f.tip))),
);
none(
  "คำว่าลบกับบวกที่แปลว่าเครื่องหมาย เขียนว่าค่าลบค่าบวก",
  bad(({ f }) => /(^|\s)(ลบ|บวก)(ให้บิต|แล้วเฟรม|ช่วย|คม|เก็บ|ถือว่า| \d)/.test(f.tip)),
);
none(
  "ในตัวเข้ารหัสเดียวกัน ความหมายไม่ซ้ำกัน ยกเว้นชื่ออีกแบบของค่าเดียวกัน",
  Object.entries(files).flatMap(([id, { fields }]) => {
    const own = fields.filter((f) => !f.same),
      count = Map.groupBy(own, (f) => f.what);
    return [...count.values()].filter((g) => g.length > 1).map((g) => `${id}:${g.map((f) => f.name).join("=")}`);
  }),
);
none(
  "ไม่มีคำว่ายังไม่ได้ลองขึ้นจอ",
  bad(({ f }) => /ยังไม่ได้ลอง|ยังไม่ทราบ|ไม่แน่ใจ/.test(`${f.what} ${f.tip} ${f.why}`)),
);
const { codecs: kinds } = encodeTable(),
  /** ช่องที่คุมค่ากลาง ตัวเข้ารหัสต้องทำได้จริงตามตารางของ Rust */
  able = {
    "rate.crf": (c) => c.rates.includes("crf"),
    "rate.kbps": (c) => c.rates.includes("bitrate"),
    "rate.lossless": (c) => c.rates.includes("lossless"),
    "rate.passes": (c) => c.passes > 1,
    "rate.maxKbps": (c) => c.caps.length > 0,
    "rate.bufKbps": (c) => c.caps.length > 0,
    bits: (c) => c.bits.length > 0,
    chroma: (c) => c.chroma.length > 0,
  };
none(
  "ช่องที่คุมค่ากลาง ตัวเข้ารหัสทำได้จริงตามตารางของ Rust",
  bad(({ id, f }) => able[f.bind] && !able[f.bind](kinds.find((c) => c.id === id))),
);
const card = read("docs/research/encode/data/gpu-options.json");
none(
  "ป้ายเปิดกับปิดใช้เฉพาะตัวเลือกที่ ffmpeg ไม่ได้ตั้งชื่อ",
  bad(
    ({ id, f }) =>
      f.choices?.some((c) => c.label === "เปิด") && card[id]?.find((o) => o.name === f.name)?.choices.length > 0,
  ),
);
none(
  "ช่องเลขคุณภาพของการ์ดจอเป็นตัวเดียวกับที่คำสั่งใช้ และไม่รับ -1",
  bad(
    ({ id, f }) =>
      f.bind === "rate.crf" &&
      /_(amf|nvenc)$/.test(id) &&
      (f.name !== (id.endsWith("amf") ? "qp_i" : "cq") || f.min < 0 || f.words),
  ),
);

const { devices, codecs } = { devices: read(`${DATA}/devices.json`), codecs: ["h264", "hevc", "av1", "vp9"] };
none(
  "เครื่องเล่นทุกเครื่องมีที่มา และชนิดภาพที่รู้จัก",
  devices
    .filter((d) => !d.source || !d.name || Object.keys(d.codecs).some((c) => !codecs.includes(c)))
    .map((d) => d.id),
);
none(
  "เครื่องเล่นไม่ซ้ำ",
  devices.map((d) => d.id).filter((id, i, all) => all.indexOf(id) !== i),
);
console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail} · ${every.length} ช่อง ${Object.keys(files).length} ตัวเข้ารหัส`);
process.exit(fail ? 1 : 0);
