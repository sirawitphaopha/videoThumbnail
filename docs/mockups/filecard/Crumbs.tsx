/* ที่อยู่ไฟล์บนบาร์บน กดโฟลเดอร์ชั้นไหนก็เห็นของในชั้นนั้น เลือกไฟล์แล้วไปดูเลย ไม่ต้องกลับไปที่ผัง (มอค BUGS ข้อ 1214.9) */
import { Fragment, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { IbBack, IbNext } from "../../../src/components/icons";
import { useTipBox } from "../../../src/components/infotip/useTipBox";
import { fmt } from "../../../src/pages/settings/lines/lineCalc";
import { Icon } from "./CardBits";
import { EDGE, type Card, type Cards } from "./cardData";
import { ic } from "./icons";

type Props = { c: Card; all: Cards; go: (i: number) => void };
const ROOT = "รากโปรเจกต์";
const nameOf = (dir: string) => dir.split("/").at(-2) ?? ROOT;

/** โฟลเดอร์ย่อยกับไฟล์ที่อยู่ในชั้นนี้ เรียงแบบเดียวกับในผัง */
function inside(all: Cards, dir: string) {
  const dirs = new Map<string, number>(),
    files: Card[] = [];
  for (const i of all.order) {
    const c = all.cards[i];
    if (c.dir === dir) files.push(c);
    else if (c.dir.startsWith(dir)) {
      const sub = c.dir.slice(0, c.dir.indexOf("/", dir.length) + 1);
      dirs.set(sub, (dirs.get(sub) ?? 0) + 1);
    }
  }
  return { dirs: [...dirs], files };
}

function List({ c, all, go, start }: Props & { start: string }) {
  const [dir, setDir] = useState(start);
  const { dirs, files } = useMemo(() => inside(all, dir), [all, dir]);
  const up = dir.replace(/[^/]+\/$/, "");
  return (
    <>
      <div className="fc-dirhead">
        <button
          type="button"
          className="icon-btn"
          disabled={!dir}
          aria-label="ขึ้นไปหนึ่งชั้น"
          title="ขึ้นไปหนึ่งชั้น"
          onClick={() => setDir(up)}
        >
          <IbBack size={14} />
        </button>
        <b>{nameOf(dir)}</b>
        <small>{fmt(files.length)} ไฟล์</small>
      </div>
      <div className="fc-dirlist" key={dir}>
        {dirs.map(([d, n]) => (
          <button key={d} type="button" onClick={() => setDir(d)} data-fc-dir={d}>
            <ic.dir />
            <span>{nameOf(d)}</span>
            <small>{fmt(n)}</small>
            <IbNext size={13} />
          </button>
        ))}
        {files.map((f) => (
          <button
            key={f.p}
            type="button"
            className={f.i === c.i ? "on" : undefined}
            aria-current={f.i === c.i || undefined}
            ref={f.i === c.i ? (el) => el?.scrollIntoView({ block: "center" }) : undefined}
            onClick={() => go(f.i)}
            data-fc-dirfile={f.p}
          >
            <Icon c={f} />
            <span>{f.name}</span>
            {f.lines > 0 && <small>{fmt(f.lines)}</small>}
          </button>
        ))}
      </div>
    </>
  );
}

function Folder({ dir, ...p }: Props & { dir: string }) {
  const { open, pos, btn, box, close, toggle } = useTipBox({});
  return (
    <>
      <button
        ref={btn}
        type="button"
        aria-expanded={open}
        title={`ดูไฟล์ใน ${nameOf(dir)}`}
        onClick={toggle}
        data-fc-crumb={dir}
      >
        {nameOf(dir)}
      </button>
      {open &&
        createPortal(
          <div
            ref={box}
            className="infotip pop-in fc-dirbox"
            role="dialog"
            aria-label={`ไฟล์ใน ${nameOf(dir)}`}
            style={
              pos
                ? { top: pos.top, left: pos.left, maxHeight: pos.max + EDGE }
                : { top: 0, left: 0, visibility: "hidden" }
            }
          >
            <List
              {...p}
              start={dir}
              go={(i) => {
                close();
                p.go(i);
              }}
            />
          </div>,
          document.body,
        )}
    </>
  );
}

export default function Crumbs(p: Props) {
  const parts = p.c.dir.split("/").slice(0, -1),
    dirs = parts.length ? parts.map((_, i) => `${parts.slice(0, i + 1).join("/")}/`) : [""];
  return (
    <small className="fc-crumbs" key={p.c.dir}>
      {dirs.map((d, i) => (
        <Fragment key={d}>
          {i > 0 && <i>/</i>}
          <Folder {...p} dir={d} />
        </Fragment>
      ))}
    </small>
  );
}
