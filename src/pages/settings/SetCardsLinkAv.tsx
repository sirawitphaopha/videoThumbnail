/* การ์ดตรวจไฟล์ ต่อท้ายการ์ดเก็บรูปที่จับคู่ (SetCardLink.tsx) กับเสียงและซับ (SetCardAv.tsx)
   แยกจาก SettingsPage.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 8) */
import SecCard from "./SecCard";
import SetCardAv from "./SetCardAv";
import SetCardLink from "./SetCardLink";
import { type Settings } from "../../lib/api";
import Dropdown from "../../components/Dropdown";
import InfoTip from "../../components/InfoTip";
import { IcCheck } from "../../components/icons";
import { Phr, Seg, Switch } from "../../components/ui";
import type { SetOpen } from "./setCtx";
import { tip } from "../../lib/tips";

export default function SetCardsLinkAv({ pg }: { pg: SetOpen }) {
  const { sec, set } = pg;
  const settings = pg.settings!;
  return (
    <>
      <SetCardLink pg={pg} />
      <SetCardAv pg={pg} />
      {/* ---------- ตรวจไฟล์ ---------- */}
      <SecCard id="check" sec={sec}>
        <h3>ตรวจไฟล์</h3>
        <div className="setrow" data-seg260>
          <div className="lbl">แบบตรวจตั้งต้น</div>
          <Seg
            label="แบบตรวจตั้งต้น"
            value={settings.defaultCheck}
            onChange={(v) => set({ defaultCheck: v })}
            options={[
              {
                value: "quick",
                label: (
                  <>
                    <IcCheck size={14} />
                    ตรวจแบบเร็ว
                  </>
                ),
              },
              {
                value: "full",
                label: (
                  <>
                    <IcCheck size={14} />
                    ตรวจละเอียด
                  </>
                ),
              },
            ]}
          />
        </div>
        <div className="setrow">
          <div className="lbl">
            ตรวจแบบเร็วทุกเรื่องตอนเปิดโปรแกรม
            <span className="small">
              <Phr>ช่วยจับไฟล์ที่เสียระหว่างย้ายไดรฟ์</Phr>
            </span>
          </div>
          <Switch
            on={settings.quickCheckOnStart}
            onChange={(v) => set({ quickCheckOnStart: v })}
            label="ตรวจแบบเร็วทุกเรื่องตอนเปิดโปรแกรม"
          />
        </div>
        <div className="setrow">
          <div className="lbl">
            เตือนให้ตรวจซ้ำ
            <span className="small">
              <Phr>จุดบนปกเปลี่ยนเป็นสีเหลืองเมื่อถึงเวลา</Phr>
            </span>
          </div>
          <span data-recheck data-seg260>
            <Dropdown
              label="เตือนให้ตรวจซ้ำ"
              value={String(settings.recheckReminderDays)}
              onChange={(v) => set({ recheckReminderDays: Number(v) as Settings["recheckReminderDays"] })}
              options={[
                { value: "0", label: "ไม่ต้องเตือน" },
                { value: "7", label: "ทุก 7 วัน" },
                { value: "30", label: "ทุก 30 วัน" },
                { value: "90", label: "ทุก 90 วัน" },
              ]}
            />
          </span>
        </div>
        {/* BUGS ข้อ 30 พี่กันเคาะ "ตั้งค่าได้ว่าถามหรือบันทึกข้างไฟล์" · ค่าตั้งต้นถาม (แคลร์ตั้ง) */}
        <div className="setrow" data-hashask>
          <div className="lbl">
            <span>
              ถามที่บันทึกไฟล์ .sha256 ทุกครั้ง <InfoTip title="ไฟล์ .sha256 คืออะไร" tip={tip("SetCardsLinkAv.inline")} />
            </span>
            <span className="small">
              <Phr>{"เปิดไว้ โปรแกรมเปิดหน้าต่างให้เลือกที่บันทึกทุกครั้ง ปิดไว้ บันทึกข้างไฟล์หนังทันที"}</Phr>
            </span>
          </div>
          <Switch
            on={settings.hashSaveAsk !== false}
            onChange={(v) => set({ hashSaveAsk: v })}
            label="ถามที่บันทึกไฟล์ .sha256 ทุกครั้ง"
          />
        </div>
        {/* ตรวจ CRC ตอนถอด กับตรวจโครง MKV แบบ mkvalidator (BUGS ข้อ 482.8 482.12 485.3) ตั้งต้นเปิด */}
        <div className="setrow" data-check-row="crc">
          <div className="lbl">
            <span>
              ตรวจ CRC ตอนถอด <InfoTip title="ตรวจ CRC ตอนถอด" tip={tip("SetCardsLinkAv.inline-2")} />
            </span>
            <span className="small">
              <Phr>ใช้กับตรวจละเอียด จับเสียงที่บิตเพี้ยนแต่ถอดได้</Phr>
            </span>
          </div>
          <Switch on={settings.checkCrc !== false} onChange={(v) => set({ checkCrc: v })} label="ตรวจ CRC ตอนถอด" />
        </div>
        <div className="setrow" data-check-row="mkv">
          <div className="lbl">
            <span>
              ตรวจโครง MKV <InfoTip title="ตรวจโครง MKV" tip={tip("SetCardsLinkAv.inline-3")} />
            </span>
            <span className="small">
              <Phr>ตรวจแบบเร็วตรวจทุกชั้นยกเว้น Cluster ตรวจละเอียดรวม Cluster และบอกนาทีที่เพี้ยน</Phr>
            </span>
          </div>
          <Switch
            on={settings.checkMkvStructure !== false}
            onChange={(v) => set({ checkMkvStructure: v })}
            label="ตรวจโครง MKV"
          />
        </div>
      </SecCard>
    </>
  );
}
