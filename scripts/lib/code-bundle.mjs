// แนบโค้ดของโปรเจกต์ไปกับโปรแกรม ให้กล่องรายละเอียดไฟล์เปิดอ่านได้ (BUGS ข้อ 1225.7 · docs/wiki/กล่องรายละเอียดไฟล์.md ข้อ 4)
// ตัวเสริมของ vite · ตอนสร้างรวมโค้ดเป็นก้อนละราว 600 KB ที่ dist/code/<เลขก้อน>.json แล้ว Tauri บีบแบบ brotli ฝังลงโปรแกรมให้เอง เปิดอ่านจึงแกะแค่ก้อนเดียว
// 🔴 ห้ามกลับไปแนบไฟล์ละชิ้น สี่พันกว่าชิ้นทำให้ขั้นคอมไพล์ตัวทดสอบนานเจ็ดนาที รวมก้อนแล้วเหลือสองนาที (ลองแล้ว 26 ธ.ค. 2569)
// โหมดพัฒนาอ่านจากไฟล์ในเครื่องตรง ๆ เห็นโค้ดที่เพิ่งแก้
// 🔴 ตอนสร้างเอาเฉพาะไฟล์ที่อยู่ใน git ไฟล์ส่วนตัวหรือไฟล์ที่ตั้งใจไม่ขึ้น git จึงไม่หลุดไปกับตัวติดตั้ง · โหมดพัฒนาต่อท้าย .txt เพราะโปรแกรมช่วยโหลดเห็น .ts แล้วเข้าใจว่าเป็นวิดีโอ
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join, sep } from "node:path";
import { roleOf } from "./file-class.mjs";

const IMAGE = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".svg": "image/svg+xml",
};
/** เอกสารมีที่อ่านของตัวเอง ตารางข้อมูลกับไฟล์ใหญ่ไม่มีใครเปิดอ่าน */
const SKIP = /\.(md|tsv|csv|obj|icns|lock)$/,
  MOST_BYTES = 400_000,
  PACK_BYTES = 600_000;

/** ไฟล์นี้เปิดอ่านในกล่องได้ไหม · size ขนาดเป็นไบต์ */
export const readable = (p, size) => {
  const role = roleOf(p);
  return role != null && role !== "shot" && size <= MOST_BYTES && !SKIP.test(p);
};
const isImage = (p) => !!IMAGE[extname(p)];

export const listed = (root, ...more) =>
  execFileSync("git", ["-c", "core.quotepath=off", "ls-files", "-z", ...more], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 1 << 28,
    windowsHide: true,
  })
    .split("\0")
    .filter(Boolean);

/** ไฟล์ที่แนบไปกับโปรแกรม */
export const bundled = (root) =>
  listed(root).filter((p) => existsSync(join(root, p)) && readable(p, statSync(join(root, p)).size));

/** แบ่งไฟล์ที่ไม่ใช่รูปเป็นก้อนตามลำดับที่อยู่ ไฟล์โฟลเดอร์เดียวกันจึงมักอยู่ก้อนเดียวกัน · ตัวนับใช้บอกว่าไฟล์ไหนอยู่ก้อนไหน */
export function packs(root, files = bundled(root)) {
  const out = [[]];
  let full = 0;
  for (const p of files) {
    if (isImage(p)) continue;
    const size = statSync(join(root, p)).size;
    if (full && full + size > PACK_BYTES) {
      out.push([]);
      full = 0;
    }
    out.at(-1).push(p);
    full += size;
  }
  return out;
}
/** ที่อยู่ไฟล์ → เลขก้อน รูปเป็น −1 ไฟล์ที่ไม่ได้แนบไม่มีในรายการ */
export function packOf(root) {
  const files = bundled(root);
  return new Map([
    ...files.filter(isImage).map((p) => [p, -1]),
    ...packs(root, files).flatMap((list, i) => list.map((p) => [p, i])),
  ]);
}

export default function codeBundle(root) {
  let out = "";
  return {
    name: "medikammer-code-bundle",
    configResolved(c) {
      out = join(c.root, c.build.outDir, "code");
    },
    configureServer(server) {
      server.middlewares.use("/code", (req, res) => {
        const want = decodeURIComponent(new URL(req.url ?? "", "http://x").pathname.slice(1)),
          p = isImage(want) ? want : want.replace(/\.txt$/, "");
        // เฉพาะไฟล์ของโปรเจกต์ ขอไฟล์อื่นในเครื่องผ่านทางนี้ไม่ได้
        const mine = !p.split("/").includes("..") && listed(root, "-co", "--exclude-standard", "--", p).includes(p);
        if (!mine || !existsSync(join(root, p))) {
          res.statusCode = 404;
          return res.end();
        }
        res.setHeader("Content-Type", IMAGE[extname(p)] ?? "text/plain; charset=utf-8");
        res.end(readFileSync(join(root, p)));
      });
    },
    writeBundle() {
      const files = bundled(root),
        put = (name, data) => {
          const to = join(out, name.split("/").join(sep));
          mkdirSync(dirname(to), { recursive: true });
          writeFileSync(to, data);
        };
      for (const p of files) if (isImage(p)) put(p, readFileSync(join(root, p)));
      const all = packs(root, files);
      all.forEach((list, i) =>
        put(`${i}.json`, JSON.stringify(Object.fromEntries(list.map((p) => [p, readFileSync(join(root, p), "utf8")])))),
      );
      console.log(`แนบโค้ดไปกับโปรแกรม ${files.length} ไฟล์ ${all.length} ก้อน`);
    },
  };
}
