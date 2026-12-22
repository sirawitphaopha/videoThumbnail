/* การ์ดเครื่องมือเบื้องหลัง · แยกจาก SetCardsShelf.tsx (BUGS ข้อ 1053) เนื้อโค้ดยกมาทั้งก้อน */
import { IcRefresh } from "../../components/icons";
import { Keep, Phr, Skel } from "../../components/ui";
import { TOOL_ROLE, verOf } from "./data";
import SecCard from "./SecCard";
import type { SetOpen } from "./setCtx";

/** เครื่องมือเบื้องหลัง */
export default function SetCardTools({ pg }: { pg: SetOpen }) {
  const { checking, icaros, recheck, sec, setIcarosHelp, tools } = pg;
  return (
    <SecCard id="tools" sec={sec}>
      <h3>เครื่องมือเบื้องหลัง</h3>
      {tools == null
        ? [0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="setrow" aria-busy="true">
              <Skel w="45%" h={12} />
              <Skel w={90} h={20} r={10} />
            </div>
          ))
        : tools.map((t) => (
            <div key={t.name} className="setrow" data-tool={t.name}>
              <div className="lbl">
                {t.name}
                {t.ok && verOf(t.version) && (
                  <span className="setver" data-toolver>
                    รุ่น {verOf(t.version)}
                  </span>
                )}
                <span className="small">
                  {TOOL_ROLE[t.name] ?? ""}
                  {t.ok ? "" : ` ${t.version}`}
                </span>
              </div>
              {t.ok ? <span className="toolok">พร้อมใช้งาน</span> : <span className="toolbad">ไม่พร้อม</span>}
            </div>
          ))}
      <div className="setrow" data-tool="Icaros">
        <div className="lbl">
          Icaros
          <span className="small">
            <Phr>ให้ Windows โชว์โปสเตอร์เป็นไอคอนไฟล์ ถ้าไม่ลงก็ยังใช้โปรแกรมนี้ได้ครบ</Phr>
          </span>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {icaros == null ? (
            <Skel w={80} h={20} r={10} />
          ) : icaros ? (
            <span className="toolok">ลงแล้ว</span>
          ) : (
            <span className="toolwarn">ยังไม่ได้ลง</span>
          )}
          {icaros === false && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setIcarosHelp(true)} data-icaroshelp>
              วิธีลง
            </button>
          )}
        </div>
      </div>
      <div className="setrow">
        <div className="lbl small" style={{ margin: 0 }}>
          <Phr>ถ้าซ่อนหรือย้ายเครื่องมือ กดตรวจใหม่เพื่อดูสถานะล่าสุด</Phr>
        </div>
        <button
          type="button"
          className={"btn btn-sm " + (checking ? "btn-wait" : "btn-ghost")}
          aria-disabled={checking || undefined}
          onClick={() => {
            if (!checking) void recheck();
          }}
          data-retools
        >
          <Keep icon={<IcRefresh size={15} />} all={["กำลังตรวจ", "ตรวจเครื่องมือใหม่"]}>
            {checking ? "กำลังตรวจ" : "ตรวจเครื่องมือใหม่"}
          </Keep>
        </button>
      </div>
    </SecCard>
  );
}
