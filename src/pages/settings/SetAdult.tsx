/* หน้าตั้งค่า หัวข้อแยกเฉพาะ “คลังหนังผู้ใหญ่” (ROADMAP ข้อ 20.8 · แผน docs/PLAN-2026-12-11-ข้อมูลหนังผู้ใหญ่.md)
   แยกโฟลเดอร์ การออกเน็ต ชื่อนักแสดง DMM API Proxy และแพตเทิร์นตั้งชื่อไฟล์ออกจากชั้นวางหนังปกติชัดเจน */
import Dropdown from "../../components/Dropdown";
import InfoTip from "../../components/InfoTip";
import { IcLike, LIKE_PINK } from "../../components/icons";
import { useState } from "react";
import PoseArtSeg from "../../components/PoseArtSeg";
import TagCellSeg from "./TagCellSeg";
import ThaiInput from "../../components/ThaiInput";
import { Switch } from "../../components/ui";
import { isNetOffline, toggleFavActress, withActressPhoto } from "../../lib/javMeta";
import { setByDay, useByDay } from "../../lib/shelfDays";
import SwappedNames from "./SetSwappedNames";
import type { Settings } from "../../lib/api";
import { tip } from "../../lib/tips";
import type { SetOpen } from "./setCtx";
import SetJavFields from "./SetJavFields";
import SetAdultFolders from "./SetAdultFolders";
import SetAdultStore, { FIELD_W } from "./SetAdultStore";
import SetSiteHealth from "./SetSiteHealth";

// ช่องเลือกชื่อนักแสดงกับช่องเลือกตัวสะกดอยู่แถวติดกัน กันความกว้างด้วยข้อความชุดเดียวกัน สองช่องกว้างเท่ากัน ขอบซ้ายตรงกัน (BUGS ข้อ 571.1.1)
const NAME_DD_SIZES = [
  "โรมันจิ (Aoi Sakura)",
  "ญี่ปุ่น (葵さくら)",
  "ทั้งคู่ (Aoi Sakura 葵さくら)",
  "เฮปเบิร์น (Sato Shiori)",
  "คุนเร (Sato Siori)",
];

/** ช่องข้อความของหน้าตั้งค่านี้ ใช้ช่องกรอกมาตรฐาน ThaiInput (BUGS ข้อ 369.6 เดิม Gemini ใช้ input คลาส input ที่ไม่มีสไตล์ ขอบดำเหลี่ยม)
    บันทึกตอนออกจากช่องหรือกด Enter เฉพาะค่าที่เปลี่ยน · keepNonEmpty ลบจนว่างแล้วไม่บันทึก กลับเป็นค่าเดิม */
function SetText(p: {
  value: string;
  label: string;
  placeholder?: string;
  width: number;
  keepNonEmpty?: boolean;
  onSave: (v: string) => void;
}) {
  const [v, setV] = useState(p.value);
  // ค่าที่บันทึกไว้เปลี่ยนจากที่อื่น ช่องเปลี่ยนตาม
  const [seen, setSeen] = useState(p.value);
  if (seen !== p.value) {
    setSeen(p.value);
    setV(p.value);
  }
  const commit = () => {
    const t = v.trim();
    if (p.keepNonEmpty && !t) {
      setV(p.value);
      return;
    }
    if (t !== p.value) p.onSave(t);
  };
  return (
    <div style={{ width: p.width, flex: "none" }}>
      <ThaiInput
        value={v}
        onChange={setV}
        label={p.label}
        placeholder={p.placeholder}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
    </div>
  );
}

