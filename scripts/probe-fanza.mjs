// ลองดึงข้อมูลหนังผู้ใหญ่จาก FANZA ช่องทางใหม่โดยตรง ไม่ผ่านโปรแกรม (BUGS ข้อ 931 · แผน docs/PLAN-2026-12-21-ดึงจาก-FANZA.md)
// หารหัสภายใน ① เติมศูนย์ห้าหลัก ② ตารางเลขค่ายแบบเดียวกับโปรแกรม (SEED ใน prefix.rs กับที่โปรแกรมเรียนไว้) ③ ถาม r18.dev ด้วยรหัสบนกล่องแล้วเติมศูนย์ · ถาม api.video.dmm.co.jp/graphql · รหัสบนกล่องที่ตอบต้องตรง
// node scripts/probe-fanza.mjs <ไฟล์ผล.md> <รหัส…> · ผลมีชื่อเรื่องจริง เก็บใน test-media ซึ่งไม่ขึ้น git
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [out, ...codes] = process.argv.slice(2);
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const QUERY = `query($id: ID!){ ppvContent(id: $id){ id makerContentId title deliveryStartDate makerReleasedAt duration
  maker{ name } label{ name } series{ name } directors{ name } actresses{ name nameRuby } genres{ name }
  packageImage{ largeUrl mediumUrl } sampleImages{ largeImageUrl } } }`;

async function fanza(id) {
  const r = await fetch("https://api.video.dmm.co.jp/graphql", {
    method: "POST",
    headers: { "Content-Type": "application/json", Referer: "https://video.dmm.co.jp/", "Fanza-Device": "BROWSER" },
    body: JSON.stringify({ query: QUERY, variables: { id } }),
  });
  const j = await r.json();
  if (j.errors) throw new Error(j.errors.map((e) => e.message).join(" · "));
  return j.data?.ppvContent ?? null;
}

/** รหัสภายในแบบดิจิทัล ตัวอักษรตามด้วยเลขเติมศูนย์ห้าหลัก คงเลขค่ายข้างหน้าไว้ */
const pad = (cid) => cid.replace(/^(.*?)([a-z]+)(\d+)$/, (_, pre, a, n) => `${pre}${a}${n.padStart(5, "0")}`);

async function r18Cid(code) {
  const r = await fetch(
    `https://r18.dev/videos/vod/movies/detail/-/dvd_id=${code.toLowerCase().replace("-", "")}/json`,
    { headers: { "User-Agent": UA } },
  );
  if (!r.ok) return null;
  return JSON.parse((await r.text()).replace(/[^\P{Cc}]/gu, " ")).content_id ?? null;
}

/** ตารางเลขค่าย ค่าย → เลขค่าย จาก SEED ในโค้ดกับไฟล์ที่โปรแกรมเรียนไว้ */
const PREFIX = Object.fromEntries(
  [
    ...readFileSync(new URL("../src-tauri/src/app/javmeta/prefix.rs", import.meta.url), "utf8").matchAll(
      /\("([A-Z0-9]+)", "([a-z0-9_]+)", "/g,
    ),
  ].map((m) => [m[1], m[2]]),
);
const learned = join(process.env.LOCALAPPDATA ?? "", "com.pkh.medikammer", "jav_label_prefix.json");
if (existsSync(learned))
  for (const [k, v] of Object.entries(JSON.parse(readFileSync(learned, "utf8")))) PREFIX[k] ??= v.prefix ?? v;

const rows = [];
for (const code of codes) {
  const [a, n] = code.toLowerCase().split("-");
  const tried = [];
  let got = null;
  const pre = PREFIX[a.toUpperCase()];
  const ids = {
    เติมศูนย์: [`${a}${n.padStart(5, "0")}`],
    ตารางเลขค่าย: pre ? [`${pre}${a}${n.padStart(5, "0")}`, `${pre}${a}${n}`] : [],
    "r18.dev": [],
  };
  for (const step of ["เติมศูนย์", "ตารางเลขค่าย", "r18.dev"])
    for (const id of step === "r18.dev" ? await r18Cid(code).then((c) => (c ? [pad(c)] : [])) : ids[step]) {
      if (got) break;
      if (!id || tried.includes(id)) continue;
      tried.push(id);
      await sleep(1000);
      const c = await fanza(id).catch((e) => ({ error: e.message }));
      if (c?.error) {
        tried.push(`ผิดพลาด ${c.error}`);
        continue;
      }
      if (c && c.makerContentId?.toUpperCase() === code.toUpperCase()) {
        got = { ...c, via: step };
        continue;
      }
      if (c) tried.push(`ได้ ${c.makerContentId} ไม่ตรง`);
    }
  rows.push({ code, tried, got });
  console.log(`${code} ${got ? `ได้ ${got.id} ทาง${got.via}` : `ไม่ได้ (${tried.join(" · ")})`}`);
}

const L = [
  `# ลองดึงจาก FANZA ช่องทางใหม่ ${codes.length} เรื่อง`,
  "",
  `> BUGS ข้อ 931 · ${new Date().toISOString().slice(0, 16)} · ไม่ผ่านโปรแกรม · มีชื่อเรื่องจริง ไม่ขึ้น git`,
  "",
];
L.push(`ได้ ${rows.filter((r) => r.got).length} จาก ${rows.length} เรื่อง`, "");
for (const { code, tried, got: g } of rows) {
  L.push(`## ${code}`, "");
  if (!g) {
    L.push(`ไม่ได้ ลอง ${tried.join(" · ")}`, "");
    continue;
  }
  L.push(
    `- รหัสภายใน ${g.id} (หาได้ทาง${g.via})`,
    `- ชื่อเรื่อง ${g.title}`,
    `- วันขาย ${g.makerReleasedAt ?? "-"} · เริ่มขายดิจิทัล ${g.deliveryStartDate ?? "-"} · ยาว ${g.duration ?? "-"}`,
    `- ค่าย ${g.maker?.name ?? "-"} · ป้าย ${g.label?.name ?? "-"} · ซีรีส์ ${g.series?.name ?? "-"} · ผู้กำกับ ${(g.directors ?? []).map((d) => d.name).join(", ") || "-"}`,
    `- นักแสดง ${(g.actresses ?? []).map((x) => `${x.name} (${x.nameRuby})`).join(", ") || "-"}`,
    `- แท็ก ${(g.genres ?? []).length} คำ ${(g.genres ?? []).map((x) => x.name).join(" · ")}`,
    `- ปกใหญ่ ${g.packageImage?.largeUrl ?? "-"}`,
    `- ภาพตัวอย่าง ${(g.sampleImages ?? []).length} ภาพ`,
    "",
  );
}
writeFileSync(out, L.join("\n"));
console.log(`เขียน ${out}`);
