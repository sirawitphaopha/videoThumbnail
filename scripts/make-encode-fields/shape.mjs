// แปลงช่วงค่าที่เขียนเป็นภาษาคนในข้อมูลเดิม เป็นชนิดของช่องบนหน้าจอ (BUGS ข้อ 1075 · ข้อตกลงชั้น 1.4)
// เลขที่ไม่รู้ขอบเขียนแค่ด้านที่รู้ ไม่เดา · ตัวที่อ่านเองไม่ได้ เขียนใน layout ของตัวเข้ารหัสนั้น

const UNITS = {
  "kbit/s": "kbit/s",
  kbit: "kbit",
  ms: "ms",
  เฟรม: "เฟรม",
  จำนวนเฟรม: "เฟรม",
  เลขเฟรม: "เฟรม",
  เปอร์เซ็นต์: "%",
  จุดภาพ: "จุดภาพ",
  ไบต์: "ไบต์",
  วินาที: "วินาที",
  "จำนวน macroblock": "macroblock",
  "เลข QP": "QP",
};
const NUM = String.raw`-?\d+(?:\.\d+)?`;
const RANGE = new RegExp(`^(${NUM}) ถึง (${NUM})(?: (.*))?$`);
const places = (text) => (String(text).split(".")[1] ?? "").length;

/** ทีละเท่าไหร่ ดูจากจำนวนทศนิยมที่ข้อมูลเดิมเขียนไว้ */
const stepOf = (...texts) => {
  const most = Math.max(...texts.map((t) => (/^-?\d/.test(t ?? "") ? places(t.split(" ")[0]) : 0)));
  return most ? Number((0.1 ** most).toFixed(most)) : 1;
};

/** ความหมายของแต่ละเลขที่เขียนเรียงไว้ในคำอธิบาย เช่น 0 ปิด 1 เปิด 2 อัตโนมัติ */
function meanings(what, values) {
  const at = values.map((v) => {
    const m = new RegExp(`(?:^|\\s)${v.replace(/[.+*]/g, "\\$&")}\\s+(?=[^\\d\\s-])`).exec(what);
    return m ? { v, from: m.index, text: m.index + m[0].length } : null;
  });
  if (at.some((a) => !a)) return {};
  const order = at.toSorted((a, b) => a.from - b.from);
  return Object.fromEntries(order.map((a, i) => [a.v, what.slice(a.text, order[i + 1]?.from).trim()]));
}

/** ตัวเลือกที่ชื่อบอกความหมายอยู่แล้ว */
export const plain = (text) => text.split(" ").map((value) => ({ value, label: value }));

/** ตารางเกรนของสาม AV1 เลือกค่า ISO หรือไฟล์ของตัวเอง โปรแกรมทำตารางจากค่า ISO ให้ (vencode/grain.rs) */
export const GRAIN_TABLE = {
  kind: "file",
  words: [100, 200, 400, 800, 1600, 3200, 6400].map((iso) => ({ value: `iso:${iso}`, label: `ISO ${iso}` })),
  wordsName: "เกรนตามค่า ISO",
  range: "ค่า ISO หรือไฟล์",
  what: "เติมเกรนฟิล์มตอนเล่น เลือกค่า ISO หรือไฟล์ตาราง",
  tip: "ยิ่งเลขมากเกรนยิ่งหนา เกรนไม่ได้อยู่ในภาพ เครื่องเล่นสร้างตอนเล่น ไฟล์จึงไม่ใหญ่ขึ้น หรือเลือกไฟล์ตารางของตัวเอง",
};

export function choices(values, what = "", names = {}) {
  const said = { ...meanings(what, values), ...names };
  return values.map((value) => ({ value, label: said[value] ? `${value} ${said[value]}` : value }));
}

/** ชนิดของช่องจากช่วงค่า · flag คือค่าที่ตัวเข้ารหัสรับเมื่อเปิดกับปิด */
export function shapeOf(item, flag) {
  const range = item.range.trim();
  if (range === "เปิด ปิด") return { kind: "switch", ...flag };
  if (range === "0 1") return { kind: "switch" };
  if (/^(ชื่อไฟล์|ไฟล์ json)$/.test(range)) return { kind: "file" };
  const cells = /^เลข (\d+) ตัว$/.exec(range);
  if (cells && (cells[1] === "16" || cells[1] === "64")) return { kind: "matrix", size: Number(cells[1]) };
  if (UNITS[range]) return { kind: "number", min: 0, step: stepOf(item.default), unit: UNITS[range] };
  if (range === "จำนวน") return { kind: "number", min: 0, step: 1 };
  if (range === "เลข") return { kind: "number", step: stepOf(item.default) };
  const from = new RegExp(`^(${NUM}) ขึ้นไป$`).exec(range);
  if (from) return { kind: "number", min: Number(from[1]), step: stepOf(from[1], item.default) };
  const both = RANGE.exec(range);
  if (both) {
    const [, min, max, tail = ""] = both;
    const by = /ทีละ ([\d.]+)/.exec(tail);
    const unit = UNITS[tail];
    if (tail && !by && !unit && !/^(ที่ 10 บิต|เป็นเลขยกกำลังสอง|เป็นทศนิยมได้|นิยม .*)$/.test(tail)) return null;
    const step = by ? Number(by[1]) : tail === "เป็นทศนิยมได้" ? 0.1 : stepOf(min, max, item.default);
    return { kind: "number", min: Number(min), max: Number(max), step, ...(unit && { unit }) };
  }
  const words = range.split(" ");
  if (words.length > 1 && words.every((w) => /^[\w.+-]+$/.test(w)))
    return { kind: "choice", choices: choices(words, item.what) };
  return null;
}

/** ค่าตั้งต้นที่เขียนเป็นภาษาคน เป็นค่าที่ส่งได้จริง · อ่านไม่ออกหรือช่องไม่รับคืน null แล้วหน้าจอโชว์คำเดิม */
export function defaultOf(field, text) {
  const value = wordOf(field, text);
  return value !== null && okValue(field, value) ? value : null;
}

function wordOf(field, text) {
  const word = text.split(" ")[0];
  if (field.kind === "switch") {
    if (text === "เปิด" || word === "1") return field.on ?? "1";
    if (text === "ปิด" || word === "0") return field.off ?? "0";
    return null;
  }
  if (field.kind === "number") return new RegExp(`^${NUM}$`).test(word) ? word : null;
  if (field.kind === "choice") return field.choices.some((c) => c.value === word) ? word : null;
  if (field.kind === "parts") return text.split(field.join).length === field.parts.length ? text : null;
  return null;
}

/** ช่องนี้รับค่านี้ไหม */
export const okValue = (f, v) => {
  if (f.words?.some((w) => w.value === v)) return true;
  if (f.kind === "switch") return [f.on ?? "1", f.off ?? "0"].includes(v);
  if (f.kind === "choice") return (f.many ? v.split(",") : [v]).every((x) => f.choices.some((c) => c.value === x));
  if (f.kind === "parts")
    return v.split(f.join).every((x, i) => Number(x) >= f.parts[i].min && Number(x) <= f.parts[i].max);
  if (f.kind !== "number") return true;
  return v !== "" && !Number.isNaN(Number(v)) && !(Number(v) < f.min) && !(Number(v) > f.max);
};
