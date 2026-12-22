// พิสูจน์ว่าตัวตรวจแดงกับโค้ดที่พัง (BUGS ข้อ 1065) · ทำโค้ดพังทีละแบบ รันตัวตรวจ ข้อที่คาดต้องแดง แล้วคืนไฟล์ทุกครั้งแม้รันล้ม
// redRun(["node", "scripts/check-x.mjs"], [{ name, file, from, to, want }]) · want คือข้อความในชื่อข้อที่ต้องแดง
import { spawnSync } from "node:child_process";
import { readFileSync, renameSync, writeFileSync } from "node:fs";

const put = (file, text) => {
  // เขียนไฟล์ชั่วคราวแล้วสลับชื่อ Vite จะไม่อ่านเจอไฟล์ครึ่งเดียว
  writeFileSync(file + ".red", text);
  renameSync(file + ".red", file);
};

export function redRun([cmd, ...args], cases) {
  let bad = 0;
  for (const c of cases) {
    const was = readFileSync(c.file, "utf8"),
      eol = was.includes("\r\n") ? "\r\n" : "\n",
      from = c.from.replaceAll("\n", eol);
    if (was.split(from).length !== 2) {
      console.log(`✗ ${c.name} หาจุดที่จะทำพังไม่เจอหรือเจอหลายจุดใน ${c.file}`);
      bad++;
      continue;
    }
    let out = "";
    try {
      put(
        c.file,
        was.replace(from, () => c.to.replaceAll("\n", eol)),
      );
      const r = spawnSync(cmd, args, {
        encoding: "utf8",
        windowsHide: true,
        timeout: 180e3,
        env: { ...process.env, ...c.env },
      });
      out = r.stdout + r.stderr;
    } finally {
      put(c.file, was);
    }
    const red = out.split("\n").filter((l) => /^\s*✗/.test(l)),
      ok = red.some((l) => l.includes(c.want));
    if (!ok) bad++;
    console.log(
      `${ok ? "✓" : "✗"} ${c.name} · แดง ${red.length} ข้อ${ok ? "" : ` ไม่มีข้อที่คาด "${c.want}" ${red.slice(0, 3).join(" / ").slice(0, 300)}`}`,
    );
  }
  console.log(
    bad ? `\nตัวตรวจจับไม่ได้ ${bad} จาก ${cases.length} แบบ` : `\nทำพัง ${cases.length} แบบ แดงครบทุกแบบ คืนไฟล์แล้ว`,
  );
  return bad;
}
