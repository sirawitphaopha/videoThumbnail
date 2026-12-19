/* หน้าตั้งค่า หัวข้อแยกเฉพาะ “คลังหนังผู้ใหญ่” (ROADMAP ข้อ 20.8 · แผน docs/PLAN-2026-12-11-ข้อมูลหนังผู้ใหญ่.md)
   แยกโฟลเดอร์ การออกเน็ต ชื่อนักแสดง DMM API Proxy และแพตเทิร์นตั้งชื่อไฟล์ออกจากชั้นวางหนังปกติชัดเจน */
import Dropdown from "../../components/Dropdown";
import InfoTip from "../../components/InfoTip";
import { IbTrash, IcFolder, IcLike, LIKE_PINK } from "../../components/icons";
import { useEffect, useState, useMemo } from "react";
import ThaiInput from "../../components/ThaiInput";
import { Keep, Switch } from "../../components/ui";
import { javApi, pickFolder } from "../../lib/api";
import { isNetOffline, toggleFavActress, useJavMeta, withActressPhoto } from "../../lib/javMeta";
import { swapKey, swappedNames } from "../../lib/actressAlias";
import type { Settings } from "../../lib/api";
import { scopeOf, scopeRules } from "../../lib/adultScope";
import { tip } from "../../lib/tips";
import type { SetOpen } from "./setCtx";
import { FolderIcon } from "./data";
import SetJavFields from "./SetJavFields";
import SetSiteHealth from "./SetSiteHealth";
import SetJavTags from "./SetJavTags";

// ช่องเลือกชื่อนักแสดงกับช่องเลือกตัวสะกดอยู่แถวติดกัน กันความกว้างด้วยข้อความชุดเดียวกัน สองช่องกว้างเท่ากัน ขอบซ้ายตรงกัน (BUGS ข้อ 571.1.1)
// ช่องฝั่งขวาสี่ช่อง (ชื่อนักแสดง ตัวสะกด พร็อกซี รูปแบบชื่อไฟล์) กว้างเท่ากัน ขอบซ้ายตรงกัน (BUGS ข้อ 571.1.3)
const FIELD_W = 240;
// ปุ่มล้างแคชกับล้างคุกกี้กว้างอย่างน้อยเท่าช่องด้านบน ขอบซ้ายตรงแนวเดียวกัน ข้อความยาวกว่ายังขยายได้ ไม่โดนตัด (BUGS ข้อ 571.1.4)
const BTN_W = { minWidth: FIELD_W, justifyContent: "center" } as const;
const NAME_DD_SIZES = ["โรมันจิ (Aoi Sakura)", "ญี่ปุ่น (葵さくら)", "ทั้งคู่ (Aoi Sakura 葵さくら)", "เฮปเบิร์น (Sato Shiori)", "คุนเร (Sato Siori)"];

/** ช่องข้อความของหน้าตั้งค่านี้ ใช้ช่องกรอกมาตรฐาน ThaiInput (BUGS ข้อ 369.6 เดิม Gemini ใช้ input คลาส input ที่ไม่มีสไตล์ ขอบดำเหลี่ยม)
    บันทึกตอนออกจากช่องหรือกด Enter เฉพาะค่าที่เปลี่ยน · keepNonEmpty ลบจนว่างแล้วไม่บันทึก กลับเป็นค่าเดิม */
function SetText(p: { value: string; label: string; placeholder?: string; width: number; keepNonEmpty?: boolean; onSave: (v: string) => void }) {
  const [v, setV] = useState(p.value);
  useEffect(() => setV(p.value), [p.value]);
  const commit = () => {
    const t = v.trim();
    if (p.keepNonEmpty && !t) { setV(p.value); return; }
    if (t !== p.value) p.onSave(t);
  };
  return (
    <div style={{ width: p.width, flex: "none" }}>
      <ThaiInput value={v} onChange={setV} label={p.label} placeholder={p.placeholder} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
    </div>
  );
}

