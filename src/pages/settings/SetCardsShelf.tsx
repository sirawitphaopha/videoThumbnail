/* การ์ดโทนสี ชั้นวาง โปรแกรมเล่น เครื่องมือเบื้องหลัง และบันทึกการใช้งาน
   แยกจาก SettingsPage.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 8) เนื้อโค้ดยกมาทั้งก้อน */
import { IcCoverL, IcCoverM, IcCoverS, IcTall, IcWide } from "../../components/icons";
import { J, Phr, Seg, Switch } from "../../components/ui";
import { setSkelPreview } from "../../lib/skelPreview";
import { DEFAULT_TONE, TONES } from "../../lib/tones";
import FullCoversRow from "../encode/shelf/FullCovers";
import { IconSetPick } from "./LookPicks";
import { LongNameRow } from "./rows";
import SecCard from "./SecCard";
import SetCardLog from "./SetCardLog";
import SetCardPlayer from "./SetCardPlayer";
import SetCardTools from "./SetCardTools";
import type { SetOpen } from "./setCtx";
import ToneCard from "./ToneCard";

export default function SetCardsShelf({ pg }: { pg: SetOpen }) {
  const { sec, set, skel } = pg;
  const settings = pg.settings!;
  return (
    <>
      {/* ---------- ชั้นวาง ---------- */}
      <SecCard id="tone" sec={sec}>
        <h3>โทนสี</h3>
        <div className="small" style={{ marginBottom: 12 }}>
          <Phr>กดแล้วเปลี่ยนทั้งโปรแกรมทันทีและโปรแกรมจำไว้ ส่วนรูปโปสเตอร์กับสีกราฟเสียงไม่เปลี่ยนตาม</Phr>
        </div>
        <div className="tncards" role="radiogroup" aria-label="โทนสี">
          {TONES.map((t) => (
            <ToneCard
              key={t.id}
              t={t}
              on={(settings.tone || DEFAULT_TONE) === t.id}
              onPick={() => void set({ tone: t.id })}
            />
          ))}
        </div>
        <IconSetPick />
      </SecCard>

      <SecCard id="shelf" sec={sec}>
        <h3>ชั้นวาง</h3>
        <div className="setrow" data-seg-cover>
          <div className="lbl">ขนาดปก</div>
          <Seg
            label="ขนาดปก"
            value={settings.coverSize}
            onChange={(v) => set({ coverSize: v })}
            options={[
              {
                value: "s",
                label: (
                  <>
                    <IcCoverS />
                    เล็ก
                  </>
                ),
              },
              {
                value: "m",
                label: (
                  <>
                    <IcCoverM />
                    กลาง
                  </>
                ),
              },
              {
                value: "l",
                label: (
                  <>
                    <IcCoverL />
                    ใหญ่
                  </>
                ),
              },
            ]}
          />
        </div>
        <div className="setrow" data-seg-cover>
          <div className="lbl">
            ดูปก
            <span className="small">
              <Phr>เรื่องที่แนบทั้งปกตั้งและปกนอนจะขึ้นแบบที่เลือก ส่วนเรื่องที่มีแบบเดียวขึ้นแบบนั้น</Phr>
            </span>
          </div>
          <Seg
            label="ดูปก"
            value={settings.coverOrient}
            onChange={(v) => set({ coverOrient: v })}
            options={[
              {
                value: "tall",
                label: (
                  <>
                    <IcTall />
                    ปกตั้ง
                  </>
                ),
              },
              {
                value: "wide",
                label: (
                  <>
                    <IcWide />
                    ปกนอน
                  </>
                ),
              },
            ]}
          />
        </div>
        <div className="setrow">
          <div className="lbl">ชื่อไฟล์ใต้ปก</div>
          <Switch on={settings.showNames} onChange={(v) => set({ showNames: v })} label="ชื่อไฟล์ใต้ปก" />
        </div>
        <LongNameRow />
        <div className="setrow">
          <div className="lbl">
            ภาพจากหนังในเรื่องที่ยังไม่มีปก
            <span className="small">
              <Phr>
                {"เปิดแล้วเรื่องที่ยังไม่มีปกจะขึ้นภาพหนึ่งภาพที่สุ่มจากในหนังแทนแถบทะแยง ทั้งบนชั้นวาง ในตาราง และแผงขวา ปิดแล้วกลับเป็นแถบทะแยงตามเดิม ภาพเก็บในโฟลเดอร์ของโปรแกรมโดยไม่เขียนลงไฟล์หนัง และไม่นับ" +
                  J +
                  "เป็นปก ตัวกรองจึงยังนับเรื่องนั้นว่ายังไม่มีปก ปุ่มเดียวกันนี้อยู่ที่ปุ่มการแสดงผลบนชั้นวางด้วย"}
              </Phr>
            </span>
          </div>
          <Switch on={settings.showFrames} onChange={(v) => set({ showFrames: v })} label="ภาพจากหนังในเรื่องที่ยังไม่มีปก" />
        </div>
        <div className="setrow" data-window-minlock>
          <div className="lbl">
            ล็อกขนาดหน้าต่างเล็กสุด 1,280 × 800
            <span className="small">
              <Phr>เปิดแล้วลากย่อหน้าต่างให้เล็กกว่านี้ไม่ได้ ปิดแล้วย่อได้ถึง 1,024 × 640</Phr>
            </span>
          </div>
          <Switch
            on={settings.windowMinLock !== false}
            onChange={(v) => set({ windowMinLock: v })}
            label="ล็อกขนาดหน้าต่างเล็กสุด"
          />
        </div>
        <div className="setrow">
          <div className="lbl">จุดสีบอกสภาพไฟล์</div>
          <Switch on={settings.showDots} onChange={(v) => set({ showDots: v })} label="จุดสีบอกสภาพไฟล์" />
        </div>
        <div className="setrow">
          <div className="lbl">
            แสดงโครงจางค้างไว้
            <span className="small">
              <Phr>ไว้ดูหน้าตาตอนรออ่านโฟลเดอร์ และกลับเป็นปิดเองเมื่อปิดโปรแกรม</Phr>
            </span>
          </div>
          <span data-skelpreview style={{ display: "inline-flex" }}>
            <Switch on={skel} onChange={setSkelPreview} label="แสดงโครงจางค้างไว้" />
          </span>
        </div>
        <FullCoversRow shown={sec === "shelf"} />
      </SecCard>

      <SetCardPlayer pg={pg} />
      <SetCardTools pg={pg} />
      <SetCardLog pg={pg} />
    </>
  );
}
