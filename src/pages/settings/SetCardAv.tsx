/* การ์ดเสียงและซับ · แยกจาก SetCardsLinkAv.tsx
   ส่วนตั้งค่าแทร็กขึ้นแบบไหน (BUGS ข้อ 33 พี่กันเลือกแบบ 2 กางใต้แถวที่กด 12 พ.ย. 2569 "ชอบแบบ2 แต่ 1 3 เอาไว้ เอาไปใส่ในตั้งค่าละกัน เผื่ออยากเปลี่ยน") */
import SecCard from "./SecCard";
import { kb } from "../../lib/popup";
import InfoTip from "../../components/InfoTip";
import { IcExpand } from "../../components/icons";
import { Phr } from "../../components/ui";
import { DEFAULT_PATTERN } from "../../lib/extractName";
import { TRACK_PANEL_DEFAULT, setTrackPanel } from "../../lib/trackPanel";
import FullView from "../../components/FullView";
import { TP_OPTS } from "./data";
import { PATTERN_TIP, PatternRow } from "./rows";
import type { SetOpen } from "./setCtx";

export default function SetCardAv({ pg }: { pg: SetOpen }) {
  const { sec, set, setTpBig, tpBig, trackPanel } = pg;
  const settings = pg.settings!;
  return (
    <SecCard id="av" sec={sec}>
      <h3>เสียงและซับ</h3>
      {/* การ์ดมีรูปตัวอย่างจากหน้าจริง ความละเอียดสองเท่า กดปุ่มมุมรูปขยายดูเต็มจอ (พี่กันสั่ง 12 พ.ย. 2569 "หน้าตั่งค่า ใส่รูปไว้หน่อยนะ แบบความละเอียดสูง ตอนจะเลือกแบบ 1 3 จะได้เห็นภาพ") */}
      <div className="setrow" data-track-panel-set style={{ display: "block" }}>
        <div className="lbl">
          ส่วนตั้งค่าแทร็กขึ้นแบบ
          <span className="small">
            <Phr>{"กดแถวเสียงหรือซับในตารางแทร็กแล้ว ส่วนตั้งค่าแทร็กขึ้นตามแบบที่เลือก  กดการ์ดเพื่อเลือก หรือกดปุ่มมุมรูปเพื่อขยายดูเต็มจอ"}</Phr>
          </span>
        </div>
        <div className="tpcards" role="radiogroup" aria-label="ส่วนตั้งค่าแทร็กขึ้นแบบ">
          {TP_OPTS.map((o) => {
            const on = trackPanel === o.value;
            return (
              <div
                key={o.value}
                className={"tpcard" + (on ? " on" : "")}
                {...kb(() => setTrackPanel(o.value))}
                role="radio"
                aria-checked={on}
                data-track-panel={o.value}
              >
                <span className="tpimg">
                  <img src={o.img} alt={`ตัวอย่างแบบ${o.name}`} draggable={false} />
                  <button
                    type="button"
                    className="bigbtn tpbig"
                    title="ขยายดูเต็มจอ"
                    aria-label={`ขยายดูรูปแบบ${o.name}เต็มจอ`}
                    data-tp-big={o.value}
                    onKeyDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      setTpBig({
                        src: o.img,
                        rect: (e.currentTarget.parentElement ?? e.currentTarget).getBoundingClientRect(),
                        name: `ส่วนตั้งค่าแทร็กแบบ${o.name}`,
                      });
                    }}
                  >
                    <IcExpand size={14} />
                  </button>
                </span>
                <span className="tpname">
                  <span className={"radio" + (on ? " on" : "")} aria-hidden="true" />
                  {o.name}
                  {o.value === TRACK_PANEL_DEFAULT && <span className="tptag">ค่าตั้งต้น</span>}
                </span>
                <span className="small">
                  <Phr>{o.desc}</Phr>
                </span>
              </div>
            );
          })}
        </div>
      </div>
      {tpBig && (
        <FullView
          src={tpBig.src}
          thumb={tpBig.src}
          originRect={tpBig.rect}
          info={{ name: tpBig.name }}
          onClose={() => setTpBig(null)}
        />
      )}
      {/* รูปแบบชื่อไฟล์ที่แยก แบบ gMKVExtractGUI (BUGS ข้อ 130 พี่กันสั่ง "เอาเข้าคิว") · ค่าตั้งต้นได้ชื่อแบบเดิม (แคลร์ตั้ง) */}
      <div className="setrow" data-extract-pattern-set style={{ display: "block" }}>
        <div className="lbl">
          <span>
            รูปแบบชื่อไฟล์ที่แยก <InfoTip title="รูปแบบชื่อไฟล์ที่แยก" tip={PATTERN_TIP} />
          </span>
          <span className="small">
            <Phr>ใช้ตั้งชื่อไฟล์แทร็กภาพ เสียง และซับ ตอนแยกออกจากหนังในหน้าเสียงและซับ</Phr>
          </span>
        </div>
        <PatternRow value={settings.extractPattern || DEFAULT_PATTERN} onChange={(v) => set({ extractPattern: v })} />
      </div>
    </SecCard>
  );
}
