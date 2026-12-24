/* ผังไฟล์หนึ่งฝั่ง แถบเครื่องมือของฝั่ง กับรายการที่เลื่อนเองได้ (BUGS ข้อ 1181)
   สองฝั่งแยกกันทั้งการเลื่อน การพับ และแถวที่เลือก · วาดเฉพาะแถวใกล้จอ แถวสูงเท่ากันทุกแถวจึงคิดตำแหน่งได้ตรง ๆ
   ลูกศรขึ้นลงเลื่อนแถว ขวากาง ซ้ายพับ Enter เปิดรายละเอียด */
import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ChevronsDownUp, ChevronsUpDown } from "lucide-react";
import { copyText } from "../../../../components/CtxMenu";
import { IcCopy, Swap } from "../../../../components/icons";
import { scrollQuiet } from "../../../../components/ovbar/ovCalc";
import { useToast } from "../../../../components/Toasts";
import { fmt } from "../lineCalc";
import TreeFrame from "./TreeFrame";
import TreeRow from "./TreeRow";
import { allDirs, flatten, isFresh, type Node } from "./treeCalc";
import type { TreeFile } from "./treeData";
import { treeText } from "./treeText";
import type { Theme } from "./treeThemes";
import type { Side } from "./useTreeState";

const ROW = 25;
/** แถวเผื่อบนล่าง ลากแถบเลื่อนเร็วแล้วไม่เห็นช่องว่าง */
const SPARE = 24;

type Props = {
  side: Side;
  root: Node;
  t: Theme;
  dark: boolean;
  q: string;
  today: string;
  open: string[];
  onOpen: (list: string[]) => void;
  onFile: (f: TreeFile) => void;
  /** สั่งให้เลื่อนไปหาไฟล์ n เปลี่ยนทุกครั้งที่สั่ง */ jump: { path: string; n: number } | null;
};

const Fold = ({ all }: { all: boolean }) => (
  <Swap
    L={all ? ChevronsUpDown : ChevronsDownUp}
    c={
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
        <path d={all ? "M7 9l5-5 5 5M7 15l5 5 5-5" : "M7 4l5 5 5-5M7 20l5-5 5 5"} />
      </svg>
    }
  />
);

