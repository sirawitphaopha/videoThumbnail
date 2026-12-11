/* หน้าตั้งค่า หัวข้อแยกเฉพาะ “คลังหนังผู้ใหญ่” (ROADMAP ข้อ 20.8 · แผน docs/PLAN-2026-12-11-ข้อมูลหนังผู้ใหญ่.md)
   แยกโฟลเดอร์ การออกเน็ต ชื่อนักแสดง DMM API Proxy และแพตเทิร์นตั้งชื่อไฟล์ออกจากชั้นวางหนังปกติชัดเจน */
import Dropdown from "../../components/Dropdown";
import { IbTrash, IcFolder, IcLike, LIKE_PINK } from "../../components/icons";
import { Switch } from "../../components/ui";
import { javApi, pickFolder } from "../../lib/api";
import { isNetOffline, toggleFavActress, withActressPhoto } from "../../lib/javMeta";
import type { SetOpen } from "./setCtx";
import { FolderIcon } from "./data";

export default function SetAdult({ pg }: { pg: SetOpen }) {
  const { sec, set, toast, scan, movies } = pg;
  const s = pg.settings!;
  if (sec !== "adult") return null;

  const folders = s.adultFolders ?? [];
  const countIn = (f: string) => movies.filter((m) => m.root.toLowerCase() === f.toLowerCase()).length;

  const addFolder = async () => {
    const picked = await pickFolder("เลือกโฟลเดอร์คลังหนังผู้ใหญ่");
    if (!picked) return;
    if (folders.some((x) => x.toLowerCase() === picked.toLowerCase())) {
      toast({ kind: "info", title: "มีโฟลเดอร์นี้อยู่แล้ว", detail: picked });
      return;
    }
    if (s.folders.some((x) => x.toLowerCase() === picked.toLowerCase())) {
      toast({ kind: "warn", title: "โฟลเดอร์นี้อยู่ในชั้นวางหนังปกติแล้ว", detail: "เลือกโฟลเดอร์ที่แยกกันเพื่อไม่ให้หนังปะปนกัน" });
      return;
    }
    await set({ adultFolders: [...folders, picked] });
    void scan();
  };

  const removeFolder = async (target: string) => {
    await set({ adultFolders: folders.filter((x) => x !== target) });
    void scan();
  };

  return (
    <div data-set-adult>
      <div className="setcard">
        <h2>คลังหนังผู้ใหญ่ · โฟลเดอร์หนัง</h2>
        <div className="small" style={{ marginBottom: 10 }}>
          แยกโฟลเดอร์และข้อมูลออกจากชั้นวางหนังปกติโดยสิ้นเชิง หนังในโฟลเดอร์เหล่านี้จะขึ้นเฉพาะหน้าคลังหนังผู้ใหญ่
        </div>
        {folders.length === 0 ? (
          <div className="small" style={{ color: "var(--txt3)", marginBottom: 10 }}>ยังไม่ได้เพิ่มโฟลเดอร์สำหรับคลังหนังผู้ใหญ่</div>
        ) : (
          folders.map((f) => (
            <div className="setrow" key={f}>
              <div className="lbl" style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <FolderIcon />
                <div>
                  <div>{f}</div>
                  <span className="small">{countIn(f)} เรื่อง</span>
                </div>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => void removeFolder(f)}>
                <IbTrash size={14} />เอาออกจากชั้น
              </button>
            </div>
          ))
        )}
        <div style={{ marginTop: 10 }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void addFolder()}>
            <IcFolder size={15} />เพิ่มโฟลเดอร์คลังหนังผู้ใหญ่
          </button>
        </div>
      </div>

      <div className="setcard">
        <h2>การออกเน็ตและแหล่งข้อมูล</h2>
        <div className="setrow">
          <div className="lbl">
            <span>อนุญาตออกเน็ตดึงข้อมูลหนังตามรหัส</span>
            <span className="small">ตั้งต้นปิดไว้เพื่อคงหลักการออฟไลน์เป็นหลัก · เมื่อเปิดจะดึงจาก r18.dev / JavDB / JavBus / JavLibrary (และ MGStage / FANZA ตามรหัสและคีย์ที่ตั้ง)</span>
          </div>
          <Switch on={!!s.javOnlineEnabled} onChange={(v) => void set({ javOnlineEnabled: v })} label="อนุญาตออกเน็ตดึงข้อมูลหนังตามรหัส" />
        </div>
        <div className="setrow">
          <div className="lbl">
            <span>ชื่อนักแสดงที่แสดงบนชั้นวาง</span>
            <span className="small">เลือกแสดงเป็นโรมันจิ ญี่ปุ่น หรือทั้งคู่</span>
          </div>
          <Dropdown
            fit
            label="ชื่อนักแสดงที่แสดงบนชั้นวาง"
            value={s.javNameMode ?? "romaji"}
            onChange={(v) => void set({ javNameMode: v as "romaji" | "kanji" | "both" })}
            options={[
              { value: "romaji", label: "โรมันจิ (Aoi Sakura)" },
              { value: "kanji", label: "ญี่ปุ่น (葵さくら)" },
              { value: "both", label: "ทั้งคู่ (Aoi Sakura · 葵さくら)" },
            ]}
          />
        </div>
        <div className="setrow">
          <div className="lbl">
            <span>DMM / FANZA Affiliate API v3 (ไม่บังคับ)</span>
            <span className="small">สมัครฟรีที่ affiliate.dmm.com/api/ ใช้ดึงค่ายหลักแบบทางการ</span>
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            <input
              className="input"
              style={{ width: 135, height: 32 }}
              placeholder="api_id"
              defaultValue={s.javDmmApiId ?? ""}
              onBlur={(e) => { if (e.target.value !== (s.javDmmApiId ?? "")) void set({ javDmmApiId: e.target.value.trim() }); }}
            />
            <input
              className="input"
              style={{ width: 135, height: 32 }}
              placeholder="affiliate_id"
              defaultValue={s.javDmmAffId ?? ""}
              onBlur={(e) => { if (e.target.value !== (s.javDmmAffId ?? "")) void set({ javDmmAffId: e.target.value.trim() }); }}
            />
          </div>
        </div>
        <div className="setrow">
          <div className="lbl">
            <span>Proxy (ไม่บังคับ)</span>
            <span className="small">ใช้กรณีบางแหล่งจำกัดโซน IP ญี่ปุ่น เช่น http://127.0.0.1:7890</span>
          </div>
          <input
            className="input"
            style={{ width: 240, height: 32 }}
            placeholder="เว้นว่าง = ต่อตรง"
            defaultValue={s.javProxy ?? ""}
            onBlur={(e) => { if (e.target.value !== (s.javProxy ?? "")) void set({ javProxy: e.target.value.trim() }); }}
          />
        </div>
        <div className="setrow">
          <div className="lbl">
            <span>แพตเทิร์นตั้งชื่อไฟล์ตั้งต้น</span>
            <span className="small">ใช้กับระบบตั้งชื่อไฟล์ตามรหัส (ไม่เขียนทับ ย้าย .srt/.nfo/ปกตาม)</span>
          </div>
          <input
            className="input"
            style={{ width: 240, height: 32 }}
            defaultValue={s.javRenamePattern ?? "{code} [{actress}] {title}"}
            onBlur={(e) => { if (e.target.value.trim() && e.target.value !== s.javRenamePattern) void set({ javRenamePattern: e.target.value.trim() }); }}
          />
        </div>
        <div className="setrow">
          <div className="lbl">
            <span>สถานะอินเทอร์เน็ตตอนนี้</span>
            <span className="small">{isNetOffline() ? "คอมพิวเตอร์ไม่ได้เชื่อมต่ออินเทอร์เน็ต (ใช้โหมดออฟไลน์ / .nfo ได้ปกติ)" : "เชื่อมต่ออินเทอร์เน็ตอยู่ พร้อมดึงข้อมูลเมื่อเปิดสวิตช์"}</span>
          </div>
          <span className={"javpill " + (isNetOffline() ? "warn" : "ok")}>{isNetOffline() ? "ออฟไลน์" : "ออนไลน์"}</span>
        </div>
        <div className="setrow">
          <div className="lbl">
            <span>แคชข้อมูลและรูปปกในเครื่อง</span>
            <span className="small">เก็บไว้ใน AppData/cache/javmeta ไม่ยิงซ้ำเรื่องเดิม</span>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void javApi.cacheClear().then((n) => toast({ kind: "ok", title: `ล้างแคชแล้ว ${n} ไฟล์` }), (e) => toast({ kind: "bad", title: "ล้างแคชไม่สำเร็จ", detail: String(e) }))}>
            <IbTrash size={14} />ล้างแคช
          </button>
        </div>
        <div className="setrow">
          <div className="lbl">
            <span>เซสชันหน้าต่างเว็บ (WebView2)</span>
            <span className="small">ล้างคุกกี้ยืนยันอายุ / Cloudflare ของ JavBus, JavLibrary, JavDB</span>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void javApi.webClearProfile().then(() => toast({ kind: "ok", title: "ล้างเซสชันหน้าต่างเว็บแล้ว" }), (e) => toast({ kind: "bad", title: "ล้างเซสชันไม่สำเร็จ", detail: String(e) }))}>
            <IbTrash size={14} />ล้างคุกกี้เว็บ
          </button>
        </div>
      </div>

      <div className="setcard">
        <h2>นักแสดงที่ชอบ ({(s.javFavActresses ?? []).length})</h2>
        <div className="small" style={{ marginBottom: 10 }}>
          รายชื่อนักแสดงที่กดหัวใจไว้ในคลังหนังผู้ใหญ่ (จัดการรูปและดูลิสต์หนังเต็มได้ที่เมนู “นักแสดงที่ชอบ”)
        </div>
        {(s.javFavActresses ?? []).length === 0 ? (
          <div className="small" style={{ color: "var(--txt3)" }}>ยังไม่มีนักแสดงที่กดหัวใจ</div>
        ) : (
          <div className="javchips">
            {(s.javFavActresses ?? []).map((name) => (
              <span key={name} className="javchip act javchip-wrap fav">
                <span className="javchip-btn" style={{ cursor: "default" }}>{name}</span>
                <button
                  type="button"
                  className="javchip-heart"
                  title="นำออกจากนักแสดงที่ชอบ"
                  onClick={() => void set({ javFavActresses: toggleFavActress(s.javFavActresses, name), javActressPhotos: withActressPhoto(s.javActressPhotos, name, null) })}
                >
                  <IcLike size={12} fill stroke={LIKE_PINK} />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
