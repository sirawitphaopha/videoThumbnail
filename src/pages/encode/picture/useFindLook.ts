/* ผลหาขอบดำกับภาพสลับเส้นของเรื่องที่เปิดอยู่ (BUGS ข้อ 1074) · ปกติคิวหาให้แล้ว ยังไม่มีผลกดหาตอนนี้ได้ (venc_look) */
import { useEffect, useRef, useState } from "react";
import { vencodeApi, type EncodeItem, type EncodeLook, type QueueProblem } from "../../../lib/api";
import { problemOf } from "../problem";

type State = { path: string; busy: boolean; got: EncodeLook | null; error: QueueProblem | null };
const START: State = { path: "", busy: false, got: null, error: null };

export function useFindLook(it: EncodeItem | null) {
  const [state, setState] = useState(START);
  const path = it?.job.src ?? "",
    id = `look-${it?.id ?? ""}`,
    mine = state.path === path ? state : START;
  const running = useRef<string | null>(null);
  const find = async () => {
    if (!path || running.current) return;
    running.current = id;
    setState({ ...START, path, busy: true });
    try {
      setState({ ...START, path, got: await vencodeApi.look(path, id) });
    } catch (e) {
      const error = problemOf(e, "หาขอบดำกับภาพสลับเส้นไม่สำเร็จ");
      setState({ ...START, path, error: error.kind === "cancelled" ? null : error });
    } finally {
      running.current = null;
    }
  };
  const stop = () => {
    if (running.current) void vencodeApi.stop(running.current).catch(() => {});
  };
  // ปิดหน้าต่างแล้วไม่หาต่อ
  useEffect(() => stop, []);
  return { look: it?.look ?? mine.got, busy: mine.busy, error: mine.error, find, stop };
}
