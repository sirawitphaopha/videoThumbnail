/* แทร็กเสียงกับซับของหน้าดูหนัง ใช้ร่วมระหว่างแถบปุ่มล่างกับเมนูคลิกขวา (BUGS ข้อ 175.83) */
import { setWatch, getWatch } from "../../lib/watchJob";
import { vidApi } from "../../lib/api";

const lang = (l: string) => (l && l !== "und" ? l.toUpperCase() : "");
/** ชื่อแทร็กที่ขึ้นในรายการ · ชื่อในไฟล์ ภาษา หรือแทร็กที่ n · ไฟล์ซับที่จับคู่ไว้บอกด้วย */
export const trackName = (t: { title: string; lang: string; codec: string; external: boolean }, i: number) =>
  [t.title || lang(t.lang) || `แทร็ก ${i + 1}`, t.external ? "ไฟล์ที่จับคู่" : ""].filter(Boolean).join(" ");

/** เลือกแทร็กเสียงหรือซับ · id 0 ของซับคือปิดซับ */
export function pickTrack(kind: "audio" | "sub", id: string) {
  setWatch({ tracks: getWatch().tracks.map((x) => (x.kind === kind ? { ...x, selected: String(x.id) === id } : x)) });
  void vidApi.watchTrack(kind, Number(id)).catch(() => {});
}

/** ชนิดของแทร็กเป็นชื่อที่คนรู้จัก แทนคำว่าซับภาพ (BUGS ข้อ 175.85 "ซับภาพอะไรของเธอ เอานามสกุลมาสิ") · ไม่รู้จักใช้ชื่อที่ mpv ส่งมาเป็นตัวใหญ่ */
const CODEC: Record<string, string> = {
  hdmv_pgs_subtitle: "PGS", pgssub: "PGS", dvd_subtitle: "VobSub", dvb_subtitle: "DVB", dvb_teletext: "Teletext", xsub: "XSUB",
  subrip: "SRT", srt: "SRT", ass: "ASS", ssa: "SSA", webvtt: "VTT", mov_text: "TX3G", text: "TXT", microdvd: "SUB", sami: "SAMI", ttml: "TTML",
  aac: "AAC", ac3: "AC-3", eac3: "E-AC-3", dts: "DTS", truehd: "TrueHD", flac: "FLAC", opus: "Opus", vorbis: "Vorbis", mp3: "MP3", mp2: "MP2", alac: "ALAC",
};
export const codecLabel = (c: string) => CODEC[c.toLowerCase()] ?? c.toUpperCase();

/** รายละเอียดแทร็กในเมนู · เสียง ชนิด ช่อง ความถี่ บิตเรต · ซับ ชนิด ชื่อในไฟล์ หลัก บังคับ (BUGS ข้อ 175.86 175.88) */
export function trackDetail(t: { kind: string; codec: string; title: string; lang: string; channels?: number; samplerate?: number; bitrate?: number; default?: boolean; forced?: boolean; external: boolean }): string {
  const ch = (n: number) => (n === 1 ? "1.0" : n === 2 ? "2.0" : n === 6 ? "5.1" : n === 8 ? "7.1" : `${n}`) + " ch";
  const parts = [codecLabel(t.codec)];
  if (t.kind === "audio") {
    if (t.channels) parts.push(ch(t.channels));
    if (t.samplerate) parts.push(`${+(t.samplerate / 1000).toFixed(1)} kHz`);
    if (t.bitrate) parts.push(`${Math.round(t.bitrate / 1000)} kbps`);
  } else if (t.title && t.lang) parts.push(t.title);
  if (t.default) parts.push("แทร็กหลัก");
  if (t.forced) parts.push("บังคับ");
  return parts.join("  ");
}
