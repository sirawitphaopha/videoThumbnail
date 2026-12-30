/* งานของแต่ละข้อในเมนูคลิกขวาของชั้นวาง แยกจาก useMovieMenu.tsx ที่ยาวเกิน 200 บรรทัด (BUGS ข้อ 996)
   ทุกข้อเรียกงานชุดเดียวกับปุ่มในแผงขวา (Detail.tsx) ไม่เขียนงานซ้ำ */
import type { CheckReq } from "../check/CheckPage";
import type { Page } from "../../components/Sidebar";
import type { useToast } from "../../components/Toasts";
import { copyText } from "../../components/CtxMenu";
import { javApi, linkApi, type JavMeta, type Movie } from "../../lib/api";
import { requestActress } from "../../lib/actressNav";
import { moveScope } from "../../lib/adultScope";
import { actressLabel, saveCoverAs } from "../../lib/javMeta";
import { sendCompare, sendEncode, sendTagging, type EncodeFile } from "../../lib/encodeBus";
import { openLinkRow } from "../../lib/linkJob";
import type { useSettings } from "../../lib/settings";
import type { MenuAct } from "./MovieMenu";
import { sendHints } from "./sendHints";

export type Opts = {
  adult?: boolean;
  onJavBatch?: (list: Movie[]) => void;
  onJavRename?: (m: Movie) => void;
  movies: Movie[];
  scanning: boolean;
  selId: string | null;
  setSel: (id: string | null) => void;
  onPage: (p: Page) => void;
  onPoster: (path: string) => void;
  onInfo: (id: string) => void;
  onCheck: (r: CheckReq) => void;
  onGraph: (path: string) => void;
  onBitrate: (path: string) => void;
  onAv: (path: string) => void;
  play: (m: Movie) => void;
  reveal: (m: Movie) => void;
  /** ดูในชั้นหนัง กับแยกเฟรม (BUGS ข้อ 170) */
  onWatch: (m: Movie, fromStart?: boolean) => void;
  onGrab: (m: Movie) => void;
};

/** ของที่งานในเมนูต้องใช้ ช่องเปิดหน้าต่าง ข้อความแจ้ง และข้อมูลหนังผู้ใหญ่ของเรื่องนั้น */
export type MenuCtx = Pick<ReturnType<typeof useSettings>, "settings" | "update"> & {
  o: Opts;
  meta: JavMeta | undefined;
  toast: ReturnType<typeof useToast>;
  done: (title: string, detail?: string) => void;
  fail: (title: string) => (e: unknown) => void;
  setRenameFor: (id: string) => void;
  setUnlinkFor: (id: string) => void;
  setWebFor: (m: Movie) => void;
  setSitesFor: (code: string | null) => void;
  setOldFor: (m: Movie) => void;
  setSheetFor: (m: Movie) => void;
};

/** เรื่องบนชั้นเป็นไฟล์ที่ส่งเข้าหน้า encode */
export const encodeFile = (m: Movie, adult = false): EncodeFile => ({
  path: m.path,
  movie: m.id,
  title: m.name,
  adult,
});

