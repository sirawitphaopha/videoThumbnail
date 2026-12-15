/* การ์ดโทนสี ชั้นวาง โปรแกรมเล่น เครื่องมือเบื้องหลัง และบันทึกการใช้งาน
   แยกจาก SettingsPage.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 8) เนื้อโค้ดยกมาทั้งก้อน */
import { NAME_FONTS, DEFAULT_NAME_FONT, setNameFont, useNameFont } from "../../lib/nameFont";
import LogViewer from "./LogViewer";
import { logApi } from "../../lib/api";
import { IcCoverL, IcCoverM, IcCoverS, IcTall, IcWide, IcFolder, IcRefresh, IbTick, IcClose, IcPlus } from "../../components/icons";
import { J, Keep, Phr, Seg, Skel, Switch } from "../../components/ui";
import { setSkelPreview } from "../../lib/skelPreview";
import ToneCard from "./ToneCard";
import { DEFAULT_TONE, TONES } from "../../lib/tones";
import { IcPlayBox, TOOL_ROLE, verOf } from "./data";
import { LongNameRow } from "./rows";
import { setIconSet, useIconSet, type IconSet } from "../../lib/iconSet";
import { Folder, Play, Search, Settings, Trash2 } from "lucide-react";
import { IbPlayClassic, IbTrashClassic, IcFolderClassic, IcSearchClassic, IcSettingsClassic } from "../../components/icons";
import type { SetOpen } from "./setCtx";

/** ฟอนต์ชื่อโปรแกรม Fraunces ตั้งต้น เลือก Gloock หรือ DM Serif Display ได้ (BUGS ข้อ 301) */
function NameFontPick() {
  const cur = useNameFont();
  return (
    <div data-namefont>
      <h4 className="imghead">ฟอนต์ชื่อโปรแกรม</h4>
      <div className="small" style={{ marginBottom: 8 }}><Phr>ใช้กับชื่อ Medikammer บนแถบชื่อ เมนูซ้าย และหน้าอธิบายชื่อ ตัวหนังสืออื่นทั้งโปรแกรมยังเป็นฟอนต์เดิม</Phr></div>
      <div className="nfcards" role="radiogroup" aria-label="ฟอนต์ชื่อโปรแกรม">
        {NAME_FONTS.map((f) => <button key={f.id} type="button" role="radio" aria-checked={cur === f.id} className={"nfcard" + (cur === f.id ? " on" : "")} data-namefont-pick={f.id} onClick={() => setNameFont(f.id)}>
          <span className="nfword" style={{ fontFamily: f.family, fontWeight: f.weight, fontVariationSettings: f.vars }}>Medikammer</span>
          <span className="nflabel"><b>{f.label}</b>{f.id === DEFAULT_NAME_FONT && <span className="small">ตั้งต้น</span>}</span>
          <span className="small">{f.note}</span>
        </button>)}
      </div>
    </div>
  );
}

/** ชุดไอคอนทั้งโปรแกรม Lucide ตั้งต้น ชุดเดิมที่วาดเองเลือกกลับได้ (BUGS ข้อ 608) */
function IconSetPick() {
  const cur = useIconSet();
  const sets: { id: IconSet; label: string; note: string }[] = [
    { id: "lucide", label: "Lucide", note: "ไอคอนเส้นชุดมาตรฐาน หน้าตาเดียวกันทั้งโปรแกรม" },
    { id: "classic", label: "ชุดเดิม", note: "ไอคอนที่วาดเองตามหน้าต้นแบบของโปรแกรม" },
  ];
  return (
    <div data-iconset>
      <h4 className="imghead">ชุดไอคอน</h4>
      <div className="small" style={{ marginBottom: 8 }}><Phr>เปลี่ยนไอคอนทุกปุ่มทั้งโปรแกรมทันที ขนาดกับสีเท่าเดิม</Phr></div>
      <div className="nfcards" role="radiogroup" aria-label="ชุดไอคอน">
        {sets.map((x) => <button key={x.id} type="button" role="radio" aria-checked={cur === x.id} className={"nfcard" + (cur === x.id ? " on" : "")} data-iconset-pick={x.id} onClick={() => setIconSet(x.id)}>
          <span className="nfword" style={{ display: "inline-flex", gap: 10, alignItems: "center" }}><IconSample set={x.id} /></span>
          <span className="nflabel"><b>{x.label}</b>{x.id === "lucide" && <span className="small">ตั้งต้น</span>}</span>
          <span className="small">{x.note}</span>
        </button>)}
      </div>
    </div>
  );
}

