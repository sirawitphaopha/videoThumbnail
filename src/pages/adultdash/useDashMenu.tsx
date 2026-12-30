/* เมนูคลิกขวาที่ปกหนังในหน้าต่างนักแสดงของแดชบอร์ด (BUGS ข้อ 951.4 พี่กัน "คลิกขวาได้นะ" · เลือกเมนู "เต็ม")
   ใช้ตัวผูกเมนูตัวเดียวกับชั้นหนังผู้ใหญ่ (shelf/useMovieMenu.tsx) ไม่เขียนเมนูซ้ำ ข้อในเมนูครบเท่าการ์ดหนังในคลัง
   ปกจับคู่กับหนังในคลังด้วยรหัสหนัง ข้อมูลที่ดึงแล้วใช้รหัสที่ดึง ยังไม่ดึงอ่านรหัสจากชื่อไฟล์ · ปกที่ไม่มีหนังในคลังคลิกขวาไม่ขึ้นเมนู
   คำสั่งที่ต้องใช้แผงรายละเอียดของชั้น (เปลี่ยนชื่อ เอาปกจับคู่ออก ดึงข้อมูลทีละหลายเรื่อง เปลี่ยนชื่อตามรหัส) พาไปเรื่องนั้นในชั้นหนังผู้ใหญ่ */
import { useMemo } from "react";
import type { CheckReq } from "../check/CheckPage";
import type { Page } from "../../components/Sidebar";
import { api, type Movie } from "../../lib/api";
import { useJavMeta } from "../../lib/javMeta";
import { useLibrary } from "../../lib/library";
import { useToast } from "../../components/Toasts";
import { useMovieMenu } from "../shelf/useMovieMenu";

/** ของที่หน้าต่างนักแสดงต้องใช้ หารหัสเรื่องในคลังจากรหัสหนัง กับตัวเปิดเมนู */
export type CoverMenu = { idOf: (code: string) => string | undefined; onContextMenu: (e: React.MouseEvent) => void };

export type DashGo = {
  onPage: (p: Page) => void;
  onPoster: (path: string) => void;
  onInfo: (id: string) => void;
  onCheck: (r: CheckReq) => void;
  onGraph: (path: string) => void;
  onBitrate: (path: string) => void;
  onAv: (path: string) => void;
  onWatch: (path: string, id: string, fromStart?: boolean) => void;
  onGrab: (path: string, id: string) => void;
  /** เปิดเรื่องนี้ในชั้นหนังผู้ใหญ่ */
  onShelf: (id: string) => void;
};

/** รหัสหนังแบบ ABC-123 ในชื่อไฟล์ ใช้เมื่อยังไม่ได้ดึงข้อมูลเรื่องนั้น */
const CODE_IN_NAME = /([A-Z]{2,8})-?(\d{2,6})(?!\d)/;

export function useDashMenu(adultMovies: Movie[], go: DashGo) {
  const { scanning } = useLibrary();
  const jav = useJavMeta();
  const toast = useToast();
  const byCode = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of adultMovies) {
      const named = CODE_IN_NAME.exec(m.name.toUpperCase());
      const code = jav.map[m.id]?.code?.toUpperCase() || (named ? `${named[1]}-${named[2]}` : "");
      if (code && !map.has(code)) map.set(code, m.id);
    }
    return map;
  }, [adultMovies, jav.map]);
  const mm = useMovieMenu({
    adult: true,
    movies: adultMovies,
    scanning,
    selId: null,
    setSel: (id) => id && go.onShelf(id),
    onJavBatch: ([m]) => m && go.onShelf(m.id),
    onJavRename: (m) => go.onShelf(m.id),
    onPage: go.onPage,
    onPoster: go.onPoster,
    onInfo: go.onInfo,
    onCheck: go.onCheck,
    onGraph: go.onGraph,
    onBitrate: go.onBitrate,
    onAv: go.onAv,
    play: (m) => api.playMovie(m.path).catch((e) => toast({ kind: "bad", title: "เปิดเล่นไม่ได้", detail: String(e) })),
    reveal: (m) =>
      api.revealMovie(m.path).catch((e) => toast({ kind: "bad", title: "เปิดโฟลเดอร์ไม่ได้", detail: String(e) })),
    onWatch: (m, fs) => go.onWatch(m.path, m.id, fs),
    onGrab: (m) => go.onGrab(m.path, m.id),
  });
  const menu: CoverMenu = { idOf: (code) => byCode.get(code.toUpperCase()), onContextMenu: mm.onContextMenu };
  return { menu, node: mm.node };
}
