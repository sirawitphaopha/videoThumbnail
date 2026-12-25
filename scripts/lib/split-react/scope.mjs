// อ่านโค้ดเป็นต้นไม้ แล้วหาว่าชิ้นหนึ่งใช้ชื่ออะไรจากข้างนอกบ้าง (BUGS ข้อ 1194)
import { parseSync } from "rolldown/experimental";

export const parse = (t) => {
  const r = parseSync("x.tsx", t);
  if (r.errors?.length) throw new Error("อ่านโค้ดไม่ได้ " + JSON.stringify(r.errors[0]).slice(0, 300));
  return r.program;
};
/** ลูกทุกตัวของกิ่ง [ชื่อช่อง, กิ่งลูก] */
export const kids = (n) => {
  const o = [];
  for (const k in n) {
    if (k === "parent") continue;
    const v = n[k];
    if (Array.isArray(v)) {
      for (const x of v) if (x && typeof x.type === "string") o.push([k, x]);
    } else if (v && typeof v.type === "string") o.push([k, v]);
  }
  return o;
};
/** ชื่อที่ประกาศในตัวรับค่า รวมที่แกะซ้อนกัน */
export const names = (p, out = []) => {
  if (!p) return out;
  switch (p.type) {
    case "Identifier":
      out.push(p.name);
      break;
    case "ObjectPattern":
      p.properties.forEach((x) => names(x.type === "RestElement" ? x.argument : x.value, out));
      break;
    case "ArrayPattern":
      p.elements.forEach((x) => names(x, out));
      break;
    case "AssignmentPattern":
      names(p.left, out);
      break;
    case "RestElement":
      names(p.argument, out);
      break;
    case "TSParameterProperty":
      names(p.parameter, out);
  }
  return out;
};