/** ตัวอย่างไอคอนห้าตัวของชุดนั้น ไม่ขึ้นกับชุดที่เลือกอยู่ */
function IconSample({ set }: { set: IconSet }) {
  const L = [Folder, Search, Settings, Play, Trash2];
  if (set === "lucide") return <>{L.map((C, i) => <C key={i} size={20} strokeWidth={2} aria-hidden="true" />)}</>;
  return <>{[IcFolderClassic, IcSearchClassic, IcSettingsClassic, IbPlayClassic, IbTrashClassic].map((C, i) => <C key={i} size={20} />)}</>;
}

export default function SetCardsShelf({ pg }: { pg: SetOpen }) {
  const { addPlayer, checking, icaros, logInfo, players, recheck, removePlayer, sec, set, setIcarosHelp, skel, toast, tools } = pg;
  const settings = pg.settings!;
  return (
    <>
      {/* ---------- ชั้นวาง ---------- */}
      <div className="setcard" data-setcard="tone" hidden={sec !== "tone"}><h3>โทนสี</h3>
        <div className="small" style={{ marginBottom: 12 }}><Phr>กดแล้วเปลี่ยนทั้งโปรแกรมทันทีและโปรแกรมจำไว้ ส่วนรูปโปสเตอร์กับสีกราฟเสียงไม่เปลี่ยนตาม</Phr></div>
        <div className="tncards" role="radiogroup" aria-label="โทนสี">
          {TONES.map((t) => <ToneCard key={t.id} t={t} on={(settings.tone || DEFAULT_TONE) === t.id} onPick={() => void set({ tone: t.id })} />)}
        </div>
        <NameFontPick />
        <IconSetPick />
      </div>

      <div className="setcard" data-setcard="shelf" hidden={sec !== "shelf"}><h3>ชั้นวาง</h3>
        <div className="setrow" data-seg-cover><div className="lbl">ขนาดปก</div>
          <Seg label="ขนาดปก" value={settings.coverSize} onChange={(v) => set({ coverSize: v })} options={[{ value: "s", label: <><IcCoverS />เล็ก</> }, { value: "m", label: <><IcCoverM />กลาง</> }, { value: "l", label: <><IcCoverL />ใหญ่</> }]} /></div>
        <div className="setrow" data-seg-cover><div className="lbl">ดูปก<span className="small"><Phr>เรื่องที่แนบทั้งปกตั้งและปกนอนจะขึ้นแบบที่เลือก ส่วนเรื่องที่มีแบบเดียวขึ้นแบบนั้น</Phr></span></div>
          <Seg label="ดูปก" value={settings.coverOrient} onChange={(v) => set({ coverOrient: v })} options={[{ value: "tall", label: <><IcTall />ปกตั้ง</> }, { value: "wide", label: <><IcWide />ปกนอน</> }]} /></div>
        <div className="setrow"><div className="lbl">ชื่อไฟล์ใต้ปก</div><Switch on={settings.showNames} onChange={(v) => set({ showNames: v })} label="ชื่อไฟล์ใต้ปก" /></div>
        <LongNameRow />
        <div className="setrow"><div className="lbl">ภาพจากหนังในเรื่องที่ยังไม่มีปก<span className="small"><Phr>{"เปิดแล้วเรื่องที่ยังไม่มีปกจะขึ้นภาพหนึ่งภาพที่สุ่มจากในหนังแทนแถบทะแยง ทั้งบนชั้นวาง ในตาราง และแผงขวา ปิดแล้วกลับเป็นแถบทะแยงตามเดิม ภาพเก็บในโฟลเดอร์ของโปรแกรมโดยไม่เขียนลงไฟล์หนัง และไม่นับ" + J + "เป็นปก ตัวกรองจึงยังนับเรื่องนั้นว่ายังไม่มีปก ปุ่มเดียวกันนี้อยู่ที่ปุ่มการแสดงผลบนชั้นวางด้วย"}</Phr></span></div><Switch on={settings.showFrames} onChange={(v) => set({ showFrames: v })} label="ภาพจากหนังในเรื่องที่ยังไม่มีปก" /></div>
        <div className="setrow" data-window-minlock><div className="lbl">ล็อกขนาดหน้าต่างเล็กสุด 1,280 × 800<span className="small"><Phr>เปิดแล้วลากย่อหน้าต่างให้เล็กกว่านี้ไม่ได้ ปิดแล้วย่อได้ถึง 1,024 × 640</Phr></span></div>
          <Switch on={settings.windowMinLock !== false} onChange={(v) => set({ windowMinLock: v })} label="ล็อกขนาดหน้าต่างเล็กสุด" /></div>
        <div className="setrow"><div className="lbl">จุดสีบอกสภาพไฟล์</div><Switch on={settings.showDots} onChange={(v) => set({ showDots: v })} label="จุดสีบอกสภาพไฟล์" /></div>
        <div className="setrow"><div className="lbl">แสดงโครงจางค้างไว้<span className="small"><Phr>ไว้ดูหน้าตาตอนรออ่านโฟลเดอร์ และกลับเป็นปิดเองเมื่อปิดโปรแกรม</Phr></span></div>
          <span data-skelpreview style={{ display: "inline-flex" }}><Switch on={skel} onChange={setSkelPreview} label="แสดงโครงจางค้างไว้" /></span></div>
      </div>

      {/* ---------- เปิดเล่นหนัง ---------- */}
      {/* พี่กันสั่ง 9 พ.ย. 2569 ค่าตั้งต้นคือ MPC-HC · ดูในเครื่องว่ามีโปรแกรมเล่นตัวไหน · มีปุ่มเปลี่ยนค่าตั้งต้น · มีปุ่มเพิ่มโปรแกรม */}
      <div className="setcard" data-setcard="player" hidden={sec !== "player"}><h3>เปิดเล่นหนัง</h3>
        <div className="hint" style={{ margin: "0 0 10px" }}><Phr>กดปุ่มเปิดเล่นแล้วโปรแกรมจะส่งไฟล์ไปโปรแกรมที่เป็นค่าตั้งต้น ถ้ายังไม่ได้เลือกจะใช้ MPC-HC ถ้าเครื่องไม่มีจะใช้ตัวอื่นที่หาเจอ แล้วจึงใช้โปรแกรมหลักของ Windows</Phr></div>
        {players == null
          ? [0, 1, 2].map((i) => <div key={i} className="folder plrow" aria-busy="true"><Skel w={18} h={18} r={4} /><div className="grow"><Skel w="30%" h={13} /><div style={{ height: 6 }} /><Skel w="70%" h={11} /></div><Skel w={150} h={32} r={9} /></div>)
          : <>
            {players.players.map((p) => (
              <div key={p.path} className="folder plrow" data-player={p.path} data-player-default={p.isDefault || undefined}>
                {p.icon ? <img className="plicon" src={p.icon} alt="" /> : <IcPlayBox />}
                <div className="grow"><b>{p.name}</b><div className="small">{p.path}</div>
                  {!p.exists && <div className="plmiss" data-player-missing>หาไฟล์ไม่เจอ อาจถูกย้ายหรือถอนไปแล้ว</div>}</div>
                {p.isDefault
                  ? <span className="pldef"><IbTick size={14} />ค่าตั้งต้น</span>
                  : <button type="button" className={"btn btn-sm plset " + (p.exists ? "btn-ghost" : "btn-wait")} aria-disabled={!p.exists || undefined} title={p.exists ? undefined : "หาไฟล์ไม่เจอ"} data-player-set onClick={() => { if (p.exists) void set({ playerPath: p.path }); }}>ตั้งเป็นค่าตั้งต้น</button>}
                {p.added
                  ? <button type="button" className="icon-btn" aria-label={"เอา " + p.name + " ออกจากรายการ"} title="เอาออกจากรายการ ไฟล์โปรแกรมไม่ถูกลบ" data-player-remove onClick={() => void removePlayer(p.path, p.isDefault)}><IcClose size={14} /></button>
                  : <span className="plgap" />}
              </div>
            ))}
            <div className="folder plrow" data-player="system" data-player-default={players.systemDefault || undefined}>
              {players.systemIcon ? <img className="plicon" src={players.systemIcon} alt="" /> : <IcPlayBox />}
              <div className="grow"><b>โปรแกรมหลักของ Windows</b><div className="small"><Phr>โปรแกรมที่ Windows ตั้งไว้เปิดไฟล์ชนิดนั้น แต่เปิดตรงนาทีไม่ได้ และส่งเสียงกับซับที่จับคู่ไม่ได้</Phr></div></div>
              {players.systemDefault
                ? <span className="pldef"><IbTick size={14} />ค่าตั้งต้น</span>
                : <button type="button" className="btn btn-ghost btn-sm plset" data-player-set onClick={() => void set({ playerPath: "system" })}>ตั้งเป็นค่าตั้งต้น</button>}
              <span className="plgap" />
            </div>
          </>}
        <div className="minirow" style={{ marginTop: 12 }}><button type="button" className="btn btn-ghost" data-player-add onClick={() => void addPlayer()}><IcPlus size={15} />เพิ่มโปรแกรม</button></div>
      </div>

      {/* ---------- เครื่องมือเบื้องหลัง ---------- */}
      <div className="setcard" data-setcard="tools" hidden={sec !== "tools"}><h3>เครื่องมือเบื้องหลัง</h3>
        {tools == null
          ? [0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="setrow" aria-busy="true"><Skel w="45%" h={12} /><Skel w={90} h={20} r={10} /></div>)
          : tools.map((t) => (
            <div key={t.name} className="setrow" data-tool={t.name}><div className="lbl">{t.name}{t.ok && verOf(t.version) && <span className="setver" data-toolver>รุ่น {verOf(t.version)}</span>}<span className="small">{TOOL_ROLE[t.name] ?? ""}{t.ok ? "" : ` ${t.version}`}</span></div>
              {t.ok ? <span className="toolok">พร้อมใช้งาน</span> : <span className="toolbad">ไม่พร้อม</span>}</div>))}
        <div className="setrow" data-tool="Icaros"><div className="lbl">Icaros<span className="small"><Phr>ให้ Windows โชว์โปสเตอร์เป็นไอคอนไฟล์ ถ้าไม่ลงก็ยังใช้โปรแกรมนี้ได้ครบ</Phr></span></div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            {icaros == null ? <Skel w={80} h={20} r={10} /> : icaros ? <span className="toolok">ลงแล้ว</span> : <span className="toolwarn">ยังไม่ได้ลง</span>}
            {icaros === false && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setIcarosHelp(true)} data-icaroshelp>วิธีลง</button>}</div></div>
        <div className="setrow"><div className="lbl small" style={{ margin: 0 }}><Phr>ถ้าซ่อนหรือย้ายเครื่องมือ กดตรวจใหม่เพื่อดูสถานะล่าสุด</Phr></div>
          <button type="button" className={"btn btn-sm " + (checking ? "btn-wait" : "btn-ghost")} aria-disabled={checking || undefined} onClick={() => { if (!checking) void recheck(); }} data-retools><Keep icon={<IcRefresh size={15} />} all={["กำลังตรวจ", "ตรวจเครื่องมือใหม่"]}>{checking ? "กำลังตรวจ" : "ตรวจเครื่องมือใหม่"}</Keep></button></div>
      </div>

      {/* ---------- บันทึกการใช้งาน (พี่กันเสนอ 12 พ.ย. 2569 "ทำ log ของโปรแกรม ว่าเราทำอะไรในโปรแกรมมั่ง เอาไว้ตรวจทาน") · ไฟล์อยู่ในเครื่อง ไม่ส่งออกเน็ต ---------- */}
      <div className="setcard" data-setcard="log" hidden={sec !== "log"} style={{ paddingBottom: 0 }}>
        {/* จำนวนที่จดวันนี้อยู่ข้างชื่อหัวข้อ ไม่เป็นแถวของตัวเอง (BUGS ข้อ 335 พี่กันสั่ง "ย้ายอันนี้ไปไว้จุดอื่นกหน่อย มันจะได้ไม่กินที่") */}
        <h3 style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}><span style={{ display: "flex", alignItems: "baseline", gap: 10 }}>บันทึกการใช้งาน
          <span className="small" style={{ fontWeight: 400, whiteSpace: "nowrap" }} data-actlog-count>{logInfo == null ? <Skel w={90} h={14} r={7} /> : logInfo === "bad" ? <span className="toolbad">อ่านบันทึกไม่ได้</span> : <span data-actlog-lines>วันนี้จดไว้ {logInfo.monthLines.toLocaleString("en-US")} รายการ</span>}</span></span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => logApi.openDir().catch((e) => toast({ kind: "bad", title: "เปิดโฟลเดอร์บันทึกไม่ได้", detail: String(e) }))} data-actlog-open><IcFolder size={15} />เปิดโฟลเดอร์บันทึก</button></h3>
        {/* คำอธิบายสองอันรวมเป็นอันเดียวใต้หัวข้อ (BUGS ข้อ 321 พี่กันสั่ง "เอาคำอธิบายสองอันนี้รวมกัน") · เดิมแยกเป็นคำอธิบายหัวข้อกับคำอธิบายของแถว วันนี้จดไว้ */}
        <div className="small" style={{ marginBottom: 6 }} data-actlog-what><Phr>{"โปรแกรมจดทุกอย่างที่ทำในเครื่องนี้ไว้ใช้ย้อนดูว่ากดอะไรไปก่อนเจอปัญหา  แต่ละรายการมีวันเวลา ชนิด ชื่องาน และรายละเอียด ทั้งงานที่เขียน ย้าย หรือลบไฟล์ซึ่งจดค่าที่ส่งไปเต็ม คำสั่งอื่น การกดปุ่ม การเปลี่ยนหน้า และข้อผิดพลาดพร้อมข้อความ  สิ่งที่พิมพ์ในช่องกรอกไม่จด  บันทึกแยกวันละไฟล์ เปิดด้วย Notepad ได้ ไม่ถูกส่งออกไปที่ไหน และเก็บไว้ 12 เดือนล่าสุด"}</Phr></div>
        {/* คำอธิบายเป็นตัวเล็กใต้หัวข้อแบบแถวอื่นในหน้าตั้งค่า ไม่ซ่อนใน ⓘ (BUGS ข้อ 95 พี่กันทัก 13 พ.ย. 2569 "ปกติ หน้าตั้งค่า พวกคำอธิบาย มันอยู่ใต้หัวข้อนี่นา") */}
        {/* กดที่อยู่แล้วเปิดโฟลเดอร์ใน Explorer (BUGS ข้อ 96 พี่กันทัก 13 พ.ย. 2569 "กดไปไม่ได้อ่ะ" · เดิมเป็นตัวหนังสือธรรมดา ต้องไปกดปุ่มที่หัวการ์ด) */}
        {/* ที่เก็บกับที่อยู่อยู่แถวเดียวกัน ที่อยู่เป็นการ์ดมีไอคอนโฟลเดอร์ (BUGS ข้อ 337 พี่กันสั่ง "ที่เก็บ เเล้วต่อด้วย path เเละใส่เป็นการ์ด ... คือทำให้มันเหลือ 1 เเถว") */}
        {/* ระยะบนกับล่างเท่ากัน 10 จุด เส้นคั่นถึงการ์ด (ขอบ 1 + 9) กับการ์ดถึงแถบเครื่องมือ (BUGS ข้อ 339 "ระยะห่างบนล่างต้องเท่ากัน" เดิม 14 กับ 8) */}
        <div className="setrow" style={{ paddingTop: 9, paddingBottom: 10, justifyContent: "flex-start", gap: 12 }} data-actlog-where><div className="lbl" style={{ flex: "none" }}>ที่เก็บ</div>
          {logInfo && logInfo !== "bad"
            ? <button type="button" className="pathcard" title="กดเพื่อเปิดโฟลเดอร์นี้" onClick={() => logApi.openDir().catch((e) => toast({ kind: "bad", title: "เปิดโฟลเดอร์บันทึกไม่ได้", detail: String(e) }))} data-actlog-dir><IcFolder size={14} />{logInfo.dir}</button>
            : <span className="small" data-actlog-dir>—</span>}</div>
        {/* ดูบันทึกในโปรแกรม แบ่งตามวัน (BUGS ข้อ 241.7) */}
        {sec === "log" && <LogViewer toast={toast} />}
      </div>

    </>
  );
}