export function runMenuAct(a: MenuAct, m: Movie, c: MenuCtx) {
  const { o } = c;
  if (a.startsWith("actress:")) {
    requestActress(a.slice(8));
    o.onPage("actresses");
    return;
  }
  switch (a) {
    case "watch":
      o.onWatch(m);
      break;
    case "watchStart":
      o.onWatch(m, true);
      break;
    case "grab":
      o.onGrab(m);
      break;
    case "play":
      o.play(m);
      break;
    case "rename":
      o.setSel(m.id);
      c.setRenameFor(m.id);
      break;
    case "poster":
      o.onPoster(m.path);
      break;
    case "check":
      o.onCheck({ ids: [m.id] });
      break;
    case "info":
      o.onInfo(m.id);
      break;
    case "reveal":
      o.reveal(m);
      break;
    case "link":
      openLinkRow(m.id)
        .then(() => o.onPage("link"))
        .catch(c.fail("เปิดตารางจับคู่ไม่ได้"));
      break;
    case "graph":
      o.onGraph(m.path);
      break;
    case "av":
      o.onAv(m.path);
      break;
    case "encode":
      sendEncode([encodeFile(m, o.adult)]);
      break;
    case "tagging":
      sendTagging({ path: m.path, movie: m.id });
      break;
    case "aiHint":
      void sendHints([m], c);
      break;
    case "compare":
      sendCompare({ files: [{ path: m.path, id: m.id }] });
      break;
    case "bitrate":
      o.onBitrate(m.path);
      break;
    case "coverPick":
      linkApi.coverPick(m.id, m.coverPick === "file" ? "linked" : "file").catch(c.fail("เปลี่ยนปกที่แสดงไม่ได้"));
      break;
    case "recrop":
    case "rechange":
      openLinkRow(m.id, a === "recrop")
        .then(() => o.onPage("link"))
        .catch(c.fail("เปิดตารางจับคู่ไม่ได้"));
      break;
    case "unlink":
      o.setSel(m.id);
      c.setUnlinkFor(m.id);
      break;
    case "copyPath":
      copyText(m.path)
        .then(() => c.done("คัดลอกที่อยู่ไฟล์แล้ว", m.path))
        .catch(c.fail("คัดลอกไม่ได้"));
      break;
    case "copyName":
      copyText(m.name)
        .then(() => c.done("คัดลอกชื่อเรื่องแล้ว", m.name))
        .catch(c.fail("คัดลอกไม่ได้"));
      break;
    case "javBatch":
      o.onJavBatch?.([m]);
      break;
    case "javRename":
      o.onJavRename?.(m);
      break;
    case "javWeb":
      c.setWebFor(m);
      break;
    case "javSites":
      c.setSitesFor(c.meta?.code.trim().toUpperCase() || null);
      break;
    case "actress": {
      const mode = c.settings?.javNameMode ?? "romaji";
      const name = (c.meta?.actresses ?? []).map((x) => actressLabel(x, mode)).filter(Boolean)[0];
      if (name) {
        requestActress(name);
        o.onPage("actresses");
      }
      break;
    }
    case "oldCover":
      c.setOldFor(m);
      break;
    case "sheet":
      c.setSheetFor(m);
      break;
    case "javDownloadCover": {
      const meta = c.meta;
      if (!meta?.coverUrl) break;
      void saveCoverAs(meta.coverUrl, meta.code || m.name)
        .then((saved) => {
          if (saved) c.done("บันทึกรูปปกแล้ว", saved);
        })
        .catch(c.fail("ดาวน์โหลดรูปปกไม่สำเร็จ"));
      break;
    }
    case "javExportPng": {
      const meta = c.meta;
      void javApi
        .coverExportPng(meta?.code || m.name)
        .then((f) => c.done("บันทึกปกตั้งเป็น PNG แล้ว", f))
        .catch((e) =>
          c.toast({
            kind: "bad",
            title: "บันทึก PNG ไม่สำเร็จ",
            detail: String(e).includes("ไม่เจอปก") ? "ยังไม่ได้โหลดปกของเรื่องนี้ ดึงข้อมูลจากรหัสใหม่ก่อน" : String(e),
          }),
        );
      break;
    }
    // ย้ายเรื่องระหว่างชั้นวางปกติกับคลังหนังผู้ใหญ่ ติดป้าย ไม่ย้ายไฟล์ (BUGS ข้อ 365.5 พี่กันเลือก "ติดป้าย ไม่ย้ายไฟล์")
    // ย้ายกลับไปคลังที่โฟลเดอร์ตรงอยู่แล้ว ป้ายถูกลบทิ้ง · แจ้งผลบอกว่าไปอยู่ไหน เรื่องหายจากหน้านี้ทันที
    case "toAdult":
    case "toRegular": {
      const to = a === "toAdult" ? "adult" : "regular";
      void c.update({ javScopeOverride: moveScope(m, to, c.settings) }).then((ok) => {
        if (!ok) return;
        o.setSel(null);
        c.done(
          to === "adult" ? "ย้ายไปคลังหนังผู้ใหญ่แล้ว" : "ย้ายไปชั้นวางหนังปกติแล้ว",
          `${m.name} ไฟล์อยู่ที่เดิม ย้ายกลับได้จากเมนูคลิกขวาของอีกหน้า`,
        );
      });
      break;
    }
  }
}
