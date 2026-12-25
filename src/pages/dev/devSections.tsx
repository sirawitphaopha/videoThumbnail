/* หัวข้อของห้องชิ้นส่วน ปุ่ม สวิตช์ กล่องสถานะ (แยกจาก DevParts.tsx BUGS ข้อ 1194) */
import { Check as LuCheck, Pencil as LuPencil } from "lucide-react";
import { Swap } from "../../components/icons";
import type { DevPg } from "./DevParts";
import { Range, Seg, Skel, StatIcon, Switch } from "../../components/ui";

/** ปุ่มทุกแบบ */
export function PartButtons() {
  return (
    <section data-part="buttons">
      <h3 style={{ margin: "0 0 10px", fontSize: 15 }}>ปุ่ม</h3>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <button type="button" className="btn btn-main" data-btn="main">
          เปิดเล่น
        </button>
        <button type="button" className="btn btn-ghost" data-btn="ghost">
          เปลี่ยนชื่อ
        </button>
        <button type="button" className="btn btn-ok" data-btn="ok">
          ไปดูบนชั้นวาง
        </button>
        <button type="button" className="btn btn-bad" data-btn="bad">
          ตรวจซ้ำ
        </button>
        <button type="button" className="btn btn-danger" data-btn="danger">
          ยืนยันลบ
        </button>
        <button type="button" className="btn btn-wait" data-btn="wait" aria-disabled="true">
          ยังกดไม่ได้ ใส่รูปโปสเตอร์ก่อน
        </button>
        <button type="button" className="btn btn-ghost btn-sm" data-btn="sm">
          การแสดงผล
        </button>
        <button type="button" className="icon-btn" data-btn="icon" aria-label="เปลี่ยนชื่อ">
          <Swap
            L={LuPencil}
            c={
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 20h4L19 9l-4-4L4 16v4z" />
              </svg>
            }
          />
        </button>
      </div>
    </section>
  );
}

/** ปุ่มคู่ ปุ่มสาม */
export function PartSeg({ pg }: { pg: DevPg }) {
  const { view, setView, size, setSize } = pg;
  return (
    <section data-part="seg">
      <h3 style={{ margin: "0 0 10px", fontSize: 15 }}>ปุ่มคู่ ปุ่มสาม</h3>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "center" }}>
        <Seg
          label="มุมมอง"
          value={view}
          onChange={setView}
          options={[
            { value: "grid", label: "ภาพปก" },
            { value: "table", label: "ตาราง" },
          ]}
        />
        <Seg
          label="ขนาดปก"
          small
          value={size}
          onChange={setSize}
          options={[
            { value: "s", label: "เล็ก" },
            { value: "m", label: "กลาง" },
            { value: "l", label: "ใหญ่" },
          ]}
        />
        <Seg
          label="ขนาดปก"
          small
          disabledReason="ขนาดปกใช้ได้ตอนดูแบบภาพปก"
          value={size}
          onChange={setSize}
          options={[
            { value: "s", label: "เล็ก" },
            { value: "m", label: "กลาง" },
            { value: "l", label: "ใหญ่" },
          ]}
        />
      </div>
    </section>
  );
}

/** สวิตช์ แถบเลื่อน ช่องติ๊ก ช่องเลือก */
export function PartControls({ pg }: { pg: DevPg }) {
  const { sw, setSw, q, setQ, chk, setChk, radio, setRadio } = pg;
  return (
    <section data-part="controls" style={{ display: "flex", gap: 28, flexWrap: "wrap", alignItems: "center" }}>
      <label style={{ display: "flex", gap: 10, alignItems: "center" }}>
        <Switch on={sw} onChange={setSw} label="ชื่อไฟล์ใต้ปก" />
        ชื่อไฟล์ใต้ปก
      </label>
      <Switch on={false} onChange={() => {}} label="สวิตช์ปิด" />
      <div style={{ display: "flex", gap: 10, alignItems: "center", width: 280 }}>
        <span className="small">คุณภาพ JPG</span>
        <Range label="คุณภาพ JPG" min={50} max={100} value={q} onChange={setQ} format={(v) => `${v}%`} />
        <span style={{ width: 40 }}>{q}%</span>
      </div>
      <div
        className="chk"
        role="checkbox"
        aria-checked={chk}
        tabIndex={0}
        onClick={() => setChk(!chk)}
        onKeyDown={(e) => {
          if (e.key === " " || e.key === "Enter") {
            e.preventDefault();
            setChk(!chk);
          }
        }}
      >
        <span className={"box" + (chk ? " on" : "")}>
          {chk && (
            <Swap
              L={LuCheck}
              c={
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.5">
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              }
            />
          )}
        </span>
        ตรวจไฟล์ต้นทางก่อนห่อเป็น MKV
      </div>
      {(["keep", "trash"] as const).map((v) => (
        <div
          key={v}
          className="chk"
          role="radio"
          aria-checked={radio === v}
          tabIndex={0}
          onClick={() => setRadio(v)}
          onKeyDown={(e) => {
            if (e.key === " " || e.key === "Enter") {
              e.preventDefault();
              setRadio(v);
            }
          }}
        >
          <span className={"radio" + (radio === v ? " on" : "")} />
          {v === "keep" ? "เก็บไฟล์เดิมไว้" : "ลบไฟล์เดิมหลังตรวจผ่าน"}
        </div>
      ))}
    </section>
  );
}

/** กล่องบอกสถานะ */
export function PartStatus() {
  return (
    <section data-part="status" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12 }}>
      <div className="stat ok">
        <StatIcon kind="ok" />
        <div>
          <b>ไฟล์สมบูรณ์</b>ไม่พบภาพหรือเสียงเสีย
        </div>
      </div>
      <div className="stat bad">
        <StatIcon kind="bad" />
        <div>
          <b>ไฟล์เสียหาย</b>ภาพเสียช่วงนาที 1:12:30 ถึง 1:12:41
        </div>
      </div>
      <div className="stat warn">
        <StatIcon kind="warn" />
        <div>
          <b>ยังไม่เคยตรวจไฟล์นี้</b>ตรวจแบบเร็วใช้เวลาไม่กี่วินาที
        </div>
      </div>
      <div className="stat info">
        <StatIcon kind="info" />
        <div>
          <b>ยังไม่ได้ห่อเป็น MKV</b>ภาพและเสียงไม่ถูกแปลงใหม่
        </div>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-start", alignContent: "flex-start" }}>
        <span className="pill p-ok">สมบูรณ์</span>
        <span className="pill p-bad">เสียหาย</span>
        <span className="pill p-warn">ควรตรวจ</span>
        <span className="pill p-info">ยังไม่ได้ห่อ MKV</span>
      </div>
      <div className="bar" style={{ alignSelf: "center" }}>
        <i style={{ width: "64%" }} />
      </div>
      <div style={{ display: "flex", gap: 10, alignItems: "flex-end" }} data-part="skel">
        <Skel w={72} h={108} r={5} />
        <div style={{ flex: 1 }}>
          <Skel w="80%" h={14} />
          <Skel w="50%" h={12} style={{ marginTop: 8 }} />
        </div>
      </div>
    </section>
  );
}
