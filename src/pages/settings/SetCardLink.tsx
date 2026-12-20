/* การ์ดเก็บรูปที่จับคู่ไว้ที่ไหน เลือกได้หลายแบบจากสามแบบ · แยกจาก SetCardsLinkAv.tsx */
import SecCard from "./SecCard";
import { Swap } from "../../components/icons";
import { Check as LuCheck } from "lucide-react";
import { kb } from "../../lib/popup";
import { CardIcon, Keep, Phr } from "../../components/ui";
import { fmtSize } from "../../lib/format";
import { driveName, freePct } from "../../lib/drives";
import { LINK_MODES } from "./data";
import type { SetOpen } from "./setCtx";

export default function SetCardLink({ pg }: { pg: SetOpen }) {
  const { appLow, migrateCount, migrateProg, migrating, sec, setAskMigrate, stores, toggleStore } = pg;
  return (
    <SecCard id="link" sec={sec}>
      <h3>เก็บรูปที่จับคู่ไว้ที่ไหน</h3>
      <div className="small" style={{ marginBottom: 10 }}>
        <Phr>
          ใช้ตอนกดยืนยันในหน้าจับคู่ปก ติ๊กได้หลายแบบพร้อมกัน และทุกแบบไม่แตะไฟล์หนัง โปรแกรมจำที่อยู่รูปต้นฉบับไว้เสมอ ถ้าติ๊กจับคู่อย่างเดียวคู่กับแบบอื่น
          ก็จะคัดลอกตามแบบนั้นด้วย
        </Phr>
      </div>
      <div className="modes three" role="group" aria-label="เก็บรูปที่จับคู่ไว้ที่ไหน">
        {LINK_MODES.map((x) => {
          const on = stores.includes(x.v);
          return (
            <div
              key={x.v}
              className={"mode" + (on ? " on" : "")}
              {...kb(() => toggleStore(x.v))}
              role="checkbox"
              aria-checked={on}
              data-link-mode={x.v}
            >
              <h4>
                <span className={"cbx " + (on ? "on" : "off")}>
                  {on && (
                    <Swap
                      L={LuCheck}
                      c={
                        <svg
                          width="11"
                          height="11"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="#fff"
                          strokeWidth="4"
                          aria-hidden="true"
                        >
                          <path d="M5 12.5l4.5 4.5L19 7.5" />
                        </svg>
                      }
                    />
                  )}
                </span>
                {x.title}
                {x.rec && (
                  <span className="extag" style={{ marginLeft: 2 }}>
                    {x.rec}
                  </span>
                )}
              </h4>
              <div className="small">
                <Phr>{x.lines[0]}</Phr>
              </div>
              {x.sample && (
                <div className="pathsample">
                  {x.sample.map((l) => (
                    <div key={l}>{l}</div>
                  ))}
                </div>
              )}
              {x.lines[1] && (
                <div className="small">
                  <Phr>{x.lines[1]}</Phr>
                </div>
              )}
              {/* ติ๊กเก็บสำเนาไว้ในโปรแกรม แล้วไดรฟ์ของโปรแกรมเหลือไม่ถึง 10% เตือนในการ์ดนี้ (BUGS ข้อ 88 ④ พี่กันสั่ง "ถ้าเก็บไว้ในโปรแกรม เเล้วเนื้อที่ต่ำกว่า10% ต้องเตือนตรงนี้ด้วย") */}
              {x.v === "app" && on && appLow && (
                <div className="stat warn" style={{ marginTop: 8 }} data-link-app-low>
                  <CardIcon kind="warn" />
                  <div>
                    <b>
                      {driveName(appLow.root)} เหลือที่ว่าง <span className="nw">{fmtSize(appLow.free)}</span> หรือ{" "}
                      <span className="nw">{freePct(appLow)}</span>
                    </b>
                    <Phr>
                      สำเนาปกที่เก็บในโปรแกรมอยู่บนไดรฟ์นี้ ถ้าไดรฟ์เต็มจะยืนยันปกไม่ได้ ให้ย้ายไฟล์ที่ไม่ใช้ออกก่อน
                      หรือเลือกคัดลอกไปไว้ข้างไฟล์หนังแทน
                    </Phr>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="small" style={{ marginTop: 10 }}>
        <Phr>
          ย้ายหรือเปลี่ยนชื่อไฟล์หนังผ่าน Medikammer ปกจะตามไปด้วย ถ้าย้ายด้วย Explorer ในไดรฟ์เดียวกัน โปรแกรมยังตามเจอ
          แต่ย้ายข้ามไดรฟ์ต้องจับคู่ใหม่ และการเปลี่ยนแบบทีหลังมีผลเฉพาะเรื่องที่จับคู่ใหม่
        </Phr>
      </div>
      {migrateCount > 0 && (
        <div className="minirow" style={{ marginTop: 10 }} data-link-migrate>
          <span className="small" style={{ alignSelf: "center" }}>
            มี <span className="nw">{migrateCount} เรื่อง</span>ที่จับคู่ไว้แบบอื่น
          </span>
          <button
            type="button"
            className={"btn btn-sm " + (migrating ? "btn-wait" : "btn-ghost")}
            aria-disabled={migrating || undefined}
            data-link-migrate-go
            onClick={() => {
              if (!migrating) setAskMigrate(true);
            }}
          >
            <Keep all={["กำลังย้าย 000 จาก 000 เรื่อง…", "ย้ายมาแบบนี้ทีเดียว"]}>
              {migrating
                ? migrateProg
                  ? `กำลังย้าย ${migrateProg.done} จาก ${migrateProg.total} เรื่อง…`
                  : "กำลังย้าย…"
                : "ย้ายมาแบบนี้ทีเดียว"}
            </Keep>
          </button>
        </div>
      )}
    </SecCard>
  );
}
