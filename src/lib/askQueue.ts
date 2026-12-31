/** คิวถามของทีละไม่กี่ชิ้น ถอนได้ก่อนถึงคิว (BUGS ข้อ 1507 · รายงานตรวจรวมข้อ 60)
    ใช้กับของที่ทำเฉพาะตอนช่องอยู่บนจอ เช่น ภาพจากหนัง · เลื่อนผ่านไปแล้วไม่ต้องทำ ของที่เพิ่งขึ้นจอได้ทำก่อน */
type Ask<A, R> = { arg: A; takers: Set<(r: R) => void>; running: boolean };

export function askQueue<A, R>(max: number, work: (arg: A) => Promise<R>) {
  const asks = new Map<string, Ask<A, R>>();
  let running = 0;

  function next() {
    while (running < max) {
      // ใส่ทีหลังอยู่ท้าย หยิบจากท้าย
      const found = [...asks].reverse().find(([, a]) => !a.running);
      if (!found) return;
      const [key, ask] = found;
      ask.running = true;
      running++;
      void work(ask.arg).then((r) => {
        running--;
        asks.delete(key);
        ask.takers.forEach((f) => f(r));
        next();
      });
    }
  }

  /** ขอของชิ้นหนึ่ง คืนตัวถอน · ขอชิ้นเดียวกันหลายที่ทำครั้งเดียว · ที่กำลังทำอยู่ถอนไม่ได้ แต่คนถอนไม่ได้รับผล */
  return function ask(key: string, arg: A, take: (r: R) => void): () => void {
    let a = asks.get(key);
    if (!a) asks.set(key, (a = { arg, takers: new Set(), running: false }));
    const mine = a;
    mine.takers.add(take);
    next();
    return () => {
      mine.takers.delete(take);
      if (!mine.running && !mine.takers.size && asks.get(key) === mine) asks.delete(key);
    };
  };
}
