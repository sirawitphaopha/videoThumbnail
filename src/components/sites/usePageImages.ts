/* รูปในรายการข้อมูลของเว็บที่เก็บไว้ (BUGS ข้อ 999.2) โหลดเมื่อเลื่อนมาใกล้ ทีละไม่กี่รูป ลงแคชเดียวกับปก
   โหลดแล้วเปิดครั้งหน้าใช้จากเครื่อง */
import { useCallback, useEffect, useRef, useState } from "react";
import { javSiteApi } from "../../lib/api";

export type PageImage = { path?: string; err?: string };
/** โหลดพร้อมกันได้กี่รูป เว็บไม่โดนยิงรัว */
const AT_ONCE = 4;

export function usePageImages(code: string) {
  const [files, setFiles] = useState<Record<string, PageImage>>({});
  const work = useRef({ asked: new Set<string>(), wait: [] as string[], busy: 0, live: true });
  useEffect(() => {
    const w = work.current;
    w.live = true;
    return () => {
      w.live = false;
      w.wait = [];
    };
  }, []);
  const want = useCallback(
    (url: string) => {
      const w = work.current;
      if (w.asked.has(url)) return;
      w.asked.add(url);
      w.wait.push(url);
      const next = () => {
        const u = w.busy < AT_ONCE ? w.wait.shift() : undefined;
        if (!u) return;
        w.busy++;
        void javSiteApi
          .image(u, code)
          .then(
            (path): PageImage => ({ path }),
            (e): PageImage => ({ err: String(e) }),
          )
          .then((x) => {
            w.busy--;
            if (!w.live) return;
            setFiles((f) => ({ ...f, [u]: x }));
            next();
          });
      };
      next();
    },
    [code],
  );
  return { files, want };
}
