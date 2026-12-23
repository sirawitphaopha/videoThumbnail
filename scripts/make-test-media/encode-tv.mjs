// ไฟล์เทสแบบที่อัดจากทีวี 29.97 เฟรมสลับเส้น ทำจากไฟล์เทส 1 นาที (BUGS ข้อ 1074 · ข้อตกลง 1.3 หัวข้อ 4)
// สลับเส้น ทุกครึ่งภาพคือเฟรมคนละเฟรม · ฟิล์ม หนึ่งเฟรมกินสองกับสามครึ่งภาพสลับกัน (3:2) · ปนกัน ครึ่งแรกฟิล์มครึ่งหลังวิดีโอ
// เล่นเฟรมเดิมทุกเฟรมด้วยเวลาใหม่ ไม่ทิ้งไม่ซ้ำ จึงรู้ล่วงหน้าว่าครึ่งภาพที่เท่าไหร่ต้องเป็นเลขอะไร (encode-proof.mjs)
import { encodeMedia } from "./encode-files.mjs";
import { ffmpeg, mkvmerge, tmp } from "./encode-tools.mjs";

/** เฟรมสุดท้ายที่เป็นฟิล์มของไฟล์ปนกัน บวกหนึ่ง · 480 เฟรมฟิล์มยาว 20 วินาที 960 ครึ่งภาพยาว 16 วินาที */
export const FILM_FRAMES = 480;
const TV_RATE = "30000/1001";
/** ครึ่งบนมาก่อนทุกเฟรม · telecine ติดป้ายเฟรมที่เต็มว่าครึ่งล่างมาก่อน ทีวีจริงไม่สลับลำดับกลางทาง (ลองแล้วเลขสลับ 303 จุด) */
const flag = `setfield=tff,setpts=N/(${TV_RATE})/TB`;
const film = `setpts=N/(24000/1001)/TB,telecine=first_field=top:pattern=23,${flag}`;
// ไม่กรองความคมแนวตั้ง แถบเลขเฟรมของสองครึ่งจะได้ไม่ปนกัน
const video = `setpts=N/(60000/1001)/TB,interlace=scan=tff:lowpass=off,${flag}`;

/** เสียงแทร็กแรกย่อเป็นสองช่องแบบที่ทีวีส่ง ยาวเท่าภาพ · เวลาของภาพให้ mkvmerge ตั้ง ปัดเป็นมิลลิวินาทีซ้ำสองรอบแล้วเพี้ยน */
function make(out, graph, crf, seconds) {
  const part = tmp("ทีวี.mkv");
  ffmpeg(
    ["-i", encodeMedia("main"), "-map_chapters", -1, "-map_metadata", -1, "-filter_complex", `[0:V:0]${graph}[v]`],
    ["-map", "[v]", "-map", "0:a:0", "-t", seconds, "-fps_mode:v", "passthrough"],
    ["-c:v", "libx264", "-preset", "medium", "-crf", crf, "-g", 30, "-flags:v", "+ildct+ilme", "-x264-params", "tff=1"],
    ["-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv"],
    ["-c:a", "aac", "-ac", 2, "-b:a", "192k", part],
  );
  mkvmerge(
    ["-o", out, "--title", "เทสระบบ encode ภาพจากทีวี", "--default-duration", `0:${TV_RATE}p`],
    ["--language", "0:jpn", "--language", "1:jpn", part],
  );
}

export const TV_MAKE = {
  interlaced: (out) => make(out, video, 18, (1440 * 1001) / 60000),
  film: (out) => make(out, film, 24, (1440 * 1001) / 24000),
  mixed: (out) =>
    make(
      out,
      `split[a][b];[a]trim=end_frame=${FILM_FRAMES},${film}[f];[b]trim=start_frame=${FILM_FRAMES},${video}[i];[f][i]concat=n=2:v=1:a=0,${flag}`,
      23,
      (FILM_FRAMES * 1001) / 24000 + ((1440 - FILM_FRAMES) * 1001) / 60000,
    ),
};