export default function SetAdult({ pg, tabs }: { pg: SetOpen; tabs: React.ReactNode }) {
  const { sec, set, toast } = pg;
  const s = pg.settings!;
  const byDay = useByDay();
  return (
    <div data-set-adult>
      <SetAdultFolders pg={pg} tabs={tabs} />

      <div className="setcard">
        <h3>การออกเน็ตและแหล่งข้อมูล</h3>
        <div className="setrow">
          <div className="lbl">
            <span>อนุญาตออกเน็ตดึงข้อมูลหนังตามรหัส</span>
            <span className="small">
              ตั้งต้นปิดไว้เพื่อคงหลักการออฟไลน์เป็นหลัก เมื่อเปิดจะดึงจาก r18.dev / JavDB / JavBus / JavLibrary (และ MGStage / FANZA
              ตามรหัสและคีย์ที่ตั้ง)
            </span>
          </div>
          <Switch
            on={!!s.javOnlineEnabled}
            onChange={(v) => void set({ javOnlineEnabled: v })}
            label="อนุญาตออกเน็ตดึงข้อมูลหนังตามรหัส"
          />
        </div>
        <div className="setrow">
          <div className="lbl">
            <span>แยกคลังตามวันวางขาย</span>
            <span className="small">มีหัวข้อวันคั่นในมุมมองภาพปก ใช้ค่าเดียวกับปุ่มบนแถบตัวกรองของคลัง</span>
          </div>
          <Switch on={byDay} onChange={setByDay} label="แยกคลังตามวันวางขาย" />
        </div>
        <div className="setrow">
          <div className="lbl">
            <span>ชื่อนักแสดงที่แสดงบนชั้นวาง</span>
            <span className="small">เลือกแสดงเป็นโรมันจิ ญี่ปุ่น หรือทั้งคู่</span>
          </div>
          <div style={{ width: FIELD_W, flex: "none" }}>
            <Dropdown
              fit
              stretch
              label="ชื่อนักแสดงที่แสดงบนชั้นวาง"
              sizes={NAME_DD_SIZES}
              value={s.javNameMode ?? "romaji"}
              onChange={(v) => void set({ javNameMode: v as "romaji" | "kanji" | "both" })}
              options={[
                { value: "romaji", label: "โรมันจิ (Aoi Sakura)" },
                { value: "kanji", label: "ญี่ปุ่น (葵さくら)" },
                { value: "both", label: "ทั้งคู่ (Aoi Sakura 葵さくら)" },
              ]}
            />
          </div>
        </div>
        <div className="setrow">
          <div className="lbl">
            <span>
              ตัวสะกดชื่อนักแสดงอักษรโรมัน <InfoTip title="ตัวสะกดชื่อนักแสดงอักษรโรมัน" tip={tip("SetAdult.romajiStyle")} />
            </span>
            <span className="small">เฮปเบิร์นเป็นแบบที่คุ้นตา ส่วนคุนเรตรงกับชื่อรูปนักแสดงของ DMM</span>
          </div>
          <div style={{ width: FIELD_W, flex: "none" }}>
            <Dropdown
              fit
              stretch
              label="ตัวสะกดชื่อนักแสดงอักษรโรมัน"
              sizes={NAME_DD_SIZES}
              value={s.javRomajiStyle ?? "hepburn"}
              onChange={(v) => void set({ javRomajiStyle: v as "hepburn" | "kunrei" })}
              options={[
                { value: "hepburn", label: "เฮปเบิร์น (Sato Shiori)" },
                { value: "kunrei", label: "คุนเร (Sato Siori)" },
              ]}
            />
          </div>
        </div>
        <div className="setrow">
          <div className="lbl">
            <span>DMM / FANZA Affiliate API v3 (ไม่บังคับ)</span>
            <span className="small">สมัครฟรีที่ affiliate.dmm.com/api/ ใช้ดึงค่ายหลักแบบทางการ</span>
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            <SetText
              width={150}
              label="DMM api_id"
              placeholder="api_id"
              value={s.javDmmApiId ?? ""}
              onSave={(v) => void set({ javDmmApiId: v })}
            />
            <SetText
              width={150}
              label="DMM affiliate_id"
              placeholder="affiliate_id"
              value={s.javDmmAffId ?? ""}
              onSave={(v) => void set({ javDmmAffId: v })}
            />
          </div>
        </div>
        <div className="setrow">
          <div className="lbl">
            <span>Proxy (ไม่บังคับ)</span>
            <span className="small">
              ใช้กรณีบางแหล่งจำกัดโซน IP ญี่ปุ่น เช่น http://127.0.0.1:7890 ใช้ทั้งตัวดึงข้อมูลและหน้าต่างเว็บ
              เปลี่ยนค่าแล้วปิดหน้าต่างเว็บที่เปิดค้างอยู่ก่อนเปิดใหม่
            </span>
          </div>
          <SetText
            width={FIELD_W}
            label="Proxy"
            placeholder="เว้นว่าง = ต่อตรง"
            value={s.javProxy ?? ""}
            onSave={(v) => void set({ javProxy: v })}
          />
        </div>
        <div className="setrow">
          <div className="lbl">
            <span>แพตเทิร์นตั้งชื่อไฟล์ตั้งต้น</span>
            <span className="small">ใช้กับระบบตั้งชื่อไฟล์ตามรหัส (ไม่เขียนทับ ย้าย .srt/.nfo/ปกตาม)</span>
          </div>
          <SetText
            width={FIELD_W}
            label="แพตเทิร์นตั้งชื่อไฟล์ตั้งต้น"
            value={s.javRenamePattern ?? "{code} [{actress}] {title}"}
            keepNonEmpty
            onSave={(v) => void set({ javRenamePattern: v })}
          />
        </div>
        {/* รูปนักแสดงลง .actors ข้างหนังแบบ Javinizer (BUGS ข้อ 471.2 พี่กันสั่ง "เอาด้วย" · src-tauri/src/app/javmeta/actors.rs) */}
        <div className="setrow" data-jav-actor-thumbs>
          <div className="lbl">
            <span>ส่งออก .nfo แล้วโหลดรูปนักแสดงลง .actors</span>
            <span className="small">
              เก็บรูปนักแสดงไว้ข้างไฟล์หนังแบบ Javinizer ให้ Kodi กับ Jellyfin ขึ้นรูปได้เอง ไม่ทับรูปเดิม ใช้เมื่อเปิดออกเน็ต
            </span>
          </div>
          <Switch
            on={s.javActorThumbs ?? true}
            onChange={(v) => void set({ javActorThumbs: v })}
            label="ส่งออก .nfo แล้วโหลดรูปนักแสดงลง .actors"
          />
        </div>
        <div className="setrow">
          <div className="lbl">
            <span>สถานะอินเทอร์เน็ตตอนนี้</span>
            <span className="small">
              {isNetOffline()
                ? "คอมพิวเตอร์ไม่ได้เชื่อมต่ออินเทอร์เน็ต (ใช้โหมดออฟไลน์ / .nfo ได้ปกติ)"
                : "เชื่อมต่ออินเทอร์เน็ตอยู่ พร้อมดึงข้อมูลเมื่อเปิดสวิตช์"}
            </span>
          </div>
          <span className={"javpill " + (isNetOffline() ? "warn" : "ok")}>{isNetOffline() ? "ออฟไลน์" : "ออนไลน์"}</span>
        </div>
        <div className="setrow" data-set-poseart>
          <div className="lbl">
            <span>รูปของท่า</span>
            <span className="small">ใช้ในเมนูท่า แดชบอร์ด และเส้นเวลาตอนดูหนัง ท่าที่ยังไม่มีรูปแบบที่เลือกขึ้นเป็นไอคอน</span>
          </div>
          <PoseArtSeg />
        </div>
        <div className="setrow" data-set-tagcell>
          <div className="lbl">
            <span>แผนที่ภาพในหน้าติดแท็ก</span>
            <span className="small">เปิดเรื่องแล้วเริ่มที่ช่องละเท่านี้ ในหน้าติดแท็กยังเปลี่ยนชั่วคราวได้</span>
          </div>
          <TagCellSeg />
        </div>
        <SetAdultStore on={sec === "adult"} toast={toast} />
      </div>

      <SetJavFields s={s} set={set} />

      {/* ทดสอบเว็บดึงข้อมูลวันละครั้ง ผลวันนี้กับย้อนหลังหนึ่งเดือน (BUGS ข้อ 584.130) */}
      <SetSiteHealth />
      <FavActresses s={s} set={set} />

      <SwappedNames s={s} set={set} />
    </div>
  );
}

