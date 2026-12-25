// ยกชิ้นที่ตาเห็นออกเป็นชิ้นหน้าจอย่อย เนื้อโค้ดเดิมทุกตัวอักษร (BUGS ข้อ 1194)
import { before, fnOf, free, kids, localsOf, parse } from "./scope.mjs";

/** ยุบช่องว่าง จุดตัดจึงเขียนบรรทัดเดียวได้ แม้ Prettier แตกหลายบรรทัด */
const flat = (s) => s.replace(/\s+/g, " ");

/** ยกแท็กที่ขึ้นต้นด้วยข้อความ from ใน comp เป็นชิ้นหน้าจอชื่อ name รับก้อน pg
    · nth จุดที่เท่าไหร่เมื่อเจอหลายจุด · count ยกแท็กติดกันกี่ตัว · pg ชื่อชนิดของก้อน
    · props [[ชื่อ, ชนิด]] ค่าที่ส่งแยก เช่น ตัวแปรในรายการ */
export function part(t, comp, name, from, doc, o = {}) {
  const [st, f] = fnOf(parse(t), comp);
  let found = [];
  const look = (n, par) => {
    if (
      (n.type === "JSXElement" || n.type === "JSXExpressionContainer" || n.type === "JSXFragment") &&
      (par?.type === "JSXElement" || par?.type === "JSXFragment") &&
      flat(t.slice(n.start, n.end)).startsWith(flat(from))
    )
      found.push([n, par]);
    kids(n).forEach(([, x]) => look(x, n));
  };
  look(f.body, null);
  if (o.nth !== undefined) found = [found[o.nth]];
  if (found.length !== 1 || !found[0]) throw new Error(`${name} เจอ ${found.length} จุด ${from}`);
  const [n, par] = found[0],
    real = par.children.filter((c) => !(c.type === "JSXText" && !c.value.trim())),
    i = real.indexOf(n),
    nodes = real.slice(i, i + (o.count ?? 1)),
    a = n.start,
    b = nodes.at(-1).end;
  const bodyLocals = localsOf(f.body.body);
  const need = [...new Set(nodes.flatMap((x) => [...free(x).keys()]))].filter((x) => bodyLocals.has(x));
  const single = nodes.length === 1 && n.type !== "JSXExpressionContainer",
    Pg = o.pg ?? comp + "Pg",
    inner = t.slice(a, b),
    mini = o.props,
    use = need.filter((x) => x !== "pg" && !mini?.some((m) => m[0] === x));
  const sig = mini
    ? `{ ${use.length ? "pg, " : ""}${mini.map((x) => x[0]).join(", ")} }: { ${use.length ? `pg: ${Pg}; ` : ""}${mini.map((x) => x.join(": ")).join("; ")} }`
    : use.length || need.includes("pg")
      ? `{ pg }: { pg: ${Pg} }`
      : "";
  const call = `<${name}${use.length || need.includes("pg") ? " pg={pg}" : ""}${mini ? mini.map((x) => ` ${x[0]}={${x[0]}}`).join("") : ""} />`;
  const def = `/** ${doc} */\nfunction ${name}(${sig}) {\n${use.length ? `  const { ${use.join(", ")} } = pg;\n` : ""}  return (\n    ${single ? inner : `<>${inner}</>`}\n  );\n}\n\n`;
  const at = before(t, st);
  return t.slice(0, at) + def + t.slice(at, a) + call + t.slice(b);
}

/** ยกก้อน { … } ใน fn ที่ขึ้นต้นด้วย prefix เป็นฟังก์ชันคืนค่าของตัวแปร v · extra [ชื่อ, ชนิด] ค่าที่ไม่ได้อยู่ในก้อน arg */
export function lift(
  t,
  fn,
  name,
  prefix,
  doc,
  { type, arg = "pg", v = "body", extra = [], retType = "React.ReactNode" },
) {
  const [st, f] = fnOf(parse(t), fn);
  let hit = null;
  const look = (n) => {
    if (
      !hit &&
      n !== f.body &&
      n.type === "BlockStatement" &&
      n.body[0] &&
      t.slice(n.body[0].start, n.body[0].end).startsWith(prefix)
    )
      hit = n;
    kids(n).forEach(([, x]) => look(x));
  };
  look(f.body);
  if (!hit) throw new Error(`${name} ไม่เจอ ${prefix}`);
  const list = hit.body,
    scope = localsOf(f.body.body),
    ex = extra.map((x) => x[0]),
    need = [...free(list).keys()].filter((n) => scope.has(n) && n !== arg && n !== v),
    isSet = (s) =>
      s.type === "ExpressionStatement" && s.expression.type === "AssignmentExpression" && s.expression.left.name === v;
  const at0 = hit.start + 1,
    last = list.at(-1),
    i = list.findIndex(isSet);
  let inner;
  if (isSet(last)) inner = t.slice(at0, last.start) + "return " + t.slice(last.expression.right.start, last.end);
  else if (i >= 0)
    inner = t.slice(at0, list[i].start) + "const " + t.slice(list[i].start, last.end) + `\n return ${v};`;
  else {
    // ค่าอยู่ในทางแยกข้างใน ประกาศตัวแปรไว้หน้าคำสั่งแรกที่ใส่ค่า ช่วงก่อนหน้ายังยกออกด้วย stage ต่อได้
    const first = list.find((s) => t.slice(s.start, s.end).includes(`${v} = `)).start;
    inner = t.slice(at0, first) + `let ${v}: ${retType};\n` + t.slice(first, last.end) + `\n return ${v};`;
  }
  const def = `/** ${doc} */\nexport function ${name}(pg: ${type}${extra.length ? ` & { ${extra.map((x) => x.join(": ")).join("; ")} }` : ""}) {\n${need.length ? `  const { ${need.join(", ")} } = pg;` : ""}${inner}\n}\n\n`,
    at = before(t, st);
  return (
    t.slice(0, at) +
    def +
    t.slice(at, hit.start) +
    `{ ${v} = ${name}(${ex.length ? `{ ...${arg}, ${ex.join(", ")} }` : arg}); }` +
    t.slice(hit.end)
  );
}

/** ยกตัวใน .map((it) => { …return <…/> }) เป็นชิ้นหน้าจอของแถว */
export function row(t, fn, name, prefix, doc, { type, arg = "pg", item, itemType, keyExpr }) {
  const [st, f] = fnOf(parse(t), fn);
  let hit = null;
  const look = (n) => {
    if (!hit && n.type === "ArrowFunctionExpression" && t.slice(n.start, n.end).startsWith(prefix)) hit = n;
    kids(n).forEach(([, x]) => look(x));
  };
  look(f.body);
  if (!hit) throw new Error(`${name} ไม่เจอ ${prefix}`);
  const scope = localsOf(f.body.body),
    need = [...free(hit).keys()].filter((n) => scope.has(n) && n !== arg),
    inner =
      hit.body.type === "BlockStatement"
        ? t.slice(hit.body.start + 1, hit.body.end - 1)
        : `return (${t.slice(hit.body.start, hit.body.end)});`;
  const def = `/** ${doc} */\nfunction ${name}({ pg, ${item} }: { pg: ${type}; ${item}: ${itemType} }) {\n  const { ${need.join(", ")} } = pg;${inner}\n}\n\n`,
    at = before(t, st);
  return (
    t.slice(0, at) +
    def +
    t.slice(at, hit.start) +
    `(${item}) => <${name} key={${keyExpr}} pg={${arg}} ${item}={${item}} />` +
    t.slice(hit.end)
  );
}
