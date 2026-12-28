/* ที่อยู่โฟลเดอร์บนแถบชื่อของชั้นวาง จัดการโฟลเดอร์หนังได้ครบในเมนูนี้ ไม่ต้องไปหน้าตั้งค่า (BUGS ข้อ 178.17 178.19)
   พี่กันสั่ง "เราอยากให้ตรงนี้มันตั้งค่าได้เลย ... add โฟลเด้อได้เยอะเเค่ไหนก็ได้ ... เอาโฟลเด้อีนนนี้ออก เลือกแสดงโฟลเด้อนี้ หรือปิดการมองเห็นโฟลเด้อนี้"
   แล้ว "จุดนี้สามารถทำได้ทั้งหมด โดยไม่ต้องกดไปจัดการที่ตั้งค่า"
   ① แสดงทุกโฟลเดอร์ ② ทีละโฟลเดอร์ เครื่องหมายถูกคือแสดงบนชั้นวาง ชี้แล้วกางเมนูย่อย แสดงเฉพาะโฟลเดอร์นี้ ซ่อนหรือแสดงโฟลเดอร์นี้ เปิดใน Explorer เอาโฟลเดอร์นี้ออก
   ③ เพิ่มโฟลเดอร์ ④ ตั้งค่าโฟลเดอร์หนัง · โฟลเดอร์ที่ซ่อนจำในเครื่อง (localStorage shelf-hidden-folders) ไม่แตะไฟล์หนัง
   ใช้ตัวเมนูกลาง CtxMenu แบบปุ่มเรียง (SortMenu.tsx) */
import { Swap } from "../../components/icons";
import { Check as LuCheck, ChevronDown as LuChevronDown, Folder as LuFolder } from "lucide-react";
import { useRef, useState, useSyncExternalStore } from "react";
import CtxMenu, { copyText } from "../../components/CtxMenu";
import Dialog from "../../components/Dialog";
import { useToast } from "../../components/Toasts";
import { driveApi, pickFolder, type Movie } from "../../lib/api";
import { folderKey } from "../../lib/folders";
import { useLibrary } from "../../lib/library";
import { IcPlus, IcSettings } from "../../components/icons";
import { useSettings } from "../../lib/settings";
import { L } from "../../lib/ctxLabels";

/** เครื่องหมายถูกอยู่ช่องไอคอนหน้าข้อ ชื่อยาวแค่ไหนก็ตรงแนวกันทุกแถว (BUGS ข้อ 178.22 "ย้ายเครื่อหมายถูกไปไว้ข้างหน้ามั้ย") */
const Check = () => (
  <Swap
    L={LuCheck}
    c={
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-label="แสดงอยู่"
        className="mm-check"
      >
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    }
  />
);
const FolderIcon = () => (
  <Swap
    L={LuFolder}
    c={
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
      >
        <path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
      </svg>
    }
  />
);

/** หนังเรื่องนี้อยู่ใต้โฟลเดอร์ f ไหม (เทียบไม่สนตัวพิมพ์ ที่อยู่แบบ Windows) */
export const inFolder = (m: Movie, f: string) => {
  const base = f
    .replace(/[\\/]+$/, "")
    .replace(/\//g, "\\")
    .toLowerCase();
  return m.path
    .replace(/\//g, "\\")
    .toLowerCase()
    .startsWith(base + "\\");
};

/* โฟลเดอร์ที่ซ่อนจากชั้นวาง เก็บเป็น folderKey จำในเครื่อง ใช้ร่วมกับ ShelfPage */
const KEY = "shelf-hidden-folders";
const read = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
};
let hidden = read();
const subs = new Set<() => void>();
const setHidden = (v: string[]) => {
  hidden = v;
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch {
    /* เก็บไม่ได้ก็ใช้ค่าในหน้าไป */
  }
  subs.forEach((f) => f());
};
/** โฟลเดอร์ที่ซ่อนอยู่ (folderKey) */
export const useHiddenFolders = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
    () => hidden,
  );
/** หนังเรื่องนี้อยู่ในโฟลเดอร์ที่ซ่อนไหม */
export const isHiddenMovie = (m: Movie, folders: string[], hid: string[]) =>
  hid.length > 0 && folders.some((f) => hid.includes(folderKey(f)) && inFolder(m, f));

