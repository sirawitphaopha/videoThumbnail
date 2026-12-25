/* ตัวโหลดกับที่เก็บภาพเต็มของภาพขยาย แยกจาก useFullCache.ts (BUGS ข้อ 1196)
   อยู่นอก React เพราะงานถอดภาพเดินข้ามหลายรอบที่หน้าวาด หน้าจออ่านสรุปที่ไม่ถูกแก้ทีหลัง (CacheView) ผ่าน useSyncExternalStore */
import { grabApi, nextGrabJob, type VidTable } from "../../lib/api";
import { seekOf } from "../../lib/vidFrames";
import { countOf, keepWindow, planLoad, type Range } from "./grabCalc";

/** ก้อนที่เฟรมกำลังโหลดอยู่ เฟรมแรกของก้อนกับเวลาเริ่ม ไว้คิดวงเวลาที่เหลือ */
type Seg = { a: number; t0: number };
/** สิ่งที่หน้าจอเห็น · failed เฟรมที่ถอดภาพเต็มไม่ได้กับเหตุผล (BUGS ข้อ 194.1) · msPer เวลาถอดต่อเฟรมที่วัดได้ล่าสุด */
export type CacheView = {
  files: Readonly<Record<number, string>>;
  loading: ReadonlyMap<number, Seg>;
  failed: Readonly<Record<number, string>>;
  msPer: number;
};
type Ask = { movie: string; table: VidTable; cur: number; w: number };

/** เริ่มต้นเดาไว้ 30 ms ต่อเฟรม · จำข้ามเรื่อง */
let msPer = 30;
const newRun = () => `r${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;

export class FullCache {
  private run = newRun();
  private files: Record<number, string> = {};
  private loading = new Map<number, Seg>();
  private failed: Record<number, string> = {};
  private jobs: { job: number; a: number; b: number }[] = [];
  /** ช่วงที่ต้องเก็บตอนนี้ ภาพที่ ffmpeg รายงานมาทีหลังแต่อยู่นอกช่วง ไม่รับ (ไฟล์อาจถูกลบไปแล้ว ผู้ช่วยตรวจทาน ข้อ 9) */
  private keep: Range | null = null;
  private view: CacheView = { files: {}, loading: new Map(), failed: {}, msPer };
  private subs = new Set<() => void>();

  subscribe = (f: () => void) => {
    this.subs.add(f);
    return () => {
      this.subs.delete(f);
    };
  };
  get = () => this.view;
  private tell() {
    this.view = { files: this.files, loading: new Map(this.loading), failed: { ...this.failed }, msPer };
    this.subs.forEach((f) => f());
  }

  /** เปลี่ยนเรื่อง หรือออกจากหน้า หยุดงาน ล้างแคชทั้งรอบ แล้วเริ่มรอบใหม่ */
  reset() {
    for (const j of this.jobs) void grabApi.fullStop(j.job).catch(() => {});
    void grabApi.clean(this.run, null).catch(() => {});
    this.run = newRun();
    this.jobs = [];
    this.loading.clear();
    this.files = {};
    this.failed = {};
    this.tell();
  }

  /** ให้ภาพเต็มรอบเฟรม cur พร้อม · w เฟรมต่อวินาที เก็บ ±1 วินาที */
  show({ movie, table, cur, w }: Ask) {
    const count = table.times.length,
      keep = keepWindow(cur, w, count);
    this.keep = keep;
    this.stopOutside(keep);
    const known = new Set<number>([...Object.keys(this.files).map(Number), ...this.loading.keys()]);
    for (const seg of planLoad(known, cur, w, count)) this.load(movie, table, seg);
    this.dropOutside(keep);
    this.tell();
  }

  /** งานที่ทั้งก้อนหลุดช่วงที่ต้องเก็บ หยุดเลย ไม่ถอดซ้อนกัน */
  private stopOutside(keep: Range) {
    const out = (x: Range) => x.b < keep.a || x.a > keep.b;
    for (const j of this.jobs.filter(out)) {
      void grabApi.fullStop(j.job).catch(() => {});
      this.settle(j);
    }
    this.jobs = this.jobs.filter((j) => !out(j));
  }
  /** ลบเฟรมที่หลุด ±1 วินาที (28.21.2) */
  private dropOutside(keep: Range) {
    const inside = Object.entries(this.files).filter(([n]) => Number(n) >= keep.a && Number(n) <= keep.b);
    if (inside.length === Object.keys(this.files).length) return;
    this.files = Object.fromEntries(inside);
    void grabApi.clean(this.run, [keep.a, keep.b]).catch(() => {});
  }
  private settle(seg: Range) {
    for (let n = seg.a; n <= seg.b; n++) this.loading.delete(n);
  }

  private load(movie: string, table: VidTable, seg: Range) {
    const job = nextGrabJob(),
      run = this.run,
      t0 = performance.now();
    this.jobs.push({ job, a: seg.a, b: seg.b });
    for (let n = seg.a; n <= seg.b; n++) {
      this.loading.set(n, { a: seg.a, t0 });
      delete this.failed[n];
    }
    let first = true;
    void grabApi
      .full(movie, run, job, seekOf(table, seg.a), seg.a, countOf(seg), (m) => {
        if (run !== this.run || !m.dir || !m.done) return;
        // เวลาถอดต่อเฟรม นับเฟรมที่ถอดทิ้งจาก keyframe ก่อนก้อนรวมกับเฟรมที่เขียนแล้ว (ผู้ช่วยตรวจทาน ข้อ 10 · เดิมไม่นับเฟรมที่เขียน วงบอกนานเกินจริงมาก)
        if (first) {
          first = false;
          const k = table.keys.filter((x) => x <= seg.a).pop() ?? 0;
          msPer = Math.max(5, Math.min(500, (performance.now() - t0) / Math.max(1, seg.a - k + m.done)));
        }
        this.take(m.dir, seg.a, m.done);
      })
      .catch((e: unknown) => {
        // เฟรมในก้อนที่ยังไม่มีไฟล์ จำว่าถอดไม่ได้ หน้าจอขึ้นแถบบอกแทนวงหมุน · รอบเก่าที่เปลี่ยนเรื่องไปแล้วไม่จำ
        if (run !== this.run) return;
        const why = String(e ?? "");
        for (let n = seg.a; n <= seg.b; n++) if (!this.files[n]) this.failed[n] = why;
      })
      .finally(() => {
        if (run !== this.run) return;
        // งานที่ถูกหยุดเพราะหลุดช่วง คืนที่ไปแล้ว เฟรมเดียวกันอาจถูกงานใหม่จองอยู่
        if (this.jobs.some((j) => j.job === job)) this.settle(seg);
        this.jobs = this.jobs.filter((j) => j.job !== job);
        this.tell();
      });
  }
  /** ไฟล์ done ภาพแรกของก้อนที่เริ่มเฟรม a เขียนเสร็จแล้ว */
  private take(dir: string, a: number, done: number) {
    const sep = dir.includes("/") ? "/" : "\\",
      keep = this.keep,
      add: Record<number, string> = {};
    for (let n = a; n < a + done; n++) {
      if (!this.files[n] && (!keep || (n >= keep.a && n <= keep.b))) add[n] = `${dir}${sep}${n}.png`;
      this.loading.delete(n);
    }
    this.files = { ...this.files, ...add };
    this.tell();
  }
}
