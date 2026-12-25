// ยกค่ากับงานออกจากชิ้นหน้าจอ เป็น hook หรือฟังก์ชันที่รับค่าเป็นก้อนชื่อ pg (BUGS ข้อ 1194)
import { before, fnOf, free, localsOf, names, parse } from "./scope.mjs";

/** แยกค่ากับงานทั้งหมดของชิ้นหน้าจอ comp เป็น hook เดียว ตัวชิ้นเหลือแต่หน้าตา
    · until ข้อความขึ้นต้นของคำสั่งแรกที่ไม่ยก (ไม่ใส่คือยกถึงก่อน return) · pgType ชื่อชนิดของก้อนที่คืน */
export function hook(t, comp, hookName, doc, opt = {}) {
  const [st, f] = fnOf(parse(t), comp),
    body = f.body.body,
    last = body.at(-1);
  if (last.type !== "ReturnStatement") throw new Error(comp + " ไม่จบด้วย return");
  const cutAt = opt.until ? body.findIndex((s) => t.slice(s.start, s.end).startsWith(opt.until)) : body.length - 1;
  if (cutAt < 0) throw new Error("ไม่เจอ " + opt.until);
  const pre = body.slice(0, cutAt),
    rest = body.slice(cutAt),
    local = new Set([...localsOf(pre), ...f.params.flatMap((p) => names(p))]);
  const need = [...free(rest).keys()].filter((n) => local.has(n)),
    early = pre.some(
      (s) =>
        s.type === "IfStatement" &&
        /return( null)?;/.test(t.slice(s.start, s.end)) &&
        s.consequent &&
        (s.consequent.type === "ReturnStatement" || s.consequent.body?.some((x) => x.type === "ReturnStatement")),
    );
  const param = f.params.map((p) => t.slice(p.start, p.end)).join(", "),
    ptype = f.params[0]?.typeAnnotation
      ? t.slice(f.params[0].typeAnnotation.typeAnnotation.start, f.params[0].typeAnnotation.typeAnnotation.end)
      : "",
    P = comp + "Props",
    Pg = opt.pgType ?? comp + "Pg";
  const inline = ptype.startsWith("{"),
    hp = inline ? param.replace(ptype, P) : param,
    T = inline ? P : ptype;
  const preText = t.slice(pre[0].start, pre.at(-1).end),
    restText = t.slice(pre.at(-1).end, f.body.end - 1);
  const out = [];
  if (inline) out.push(`type ${P} = ${ptype};\n`);
  out.push(
    `/** ${doc} */\nfunction ${hookName}(${hp}) {\n  ${preText}\n  return { ${need.join(", ")} };\n}\nexport type ${Pg} = ${early ? "NonNullable<" : ""}ReturnType<typeof ${hookName}>${early ? ">" : ""};\n\n`,
  );
  const at = before(t, st),
    ex = st.type === "ExportDefaultDeclaration" ? "export default " : st.declaration ? "export " : "";
  return `${t.slice(0, at)}${out.join("")}${t.slice(at, st.start)}${ex}function ${f.id.name}(${T ? `props: ${T}` : ""}) {\n  const pg = ${hookName}(${T ? "props" : ""});\n${early ? "  if (!pg) return null;\n" : ""}  const { ${need.join(", ")} } = pg;${restText}}\n${t.slice(st.end)}`;
}

/** ตัวรับค่าที่แกะในวงเล็บ เปลี่ยนเป็นก้อนเดียวชื่อ arg แล้วแกะในบรรทัดแรก */
export function openProps(t, fn, typeName, arg = "p") {
  const [st, f] = fnOf(parse(t), fn),
    p = f.params[0],
    ty = p.typeAnnotation.typeAnnotation,
    T = t.slice(ty.start, ty.end),
    pat = t.slice(p.start, p.typeAnnotation.start);
  const at = before(t, st);
  return (
    t.slice(0, at) +
    `export type ${typeName} = ${T};\n` +
    t.slice(at, p.start) +
    `${arg}: ${typeName}` +
    t.slice(p.end, f.body.start + 1) +
    `\n  const ${pat} = ${arg};` +
    t.slice(f.body.start + 1)
  );
}

/** ยกคำสั่งช่วงหนึ่งของ fn (from ถึงก่อน until) เป็นฟังก์ชัน name(pg) คืนค่าที่ช่วงหลังใช้ · ใน fn ต่อก้อนเป็น out */
export function stage(t, fn, name, from, until, doc, { type, arg = "pg", out, outType, keep = [] }) {
  const [st, f] = fnOf(parse(t), fn),
    body = f.body.body,
    txt = (s) => t.slice(s.start, s.end),
    idx = (p) => {
      const i = body.findIndex((s) => txt(s).startsWith(p));
      if (i < 0) throw new Error(`${name} ไม่เจอ ${p}`);
      return i;
    };
  const a = from
      ? idx(from)
      : body.findIndex(
          (s) =>
            !(
              s.type === "VariableDeclaration" &&
              s.declarations[0].id.type === "ObjectPattern" &&
              s.declarations[0].init?.type === "Identifier"
            ),
        ),
    b = until ? idx(until) : body.length - 1;
  const mid = body.slice(a, b),
    prev = localsOf(body.slice(0, a)),
    own = localsOf(mid),
    need = [...free(mid).keys()].filter((n) => prev.has(n) && n !== arg),
    later = free(body.slice(b)),
    ret = [...new Set([...[...own].filter((n) => later.has(n)), ...keep])];
  const s0 = a ? body[a - 1].end : f.body.start + 1,
    s1 = body[b - 1].end,
    inner = t.slice(s0, s1);
  // เนื้อที่เรียกก้อนตรง ๆ (c.setTab) รับก้อนด้วยชื่อเดิม นอกนั้นชื่อ pg
  const box = free(mid).has(arg) ? arg : "pg",
    takes = need.length || (box === arg && free(mid).has(arg)) ? `${box}: ${type}` : "",
    open = need.length ? `  const { ${need.join(", ")} } = ${box};` : "",
    kind = outType ? `export type ${outType} = ${type} & ReturnType<typeof ${name}>;\n` : "",
    def = `/** ${doc} */\nexport function ${name}(${takes}) {\n${open}${inner}\n  return { ${ret.join(", ")} };\n}\n${kind}\n`;
  const at = before(t, st);
  return (
    t.slice(0, at) +
    def +
    t.slice(at, s0) +
    `\n  const ${out} = { ...${arg}, ...${name}(${takes && arg}) };${ret.length ? `\n  const { ${ret.join(", ")} } = ${out};` : ""}` +
    t.slice(s1)
  );
}
