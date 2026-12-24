// เข้ารหัสจริงหนึ่งเรื่องของเครื่องยนต์ตัวแทน ท่อจาก ffmpeg เข้า exe แล้วรวมด้วย mkvmerge (live-engine.mjs · ข้อตกลง 3.2 หัวข้อ 0)
// กับดักทุกข้อที่เจอตอนลองจริงแก้ไว้ในไฟล์นี้ wrong คือชื่อของกับดักที่จงใจไม่แก้ (live-red.mjs)
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fieldsOf } from "../check-encode/adv-data.mjs";
import { facts } from "./live-media.mjs";

const TOOL = (name) => resolve("src-tauri/tools", `${name}.exe`);
/** โปรเซสที่ยังรันอยู่ ตัวตรวจล้มกลางทางต้องไม่ทิ้งไว้ในเครื่อง */
const alive = new Set();
const launch = (tool, args, cwd) => {
  const p = spawn(tool, args, { cwd, windowsHide: true });
  alive.add(p);
  p.on("exit", () => alive.delete(p));
  return p;
};
export const killAll = () => alive.forEach((p) => p.kill());
/** ข้อผิดพลาดแบบที่คิวเก็บ หัวเรื่องกับรายละเอียด */
export const problem = (title, ...detail) => Object.assign(new Error([title, ...detail].join(" ")), { title, detail });

/** ชื่อที่แต่ละตัวเรียกค่าเดียวกัน ป้ายสี primaries transfer matrix range */
const NAMES = {
  x264: { flags: ["--colorprim", "--transfer", "--colormatrix", "--range"], word: (x) => x },
  x265: {
    flags: ["--colorprim", "--transfer", "--colormatrix", "--range"],
    word: (x) => ({ tv: "limited", pc: "full" })[x] ?? x,
  },
  "svt-av1": {
    flags: ["--color-primaries", "--transfer-characteristics", "--matrix-coefficients", "--color-range"],
    word: (x) => ({ bt2020nc: "bt2020-ncl", "arib-std-b67": "hlg", tv: "0", pc: "1" })[x] ?? x,
  },
  aom: {
    flags: ["--color-primaries", "--transfer-characteristics", "--matrix-coefficients", null],
    word: (x) => ({ bt2020nc: "bt2020ncl", "arib-std-b67": "hlg" })[x] ?? x,
  },
  rav1e: {
    flags: ["--primaries", "--transfer", "--matrix", "--range"],
    word: (x) => ({ bt2020nc: "BT2020NCL", "arib-std-b67": "HLG", tv: "limited", pc: "full" })[x] ?? x.toUpperCase(),
  },
};
const point = (m, scale) => {
  const at = (k) => Math.round((m[k] ?? 0) * scale * 1e4) / 1e4,
    light = scale === 1 ? 1 : 10_000;
  return `G(${at("green_x")},${at("green_y")})B(${at("blue_x")},${at("blue_y")})R(${at("red_x")},${at("red_y")})WP(${at("white_point_x")},${at("white_point_y")})L(${m.max_luminance * light},${m.min_luminance * light})`;
};
/** ค่าทศนิยมของจอจากต้นฉบับ อ่านเองให้ละเอียดกว่าที่ใช้เทียบ */
function screenOf(file) {
  const r = spawnSync(
    TOOL("ffprobe"),
    ["-v", "error", "-select_streams", "V:0", "-read_intervals", "%+#1", "-show_frames", "-of", "json", file],
    { encoding: "utf8", windowsHide: true },
  );
  const sides = JSON.parse(r.stdout).frames[0]?.side_data_list ?? [],
    find = (name) => sides.find((s) => s.side_data_type.startsWith(name)),
    div = (t) =>
      String(t)
        .split("/")
        .map(Number)
        .reduce((a, b) => a / b),
    master = find("Mastering display");
  return {
    master:
      master &&
      Object.fromEntries(
        Object.entries(master)
          .slice(1)
          .map(([k, v]) => [k, div(v)]),
      ),
    light: find("Content light"),
  };
}