export default function TreePane(p: Props) {
  const { side, root, t, dark, q, today, open, onOpen } = p;
  const toast = useToast();
  const box = useRef<HTMLDivElement>(null);
  const [cur, setCur] = useState(0);
  const [view, setView] = useState({ top: 0, h: 600 });
  const rows = useMemo(() => flatten(root, new Set(open), !!q), [root, open, q]);
  const at = Math.min(cur, rows.length - 1);
  const from = Math.max(0, Math.floor(view.top / ROW) - SPARE),
    to = Math.min(rows.length, Math.ceil((view.top + view.h) / ROW) + SPARE);

  const look = () => {
    const el = box.current;
    if (el)
      setView((v) =>
        v.top === el.scrollTop && v.h === el.clientHeight ? v : { top: el.scrollTop, h: el.clientHeight },
      );
  };
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    look();
    const ro = new ResizeObserver(look);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const show = (i: number, middle = false) => {
    const el = box.current;
    if (!el) return;
    const y = i * ROW;
    if (middle) scrollQuiet(el, y - el.clientHeight / 2);
    else if (y < el.scrollTop) scrollQuiet(el, y);
    else if (y + ROW > el.scrollTop + el.clientHeight) scrollQuiet(el, y + ROW - el.clientHeight);
  };
  // สั่งจากหน้าต่างรายละเอียด กางกิ่งมาให้แล้ว เหลือเลือกแถวกับเลื่อนไปหา
  const [seen, setSeen] = useState(0);
  if (p.jump && p.jump.n !== seen) {
    const path = p.jump.path,
      i = rows.findIndex((r) => r.node.path === path);
    if (i >= 0) {
      setSeen(p.jump.n);
      setCur(i);
    }
  }
  const showCur = useRef(show);
  useLayoutEffect(() => {
    showCur.current = () => show(at, true);
  });
  useLayoutEffect(() => {
    if (seen) showCur.current(0);
  }, [seen]);

  const fold = (path: string, want?: boolean) => {
    // ค้นหาอยู่ กิ่งที่เจอกางให้หมด พับแล้วจะหาไม่เจอ
    if (!path || q) return;
    const has = open.includes(path);
    if (want === has) return;
    onOpen(has ? open.filter((x) => x !== path) : [...open, path]);
  };
  const pick = (i: number) => {
    setCur(i);
    const node = rows[i]?.node;
    if (!node) return;
    if (node.f) p.onFile(node.f);
    else fold(node.path);
  };
  const go = (i: number) => {
    const n = Math.max(0, Math.min(rows.length - 1, i));
    setCur(n);
    show(n);
  };
  const onKey = (e: KeyboardEvent) => {
    const row = rows[at];
    if (!row) return;
    const page = Math.max(1, Math.floor(view.h / ROW) - 1);
    const act: Record<string, () => void> = {
      ArrowDown: () => go(at + 1),
      ArrowUp: () => go(at - 1),
      PageDown: () => go(at + page),
      PageUp: () => go(at - page),
      Home: () => go(0),
      End: () => go(rows.length - 1),
      ArrowRight: () => (row.node.kids && !row.open ? fold(row.node.path, true) : go(at + 1)),
      ArrowLeft: () => {
        if (row.node.kids && row.open && row.depth) fold(row.node.path, false);
        else for (let i = at - 1; i >= 0; i--) if ((rows[i]?.depth ?? 0) < row.depth) return go(i);
      },
      Enter: () => pick(at),
    };
    const run = act[e.key];
    if (!run) return;
    e.preventDefault();
    run();
  };
  const copy = () =>
    copyText(treeText(rows))
      .then(() =>
        toast({
          kind: "ok",
          title: `คัดลอกผัง ${fmt(rows.length)} แถวแล้ว`,
          detail: "วางในเอกสาร Markdown หรือแชทได้เลย และแถบนี้จะหายเองใน 3 วินาที",
        }),
      )
      .catch((e) => toast({ kind: "bad", title: "คัดลอกไม่สำเร็จ", detail: String(e) }));

  return (
    <section className="tree-pane" data-tree-pane={side}>
      <div className="tree-tools">
        <span className="small">
          {fmt(root.files)} ไฟล์ {fmt(root.lines)} บรรทัด
        </span>
        <span className="tree-tbtns">
          <button
            type="button"
            className="clear-text"
            onClick={() => onOpen(allDirs(root))}
            disabled={!!q}
            title={q ? "ค้นหาอยู่ กิ่งที่เจอกางให้หมดแล้ว" : "กางทุกโฟลเดอร์ของฝั่งนี้"}
            data-tree-openall
          >
            <Fold all />
            กางทั้งหมด
          </button>
          <button
            type="button"
            className="clear-text"
            onClick={() => {
              onOpen([]);
              setCur(0);
              if (box.current) scrollQuiet(box.current, 0);
            }}
            disabled={!!q || !open.length}
            title={q ? "ค้นหาอยู่ พับไม่ได้" : open.length ? "พับทุกโฟลเดอร์ของฝั่งนี้" : "พับอยู่ทั้งหมดแล้ว"}
            data-tree-closeall
          >
            <Fold all={false} />
            พับทั้งหมด
          </button>
          <button
            type="button"
            className="clear-text"
            onClick={() => void copy()}
            title="คัดลอกกิ่งที่เปิดอยู่ฝั่งนี้เป็น Markdown"
            data-tree-copy
          >
            <IcCopy size={13} />
            คัดลอก
          </button>
        </span>
      </div>
      <TreeFrame t={t} name={rows[at]?.node.name ?? ""}>
        {root.files ? (
          <div
            ref={box}
            className="ft-list"
            role="tree"
            tabIndex={0}
            aria-label={side === "a" ? "ผังไฟล์" : "ผังไฟล์ ฝั่งขวา"}
            onScroll={look}
            onKeyDown={onKey}
            data-tree-list
          >
            <div style={{ height: rows.length * ROW }}>
              {rows.slice(from, to).map((r, k) => (
                <TreeRow
                  key={r.node.path}
                  row={r}
                  i={from + k}
                  cur={at}
                  t={t}
                  dark={dark}
                  q={q}
                  fresh={isFresh(r.node.day, today)}
                  top={(from + k) * ROW}
                  onPick={pick}
                />
              ))}
            </div>
          </div>
        ) : (
          <div className="ft-none">{q ? `ไม่เจอไฟล์ที่มีคำว่า ${q}` : "วันนั้นยังไม่มีไฟล์ในชุดที่เลือก"}</div>
        )}
      </TreeFrame>
    </section>
  );
}
