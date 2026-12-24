/* ชั้นไฟล์ที่แปลง ทั่วไปกับผู้ใหญ่ใช้หน้าเดียวกันคนละชุดค่า (แผน docs/PLAN-2026-12-23-ระบบ-encode.md ชั้น 1.5 · BUGS ข้อ 1105)
   แถบบนค้นหาเรียงกรอง ตรงกลางภาพปกหรือตาราง แผงรายละเอียดลอยทับทางขวา · ค่ากับงานทั้งหมดอยู่ shelf/useMadeShelf.ts */
import CtxMenu from "../../components/CtxMenu";
import "../../styles/av.css";
import "../../styles/encode.css";
import "../../styles/encode/shelf.css";
import GuideTips from "./guide/GuideTips";
import MadeAsk from "./shelf/MadeAsk";
import MadeBars from "./shelf/MadeBars";
import MadeDetail from "./shelf/MadeDetail";
import { madeView } from "./shelf/madeView";
import { actsOf } from "./shelf/shelfActs";
import { useMadeShelf, type MadeProps } from "./shelf/useMadeShelf";

export default function EncodeShelfPage({ onGuide, ...p }: MadeProps & { onGuide: () => void }) {
  const sh = useMadeShelf(p),
    { selected, menu, run } = sh;
  return (
    <GuideTips onGuide={onGuide}>
      <div className="encpage" data-encshelf={sh.adult ? "adult" : "normal"} data-state={sh.state}>
        <MadeBars sh={sh} />
        <div className="content over">
          <div className="shelfwrap" ref={sh.wrap} onContextMenu={sh.openMenu} data-es-list>
            {madeView(sh)}
          </div>
          {selected && <MadeDetail sh={sh} it={selected} />}
        </div>
        {menu && (
          <CtxMenu
            menu="encShelf"
            title={menu.it.title}
            x={menu.x}
            y={menu.y}
            onClose={sh.closeMenu}
            groups={actsOf(menu.it).map((group) =>
              group.map(({ id, label, icon, why }) => ({ id, label, icon, why, run: () => run.act(id, menu.it) })),
            )}
          />
        )}
        <MadeAsk sh={sh} />
      </div>
    </GuideTips>
  );
}
