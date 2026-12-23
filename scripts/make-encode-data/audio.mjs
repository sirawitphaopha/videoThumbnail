// เสียงของชุดตั้งต้น แปลงจากคำสั่ง ffmpeg เป็นกฎเสียง (AudioRule) ที่ใช้ค่าแปลงเสียงก้อนเดียวกับหน้าเสียงและซับ (BUGS ข้อ 1068)
// ค่าใน p ต้องครบเท่าที่แผงตั้งค่าเสียงส่งเอง ไม่งั้นเลือกค่าเดียวกันจากแผงแล้วโปรแกรมนับว่าต่างจากชุด · src/lib/encode/data.test.ts เทียบกับแผงจริง

/** ค่าตั้งต้นของการ์ดเสียงแต่ละชนิดเมื่อใช้ ffmpeg (src/lib/codec) ไม่รวมบิตเรต */
const CARDS = {
  aac: { lowpass: "Auto" },
  opus: { mode: "VBR", comp: 10, framesize: "20", tune: "Auto" },
  ac3: { dialnorm: -31, cmix: "−4.5 dB", smix: "−6 dB", room: "Not indicated" },
  flac: { level: 5, block: "Auto" },
  pcm: {},
};
CARDS.eac3 = CARDS.ac3;

const NAMES = { libopus: "opus", pcm_s24le: "pcm" };

const spec = (codec, { kbps = null, channels = null, bits = null } = {}) => ({
  codec,
  encoder: "ffmpeg",
  channels,
  bits,
  rate: null,
  gain: 0,
  loudnorm: false,
  speed: null,
  keepPitch: false,
  p: { ...(kbps && { bitrate: kbps }), ...CARDS[codec] },
});

/** ชุดที่คัดลอกเสียงยังมีค่าแปลงติดไว้ กดเปลี่ยนเป็นแปลงแล้วใช้ได้ทันที */
const READY = () => spec("aac", { kbps: 192, channels: 2 });

/** take(ชื่อตัวเลือก) หยิบค่าออกจากคำสั่ง · หลายแทร็กใช้ชื่อ c:a:0 กับ c:a:1 คือแปลงแล้วเก็บแทร็กเดิมไว้ด้วย */
export function audioRule(take) {
  const alsoCopy = take("c:a:1") === "copy",
    at = alsoCopy ? ":0" : "",
    codec = take(`c:a${at}`);
  if (alsoCopy) take("map");
  if (codec === "copy") return { mode: "copy", alsoCopy: false, spec: READY() };
  const kbps = parseInt(take(`b:a${at}`) ?? "0", 10) || null,
    channels = Number(take(alsoCopy ? "ac:a:0" : "ac") ?? 0) || null,
    name = NAMES[codec] ?? codec;
  if (!CARDS[name]) throw new Error(`ไม่รู้จักชนิดเสียง ${codec}`);
  return { mode: "convert", alsoCopy, spec: spec(name, { kbps, channels, bits: name === "pcm" ? 24 : null }) };
}