export default function FolderMenu({ onSettings, adult = false }: { onSettings: () => void; adult?: boolean }) {
  const { settings, update } = useSettings();
  const { movies, scan } = useLibrary();
  const toast = useToast();
  const hid = useHiddenFolders();
  const btn = useRef<HTMLButtonElement>(null);
  const [at, setAt] = useState<{ x: number; y: number; w: number } | null>(null);
  const [ask, setAsk] = useState<string | null>(null);
  const closedAt = useRef(0);
  const folders = adult ? (settings?.adultFolders ?? []) : (settings?.folders ?? []);
  const otherFolders = adult ? (settings?.folders ?? []) : (settings?.adultFolders ?? []);
  const isHid = (f: string) => hid.includes(folderKey(f));
  const shown = folders.filter((f) => !isHid(f));
  const count = (f: string) => movies.filter((m) => inFolder(m, f)).length;
  // ข้อความบนปุ่มตามสภาพ โฟลเดอร์เดียวหรือเหลือแสดงโฟลเดอร์เดียวขึ้นที่อยู่ ทุกโฟลเดอร์ขึ้นจำนวน ซ่อนบางโฟลเดอร์ขึ้นว่าแสดงกี่จาก
  const text =
    folders.length === 0
      ? "ยังไม่ได้เลือกโฟลเดอร์หนัง"
      : shown.length === folders.length
        ? folders.length === 1
          ? folders[0]
          : `ทุกโฟลเดอร์ (${folders.length} โฟลเดอร์)`
        : shown.length === 1
          ? shown[0]
          : shown.length === 0
            ? `ซ่อนทุกโฟลเดอร์อยู่ (${folders.length} โฟลเดอร์)`
            : `แสดง ${shown.length} จาก ${folders.length} โฟลเดอร์`;
  const open = () => {
    if (at || performance.now() - closedAt.current < 250) return;
    const r = btn.current!.getBoundingClientRect();
    setAt({ x: Math.round(r.left), y: Math.round(r.bottom + 4), w: Math.round(r.width) });
  };
  const close = () => {
    closedAt.current = performance.now();
    setAt(null);
  };
  const toggle = (f: string) => {
    const k = folderKey(f);
    setHidden(isHid(f) ? hid.filter((x) => x !== k) : [...hid, k]);
  };
  const only = (f: string) => setHidden(folders.filter((x) => x !== f).map(folderKey));
  /** เพิ่มโฟลเดอร์ ใช้เงื่อนไขเดียวกับหน้าตั้งค่า (settings/setBits.ts addFolder) */
  const add = async () => {
    const f = await pickFolder(adult ? "เลือกโฟลเดอร์คลังหนังผู้ใหญ่" : "เลือกโฟลเดอร์หนัง");
    if (!f) return;
    if (folders.some((x) => folderKey(x) === folderKey(f))) {
      toast({ kind: "warn", ms: 6000, key: "set-folder", title: "โฟลเดอร์นี้อยู่บนชั้นแล้ว", detail: f });
      return;
    }
    if (otherFolders.some((x) => folderKey(x) === folderKey(f))) {
      toast({
        kind: "warn",
        ms: 6000,
        key: "set-folder",
        title: adult ? "โฟลเดอร์นี้อยู่ในชั้นวางหนังปกติแล้ว" : "โฟลเดอร์นี้อยู่ในคลังหนังผู้ใหญ่แล้ว",
        detail: f,
      });
      return;
    }
    if (!(await update(adult ? { adultFolders: [...folders, f] } : { folders: [...folders, f] }))) return;
    scan();
    toast({ kind: "ok", title: "เพิ่มโฟลเดอร์แล้ว กำลังอ่านขึ้นชั้น", detail: f });
  };
  /** เอาโฟลเดอร์ออกจากรายการ ไฟล์ในเครื่องไม่ถูกลบ (settings/setBits.ts removeFolder) */
  const remove = async (f: string) => {
    setAsk(null);
    const next = folders.filter((x) => x !== f);
    if (!(await update(adult ? { adultFolders: next } : { folders: next }))) return;
    setHidden(hid.filter((x) => x !== folderKey(f)));
    scan();
    toast({ kind: "ok", title: "เอาออกจากชั้นแล้ว", detail: `${f} ไฟล์ในเครื่องยังอยู่ครบ ไม่ถูกลบ` });
  };
  const reveal = (f: string) => {
    driveApi.openFolder(f).catch((e) => toast({ kind: "bad", title: "เปิดโฟลเดอร์ไม่ได้", detail: String(e) }));
  };
  const many = folders.length > 1;
  return (
    <>
      <button
        ref={btn}
        type="button"
        className={"path shelffolder" + (at ? " open" : "")}
        aria-haspopup="menu"
        aria-expanded={!!at}
        onClick={open}
        title={folders.join("\n")}
        data-shelffolder
      >
        <FolderIcon />
        <span className="shelffolder-t">{text}</span>
        <Swap
          L={LuChevronDown}
          c={
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          }
        />
      </button>
      {at && (
        <CtxMenu
          menu="shelfFolder"
          title="โฟลเดอร์หนัง"
          x={at.x}
          y={at.y}
          width={at.w}
          onClose={close}
          attrs={{ "data-shelffoldermenu": "1" }}
          groups={[
            ...(many
              ? [
                  [
                    {
                      id: "all",
                      label: L("folderAll"),
                      hint: `${movies.length} เรื่อง`,
                      icon: shown.length === folders.length ? <Check /> : undefined,
                      run: () => setHidden([]),
                    },
                  ],
                ]
              : []),
            folders.map((f, i) => ({
              id: `f:${i}`,
              label: f,
              hint: `${count(f)} เรื่อง`,
              icon: isHid(f) ? undefined : <Check />,
              sub: [
                ...(many ? [{ id: `f:${i}:only`, label: L("folderOnly"), run: () => only(f) }] : []),
                ...(many || isHid(f)
                  ? [
                      {
                        id: `f:${i}:toggle`,
                        label: isHid(f) ? "แสดงโฟลเดอร์นี้บนชั้นวาง" : "ซ่อนโฟลเดอร์นี้จากชั้นวาง",
                        run: () => toggle(f),
                      },
                    ]
                  : []),
                { id: `f:${i}:open`, label: L("folderExplorer"), run: () => reveal(f) },
                // คัดลอกที่อยู่โฟลเดอร์ แบบเมนูของหน้าตรวจไฟล์กับกราฟเสียง (BUGS ข้อ 356 พี่กันสั่ง "ขอเพิ่มคัดลอก path ด้วย")
                {
                  id: `f:${i}:copy`,
                  label: L("folderCopyPath"),
                  run: () => {
                    copyText(f).then(
                      () => toast({ kind: "ok", title: "คัดลอกที่อยู่โฟลเดอร์แล้ว", detail: f }),
                      (e) => toast({ kind: "bad", title: "คัดลอกไม่ได้", detail: String(e) }),
                    );
                  },
                },
                { id: `f:${i}:remove`, label: L("folderRemove"), run: () => setAsk(f) },
              ],
            })),
            [
              {
                id: "add",
                label: L("add"),
                icon: <IcPlus size={16} />,
                run: () => {
                  void add();
                },
              },
              { id: "settings", label: L("settings"), icon: <IcSettings size={16} />, run: onSettings },
            ],
          ]}
        />
      )}
      {/* ยืนยันก่อนเอาออก บอกชัดว่าไฟล์หนังไม่ถูกลบ */}
      <Dialog
        open={!!ask}
        onClose={() => setAsk(null)}
        confirm
        title="เอาโฟลเดอร์นี้ออกจากชั้นวางไหม"
        actions={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setAsk(null)}>
              ยกเลิก
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                if (ask) void remove(ask);
              }}
              data-folder-remove-ok
            >
              เอาออก
            </button>
          </>
        }
      >
        <p style={{ margin: 0, wordBreak: "break-all" }}>{ask}</p>
        <p style={{ margin: "6px 0 0" }}>เอาออกจากรายการเท่านั้น ไฟล์หนังในเครื่องยังอยู่ครบ ไม่ถูกลบ</p>
      </Dialog>
    </>
  );
}
