/* แทร็กเสียงของคิว encode ในรูปที่แผงแปลงเสียงรับ (BUGS ข้อ 1069) · ยังไม่มีไฟล์ในคิว แผงใช้ได้แต่ไม่มีขนาดที่คาด */
import type { EncodeItem, MergeTrack, SourceAudio } from "../../lib/api";
import type { SoundAsk } from "./useEncodePage";

const secondsOf = (it?: EncodeItem, a?: SourceAudio) => a?.duration ?? it?.source?.duration ?? null;

export const soundTrack = (it: EncodeItem | undefined, a: SourceAudio | undefined, ask: SoundAsk): MergeTrack => ({
  src: it?.job.src ?? "",
  tid: a?.stream ?? 0,
  ff: a?.stream ?? 0,
  kind: "audio",
  codec: a?.codec ?? "",
  profile: a?.profile || null,
  lang: a?.lang ?? "",
  name: a?.title ?? "",
  default: a?.default ?? false,
  forced: false,
  channels: a?.channels ?? null,
  layout: a?.layout ?? null,
  rate: a?.rate ?? null,
  bits: a?.bits ?? null,
  bitrate: a?.bitrate ?? null,
  width: null,
  height: null,
  fps: null,
  duration: secondsOf(it, a),
  bytes: a?.bitrate ? Math.round((a.bitrate * (secondsOf(it, a) ?? 0)) / 8) || null : null,
  frames: null,
  mp4: "ok",
  why: null,
  charset: null,
  delay: 0,
  keep: true,
  // แผงจึงถามว่าเก็บแทร็กเดิมคู่กันไหม ตรงกับ alsoCopy ของกฎเสียง
  inMovie: true,
  convert: ask.convert,
  pair: ask.pair,
});
