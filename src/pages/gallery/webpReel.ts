/* รวมภาพ WebP หลายใบเป็น WebP เคลื่อนไหวไฟล์เดียว วนไม่จบ (BUGS ข้อ 1113) · ฟังก์ชันล้วน
   เบราว์เซอร์เข้ารหัสได้ทีละใบ แต่ไม่มีตัวรวม ที่นี่แค่จัดก้อนตามแบบไฟล์ ไม่เข้ารหัสใหม่
   แบบไฟล์ https://developers.google.com/speed/webp/docs/riff_container */

const PICTURE = ["ALPH", "VP8 ", "VP8L"];
const text = (b: Uint8Array, at: number) => String.fromCharCode(...b.subarray(at, at + 4));
/** เลขเรียงหลักน้อยก่อน ตามจำนวนไบต์ */
const bytesOf = (value: number, size: number) => Array.from({ length: size }, (_, i) => (value >>> (8 * i)) & 255);

/** ก้อนหนึ่งก้อน เนื้อยาวเป็นเลขคี่เติมศูนย์หนึ่งไบต์ */
function chunk(name: string, body: Uint8Array): Uint8Array {
  const out = new Uint8Array(8 + body.length + (body.length & 1));
  out.set([...name].map((c) => c.charCodeAt(0)));
  out.set(bytesOf(body.length, 4), 4);
  out.set(body, 8);
  return out;
}
function join(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** ก้อนที่เป็นเนื้อภาพของไฟล์ภาพนิ่ง ทิ้งหัวกับโปรไฟล์สี */
function picture(file: Uint8Array): Uint8Array {
  if (text(file, 0) !== "RIFF" || text(file, 8) !== "WEBP") throw new Error("ไม่ใช่ไฟล์ WebP");
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength),
    found: Uint8Array[] = [];
  for (let at = 12; at + 8 <= file.length;) {
    const size = view.getUint32(at + 4, true),
      end = at + 8 + size + (size & 1);
    if (PICTURE.includes(text(file, at))) found.push(file.subarray(at, end));
    at = end;
  }
  if (!found.length) throw new Error("ไฟล์ WebP ไม่มีเนื้อภาพ");
  return join(found);
}

/** ทุกภาพขนาดเท่ากัน · ms แสดงภาพละกี่มิลลิวินาที */
export function webpReel(files: Uint8Array[], width: number, height: number, ms: number): Uint8Array<ArrayBuffer> {
  const size = [...bytesOf(width - 1, 3), ...bytesOf(height - 1, 3)],
    /** บอกว่าเป็นภาพเคลื่อนไหว */
    head = chunk("VP8X", new Uint8Array([2, 0, 0, 0, ...size])),
    /** พื้นดำ วนไม่จบ */
    loop = chunk("ANIM", new Uint8Array([0, 0, 0, 255, 0, 0])),
    /** วางที่มุมซ้ายบน ทับภาพก่อนหน้าทั้งใบ */
    frame = new Uint8Array([0, 0, 0, 0, 0, 0, ...size, ...bytesOf(Math.round(ms), 3), 2]),
    body = join([head, loop, ...files.map((f) => chunk("ANMF", join([frame, picture(f)])))]),
    out = new Uint8Array(12 + body.length);
  out.set([..."RIFF"].map((c) => c.charCodeAt(0)));
  out.set(bytesOf(body.length + 4, 4), 4);
  out.set(
    [..."WEBP"].map((c) => c.charCodeAt(0)),
    8,
  );
  out.set(body, 12);
  return out;
}
