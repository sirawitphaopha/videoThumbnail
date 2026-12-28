/* แปลงเวลากับเลขเฟรมแบบ Aegisub (แบ่งไฟล์ BUGS ข้อ 1294)
   Framerate แปลจากซอร์ส Aegisub libaegisub/common/vfr.cpp
   Copyright (c) 2010, Thomas Goyne <plorkyeran@aegisub.org>
   Permission to use, copy, modify, and distribute this software for any purpose with or without fee is hereby granted,
   provided that the above copyright notice and this permission notice appear in all copies.
   THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED
   WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR
   CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT,
   NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE. */

/** START คือเวลาที่ซับต้องเริ่มเพื่อขึ้นบนเฟรมนั้น · END คือเวลาที่ซับต้องจบเพื่อขึ้นถึงเฟรมนั้น · EXACT เวลาที่เฟรมเริ่มแสดงจริง */
export type FrType = "exact" | "start" | "end";
const DEN = 1000000000n;

export class Framerate {
  /** เวลาเริ่มของแต่ละเฟรม ms (อัตราคงที่มีแค่ [0]) */
  readonly tc: number[];
  private readonly num: bigint;
  private readonly den: bigint;
  private readonly last: bigint;
  /** จำนวนเฟรมที่รู้จริง (ตารางของหนัง หรือความยาววิดีโอจำลอง) */
  readonly count: number;

  private constructor(tc: number[], num: bigint, den: bigint, last: bigint, count: number) {
    this.tc = tc;
    this.num = num;
    this.den = den;
    this.last = last;
    this.count = count;
  }
  /** อัตราคงที่จากทศนิยม (Aegisub checked_fps_numerator) */
  static fps(fps: number, count = 0): Framerate | null {
    if (!isFinite(fps) || fps <= 0 || fps > 1000) return null;
    return new Framerate([0], BigInt(Math.trunc(fps * 1e9)), DEN, 0n, count);
  }
  /** อัตราคงที่แบบเศษส่วน เช่น 24000/1001 */
  static ratio(n: number, d: number, count = 0): Framerate | null {
    if (!(n > 0) || !(d > 0) || n / d > 1000) return null;
    return new Framerate([0], BigInt(Math.trunc(n)), BigInt(Math.trunc(d)), 0n, count);
  }
  /** จากตารางเวลาเฟรมของหนัง (SetFromTimecodes) · น้อยกว่าสองเฟรมหรือเวลาเท่ากันหมด ใช้ 25 fps แบบ Aegisub */
  static times(times: number[]): Framerate {
    const back = times[times.length - 1] ?? 0;
    if (times.length < 2 || back - times[0] <= 0) return Framerate.fps(25, times.length)!;
    const tc = times[0] ? times.map((t) => t - times[0]) : times;
    const n = BigInt(tc.length - 1);
    return new Framerate(tc, (n * DEN * 1000n) / BigInt(tc[tc.length - 1]), DEN, n * DEN * 1000n, tc.length);
  }
  get value() {
    return Number(this.num) / Number(this.den);
  }

  frameAt(msIn: number, type: FrType = "exact"): number {
    if (type === "start") return this.frameAt(msIn - 1) + 1;
    if (type === "end") return this.frameAt(msIn - 1);
    const ms = Math.round(msIn);
    const tc = this.tc;
    if (ms < 0) return Number(((BigInt(ms) * this.num) / this.den - 999n) / 1000n);
    if (ms > tc[tc.length - 1])
      return (
        Number(
          ((BigInt(ms) + 1n) * this.num - this.last - this.num / 2n + (1000n * this.den - 1n)) / (1000n * this.den),
        ) +
        tc.length -
        2
      );
    // เฟรมสุดท้ายที่เวลาเริ่มไม่เกิน ms
    let lo = 0,
      hi = tc.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (tc[m] <= ms) lo = m + 1;
      else hi = m;
    }
    return lo - 1;
  }

  timeAt(f: number, type: FrType = "exact"): number {
    if (type === "start") {
      const prev = this.timeAt(f - 1),
        cur = this.timeAt(f);
      return prev + Math.trunc((cur - prev + 1) / 2);
    }
    if (type === "end") {
      const cur = this.timeAt(f),
        next = this.timeAt(f + 1);
      return cur + Math.trunc((next - cur + 1) / 2);
    }
    if (this.num === 0n) return 0;
    if (f < 0) return Number((BigInt(f) * this.den * 1000n) / this.num);
    const tc = this.tc;
    if (f >= tc.length)
      return Number((BigInt(f - tc.length + 1) * 1000n * this.den + this.last + this.num / 2n) / this.num);
    return tc[f];
  }
}
