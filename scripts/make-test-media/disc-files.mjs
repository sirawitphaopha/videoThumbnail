// แผ่น Blu-ray จำลองกับไฟล์ ISO ของมัน (แผน encode ชั้น 5.3 · BUGS ข้อ 1170) · ตัวลองจริงสร้างเองทุกรอบในโฟลเดอร์ชั่วคราว ไม่มีไฟล์ค้าง
// คลิปจริงจาก ffmpeg รายการเล่นกับข้อมูลคลิปเขียนเองตามผังของแผ่น เทส Rust มีแบบเดียวกันที่ vencode/disc/testkit_tests.rs
// หนังเลข 800 กับ 801 สองคลิป 40 กับ 30 วินาที เสียงอังกฤษกับญี่ปุ่น · เลข 1 ของแถม 20 วินาที · รวมราว 9 MB
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const FFMPEG = join("src-tauri", "tools", "ffmpeg.exe");
const run = (tool, args, env) => {
  const r = spawnSync(tool, args, { encoding: "utf8", windowsHide: true, env: { ...process.env, ...env } });
  if (r.status) throw new Error(`${tool} ${(r.stderr || r.stdout).slice(-600)}`);
};
const u8 = (...v) => Buffer.from(v),
  u16 = (v) => u8(v >> 8, v & 255),
  u32 = (v) => {
    const b = Buffer.alloc(4);
    b.writeUInt32BE(v);
    return b;
  },
  zero = (n) => Buffer.alloc(n),
  text = (s) => Buffer.from(s, "ascii"),
  cat = (...parts) => Buffer.concat(parts.flat()),
  /** ก้อนที่ขึ้นต้นด้วยขนาดของตัวเอง */
  sized = (bytes, ...parts) => {
    const body = cat(...parts);
    return cat(u32(body.length).subarray(4 - bytes), body);
  };
/** นาฬิกาของแผ่น ไฟล์ที่ ffmpeg เขียนเริ่มที่ 1.4 วินาที */
const tick = (secs) => Math.floor((secs + 1.4) * 45_000),
  VIDEO = sized(1, u8(0x1b, (6 << 4) | 1, 0, 0, 0)),
  sound = (lang) => sized(1, u8(0x81, (3 << 4) | 1), text(lang));

function clip(root, { name, secs, langs }) {
  const maps = langs.flatMap(() => ["-map", "1:a"]),
    ids = langs.flatMap((_, i) => ["-streamid", `${i + 1}:${4352 + i}`]);
  run(
    FFMPEG,
    [
      ["-v", "error", "-y", "-f", "lavfi", "-i", `testsrc2=s=320x180:r=24000/1001:d=${secs}`],
      ["-f", "lavfi", "-i", `sine=f=440:r=48000:d=${secs}`, "-map", "0:v", ...maps],
      ["-c:v", "libx264", "-preset", "ultrafast", "-crf", "35", "-g", "24", "-bf", "0", "-x264-params", "aud=1"],
      ["-pix_fmt", "yuv420p", "-c:a", "ac3", "-b:a", "96k", "-ac", "2", "-streamid", "0:4113", ...ids],
      ["-f", "mpegts", "-mpegts_m2ts_mode", "1", join(root, "BDMV", "STREAM", `${name}.m2ts`)],
    ].flat(),
  );
  const tracks = [u16(0x1011), VIDEO, ...langs.flatMap((lang, i) => [u16(0x1100 + i), sound(lang)])],
    parts = [
      sized(
        4,
        zero(2),
        u8(1, 1),
        zero(4),
        u32(3_000_000),
        u32(1000),
        zero(128),
        u16(30),
        u8(0x80),
        text("HDMV"),
        zero(25),
      ),
      sized(4, u8(0, 1), zero(4), u8(1, 0), u16(0x1001), zero(4), u32(tick(0)), u32(tick(secs))),
      sized(4, u8(0, 1), zero(4), u16(0x100), u8(langs.length + 1, 0), tracks),
      sized(4, zero(0)),
      sized(4, zero(0)),
    ];
  let at = 40;
  const starts = parts.map((p) => u32((at += p.length) - p.length));
  writeFileSync(join(root, "BDMV", "CLIPINF", `${name}.clpi`), cat(text("HDMV0200"), starts.slice(1), zero(16), parts));
}

