/* การ์ดใส่โปสเตอร์ในหน้าตั้งค่า (แยกจาก SetCardsFiles.tsx BUGS ข้อ 728) */
import QualityRange from "../../components/QualityRange";
import { IcFolder, IbTrash, IbTick } from "../../components/icons";
import { Phr, Seg, Switch } from "../../components/ui";
import SecCard from "./SecCard";
import { OldCoverRow } from "./SetBackups";
import type { SetOpen } from "./setCtx";

export default function SetPosterCard({ pg }: { pg: SetOpen }) {
  const { changeOriginals, jpgNow, onJpg, sec, set } = pg;
  const settings = pg.settings!;
  // คุณภาพ JPG เลื่อนทีละ 5 ขีดบอกขั้นทุก 10 พิมพ์เลขเองได้ ชิ้นกลาง QualityRange (BUGS ข้อ 203.72)
  return (
    <SecCard id="poster" sec={sec}>
      <h3>ใส่โปสเตอร์</h3>
      <div className="setrow">
        <div className="lbl">
          ตรวจไฟล์ต้นทางก่อนห่อเป็น MKV
          <span className="small">
            <Phr>ถ้าไฟล์เสียอยู่แล้วจะบอกก่อนลงมือ</Phr>
          </span>
        </div>
        <Switch
          on={settings.checkSourceBefore}
          onChange={(v) => set({ checkSourceBefore: v })}
          label="ตรวจไฟล์ต้นทางก่อนห่อเป็น MKV"
        />
      </div>
      {/* เปลี่ยนปกใน MKV เดิม ตัวเลือกนี้ครอบการอ่านทั้งไฟล์หลังแก้ด้วย (BUGS ข้อ 482.3 485.2) */}
      <div className="setrow">
        <div className="lbl">
          ตรวจไฟล์ใหม่หลังห่อเป็น MKV
          <span className="small">
            <Phr>เทียบว่าภาพ เสียง และซับครบเท่าต้นทาง เปลี่ยนปกในไฟล์ MKV เดิมก็อ่านตรวจทั้งไฟล์หลังแก้</Phr>
          </span>
        </div>
        <Switch
          on={settings.checkOutputAfter}
          onChange={(v) => set({ checkOutputAfter: v })}
          label="ตรวจไฟล์ใหม่หลังห่อเป็น MKV"
        />
      </div>
      <div className="setrow" data-seg260>
        <div className="lbl">ไฟล์ที่ได้</div>
        <Seg
          label="ไฟล์ที่ได้"
          value={settings.outputFormat}
          onChange={(v) => set({ outputFormat: v })}
          options={[
            { value: "mkv", label: "MKV" },
            { value: "mp4", label: "MP4" },
          ]}
        />
      </div>
      <div className="setrow" data-seg260>
        <div className="lbl">ไฟล์เดิมหลังห่อเป็น MKV</div>
        <Seg
          label="ไฟล์เดิมหลังห่อเป็น MKV"
          value={settings.originalAfter}
          onChange={(v) => set({ originalAfter: v })}
          options={[
            {
              value: "keep",
              label: (
                <>
                  <IbTick size={14} />
                  เก็บไว้
                </>
              ),
            },
            {
              value: "trash",
              label: (
                <>
                  <IbTrash size={14} />
                  ลบเมื่อตรวจผ่าน
                </>
              ),
            },
          ]}
        />
      </div>
      <div className="setrow">
        <div className="lbl">
          โฟลเดอร์เก็บไฟล์เดิม
          <span className="small" style={{ wordBreak: "break-all" }} data-originals>
            {settings.originalsFolder || <Phr>ข้างไฟล์หนังในโฟลเดอร์ชื่อ “ไฟล์เดิม”</Phr>}
          </span>
          <span className="small">
            <Phr>โฟลเดอร์นี้ต้องอยู่ไดรฟ์เดียวกับไฟล์หนัง ถ้าอยู่คนละไดรฟ์จะใช้โฟลเดอร์ “ไฟล์เดิม” ข้างไฟล์หนังแทน</Phr>
          </span>
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          {settings.originalsFolder && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => set({ originalsFolder: "" })}>
              ใช้ข้างไฟล์หนัง
            </button>
          )}
          <button type="button" className="btn btn-ghost btn-sm" onClick={changeOriginals} data-orig-change>
            <IcFolder size={15} />
            เปลี่ยน
          </button>
        </div>
      </div>
      <div className="setrow" data-seg260>
        <div className="lbl">
          รูปโปสเตอร์ที่แนบ
          <span className="small">
            <Phr>ใช้กับรูปที่ต้องแปลงและรูปที่ครอป</Phr>
          </span>
        </div>
        <Seg
          label="รูปโปสเตอร์ที่แนบ"
          value={settings.posterFormat}
          onChange={(v) => set({ posterFormat: v })}
          options={[
            { value: "jpg", label: "JPG" },
            { value: "png", label: "PNG" },
          ]}
        />
      </div>
      <div className="setrow" style={{ display: "block" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ fontSize: 14, whiteSpace: "nowrap" }}>คุณภาพ JPG</span>
          <QualityRange value={jpgNow} onChange={onJpg} label="คุณภาพ JPG" attrs={{ "data-jpgq": "1" }} />
        </div>
      </div>
      <div className="setrow">
        <div className="lbl">
          ย่อรูปโปสเตอร์ที่ใหญ่เกิน
          <span className="small">
            <Phr>ย่อเหลือ</Phr> <span className="nw">1000 × 1500 px</span>{" "}
            <Phr>เพื่อไม่ให้ไฟล์หนังบวม และเปิดปิดที่หน้าครอปได้ด้วย</Phr>
          </span>
        </div>
        <Switch
          on={settings.shrinkLargePosters}
          onChange={(v) => set({ shrinkLargePosters: v })}
          label="ย่อรูปโปสเตอร์ที่ใหญ่เกิน"
        />
      </div>
      {/* ปกเดิมที่เก็บไว้ตอนเปลี่ยนปก (BUGS ข้อ 482.2 485.1) */}
      <OldCoverRow settings={settings} set={set} shown={sec === "poster"} />
    </SecCard>
  );
}