/** stopped บอกว่างานนี้โดนสั่งหยุดแล้ว · คืนตัวที่แปลงด้วย exe กับตัวที่แปลงด้วยตัวที่แนบ */
export function encoders({ wrong, stopped }) {
  const scale = ({ short }) => (short ? ["-vf", `scale=-2:${short}`] : []),
    /** โปรแกรมเริ่มสายตัวกรองด้วยตัวนี้ เวลาของเฟรมแรกจึงกลับเป็นศูนย์ ไฟล์เวลาต้องบวกคืน */
    times = wrong === "start" ? ["-vf", "setpts=PTS-STARTPTS"] : [];
  /** สองโปรเซสต่อท่อ คืนรหัสกับข้อความของทั้งคู่ */
  function pipe(ffArgs, exe, args, cwd, stop) {
    const ff = launch(TOOL("ffmpeg"), ffArgs, cwd),
      enc = launch(exe, args, cwd),
      text = { ff: "", enc: "" };
    ff.stdout.pipe(enc.stdin);
    // ตัวเข้ารหัสล้มก่อน ffmpeg จะค้างรอเขียนท่อที่ไม่มีใครอ่าน ต้องหยุดตาม
    const follow = () => (wrong === "leftover" ? setTimeout(() => ff.kill(), 25_000) : ff.kill());
    enc.stdin.on("error", follow);
    enc.on("close", follow);
    ff.stderr.on("data", (d) => (text.ff += d));
    for (const s of [enc.stdout, enc.stderr]) s.on("data", (d) => (text.enc += d));
    // ท่อที่ไม่มีใครอ่านแล้วไม่มีวันปิด ffmpeg จึงดูตอนโปรเซสจบ · exe รอจนข้อความมาครบ
    const over = (p, end) => new Promise((ok) => (p.on(end, (code) => ok(code)), p.on("error", () => ok(-1))));
    const watch = setInterval(() => {
      if (!stop?.()) return;
      enc.kill();
      if (wrong !== "leftover") ff.kill();
    }, 100);
    return Promise.all([over(ff, "exit"), over(enc, "close")]).then(([a, b]) => {
      clearInterval(watch);
      return { ff: a, enc: b, text };
    });
  }
  const run = (tool, args, cwd) =>
    new Promise((ok) => {
      const p = launch(tool, args, cwd);
      let text = "";
      for (const s of [p.stdout, p.stderr]) s.on("data", (d) => (text += d));
      p.on("close", (code) => ok({ code, text }));
    });

  function flags(job, { color, master, light }, bits, pass) {
    const { encoder: codec, rate, params, extra } = job.spec.video,
      glue = codec === "aom" ? (k, v) => [`${k}=${v}`] : (k, v) => [k, v],
      { flags: tags, word } = NAMES[codec],
      out = [];
    const quality = { x264: "--crf", x265: "--crf", "svt-av1": "--crf", aom: "--cq-level", rav1e: "--quantizer" }[
      codec
    ];
    if (rate.mode === "crf")
      out.push(...(codec === "aom" ? ["--end-usage=q"] : []), ...glue(quality, String(rate.crf)));
    else out.push("--bitrate", String(rate.kbps));
    for (const [name, value] of Object.entries(params)) {
      if (["x264", "x265"].includes(codec) && fieldsOf(codec).get(name)?.kind === "switch")
        out.push(value === "0" ? `--no-${name}` : `--${name}`);
      else out.push(...glue(`--${name}`, name === "qpfile" ? "points.txt" : value));
    }
    if (wrong !== "color")
      tags.forEach((flag, i) => flag && color[i] !== "ไม่มี" && out.push(...glue(flag, word(color[i]))));
    if (master && wrong !== "hdr") {
      const fine = ["svt-av1", "rav1e"].includes(codec),
        cll = `${light.max_content},${light.max_average}`;
      if (codec === "x264") out.push("--mastering-display", point(master, 50_000), "--cll", cll);
      if (codec === "x265") out.push("--master-display", point(master, 50_000), "--max-cll", cll);
      if (fine) out.push("--mastering-display", point(master, 1), "--content-light", cll);
    }
    if (pass) out.push("--pass", String(pass), "--stats", "stats");
    return [...out, ...extra.split(" ").filter(Boolean), ...io(codec, bits)];
  }
  const RAW = { x264: "v.264", x265: "v.hevc" };
  const rawOf = (codec) => RAW[codec] ?? "v.ivf";
  const io = (codec, bits) =>
    ({
      x264: ["--demuxer", "y4m", "--output-depth", String(bits), "-o", "v.264", "-"],
      x265: ["--y4m", "--input", "-", "--output-depth", String(bits), "-o", "v.hevc"],
      "svt-av1": ["-i", "stdin", "--input-depth", String(bits), "-b", "v.ivf"],
      aom: [...(wrong === "empty" ? [] : ["--passes=1"]), "--ivf", `--bit-depth=${bits}`, "-o", "v.ivf", "-"],
      rav1e: ["-o", "v.ivf", "-"],
    })[codec];

  async function withExe(item, exe, out, dir) {
    const { job } = item,
      src = facts(job.src),
      screen = screenOf(job.src),
      { encoder: codec, rate, params } = job.spec.video,
      stop = () => stopped(item.id),
      commands = [];
    // SVT-AV1 กับ aomenc เปิดชื่อญี่ปุ่นไม่ได้ ไฟล์ที่ผู้ใช้เลือกจึงคัดลอกมาใช้ชื่อสั้นในโฟลเดอร์ทำงาน
    if (params.qpfile) copyFileSync(params.qpfile, join(dir, "points.txt"));
    const passes = rate.mode === "bitrate" && rate.passes === 2 && wrong !== "pass" ? [1, 2] : [0];
    for (const pass of passes) {
      const ff = [
        "-hide_banner", "-nostdin", "-loglevel", "error", "-copyts", "-y", "-i", job.src,
        ...(wrong === "frame" ? ["-frames:v", "95"] : []),
        "-map", "0:V:0", "-fps_mode", "passthrough", ...scale(job.spec.picture), "-strict", "-1", "-pix_fmt", src.bits > 8 ? "yuv420p10le" : "yuv420p", "-f", "yuv4mpegpipe", "-",
        "-map", "0:V:0", ...times, "-fps_mode", "passthrough", "-f", "mkvtimestamp_v2", "times.txt",
      ]; // prettier-ignore
      let args = flags(job, { color: src.color, ...screen }, src.bits, pass);
      if (wrong === "folder") args = args.map((a) => (a === rawOf(codec) ? join(dir, a) : a));
      commands.push(`ffmpeg ${ff.join(" ")} | "${exe.path}" ${args.join(" ")}`);
      const r = await pipe(ff, exe.path, args, dir, stop);
      if (stop()) return null;
      if (r.enc !== 0) {
        const lines = r.text.enc.split(/[\r\n]+/).filter((l) => /FLAW|error|fail|invalid|must be/i.test(l));
        throw problem(
          "เข้ารหัสไม่สำเร็จ",
          ...(wrong === "blame" ? ["Error writing trailer Broken pipe"] : lines.slice(0, 3)),
        );
      }
    }
    // ช่วงสีกับข้อมูลจอของ aomenc ไม่มีช่องให้ใส่ จึงเขียนลงกล่อง MKV แทน
    const { master: m, light: l } = screen,
      boxed =
        codec !== "aom" || wrong === "color"
          ? []
          : [
              "--color-range", `0:${src.color[3] === "pc" ? 2 : 1}`,
              ...(m && wrong !== "hdr"
                ? [
                    "--max-content-light", `0:${l.max_content}`, "--max-frame-light", `0:${l.max_average}`,
                    "--max-luminance", `0:${m.max_luminance}`, "--min-luminance", `0:${m.min_luminance}`,
                    "--chromaticity-coordinates", `0:${["red_x", "red_y", "green_x", "green_y", "blue_x", "blue_y"].map((k) => m[k]).join()}`,
                    "--white-color-coordinates", `0:${m.white_point_x},${m.white_point_y}`,
                  ]
                : []),
            ]; // prettier-ignore
    const clock = wrong === "times" ? ["--default-duration", "0:24fps"] : ["--timestamps", "0:times.txt"],
      box = await run(TOOL("mkvmerge"), ["-q", "-o", out, ...boxed, ...clock, rawOf(codec), "-D", job.src], dir);
    if (box.code > 1) throw problem("รวมไฟล์ไม่สำเร็จ", box.text);
    return { commands, encoder: wrong === "version" ? exe.name : `${exe.name} ${exe.version}` };
  }
  /** ตัวที่แนบ ใช้เป็นตัวเทียบ */
  async function bundled(item, out, dir) {
    const { encoder: codec, rate, params } = item.job.spec.video,
      lib = { x264: "libx264", x265: "libx265", "svt-av1": "libsvtav1", aom: "libaom-av1", rav1e: "librav1e" }[codec],
      deep = facts(item.job.src).bits > 8 ? "yuv420p10le" : "yuv420p",
      speed = Object.entries(params).flatMap(([k, v]) => [`-${k}`, v]),
      quality = codec === "rav1e" ? ["-qp", rate.crf] : ["-crf", rate.crf, ...(codec === "aom" ? ["-b:v", "0"] : [])];
    // prettier-ignore
    const args = [
      "-hide_banner", "-nostdin", "-loglevel", "error", "-copyts", "-i", item.job.src, "-map", "0:V:0", ...scale(item.job.spec.picture),
      "-c:v", lib, "-pix_fmt", deep, "-fps_mode", "passthrough", ...speed, ...quality.map(String), "v.mkv",
    ];
    const r = await run(TOOL("ffmpeg"), args, dir),
      box = r.code ? r : await run(TOOL("mkvmerge"), ["-q", "-o", out, "v.mkv", "-D", item.job.src], dir);
    if (box.code > 1) throw problem("เข้ารหัสไม่สำเร็จ", box.text);
    return { commands: [`ffmpeg ${args.join(" ")}`], encoder: codec };
  }

  return { withExe, bundled };
}
