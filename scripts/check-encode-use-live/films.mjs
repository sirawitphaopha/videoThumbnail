// หนังที่สร้างเองของ check-encode-use-live.mjs (BUGS ข้อ 1238) · สั้นไม่กี่วินาที ไม่พึ่งไฟล์ของพี่กัน
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const HDR = "setparams=color_primaries=bt2020:color_trc=smpte2084:colorspace=bt2020nc:range=tv";
const X265_HDR = "log-level=error:hdr10=1:repeat-headers=1:colorprim=bt2020:transfer=smpte2084:colormatrix=bt2020nc";

export function films(temp) {
  /** args คือคำสั่ง ffmpeg คั่นด้วยช่องว่าง @ คือที่อยู่ไฟล์ใน inputs */
  const make = (name, args, inputs = []) => {
    const out = join(temp, name),
      files = [...inputs];
    mkdirSync(dirname(out), { recursive: true });
    const words = args.split(" ").map((w) => (w === "@" ? files.shift() : w)),
      r = spawnSync(join("src-tauri", "tools", "ffmpeg.exe"), ["-v", "error", "-y", ...words, out], {
        encoding: "utf8",
        windowsHide: true,
      });
    if (r.status !== 0) throw new Error(`สร้าง ${name} ไม่ได้ ${r.stderr}`);
    return out;
  };
  const picture = (size, secs) => `-f lavfi -i testsrc2=s=${size}:r=24:d=${secs}`,
    tone = (secs) => `-f lavfi -i sine=f=440:d=${secs}:r=48000`,
    quick = "-c:v libx264 -preset ultrafast -pix_fmt yuv420p";
  return {
    make,
    plain: (name, secs = 3) => make(name, `${picture("320x180", secs)} ${tone(secs)} ${quick} -c:a aac`),
    wmv: (name) => make(name, `${picture("320x180", 3)} ${tone(3)} -c:v wmv2 -c:a wmav2`),
    hdr: (name) =>
      make(
        name,
        `${picture("640x360", 3)} -vf format=yuv420p10le,${HDR} -c:v libx265 -preset ultrafast -x265-params ${X265_HDR}`,
      ),
    /** ภาพนิ่ง 10 บิต 1080p */
    still: (name, secs) =>
      make(
        name,
        `-f lavfi -i color=c=gray:s=1920x1080:r=24:d=${secs} -pix_fmt yuv420p10le -c:v libx265 -preset ultrafast -x265-params log-level=error`,
      ),
    /** 4K 10 บิต */
    big: (name) =>
      make(
        name,
        `${picture("3840x2160", 3)} -pix_fmt yuv420p10le -c:v libx265 -preset ultrafast -x265-params log-level=error`,
      ),
    /** 720p หนึ่งนาที แปลงช้าพอให้ทำอย่างอื่นกับไฟล์ระหว่างนั้น */
    slow: (name) => make(name, `${picture("1280x720", 60)} ${quick}`),
    /** ไฟล์ทีวี เวลาเริ่มที่ 5,000 วินาที ครึ่งแรก 25 เฟรม ครึ่งหลัง 50 */
    tv: (name) => {
      const parts = [25, 50].map((rate) =>
        make(
          `ทีวี-${rate}.ts`,
          `-f lavfi -i testsrc2=s=640x360:r=${rate}:d=60 ${quick} -g ${rate} -output_ts_offset ${rate === 25 ? 5000 : 5060}`,
        ),
      );
      const all = join(temp, name);
      writeFileSync(all, Buffer.concat(parts.map((p) => readFileSync(p))));
      return all;
    },
    /** ภาพดี เสียงเสียสี่ช่วง หัวเฟรมยังดี ตัวแยกเฟรมจึงไม่ทิ้ง */
    hurt: (name) => {
      const sound = make("เสียงเสีย.ac3", `${tone(4)} -c:a ac3 -b:a 192k`),
        data = readFileSync(sound);
      for (let f = 40; f < 44; f++) data.fill(0xff, f * 768 + 8, f * 768 + 760);
      writeFileSync(sound, data);
      return make(name, `${picture("320x180", 4)} -i @ -map 0:v -map 1:a ${quick} -c:a copy`, [sound]);
    },
    jpg: (name) => make(name, "-f lavfi -i testsrc2=s=800x1200:d=1 -frames:v 1"),
  };
}
