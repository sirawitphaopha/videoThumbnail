/* ภาพเล็กของหน้าฉาก ช่องบนเส้นซูมกับภาพใหญ่ตอนลาก (BUGS ข้อ 1112) · จำตามเลขเฟรม ขอเฉพาะที่จอต้องการตอนนี้
   ขอทีละไม่กี่ภาพหลายคำขอพร้อมกัน ภาพจึงค่อย ๆ ขึ้น · ซูมหรือเลื่อนหนีไปแล้ว คำขอที่ไม่มีใครดูถูกแทนที่ทันที */
import { sceneApi, thumbUrl } from "../api";

/** t เวลาเริ่มของเฟรมในไฟล์ เป็นวินาที (fileSec) */
export type Need = { frame: number; t: number };
type Ask = (path: string, times: number[], height: number, id: string) => Promise<(string | null)[]>;
type Slot = { id: string; frames: number[]; turn: number };
export type PicLane = ReturnType<typeof picLane>;

export type LaneSize = {
  /** ความสูงภาพเป็นจุด */
  height: number;
  /** กี่คำขอพร้อมกัน กับคำขอละกี่ภาพ */
  slots: number;
  batch: number;
  /** จำไว้กี่ภาพ */
  keep: number;
  /** รอคำขอที่ค้างให้จบก่อนขอใหม่ ภาพใหญ่ตอนลากจึงตามมาเรื่อย ๆ ไม่ถูกแทนที่จนไม่ได้สักภาพ */
  patient?: boolean;
};

/** ตำแหน่งแรกที่ไม่น้อยกว่า frame ในรายการที่เรียงแล้ว */
function lowerBound(list: number[], frame: number): number {
  let lo = 0,
    hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid]! < frame) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** งานที่ต้องอ่านหนังเรื่องเดียวกันด่วนกว่า กำลังทำอยู่กี่งาน */
let urgent = 0;
const rests = new Set<() => void>(),
  wakes = new Set<() => void>();
/** พักคิวภาพเล็กทุกคิวจนเรียกตัวที่คืนมา ไดรฟ์จะได้อ่านให้งานด่วนอย่างเดียว (BUGS ข้อ 1358) */
export function restPics(): () => void {
  if (++urgent === 1) rests.forEach((f) => f());
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    if (--urgent === 0) wakes.forEach((f) => f());
  };
}

export function picLane(name: string, { height, slots, batch, keep, patient }: LaneSize, ask: Ask = sceneApi.strip) {
  let movie = "",
    want: Need[] = [],
    order: number[] = [],
    version = 0;
  const urls = new Map<number, string>(),
    /** ขอแล้วไม่ได้ภาพ เช่นเลยท้ายเรื่อง ไม่ขอวนซ้ำ */
    lost = new Set<number>(),
    subs = new Set<() => void>(),
    lanes: Slot[] = Array.from({ length: slots }, (_, i) => ({ id: `${name}-${i}`, frames: [], turn: 0 }));

  const tell = () => {
    version++;
    subs.forEach((f) => f());
  };
  const store = (frame: number, url: string) => {
    if (!urls.has(frame)) order.splice(lowerBound(order, frame), 0, frame);
    urls.set(frame, url);
    if (urls.size <= keep) return;
    const oldest = urls.keys().next().value!;
    urls.delete(oldest);
    order.splice(lowerBound(order, oldest), 1);
  };

  const run = async (slot: Slot, needs: Need[]) => {
    const turn = ++slot.turn,
      path = movie;
    slot.frames = needs.map((n) => n.frame);
    const got = await ask(
      path,
      needs.map((n) => n.t),
      height,
      slot.id,
    ).catch(() => []);
    if (path !== movie) return;
    needs.forEach(({ frame }, i) => {
      const url = thumbUrl(got[i] ?? null);
      if (url) store(frame, url);
      // โดนคำขอใหม่แทน ไม่ใช่หาภาพไม่ได้
      else if (turn === slot.turn) lost.add(frame);
    });
    if (turn === slot.turn) slot.frames = [];
    tell();
    pump();
  };

  function pump() {
    if (urgent) return;
    const wanted = new Set(want.map((n) => n.frame));
    for (const slot of lanes) {
      if (patient ? slot.frames.length : slot.frames.some((f) => wanted.has(f))) continue;
      const busy = new Set(lanes.flatMap((s) => (s === slot ? [] : s.frames))),
        next = want.filter((n) => !urls.has(n.frame) && !lost.has(n.frame) && !busy.has(n.frame)).slice(0, batch);
      if (!next.length) return;
      void run(slot, next);
    }
  }

  rests.add(() => {
    for (const slot of lanes) {
      if (!slot.frames.length) continue;
      // เลขเดิมกับรายการว่างคือเลิกคำขอเก่า ชุดที่ถอดอยู่จบแล้วไม่เริ่มชุดต่อไป ภาพที่ถอดทันยังได้
      slot.frames = [];
      slot.turn++;
      void ask(movie, [], height, slot.id).catch(() => {});
    }
  });
  wakes.add(pump);

  return {
    /** เปลี่ยนเรื่องแล้วลืมภาพเดิม · เปิดเรื่องเดิมซ้ำ ลองภาพที่เคยไม่ได้อีกครั้ง */
    open(path: string) {
      lost.clear();
      if (path === movie) return;
      movie = path;
      want = [];
      order = [];
      urls.clear();
      lanes.forEach((s) => {
        s.frames = [];
        s.turn++;
      });
      tell();
    },
    /** ทั้งชุดที่ต้องการตอนนี้ เรียงตามความสำคัญ แทนชุดก่อนหน้า */
    want(needs: Need[]) {
      const same = needs.length === want.length && needs.every((n, i) => n.frame === want[i]?.frame);
      want = needs;
      pump();
      if (!same) tell();
    },
    /** ยังรอภาพของเฟรมนี้อยู่ */
    waits: (frame: number) => !urls.has(frame) && !lost.has(frame) && want.some((n) => n.frame === frame),
    /** ได้แล้วกี่ภาพจากที่จอต้องการตอนนี้ เช่น 12/45 · ครบแล้วเป็นว่าง */
    progress(): string {
      const left = want.filter((n) => !urls.has(n.frame) && !lost.has(n.frame)).length;
      return left ? `${want.length - left}/${want.length}` : "";
    },
    at: (frame: number) => urls.get(frame) ?? null,
    /** ภาพของเฟรมที่ใกล้สุด ห่างไม่เกิน within เฟรม ใช้แทนระหว่างรอ */
    near(frame: number, within: number): string | null {
      const i = lowerBound(order, frame),
        best = [order[i - 1], order[i]]
          .filter((f) => f !== undefined && Math.abs(f - frame) <= within)
          .sort((x, y) => Math.abs(x! - frame) - Math.abs(y! - frame))[0];
      return best === undefined ? null : urls.get(best)!;
    },
    /** เลขที่เปลี่ยนเมื่อมีภาพใหม่ ใช้กับ useSyncExternalStore */
    version: () => version,
    subscribe(f: () => void) {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
  };
}
