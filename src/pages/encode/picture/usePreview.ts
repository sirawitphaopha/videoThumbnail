/* ภาพก่อนกับหลังของเฟรมที่ดูอยู่ (venc_preview · BUGS ข้อ 1074) · ภาพหลังมาจากสายตัวกรองจริงของ Rust เท่านั้น
   ลากแถบหรือเส้นอยู่ยังไม่ขอ รอมือหยุดก่อน · คำตอบของคำขอเก่าทิ้งเสมอ · ภาพเดิมอยู่บนจอจนภาพใหม่โหลดเสร็จ จึงไม่เห็นช่องว่าง */
import { useEffect, useRef, useState } from "react";
import { thumbUrl, vencodeApi, type EncodeJob, type EncodePreview, type SourceVideo } from "../../../lib/api";
import { problemOf } from "../problem";

/** job video at คือสิ่งที่ภาพนี้ทำจาก ไม่ใช่ค่าหรือเรื่องที่เลือกอยู่ตอนนี้ ตำแหน่งภาพหลังคิดจากค่านี้ */
export type Shown = Omit<EncodePreview, "before" | "after"> & {
  before: string;
  after: string;
  job: EncodeJob;
  video: SourceVideo;
  at: number;
};
export type PreviewState = { shown: Shown | null; busy: boolean; error: { title: string; detail: string[] } | null };

const HOLD_MS = 160;
type State = Omit<PreviewState, "busy"> & {
  /** คำขอที่ได้คำตอบแล้ว ไม่ตรงกับที่ขออยู่คือกำลังทำ */
  done: string | null;
};
const EMPTY: State = { shown: null, error: null, done: null };

/** โหลดให้เสร็จก่อนสลับ ไม่งั้นเห็นภาพค่อย ๆ ขึ้น */
async function loaded(url: string): Promise<string> {
  const im = new Image();
  im.src = url;
  await im.decode();
  return url;
}

export function usePreview(job: EncodeJob | null, video: SourceVideo | null, at: number, id: string): PreviewState {
  const [state, setState] = useState(EMPTY);
  const turn = useRef(0);
  const key = job && JSON.stringify([id, job, at]);
  useEffect(() => {
    if (!job || !video) return;
    const mine = ++turn.current,
      live = () => turn.current === mine;
    const wait = window.setTimeout(
      () =>
        void vencodeApi
          .preview(job, at, id)
          .then(async (got) => {
            const [before, after] = await Promise.all([got.before, got.after].map((p) => loaded(thumbUrl(p) ?? "")));
            if (live())
              setState({ shown: { ...got, before: before!, after: after!, job, video, at }, error: null, done: key });
          })
          .catch((e: unknown) => {
            if (live()) setState((s) => ({ ...s, error: problemOf(e, "ทำภาพตัวอย่างไม่สำเร็จ"), done: key }));
          }),
      mine === 1 ? 0 : HOLD_MS,
    );
    return () => window.clearTimeout(wait);
    // key คือเนื้อของ job กับ at ก้อนใหม่ที่เนื้อเท่าเดิมไม่ต้องขอใหม่
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  // ปิดหน้าต่างแล้วหยุด ffmpeg ที่ทำค้าง คำตอบที่ตามมาไม่มีใครรับ
  useEffect(
    () => () => {
      turn.current++;
      void vencodeApi.stop(id).catch(() => {});
    },
    [id],
  );
  return { shown: state.shown, error: state.error, busy: !!key && state.done !== key };
}