/** นักแสดงที่กดหัวใจไว้ เอาออกได้ (แยกจาก SetAdult ตอนเพิ่มการ์ดแท็ก ก้อนเกิน 200 บรรทัด BUGS ข้อ 584.145) */
function FavActresses({ s, set }: { s: Settings; set: (p: Partial<Settings>) => unknown }) {
  return (
    <div className="setcard">
      <h3>นักแสดงที่ชอบ ({(s.javFavActresses ?? []).length})</h3>
      <div className="small" style={{ marginBottom: 10 }}>
        รายชื่อนักแสดงที่กดหัวใจไว้ในคลังหนังผู้ใหญ่ (จัดการรูปและดูลิสต์หนังเต็มได้ที่เมนู “นักแสดงที่ชอบ”)
      </div>
      {(s.javFavActresses ?? []).length === 0 ? (
        <div className="small" style={{ color: "var(--txt3)" }}>
          ยังไม่มีนักแสดงที่กดหัวใจ
        </div>
      ) : (
        <div className="javchips">
          {(s.javFavActresses ?? []).map((name) => (
            <span key={name} className="javchip act javchip-wrap fav">
              <span className="javchip-btn" style={{ cursor: "default" }}>
                {name}
              </span>
              <button
                type="button"
                className="javchip-heart"
                title="นำออกจากนักแสดงที่ชอบ"
                onClick={() =>
                  void set({
                    javFavActresses: toggleFavActress(s.javFavActresses, name),
                    javActressPhotos: withActressPhoto(s.javActressPhotos, name, null),
                  })
                }
              >
                <IcLike size={12} fill stroke={LIKE_PINK} />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
