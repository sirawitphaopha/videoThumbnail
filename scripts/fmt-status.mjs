// ไฟล์ Rust ไหนจัดบรรทัดด้วย rustfmt แล้วบ้าง ให้หน้าต่างแดชบอร์ดในหน้าตั้งค่าหัวข้อบรรทัดโค้ด (BUGS ข้อ 697)
// node scripts/fmt-status.mjs · ปกติ just fmt-edit-fix เรียกให้เองหลังจัดไฟล์ · หา rustfmt ไม่เจอไม่แตะผลเดิม
// ผลอยู่ src/pages/settings/lines/fmtStatus.json ขึ้น git ตัวติดตั้งจึงมีข้อมูลด้วย
// at วันที่จัด · จัดอยู่แล้วตอนเห็นครั้งแรกใช้วันที่ commit ล่าสุดของไฟล์ · จัดในงานที่ยังไม่ commit ใช้วันนี้
import { execFile, execFileSync } from "child_process";
import { existsSync, readFileSync, writeFileSync } from "fs";
import { cpus } from "os";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), OUT = join(ROOT, "src/pages/settings/lines/fmtStatus.json");
const git = (...a) => execFileSync("git", ["-c", "core.quotepath=false", "-C", ROOT, ...a], { stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1e9 }).toString("utf8").split("\n").map((x) => x.trim()).filter(Boolean);
const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const bin = existsSync("D:/dev/cargo/bin/rustfmt.exe") ? "D:/dev/cargo/bin/rustfmt.exe" : "rustfmt";
try { execFileSync(bin, ["--version"], { stdio: "ignore" }); } catch { console.log("ไม่มี rustfmt ในเครื่องนี้ คงข้อมูลเดิมไว้"); process.exit(0); }

const files = [...new Set([...git("ls-files", "--", "src-tauri/src/*.rs"), ...git("ls-files", "--others", "--exclude-standard", "--", "src-tauri/src/*.rs")])].filter((f) => existsSync(join(ROOT, f))).sort();
const dirty = new Set([...git("diff", "--name-only", "HEAD", "--", "src-tauri/src/*.rs"), ...git("ls-files", "--others", "--exclude-standard", "--", "src-tauri/src/*.rs")]);
const old = new Map(existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")).files.map((x) => [x.f, x]) : []);

const isDone = (src) => new Promise((ok) => {
  const p = execFile(bin, ["--edition", "2024", "--emit", "stdout"], { maxBuffer: 1e9, encoding: "utf8" }, (e, out) => ok(!e && out === src));
  p.stdin.on("error", () => {}); p.stdin.end(src);
});
const rows = new Array(files.length);
let next = 0;
await Promise.all(Array.from({ length: Math.max(2, cpus().length - 2) }, async () => {
  while (next < files.length) {
    const i = next++, f = files[i], src = readFileSync(join(ROOT, f), "utf8"), done = await isDone(src), was = old.get(f.slice(14));
    const at = !done ? null : was?.at ?? (dirty.has(f) ? day() : git("log", "-1", "--format=%cs", "--", f)[0] ?? day());
    rows[i] = { f: f.slice(14), n: src.split("\n").length - 1, at };
  }
}));
const text = JSON.stringify({ files: rows }).replace(/\{"f"/g, '\n{"f"') + "\n";
if (!existsSync(OUT) || readFileSync(OUT, "utf8").replace(/\r\n/g, "\n") !== text) writeFileSync(OUT, text);
console.log(`จัดบรรทัดแล้ว ${rows.filter((r) => r.at).length} จาก ${rows.length} ไฟล์`);
