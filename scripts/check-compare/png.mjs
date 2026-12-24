// ถอดภาพ PNG เป็นจุดสี ไม่ต้องพึ่งห้องสมุดนอก (แผน encode ชั้น 4.1) · รับ 8 บิต สีหรือขาวดำ ไม่สลับแถว คือแบบที่เบราว์เซอร์กับ ffmpeg เขียน
import { inflateSync } from "node:zlib";

const CHANNELS = { 0: 1, 2: 3, 4: 2, 6: 4 };

/** คืน { w, h, n, data } · n กี่ค่าต่อจุด จุดที่ x y เริ่มที่ (y * w + x) * n */
export function readPng(buffer) {
  let at = 8,
    head = null;
  const parts = [];
  while (at < buffer.length) {
    const size = buffer.readUInt32BE(at),
      type = buffer.toString("latin1", at + 4, at + 8),
      body = buffer.subarray(at + 8, at + 8 + size);
    if (type === "IHDR")
      head = { w: body.readUInt32BE(0), h: body.readUInt32BE(4), bits: body[8], color: body[9], lace: body[12] };
    if (type === "IDAT") parts.push(body);
    at += size + 12;
  }
  const n = CHANNELS[head?.color];
  if (!n || head.bits !== 8 || head.lace) throw new Error(`ภาพ PNG แบบนี้อ่านไม่ได้ ${JSON.stringify(head)}`);
  const { w, h } = head,
    row = w * n,
    raw = inflateSync(Buffer.concat(parts)),
    data = Buffer.allocUnsafe(row * h);
  for (let y = 0; y < h; y++) {
    const from = y * (row + 1) + 1,
      to = y * row,
      kind = raw[from - 1];
    for (let i = 0; i < row; i++) {
      const left = i >= n ? data[to + i - n] : 0,
        up = y ? data[to + i - row] : 0;
      let add = 0;
      if (kind === 1) add = left;
      else if (kind === 2) add = up;
      else if (kind === 3) add = (left + up) >> 1;
      else if (kind === 4) {
        const corner = y && i >= n ? data[to + i - row - n] : 0,
          [a, b, c] = [Math.abs(up - corner), Math.abs(left - corner), Math.abs(left + up - 2 * corner)];
        add = a <= b && a <= c ? left : b <= c ? up : corner;
      }
      data[to + i] = raw[from + i] + add;
    }
  }
  return { w, h, n, data };
}