/** ชื่อที่ใช้แต่ไม่ได้ประกาศข้างใน · Map ชื่อ → ใช้เป็นค่าไหม */
export function free(root) {
  const out = new Map(),
    hit = (n, sc, val) => {
      for (let s = sc; s; s = s.up) if (s.v.has(n)) return;
      out.set(n, out.get(n) || val);
    };
  const declare = (list, sc) => {
    for (const s of list) {
      const d = s?.declaration ?? s;
      if (!d) continue;
      if (d.type === "VariableDeclaration") d.declarations.forEach((x) => names(x.id).forEach((n) => sc.v.add(n)));
      else if (/^(Function|Class)Declaration$|^TS(TypeAlias|Interface|Enum)Declaration$/.test(d.type) && d.id)
        sc.v.add(d.id.name);
    }
  };
  const pat = (p, sc) => {
    if (!p) return;
    if (p.typeAnnotation) go(p.typeAnnotation, sc);
    if (p.type === "ObjectPattern")
      p.properties.forEach((x) => {
        if (x.type === "RestElement") return pat(x.argument, sc);
        if (x.computed) go(x.key, sc);
        pat(x.value, sc);
      });
    else if (p.type === "ArrayPattern") p.elements.forEach((x) => pat(x, sc));
    else if (p.type === "AssignmentPattern") {
      pat(p.left, sc);
      go(p.right, sc);
    } else if (p.type === "RestElement") pat(p.argument, sc);
  };
  const go = (n, sc) => {
    if (!n) return;
    switch (n.type) {
      case "Identifier":
        return hit(n.name, sc, true);
      case "JSXIdentifier":
        return;
      case "JSXOpeningElement":
      case "JSXClosingElement": {
        let x = n.name;
        while (x.type === "JSXMemberExpression") x = x.object;
        if (x.type === "JSXIdentifier" && (/^[A-Z_$]/.test(x.name) || n.name.type === "JSXMemberExpression"))
          hit(x.name, sc, true);
        (n.attributes ?? []).forEach((a) => go(a, sc));
        if (n.typeArguments) go(n.typeArguments, sc);
        return;
      }
      case "JSXAttribute":
        return go(n.value, sc);
      case "MemberExpression":
        go(n.object, sc);
        if (n.computed) go(n.property, sc);
        return;
      case "Property":
      case "PropertyDefinition":
      case "MethodDefinition":
        if (n.computed) go(n.key, sc);
        return go(n.value, sc);
      case "FunctionDeclaration":
      case "FunctionExpression":
      case "ArrowFunctionExpression": {
        const s = { up: sc, v: new Set() };
        if (n.id && n.type === "FunctionExpression") s.v.add(n.id.name);
        (n.typeParameters?.params ?? []).forEach((p) => s.v.add(p.name?.name ?? p.name));
        n.params.forEach((p) => names(p).forEach((x) => s.v.add(x)));
        n.params.forEach((p) => pat(p, s));
        if (n.typeParameters) go(n.typeParameters, s);
        if (n.returnType) go(n.returnType, s);
        if (n.body?.type === "BlockStatement") {
          declare(n.body.body, s);
          n.body.body.forEach((x) => go(x, s));
        } else go(n.body, s);
        return;
      }
      case "BlockStatement":
      case "StaticBlock": {
        const s = { up: sc, v: new Set() };
        declare(n.body, s);
        n.body.forEach((x) => go(x, s));
        return;
      }
      case "SwitchStatement": {
        go(n.discriminant, sc);
        const s = { up: sc, v: new Set() };
        n.cases.forEach((c) => declare(c.consequent, s));
        n.cases.forEach((c) => {
          go(c.test, s);
          c.consequent.forEach((x) => go(x, s));
        });
        return;
      }
      case "ForStatement":
      case "ForOfStatement":
      case "ForInStatement": {
        const s = { up: sc, v: new Set() };
        declare([n.init ?? n.left], s);
        kids(n).forEach(([, x]) => go(x, s));
        return;
      }
      case "CatchClause": {
        const s = { up: sc, v: new Set(names(n.param)) };
        return go(n.body, s);
      }
      case "VariableDeclarator":
        pat(n.id, sc);
        return go(n.init, sc);
      case "LabeledStatement":
        return go(n.body, sc);
      case "BreakStatement":
      case "ContinueStatement":
        return;
      case "ImportDeclaration":
        return;
      case "ExportNamedDeclaration":
        if (n.declaration) return go(n.declaration, sc);
        return n.specifiers.forEach((x) => hit(x.local.name, sc, true));
      case "TSTypeReference": {
        let x = n.typeName;
        while (x.type === "TSQualifiedName") x = x.left;
        hit(x.name, sc, false);
        if (n.typeArguments) go(n.typeArguments, sc);
        return;
      }
      case "TSTypeQuery": {
        let x = n.exprName;
        while (x.type === "TSQualifiedName") x = x.left;
        if (x.name) hit(x.name, sc, false);
        return;
      }
      case "TSTypeAliasDeclaration": {
        const s = { up: sc, v: new Set((n.typeParameters?.params ?? []).map((p) => p.name?.name ?? p.name)) };
        return go(n.typeAnnotation, s);
      }
      case "TSInterfaceDeclaration":
        (n.extends ?? []).forEach((x) => go(x.expression, sc));
        return go(n.body, sc);
      case "TSPropertySignature":
      case "TSMethodSignature":
        if (n.computed) go(n.key, sc);
        (n.params ?? []).forEach((p) => pat(p, sc));
        if (n.returnType) go(n.returnType, sc);
        return go(n.typeAnnotation, sc);
      case "TSFunctionType":
      case "TSConstructorType":
        n.params.forEach((p) => pat(p, sc));
        return go(n.returnType, sc);
      case "TSMappedType": {
        const s = { up: sc, v: new Set([n.key?.name ?? n.typeParameter?.name?.name]) };
        kids(n).forEach(([k, x]) => k !== "key" && go(x, s));
        return;
      }
      case "TSIndexSignature":
        return go(n.typeAnnotation, sc);
      case "TSNamedTupleMember":
        return go(n.elementType, sc);
      case "TSTypePredicate":
        return go(n.typeAnnotation, sc);
      case "TSTypeParameter":
        go(n.constraint, sc);
        return go(n.default, sc);
      default:
        kids(n).forEach(([, x]) => go(x, sc));
    }
  };
  if (root.type === "Program") {
    const s = { up: null, v: new Set() };
    declare(root.body, s);
    root.body.forEach((x) => go(x, s));
  } else if (Array.isArray(root)) {
    const s = { up: null, v: new Set() };
    declare(root, s);
    root.forEach((x) => go(x, s));
  } else go(root, null);
  return out;
}

const top = (prog, name) => prog.body.find((s) => (s.declaration ?? s).id?.name === name);
/** ฟังก์ชันระดับบนสุดของไฟล์ [คำสั่ง, ตัวฟังก์ชัน] */
export const fnOf = (prog, name) => {
  const st = top(prog, name);
  if (!st) throw new Error("ไม่มี " + name);
  return [st, st.declaration ?? st];
};
/** ชื่อที่ชุดคำสั่งนี้ประกาศเอง */
export const localsOf = (list) =>
  new Set(
    list.flatMap((s) =>
      s.type === "VariableDeclaration" ? s.declarations.flatMap((d) => names(d.id)) : s.id ? [s.id.name] : [],
    ),
  );
/** ตำแหน่งก่อนความเห็นที่ติดอยู่หน้าคำสั่ง */
export const before = (t, st) => {
  const lead = t.slice(0, st.start),
    c = lead.match(/((?:\/\*(?:(?!\*\/)[^])*\*\/|\/\/[^\n]*)\s*)$/)?.[0] ?? "";
  return st.start - c.length;
};
