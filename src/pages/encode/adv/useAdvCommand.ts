/* คำสั่งจริงกับข้อที่ขัดกันของค่าที่กำลังตั้ง (venc_command_parts · venc_check · BUGS ข้อ 1075)
   รอมือหยุดก่อนถาม คำตอบของค่าเก่าที่มาทีหลังไม่ทับของใหม่ · หน้าจอไม่ต่อคำสั่งเอง ไม่ได้คำตอบก็บอกว่าไม่ได้ */
import { useEffect, useState } from "react";
import { vencodeApi, type CommandPart, type EncodeJob, type EncodeProblem } from "../../../lib/api";

const WAIT_MS = 250;
export type AdvCommand = { runs: CommandPart[][] | null; error: string | null; busy: boolean };

/** ถามใหม่เมื่อเนื้องานเปลี่ยน · job null คือยังไม่มีเรื่องให้ถาม */
function useAsk<T>(
  job: EncodeJob | null,
  ask: (job: EncodeJob) => Promise<T>,
  take: (got: T) => void,
  fail: (e: unknown) => void,
) {
  const key = job && JSON.stringify(job),
    [done, setDone] = useState<string | null>(null);
  useEffect(() => {
    if (!job) return;
    let live = true;
    const wait = window.setTimeout(() => {
      void ask(job)
        .then(
          (got) => live && take(got),
          (e: unknown) => live && fail(e),
        )
        .then(() => live && setDone(key));
    }, WAIT_MS);
    return () => {
      live = false;
      window.clearTimeout(wait);
    };
    // key คือเนื้อของ job
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return !!job && done !== key;
}

export function useAdvCommand(job: EncodeJob | null): AdvCommand {
  const [got, setGot] = useState<Omit<AdvCommand, "busy">>({ runs: null, error: null });
  const busy = useAsk(
    job,
    vencodeApi.commandParts,
    (r) => setGot({ runs: r?.runs ?? [], error: null }),
    (e) => setGot({ runs: null, error: String(e) }),
  );
  return { ...got, busy };
}

const NONE: EncodeProblem[] = [];
export function useAdvProblems(job: EncodeJob | null): EncodeProblem[] {
  const [list, setList] = useState(NONE);
  // ถามไม่ได้ไม่ขึ้นอะไร ข้อที่ห้ามเริ่มยังขึ้นที่แผงขวาของหน้า encode หลังกดใช้
  useAsk(
    job,
    vencodeApi.check,
    (r) => setList(r ?? NONE),
    () => setList(NONE),
  );
  return job ? list : NONE;
}
