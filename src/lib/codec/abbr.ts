/* ---------- ตัวย่อกับชื่อเต็ม · พี่กันสั่ง "ตัวย่อทุกตัวในนี้ วงเล็บคำเต็มด้วย" "ชื่อ codec ทั้งหมดใส่ชื่อเต็มด้วย" (มอคอัป ABBR) ---------- */
export const ABBR: Record<string, string> = {
  "HE-AAC v2": "High-Efficiency Advanced Audio Coding version 2",
  "HE-AAC": "High-Efficiency Advanced Audio Coding",
  "AAC-LC": "Advanced Audio Coding Low Complexity",
  TVBR: "True Variable Bitrate",
  CVBR: "Constrained Variable Bitrate",
  VBR: "Variable Bitrate",
  ABR: "Average Bitrate",
  CBR: "Constant Bitrate",
  SBR: "Spectral Band Replication",
  PS: "Parametric Stereo",
  "EBU R128": "European Broadcasting Union Recommendation R 128",
  LUFS: "Loudness Units relative to Full Scale",
  WAV: "Waveform Audio File Format",
  MKV: "Matroska Video",
  MP4: "MPEG-4 Part 14",
  PCM: "Pulse-Code Modulation",
  DTS: "Digital Theater Systems",
  PAL: "Phase Alternating Line",
  LAME: "LAME Ain't an MP3 Encoder",
  IETF: "Internet Engineering Task Force",
  HDMI: "High-Definition Multimedia Interface",
  ffmpeg: "Fast Forward MPEG",
  qaac: "QuickTime AAC encoder",
  fdkaac: "Fraunhofer FDK AAC",
  Opus: "Opus Interactive Audio Codec",
  AAC: "Advanced Audio Coding",
  MP3: "MPEG-1 Audio Layer III",
  "AC-3": "Dolby Digital",
  "E-AC-3": "Dolby Digital Plus",
  FLAC: "Free Lossless Audio Codec",
  WavPack: "WavPack Hybrid Lossless",
  APE: "Monkey's Audio",
  TAK: "Tom's lossless Audio Kompressor",
  TrueHD: "Dolby TrueHD",
  Dialnorm: "Dialogue Normalization",
};
const reEsc = (k: string) => k.replace(/[.*+?^$()|[\]\\{}]/g, "\\$&");
// หน่วย kbps kHz Hz dB ms ไม่วงเล็บคำเต็ม (พี่กันสั่ง 11 พ.ย. 2569 "ไม่วงเล็บตัวนี้" ถึง kbps กับ kHz · "ไม่ต้องวงเล้บคำว่า เดซิเบล")
export const ABBR_RE = new RegExp(
  "(?<![A-Za-z0-9-])(" +
    Object.keys(ABBR)
      .sort((a, b) => b.length - a.length)
      .map(reEsc)
      .join("|") +
    ")(?![A-Za-z0-9-])",
  "g",
);
