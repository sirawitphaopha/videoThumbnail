// สรุปเทียบทีละช่องของต้นแบบดึงคลังทดสอบ เขียน สรุป.json กับ สรุป.md (แยกจาก scripts/proto-720.mjs BUGS ข้อ 936)
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const put = (p, data) => {
  mkdirSync(join(p, ".."), { recursive: true });
  writeFileSync(p, data);
};

/** all คือผลของทุกเรื่องทุกเว็บ { รหัส: { เว็บ: ข้อมูล หรือ { error } } } */
export function writeSummary(outDir, codes, all, SITES, CANT) {
  // FANZA ขึ้นก่อนในตาราง r18.dev ตามด้วยเว็บอื่น
  const FIELDS = [
    ["titleOrig", "ชื่อเรื่องญี่ปุ่น"],
    ["releaseDate", "วันออก"],
    ["runtime", "ความยาว (นาที)"],
    ["studio", "ค่าย"],
    ["label", "ป้าย"],
    ["series", "ซีรีส์"],
    ["director", "ผู้กำกับ"],
    ["actresses", "นักแสดง"],
    ["tags", "แท็ก"],
    ["coverUrl", "ปก"],
  ];
  const valOf = (m, f) =>
    f === "actresses"
      ? m.actresses
          .map((a) => a.kanji || a.name)
          .sort()
          .join(" · ")
      : f === "tags"
        ? m.tags.length
        : f === "coverUrl"
          ? m.coverBytes
            ? `${Math.round(m.coverBytes / 1024)} KB`
            : ""
          : m[f];
  const sum = { สร้างเมื่อ: new Date().toISOString(), เว็บที่ดึงไม่ได้ตอนนี้: CANT, เรื่อง: {} };
  const L = [
    `# ต้นแบบ ดึง ${codes.length} เรื่องจากทุกเว็บที่ดึงได้ แล้วเทียบทีละช่อง`,
    "",
    `> BUGS ข้อ 931.1 · ${sum.สร้างเมื่อ.slice(0, 16)} · ไม่ผ่านโปรแกรม · มีชื่อเรื่องจริง ไม่ขึ้น git`,
    "",
    "## เว็บที่ดึงไม่ได้ตอนนี้",
    "",
    ...Object.entries(CANT).map(([k, v]) => `- **${k}** ${v}`),
    "",
  ];
  const tally = Object.fromEntries(SITES.map(([s]) => [s, { ได้: 0, ช่องว่าง: {} }]));
  for (const code of codes) {
    const row = all[code],
      ok = SITES.map(([s]) => s).filter((s) => !row[s].error);
    sum.เรื่อง[code] = {};
    L.push(
      `## ${code}`,
      "",
      `| ช่อง | ${SITES.map(([s]) => s).join(" | ")} | ตรงกันไหม |`,
      `|---|${SITES.map(() => "---").join("|")}|---|`,
    );
    for (const [f, th] of FIELDS) {
      const vals = SITES.map(([s]) => (row[s].error ? null : valOf(row[s], f)));
      const have = vals.filter((v) => v !== null && v !== "" && v !== 0);
      const same =
        f === "tags" || f === "coverUrl"
          ? "-"
          : new Set(have.map(String)).size <= 1
            ? have.length > 1
              ? "ตรง"
              : "-"
            : "ต่าง";
      // สรุป.json เก็บค่าจริงทุกช่อง แท็กกับนักแสดงเก็บเป็นรายการครบ ไว้ให้สคริปต์วิเคราะห์ต่อ · ตารางใน md ย่อเป็นจำนวน
      sum.เรื่อง[code][f] = Object.fromEntries(
        SITES.map(([s], i) => [
          s,
          row[s].error ? null : f === "tags" ? row[s].tags : f === "actresses" ? row[s].actresses : vals[i],
        ]),
      );
      for (const [s] of SITES)
        if (!row[s].error && !valOf(row[s], f)) tally[s].ช่องว่าง[th] = (tally[s].ช่องว่าง[th] ?? 0) + 1;
      // แท็ก บอกจำนวนกับจำนวนที่ตรงกับคำของ FANZA
      const fz = new Set(row.FANZA?.tags ?? []);
      const shown =
        f === "tags"
          ? SITES.map(([s]) =>
              row[s].error
                ? null
                : row[s].tags.length
                  ? `${row[s].tags.length} คำ ตรง FANZA ${row[s].tags.filter((t) => fz.has(t)).length}`
                  : "",
            )
          : vals;
      L.push(
        `| ${th} | ${shown.map((v) => (v === null ? "ดึงไม่ได้" : v === "" || v === 0 ? "ว่าง" : String(v).replace(/\|/g, "/").slice(0, 60))).join(" | ")} | ${same} |`,
      );
    }
    const kana = row.FANZA?.actresses?.map((a) => `${a.kanji} (${a.kana})`).join(" · ");
    if (kana) L.push("", `คำอ่านนักแสดงจาก FANZA ${kana}`);
    const errs = SITES.filter(([s]) => row[s].error).map(([s]) => `${s} ${row[s].error}`);
    if (errs.length) L.push("", `ดึงไม่ได้ ${errs.join(" · ")}`);
    L.push("");
    for (const s of ok) tally[s].ได้ += 1;
  }
  L.push("## รวมทุกเรื่อง", "", "| เว็บ | ได้กี่เรื่อง | ช่องที่ว่าง (กี่เรื่อง) |", "|---|---|---|");
  for (const [s, t] of Object.entries(tally))
    L.push(
      `| ${s} | ${t.ได้} จาก ${codes.length} | ${
        Object.entries(t.ช่องว่าง)
          .map(([k, v]) => `${k} ${v}`)
          .join(" · ") || "ไม่มี"
      } |`,
    );
  sum.รวม = tally;
  put(join(outDir, "สรุป.json"), JSON.stringify(sum, null, 1));
  put(join(outDir, "สรุป.md"), L.join("\n") + "\n");
  console.log(`เขียน ${join(outDir, "สรุป.md")}`);
}
