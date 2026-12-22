/* เนื้อหาคู่มือ MediaInfo ทุกหมวด โหลดเมื่อเปิดหน้า MediaInfo หรือหน้าคู่มือ (BUGS ข้อ 1038.2)
   รายชื่อช่องอ่านจากซอร์ส MediaInfoLib 26.12 (Source/Resource/Text/Stream/*.csv) กับชื่อบนจอจาก en.csv ของ MediaInfo
   หมวด x264 กับ x265 สร้างด้วย scripts/mi-wiki-codec.mjs หมวดอื่นแก้ที่ไฟล์ JSON ได้เลย */
import audio from "./audio.json";
import color from "./color.json";
import common from "./common.json";
import dates from "./dates.json";
import file from "./file.json";
import other from "./other.json";
import people from "./people.json";
import text from "./text.json";
import title from "./title.json";
import video from "./video.json";
import x264 from "./x264.json";
import x265 from "./x265.json";
import type { WikiGroup } from "./index";

/** เรียงตามที่ขึ้นในรายการหมวด */
export const GROUPS = [common, file, video, color, audio, text, other, x264, x265, title, people, dates] as WikiGroup[];
