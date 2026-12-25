/* ข้อความกับแทร็กของแถวในคิวแปลงเสียง (แยกจาก ConvertPane.tsx BUGS ข้อ 1194) */
import type { AudioFile, EncodeSpec, MergeTrack } from "../../../lib/api";
import { codecOf } from "../../../lib/codecs";
import { ftName } from "../../../lib/ftypes";
import { chText } from "../../../components/ui";
import { fmtSize } from "../../../lib/format";

export const baseName = (p: string) => p.split(/[\\/]/).pop() ?? p;
export const dirOf = (p: string) => p.replace(/[\\/][^\\/]*$/, "");

/** ไฟล์ในคิวในรูปแทร็กให้แผงตั้งค่าเสียงใช้ (ขนาดที่คาด ช่อง อัตราสุ่ม ความยาว) */
export function asTrack(f: AudioFile | null, spec: EncodeSpec | null): MergeTrack {
  return {
    src: f?.path ?? "ไฟล์เสียง",
    tid: 0,
    ff: f?.stream ?? 0,
    kind: "audio",
    codec: f?.codec ?? "",
    profile: f?.profile || null,
    lang: "",
    name: "",
    default: false,
    forced: false,
    channels: f?.channels ?? null,
    layout: f?.layout ?? null,
    rate: f?.rate ?? null,
    bits: f?.bits ?? null,
    bitrate: f?.bitrate ?? null,
    width: null,
    height: null,
    fps: null,
    duration: f?.duration ?? null,
    bytes: f?.size ?? null,
    frames: null,
    mp4: "ok",
    why: null,
    charset: null,
    delay: 0,
    keep: true,
    inMovie: false,
    convert: spec,
    pair: true,
  };
}

/** ป้ายปลายทางในแถว เช่น Opus 160 kbps · FLAC Level 8 · Monkey's Audio High */
export function specLabel(s: EncodeSpec): string {
  const c = codecOf(s.codec),
    p = s.p;
  const ch = s.channels
    ? ` เสียง ${s.channels === 1 ? "ช่องเดียว" : s.channels === 2 ? "2.0 ch" : s.channels === 6 ? "5.1 ch" : s.channels + " ช่อง"}`
    : "";
  const v =
    c.id === "opus"
      ? `${p.bitrate ?? 160} kbps`
      : c.id === "aac"
        ? s.encoder === "qaac" && (p.mode ?? "TVBR") === "TVBR"
          ? `TVBR ${p.tvbr ?? 91}`
          : s.encoder === "fdkaac" && (p.mode ?? "VBR") === "VBR"
            ? `VBR ${p.vbr ?? 5}`
            : `${p.bitrate ?? 256} kbps`
        : c.id === "mp3"
          ? (p.mode ?? "VBR") === "VBR"
            ? `V${p.vbrq ?? 2}`
            : `${p.mode} ${p.bitrate ?? 192} kbps`
          : c.id === "ac3"
            ? `${p.bitrate ?? 640} kbps`
            : c.id === "flac"
              ? `Level ${p.level ?? 5}`
              : c.id === "alac"
                ? p.speed === "Fast"
                  ? "Fast"
                  : "Normal"
                : c.id === "wv"
                  ? String(p.mode ?? "Normal")
                  : c.id === "ape"
                    ? String(p.level ?? "Normal")
                    : c.id === "tak"
                      ? `-p${p.preset ?? 2}${p.eval === "Max" ? "m" : p.eval === "Extra" ? "e" : ""}`
                      : "";
  return `${c.name} ${v}${ch}`.trim();
}

export const etaTxt = (s: number | null) =>
  s == null ? "" : s < 60 ? `เหลือราว ${Math.max(1, Math.round(s))} วินาที` : `เหลือราว ${Math.round(s / 60)} นาที`;

export function detailOf(f: AudioFile): string {
  const ft = ftName("audio", f.codec, f.profile);
  const lossless = ["FLAC", "PCM", "ALAC", "WavPack", "TTA", "APE", "TAK", "TrueHD", "DTS-HD MA"].includes(ft);
  const q =
    lossless && f.bits
      ? `${f.bits} บิต ${(f.rate / 1000).toLocaleString("en-US", { maximumFractionDigits: 1 })} kHz`
      : f.bitrate
        ? `${Math.round(f.bitrate / 1000).toLocaleString("en-US")} kbps`
        : `${(f.rate / 1000).toLocaleString("en-US", { maximumFractionDigits: 1 })} kHz`;
  // ไฟล์มีเสียงหลายแทร็ก บอกต่อจากชนิดเสียงว่าแปลงแทร็กไหน ไม่ไว้ท้ายแถวที่โดนจางหายเมื่อช่องแคบ (AUDIT ข้อ 22)
  const where =
    f.tracks > 1
      ? `แทร็กเสียงที่ ${f.track + 1} จาก ${f.tracks}${f.audioOnly ? "" : " ในไฟล์หนัง"}`
      : f.audioOnly
        ? ""
        : "เสียงในไฟล์หนัง";
  return [`${ft === "APE" ? "Monkey's Audio" : ft} ${chText(f.layout)}`, where, q, fmtSize(f.size)]
    .filter(Boolean)
    .join(", ");
}
