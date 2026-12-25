/* ตัวตรวจของตัวช่วยแบ่งไฟล์หน้าจอ scripts/split-react.mjs (BUGS ข้อ 1194) · แบ่งไฟล์ตัวอย่างในโฟลเดอร์ชั่วคราว ไม่แตะโค้ดของโปรแกรม
   node scripts/check-split-react.mjs */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { free, parse } from "./lib/split-react/scope.mjs";
import { hook, lift, load, openProps, part, place, row, stage, swap } from "./split-react.mjs";

const DIR = "test-media/split-react-tmp",
  SRC = `${DIR}/Demo.tsx`;
let pass = 0,
  fail = 0;
const check = (name, ok, got) => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "ผ่าน" : "ตก  "} ${name}${ok ? "" : "  ได้ " + JSON.stringify(got)}`);
};
const throws = (f) => {
  try {
    f();
    return null;
  } catch (e) {
    return e.message;
  }
};
const has = (code, ...list) => list.filter((x) => !code.includes(x));

const DEMO = `/* หน้าตัวอย่าง */
import { useMemo, useState } from "react";
import type { Row } from "./types";
import Box, { tone as shade } from "../Box";

const LIMIT = 5;
/** แถวรวม */
export const total = (rows: Row[]) => rows.length + LIMIT;
/** หน้าหลัก */
export default function Demo({ rows, onPick }: { rows: Row[]; onPick: (r: Row) => void }) {
  const [q, setQ] = useState("");
  const seen = useMemo(() => rows.filter((r) => r.name.includes(q)), [rows, q]);
  const sum = total(seen);
  let body: React.ReactNode;
  if (!seen.length) {
    body = <p>ว่าง</p>;
  } else {
    const first = seen[0];
    body = <p className={shade}>{first.name}</p>;
  }
  return (
    <Box>
      <input value={q} onChange={(e) => setQ(e.target.value)} data-q />
      {body}
      <ul>
        {seen.map((r) => {
          const on = r.name === q;
          return (
            <li className={on ? "on" : ""} onClick={() => onPick(r)}>
              {r.name}
            </li>
          );
        })}
      </ul>
      <footer>
        รวม {sum} จาก {LIMIT}
      </footer>
    </Box>
  );
}
`;
rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });
writeFileSync(SRC, DEMO);
try {
  const names = [
    ...free(parse("const f = ({ a, b: [c] }, d = z) => { const e = a; return <X y={e.k} {...c}>{d}</X>; };")).keys(),
  ];
  check("หาชื่อจากข้างนอกได้ ไม่นับชื่อที่ประกาศเองกับชื่อช่อง", names.sort().join() === "X,z", names);

  let t = await load(SRC);
  t = openProps(t, "Demo", "DemoProps", "pg");
  t = stage(t, "Demo", "useDemo", null, "let body", "คำค้นกับแถวที่เจอ", {
    type: "DemoProps",
    out: "d",
    outType: "DemoPg",
  });
  t = lift(t, "Demo", "firstRow", "const first", "แถวแรก", { type: "DemoPg", arg: "d" });
  t = row(t, "Demo", "DemoRow", "(r) => {\n          const on", "หนึ่งแถว", {
    type: "DemoPg",
    arg: "d",
    item: "r",
    itemType: "Row",
    keyExpr: "r.id",
  });
  t = part(t, "Demo", "DemoFoot", "<footer>", "แถบล่าง", { pg: "DemoPg" }).replace(
    "<DemoFoot pg={pg} />",
    "<DemoFoot pg={d} />",
  );
  const files = {
    "part/useDemo.ts": { head: "/* ค่ากับงาน */", take: ["DemoProps", "useDemo", "DemoPg"] },
    "part/DemoBits.tsx": { head: "/* ชิ้นย่อย */", take: ["firstRow", "DemoRow", "DemoFoot"] },
  };
  const dry = await place(SRC, t, files);
  check(
    "ลองโดยไม่ใส่ write ได้รายงานครบ ไม่แตะไฟล์",
    dry.length === 3 && !existsSync(`${DIR}/part`) && readFileSync(SRC, "utf8") === DEMO,
    dry,
  );

  await place(SRC, t, files, { write: true });
  const main = readFileSync(SRC, "utf8"),
    work = readFileSync(`${DIR}/part/useDemo.ts`, "utf8"),
    bits = readFileSync(`${DIR}/part/DemoBits.tsx`, "utf8");
  const lost = [
    ...has(
      main,
      'from "./part/useDemo"',
      'from "./part/DemoBits"',
      "/* หน้าตัวอย่าง */",
      "data-q",
      "export const LIMIT",
      "/** หน้าหลัก */\nexport default function Demo",
    ),
    ...has(
      work,
      'import { useMemo, useState } from "react"',
      'import type { Row } from "../types"',
      'import { total } from "../Demo"',
      "export function useDemo",
    ),
    ...has(
      bits,
      'import { tone as shade } from "../../Box"',
      'import { LIMIT } from "../Demo"',
      "const first = seen[0]",
      "export function DemoRow",
      "const on = r.name === q",
    ),
  ];
  check("ที่อยู่ import ปรับตามโฟลเดอร์ใหม่ ความเห็นติดไปกับของมัน เนื้อโค้ดครบ", !lost.length, lost);
  check("ไฟล์เดิมไม่เหลือ import ที่ไม่ใช้", !/useMemo|tone as shade/.test(main), main.slice(0, 300));
  check("แถวในรายการได้ key และรับก้อนกับแถว", /<DemoRow key=\{r\.id\} pg=\{d\} r=\{r\} \/>/.test(main), main);
  const again = await place(SRC, t, files, { write: true }).then(
    () => null,
    (e) => e.message,
  );
  check("ไฟล์ปลายทางมีอยู่แล้ว ไม่เขียนทับ", again?.startsWith("มีไฟล์อยู่แล้ว"), again);

  const code = "function A(p: { n: number }) {\n  const x = p.n;\n  if (!x) return null;\n  return <b>{x}</b>;\n}\n",
    split = hook(code, "A", "useA", "ค่า");
  check(
    "ยกทั้งก้อนเป็น hook เจอทางคืนว่างก่อนจบ ตัวหน้าจอคืนว่างตาม",
    /if \(!pg\) return null;/.test(split) && /NonNullable</.test(split),
    split,
  );
  const miss = [
    throws(() => stage(code, "A", "useB", "const zz", null, "", {})),
    throws(() => part(code, "A", "B", "<i>", "")),
    throws(() => swap(code, "x", "y")),
  ];
  check(
    "หาจุดตัดไม่เจอหรือเจอหลายจุด หยุดพร้อมบอกเหตุผล",
    miss.every((m) => m?.includes("เจอ")),
    miss,
  );
} finally {
  rmSync(DIR, { recursive: true, force: true });
}
console.log(`\nผ่าน ${pass} จาก ${pass + fail} ข้อ`);
process.exit(fail ? 1 : 0);
