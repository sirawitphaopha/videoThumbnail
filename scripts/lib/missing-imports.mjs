// หาไฟล์ที่โค้ดเรียกแต่ไม่มีอยู่ (BUGS ข้อ 1138) · ใช้กับสำเนาของที่จะ commit ไฟล์ที่ลืมใส่จะเห็นก่อน commit
// ในเครื่องไฟล์นั้นมีอยู่ ทุกอย่างจึงทำงานปกติ ไปพังตอนเครื่องอื่นดึงไป · ตัวตรวจหน้าจอไม่อยู่ในเทสคอมมิต จึงไม่มีใครฟ้อง
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const CODE = /\.(mjs|ts|tsx)$/,
  /** หัวไฟล์เท่านั้น ข้อความที่หน้าตาเหมือนกันกลางไฟล์เป็นของที่ใช้เทส */
  CALLS = /^(?:import\s+|(?:import\b|export\b|\})[^"'=\n]*\bfrom\s+)"(\.{1,2}\/[^"?]+)(?:\?\w+)?"/gm,
  ENDS = ["", ".ts", ".tsx", ".mjs", ".js", "/index.ts", "/index.tsx"];

const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isSymbolicLink() || e.name === "node_modules") return [];
    return e.isDirectory() ? files(path) : CODE.test(e.name) ? [path] : [];
  });
const found = (path) => ENDS.some((end) => existsSync(path + end) && statSync(path + end).isFile());

/** คืนรายการ ไฟล์ที่เรียก กับไฟล์ที่ไม่มี · dirs โฟลเดอร์ใต้ root */
export function missingImports(root, dirs = ["scripts", "src"]) {
  return dirs.flatMap((dir) =>
    files(join(root, dir)).flatMap((path) =>
      [...readFileSync(path, "utf8").matchAll(CALLS)]
        .map((m) => m[1])
        .filter((to) => !found(resolve(dirname(path), to)))
        .map((to) => ({ from: relative(root, path).replaceAll("\\", "/"), to })),
    ),
  );
}