function playlist(root, no, clips) {
  const entry = (pid) => sized(1, u8(1), u16(pid), zero(6)),
    items = clips.map(({ name, secs, langs }) => {
      const tracks = [entry(0x1011), VIDEO, ...langs.flatMap((lang, i) => [entry(0x1100 + i), sound(lang)])],
        table = sized(2, zero(2), u8(1, langs.length), zero(10), tracks);
      return sized(2, text(`${name}M2TS`), u8(0, 1, 0), u32(tick(0)), u32(tick(secs)), zero(12), table);
    }),
    app = sized(4, u8(0, 1), zero(12)),
    list = sized(4, zero(2), u16(clips.length), zero(2), items),
    marks = sized(
      4,
      u16(clips.length),
      clips.map((_, i) => cat(u8(0, 1), u16(i), u32(tick(0)), u16(0xffff), zero(4))),
    ),
    from = 40 + app.length;
  writeFileSync(
    join(root, "BDMV", "PLAYLIST", `${String(no).padStart(5, "0")}.mpls`),
    cat(text("MPLS0200"), u32(from), u32(from + list.length), zero(24), app, list, marks),
  );
}

export function makeBluray(root) {
  for (const d of ["PLAYLIST", "CLIPINF", "STREAM"]) mkdirSync(join(root, "BDMV", d), { recursive: true });
  writeFileSync(join(root, "BDMV", "index.bdmv"), "INDX0200");
  const clips = [
    { name: "00001", secs: 40, langs: ["eng", "jpn"] },
    { name: "00002", secs: 30, langs: ["eng", "jpn"] },
    { name: "00003", secs: 20, langs: ["eng"] },
  ];
  for (const c of clips) clip(root, c);
  playlist(root, 1, clips.slice(2));
  playlist(root, 800, clips.slice(0, 2));
  playlist(root, 801, clips.slice(0, 2));
}

/** ISO แบบ UDF 2.50 เหมือนแผ่น Blu-ray ใช้ตัวเขียนแผ่นที่มากับ Windows */
const ISO = `$ErrorActionPreference = 'Stop'
$fs = New-Object -ComObject IMAPI2FS.MsftFileSystemImage
$fs.FileSystemsToCreate = 4
$fs.UDFRevision = 0x250
$fs.FreeMediaBlocks = 12000000
$fs.VolumeName = 'TEST_DISC'
$fs.Root.AddTree($env:DISC_ROOT, $false)
Add-Type -TypeDefinition @"
using System; using System.IO; using System.Runtime.InteropServices; using System.Runtime.InteropServices.ComTypes;
public static class IsoOut { public static void Save(object s, string path) { var i = (IStream)s; var b = new byte[1 << 20]; var n = Marshal.AllocHGlobal(4); using (var f = File.Create(path)) { int got; do { i.Read(b, b.Length, n); got = Marshal.ReadInt32(n); f.Write(b, 0, got); } while (got > 0); } } }
"@
[IsoOut]::Save($fs.CreateResultImage().ImageStream, $env:DISC_ISO)`;
export const makeIso = (root, iso) =>
  run("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", ISO], { DISC_ROOT: root, DISC_ISO: iso });

/** ไฟล์ ISO นี้ Windows ยังเปิดเป็นไดรฟ์อยู่ไหม */
export function mounted(iso) {
  const ask = "(Get-DiskImage -ImagePath $env:DISC_ISO).Attached",
    r = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", ask], {
      encoding: "utf8",
      windowsHide: true,
      env: { ...process.env, DISC_ISO: iso },
    });
  return r.stdout.trim() === "True";
}