export default function SetAdult({ pg }: { pg: SetOpen }) {
  const { sec, set, toast, scan, movies } = pg;
  const s = pg.settings!;
  // ปุ่มล้างคุกกี้รอโปรแกรมเว็บปล่อยไฟล์ได้ถึง 6 วินาที ระหว่างรอปุ่มบอกว่ากำลังล้าง กดซ้ำไม่ได้ (BUGS ข้อ 365.4)
  const [clearing, setClearing] = useState(false);
  // ปุ่มล้างแคชบอกจำนวนไฟล์กับขนาด (BUGS ข้อ 370.12 พี่กันสั่ง "เติมเลย")
  const [cache, setCache] = useState<{ files: number; bytes: number } | null>(null);
  useEffect(() => { if (sec === "adult") void javApi.cacheInfo().then(setCache, () => setCache(null)); }, [sec]);
  // เว็บที่ผ่านด่าน Cloudflare ในหน้าต่างเว็บแล้ว ตัวดึงใช้คุกกี้นั้นต่อ (AUDIT-2026-12-12 ข้อ 71 · BUGS ข้อ 464.2)
  // คำตอบที่ไม่ใช่รายการ (ระบบจำลองตอบว่าง) ถือว่ายังไม่มีเว็บ เดิมหน้าตั้งค่าคลังหนังผู้ใหญ่ล้มทั้งหน้า (BUGS ข้อ 473.1)
  const [cfSites, setCfSites] = useState<[string, string][]>([]);
  useEffect(() => { if (sec === "adult") void javApi.webCookieSites().then((x) => setCfSites(Array.isArray(x) ? x : []), () => setCfSites([])); }, [sec, clearing]);

  const folders = s.adultFolders ?? [];
  // นับเรื่องที่อยู่ใต้โฟลเดอร์นี้และอยู่คลังหนังผู้ใหญ่จริง (BUGS ข้อ 365.1 · เดิมเทียบ root โฟลเดอร์ที่อยู่ข้างในโฟลเดอร์ปกตินับได้ 0)
  const rules = useMemo(() => scopeRules(s), [s]);
  const adultMovies = useMemo(() => movies.filter((m) => scopeOf(m, rules) === "adult"), [movies, rules]);
  const countIn = (f: string) => { const k = f.replace(/\//g, "\\").replace(/\\+$/, "").toLowerCase() + "\\"; return movies.filter((m) => m.path.replace(/\//g, "\\").toLowerCase().startsWith(k) && scopeOf(m, rules) === "adult").length; };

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
        <h3>โฟลเดอร์คลังหนังผู้ใหญ่</h3>
        <div className="small" style={{ marginBottom: 10 }}>
          แยกโฟลเดอร์และข้อมูลออกจากชั้นวางหนังปกติโดยสิ้นเชิง หนังในโฟลเดอร์เหล่านี้จะขึ้นเฉพาะหน้าคลังหนังผู้ใหญ่
        </div>
        {folders.length === 0 ? (
          <div className="small" style={{ color: "var(--txt3)", marginBottom: 10 }}>ยังไม่ได้เพิ่มโฟลเดอร์สำหรับคลังหนังผู้ใหญ่</div>
        ) : (
          folders.map((f) => (
            <div className="setrow" key={f}>
              <div className="lbl" style={{ display: "flex", flexDirection: "row", alignItems: "center", gap: 10 }}>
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
        <h3>การออกเน็ตและแหล่งข้อมูล</h3>
        <div className="setrow">
          <div className="lbl">
            <span>อนุญาตออกเน็ตดึงข้อมูลหนังตามรหัส</span>
            <span className="small">ตั้งต้นปิดไว้เพื่อคงหลักการออฟไลน์เป็นหลัก เมื่อเปิดจะดึงจาก r18.dev / JavDB / JavBus / JavLibrary (และ MGStage / FANZA ตามรหัสและคีย์ที่ตั้ง)</span>
          </div>
          <Switch on={!!s.javOnlineEnabled} onChange={(v) => void set({ javOnlineEnabled: v })} label="อนุญาตออกเน็ตดึงข้อมูลหนังตามรหัส" />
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
            <span>ตัวสะกดชื่อนักแสดงอักษรโรมัน <InfoTip title="ตัวสะกดชื่อนักแสดงอักษรโรมัน" tip={tip("SetAdult.romajiStyle")} /></span>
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
            <SetText width={150} label="DMM api_id" placeholder="api_id" value={s.javDmmApiId ?? ""} onSave={(v) => void set({ javDmmApiId: v })} />
            <SetText width={150} label="DMM affiliate_id" placeholder="affiliate_id" value={s.javDmmAffId ?? ""} onSave={(v) => void set({ javDmmAffId: v })} />
          </div>
        </div>
        <div className="setrow">
          <div className="lbl">
            <span>Proxy (ไม่บังคับ)</span>
            <span className="small">ใช้กรณีบางแหล่งจำกัดโซน IP ญี่ปุ่น เช่น http://127.0.0.1:7890</span>
          </div>
          <SetText width={FIELD_W} label="Proxy" placeholder="เว้นว่าง = ต่อตรง" value={s.javProxy ?? ""} onSave={(v) => void set({ javProxy: v })} />
        </div>
        <div className="setrow">
          <div className="lbl">
            <span>แพตเทิร์นตั้งชื่อไฟล์ตั้งต้น</span>
            <span className="small">ใช้กับระบบตั้งชื่อไฟล์ตามรหัส (ไม่เขียนทับ ย้าย .srt/.nfo/ปกตาม)</span>
          </div>
          <SetText width={FIELD_W} label="แพตเทิร์นตั้งชื่อไฟล์ตั้งต้น" value={s.javRenamePattern ?? "{code} [{actress}] {title}"} keepNonEmpty onSave={(v) => void set({ javRenamePattern: v })} />
        </div>
        {/* รูปนักแสดงลง .actors ข้างหนังแบบ Javinizer (BUGS ข้อ 471.2 พี่กันสั่ง "เอาด้วย" · src-tauri/src/app/javmeta/actors.rs) */}
        <div className="setrow" data-jav-actor-thumbs>
          <div className="lbl">
            <span>ส่งออก .nfo แล้วโหลดรูปนักแสดงลง .actors</span>
            <span className="small">เก็บรูปนักแสดงไว้ข้างไฟล์หนังแบบ Javinizer ให้ Kodi กับ Jellyfin ขึ้นรูปได้เอง ไม่ทับรูปเดิม ใช้เมื่อเปิดออกเน็ต</span>
          </div>
          <Switch on={s.javActorThumbs ?? true} onChange={(v) => void set({ javActorThumbs: v })} label="ส่งออก .nfo แล้วโหลดรูปนักแสดงลง .actors" />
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
          <button type="button" style={BTN_W} className={"btn btn-sm " + (cache && cache.files === 0 ? "btn-wait" : "btn-ghost")} aria-disabled={(cache && cache.files === 0) || undefined} title={cache && cache.files === 0 ? "แคชว่างอยู่" : "ลบข้อมูลที่จำไว้ ดึงครั้งหน้าจะถามเว็บใหม่ ปกที่จับคู่แล้วไม่หาย"} data-jav-cache
            onClick={() => { if (cache && cache.files === 0) return; void javApi.cacheClear().then((n) => { toast({ kind: "ok", title: `ล้างแคชแล้ว ${n} ไฟล์` }); setCache({ files: 0, bytes: 0 }); }, (e) => toast({ kind: "bad", title: "ล้างแคชไม่สำเร็จ", detail: String(e) })); }}>
            <IbTrash size={14} />ล้างแคช{cache ? ` (${cache.files.toLocaleString("en-US")} ไฟล์ ${(cache.bytes / 1048576).toFixed(1)} MB)` : ""}
          </button>
        </div>
        <div className="setrow">
          <div className="lbl">
            <span>เซสชันหน้าต่างเว็บ (WebView2)</span>
            <span className="small">ล้างคุกกี้ยืนยันอายุ / Cloudflare ของ JavBus, JavLibrary, JavDB</span>
            <span className="small" data-jav-cf-sites>{cfSites.length ? `ตัวดึงอัตโนมัติใช้คุกกี้ที่ผ่านด่าน Cloudflare แล้วของ ${cfSites.map(([h]) => h).join(", ")}` : "ยังไม่มีเว็บที่ผ่านด่าน Cloudflare ในหน้าต่างเว็บ เปิดเว็บที่ติดด่านแล้วผ่านครั้งหนึ่ง ตัวดึงอัตโนมัติจะใช้คุกกี้นั้นต่อ"}</span>
          </div>
          <button type="button" style={BTN_W} className={"btn btn-sm " + (clearing ? "btn-wait" : "btn-ghost")} aria-disabled={clearing || undefined} title={clearing ? "กำลังรอหน้าต่างเว็บปิดแล้วลบคุกกี้" : undefined}
            onClick={() => { if (clearing) return; setClearing(true); void javApi.webClearProfile().then(() => toast({ kind: "ok", title: "ล้างเซสชันหน้าต่างเว็บแล้ว" }), (e) => toast({ kind: "bad", title: "ล้างเซสชันไม่สำเร็จ", detail: String(e) })).finally(() => setClearing(false)); }} data-jav-clearweb>
            <Keep icon={<IbTrash size={14} />} all={["ล้างคุกกี้เว็บ", "กำลังล้าง…"]}>{clearing ? "กำลังล้าง…" : "ล้างคุกกี้เว็บ"}</Keep>
          </button>
        </div>
      </div>

      <SetJavFields s={s} set={set} />

      {/* ทดสอบเว็บดึงข้อมูลวันละครั้ง ผลวันนี้กับย้อนหลังหนึ่งเดือน (BUGS ข้อ 584.130) */}
      <SetSiteHealth />
      {/* แท็กกลาง รวมคำ ความหมาย ซ่อน เลือกเรื่อง (BUGS ข้อ 584.145) */}
      <SetJavTags movies={adultMovies} />

      <FavActresses s={s} set={set} />

      <SwappedNames s={s} set={set} />
    </div>
  );
}

/** ชื่อนักแสดงที่สลับนามสกุลกับชื่อต้นในคลัง รวมเป็นคนเดียวให้อัตโนมัติ เตือนให้แก้ชื่อเอง หรือสั่งแยก (BUGS ข้อ 518) */
function SwappedNames({ s, set }: { s: Settings; set: (p: Partial<Settings>) => unknown }) {
  useJavMeta();
  const list = swappedNames();
  const split = s.javAliasNoMerge ?? [];
  return (
    <div className="setcard" data-jav-swapped>
      <h3>ชื่อนักแสดงที่สลับลำดับ ({list.length})</h3>
      <div className="small" style={{ marginBottom: 10 }}>
        ชื่อเดียวกันที่เว็บหนึ่งเขียนนามสกุลก่อนแต่อีกเว็บเขียนชื่อต้นก่อน โปรแกรมรวมเป็นคนเดียวให้แล้ว<br />
        แก้ชื่อให้ตรงกันได้ที่หน้าแก้ข้อมูลของเรื่อง และถ้าเป็นคนละคนให้กดแยก
      </div>
      {list.length === 0 && split.length === 0 ? (
        <div className="small" style={{ color: "var(--txt3)" }}>ไม่มีชื่อที่สลับลำดับในคลัง</div>
      ) : (
        <div className="javchips">
          {list.map((g) => (
            <span key={g.key} className="javchip act javchip-wrap" data-swap-key={g.key}>
              <span className="javchip-btn" style={{ cursor: "default" }}>{g.names.join(" ↔ ")}</span>
              <button type="button" className="javchip-heart javchip-txt" title={`แยก ${g.names.join(" กับ ")} เป็นคนละคน`} onClick={() => void set({ javAliasNoMerge: [...split, g.key] })}>แยก</button>
            </span>
          ))}
          {split.map((k) => (
            <span key={k} className="javchip act javchip-wrap" data-swap-split={k}>
              <span className="javchip-btn" style={{ cursor: "default", color: "var(--txt3)" }}>{k} แยกไว้</span>
              <button type="button" className="javchip-heart javchip-txt" title={`รวม ${k} กลับเป็นคนเดียว`} onClick={() => void set({ javAliasNoMerge: split.filter((x) => x !== swapKey(k) && x !== k) })}>รวมกลับ</button>
            </span>
          ))}
        </div>
      )}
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
  );
}
