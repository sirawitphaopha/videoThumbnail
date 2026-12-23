// ชื่อป้ายสีแบบที่ ffmpeg กับตัวเข้ารหัสใช้ร่วมกัน (BUGS ข้อ 1075)
const list = (text) =>
  text
    .trim()
    .split("\n")
    .map((line) => {
      const [value, ...say] = line.trim().split(" ");
      return { value, label: say.length ? `${value} ${say.join(" ")}` : value };
    });

export const PRIMARIES = list(`
  bt709 HD ทั่วไป
  bt2020 UHD และ HDR
  smpte432 Display P3
  smpte431 DCI-P3
  smpte170m SD แบบ NTSC
  bt470bg SD แบบ PAL
  bt470m
  smpte240m
  film
  smpte428`);
export const TRANSFER = list(`
  bt709 HD ทั่วไป
  smpte2084 HDR10 แบบ PQ
  arib-std-b67 HLG
  bt2020-10
  bt2020-12
  smpte170m SD
  iec61966-2-1 sRGB
  linear
  bt470m gamma 2.2
  bt470bg gamma 2.8
  smpte240m
  log100
  log316
  iec61966-2-4
  bt1361e
  smpte428`);
export const MATRIX = list(`
  bt709 HD ทั่วไป
  bt2020nc UHD และ HDR
  smpte170m SD แบบ NTSC
  bt470bg SD แบบ PAL
  bt2020c
  smpte240m
  fcc
  ycgco
  smpte2085
  chroma-derived-nc
  chroma-derived-c
  ictcp`);
export const RANGE = list(`
  tv ช่วงจำกัด วิดีโอทั่วไป
  pc ช่วงเต็ม`);
