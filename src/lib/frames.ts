/* ภาพสุ่มจากหนัง แสดงแทนแถบทะแยงในเรื่องที่ยังไม่มีปก (พี่กันสั่ง 9 พ.ย. 2569)
   ดึงเฉพาะเรื่องที่เห็นบนจอ ทีละ 2 เรื่อง เครื่องไม่กระตุก · จำผลไว้ เปิดปิดซ้ำขึ้นทันที · ดึงไม่ได้เป็นแถบทะแยงตามเดิม */
import { useEffect, useRef, useState } from "react";
import { frameApi, type Movie } from "./api";
import { askQueue } from "./askQueue";
import { useOnChange } from "./useOnChange";

const got = new Map<string, string | null>();
const frameKey = (m: Movie) => m.path + "|" + m.size;
/** ทีละ 2 เรื่อง · เรื่องที่เลื่อนพ้นจอก่อนถึงคิวถอนออก (BUGS ข้อ 1507) */
const askFrame = askQueue(2, (m: Movie) =>
  frameApi
    .movie(m.path, m.duration ?? 0)
    .catch(() => null)
    .then((p) => {
      got.set(frameKey(m), p);
      return p;
    }),
);

/** on = เปิดปุ่มไว้ และเรื่องนี้ไม่มีปก · url คือไฟล์ภาพ · ref ติดกับช่องแถบทะแยง ใช้ดูว่าช่องอยู่บนจอแล้ว */
export function useMovieFrame(m: Movie, on: boolean) {
  const key = frameKey(m);
  const ref = useRef<HTMLDivElement & HTMLSpanElement>(null);
  const [url, setUrl] = useState<string | null>(() => (on ? (got.get(key) ?? null) : null));
  const use = on && !m.missing;
  useOnChange([use, key], () => {
    if (!use) setUrl(null);
    else if (got.has(key)) setUrl(got.get(key) ?? null);
  });
  useEffect(() => {
    if (!use || got.has(key)) return;
    const el = ref.current;
    if (!el) return;
    let drop = () => {};
    const io = new IntersectionObserver(
      (es) => {
        // เลื่อนเร็วได้หลายข่าวในครั้งเดียว ข่าวสุดท้ายคือตอนนี้
        if (!es.at(-1)?.isIntersecting) {
          drop();
          drop = () => {};
          return;
        }
        drop();
        drop = askFrame(key, m, (p) => {
          io.disconnect();
          setUrl(p);
        });
      },
      { rootMargin: "200px" },
    );
    io.observe(el);
    return () => {
      drop();
      io.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [use, key]);
  return { url: on ? url : null, ref };
}
