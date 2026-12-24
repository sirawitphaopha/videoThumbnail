/* รายการเรื่องในคิว เลื่อนในกรอบของตัวเอง ลากสลับลำดับได้ (BUGS ข้อ 1069)
   คิวยาวเกินร้อยเรื่องได้ วาดเฉพาะแถวใกล้จอ (lib/nearRows.ts) แถวไกลเป็นกล่องเปล่าสูงเท่าแถวจริง */
import { useLayoutEffect, useMemo, useRef } from "react";
import { useLibrary } from "../../lib/library";
import { nearHeight, useNearRows } from "../../lib/nearRows";
import { useEscClose } from "../../lib/popup";
import QueueRow from "./QueueRow";
import type { EncodePg } from "./useEncodePage";
import { useRowDrag } from "./useRowDrag";

const ROW_H = 84;

/** ปกของเรื่องบนชั้น หาด้วยเลขเรื่องหรือที่อยู่ไฟล์ */
function useCovers() {
  const { movies } = useLibrary();
  return useMemo(() => {
    const at = new Map<string, string>();
    for (const m of movies) {
      const cover = m.thumb ?? m.linked?.[0]?.thumb;
      if (!cover) continue;
      at.set(m.id, cover);
      at.set(m.path.toLowerCase(), cover);
    }
    return at;
  }, [movies]);
}

export default function QueueList({ pg }: { pg: EncodePg }) {
  const { items, select, table, acts } = pg;
  const list = useRef<HTMLDivElement>(null);
  const covers = useCovers();
  const ids = useMemo(() => items.map((x) => x.id), [items]);
  const { drag, grab, nudge } = useRowDrag(list, ids, (id, to) => void acts.move(id, to));
  const [from, to] = useNearRows(list, items.length, Math.ceil(window.innerHeight / ROW_H) + 1, (el) => el.children);
  useLayoutEffect(() => nearHeight(list.current, list.current?.children), [items.length]);
  useEscClose(select.picked.length > 0, select.clear);

  const chosen = new Set(select.picked.map((x) => x.id));
  // แถวรับคำสั่งชิ้นเดิมตลอด แถวที่ไม่เปลี่ยนจึงไม่วาดใหม่ตอนคิวขยับ
  const now = useRef(pg);
  useLayoutEffect(() => {
    now.current = pg;
  });
  const doIt = useMemo(
    () => ({
      start: (id: string) => void now.current.start([id]),
      stop: (id: string) => void now.current.acts.stop(id),
      retry: (id: string) => void now.current.acts.retry([id]),
      remove: (id: string) => void now.current.acts.remove([id]),
      open: (path: string) => void now.current.acts.open(path),
      folder: (path: string) => void now.current.acts.folder(path),
      trash: (id: string) => {
        const item = now.current.items.find((x) => x.id === id);
        if (item) now.current.setDlg({ kind: "trash", item });
      },
      halt: (id: string, on: boolean) => void now.current.acts.halt(id, on),
      dropSegments: (id: string) => {
        const item = now.current.items.find((x) => x.id === id);
        if (item) now.current.setDlg({ kind: "segdrop", item });
      },
    }),
    [],
  );

  return (
    <div
      className="enc-list"
      onClick={(e) => {
        if (e.target === e.currentTarget) select.clear();
      }}
      data-enc-list
    >
      <div
        ref={list}
        className={"enc-rows" + (drag ? " dragging" : "")}
        role="listbox"
        aria-multiselectable="true"
        aria-label="เรื่องในคิว"
      >
        {items.map((it, i) =>
          i >= from && i < to ? (
            <QueueRow
              key={it.id}
              it={it}
              table={table}
              cover={(it.movie && covers.get(it.movie)) || covers.get(it.job.src.toLowerCase()) || null}
              selected={chosen.has(it.id)}
              drop={
                drag ? (drag.at === i ? "before" : drag.at === i + 1 && i === items.length - 1 ? "after" : null) : null
              }
              dragged={drag?.id === it.id}
              onPick={select.pick}
              onGrab={grab}
              onNudge={nudge}
              doIt={doIt}
            />
          ) : (
            <div key={it.id} className="encrow far" data-far="" data-enc-row={it.id} data-state={it.state} />
          ),
        )}
      </div>
      {pg.over && <div className="enc-overhint">ปล่อยเพื่อเพิ่มเข้าคิว</div>}
    </div>
  );
}
