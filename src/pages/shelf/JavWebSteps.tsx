/* สามขั้นของหน้าต่างเปิดเว็บหาข้อมูล กับข้อมูลในกรอบที่ลาก (แยกจาก JavWebDialog.tsx BUGS ข้อ 856) */
import Dropdown from "../../components/Dropdown";
import ThaiInput from "../../components/ThaiInput";
import { IcLink, IcRefresh } from "../../components/icons";
import { javApi } from "../../lib/api";
import { SITE_NAME } from "./javWebFields";
import type { JavWebCtx } from "./useJavWeb";

export default function JavWebSteps({ w }: { w: JavWebCtx }) {
  const { p, site, setSite, code, setCode, busy, opened, setOpened, openWeb } = w;
  const name = SITE_NAME[site];
  const wait = busy ? "กำลังทำงาน รอให้เสร็จก่อน" : undefined;
  return (
    <div className="javform jweb">
      <div className="jweb-step">
        <span className="jweb-n">1</span>
        <div className="jweb-body">
          <div className="jweb-t">เลือกเว็บกับรหัส</div>
          <div className="javgrid2">
            <label className="javfld">
              <span>เว็บ</span>
              {/* รายการลอยบนสุดของหน้า ไม่ดันหน้าต่างให้ยืดแล้วหดตอนกางและเลือก (BUGS ข้อ 584.11 พี่กันทัก "เราเลือกเเล้วมันกระตุก") */}
              <Dropdown
                stretch
                portal
                label="เลือกเว็บ"
                value={site}
                onChange={(v) => {
                  setSite(v);
                  setOpened(false);
                }}
                options={[
                  { value: "javbus" as const, label: "JavBus (javbus.com)" },
                  { value: "javlibrary" as const, label: "JavLibrary (javlibrary.com)" },
                  { value: "javdb" as const, label: "JavDB (javdb.com)" },
                ]}
              />
            </label>
            <label className="javfld">
              <span>รหัสหนัง</span>
              <div style={{ display: "flex", gap: 6 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <ThaiInput
                    className="jcode-in"
                    label="รหัสหนัง"
                    value={code}
                    onChange={(v) => {
                      setCode(v);
                      setOpened(false);
                    }}
                    placeholder="เช่น SSIS-001"
                  />
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ height: 40 }}
                  title="แกะรหัสจากชื่อไฟล์อีกครั้ง"
                  aria-label="แกะรหัสจากชื่อไฟล์อีกครั้ง"
                  onClick={async () => {
                    const r = await javApi.parseCode(p.m.name + "." + p.m.ext).catch(() => null);
                    if (r?.code) {
                      setCode(r.code);
                      setOpened(false);
                    }
                  }}
                >
                  <IcRefresh size={13} />
                </button>
              </div>
            </label>
          </div>
        </div>
      </div>
      <div className="jweb-step" data-now={!opened || undefined}>
        <span className="jweb-n">2</span>
        <div className="jweb-body">
          <div className="jweb-t">เปิด {name} ในหน้าต่างเว็บ</div>
          <div className="small jweb-d">
            หน้าต่างเว็บกันป๊อปอัปโฆษณา เปิดได้เฉพาะเว็บนี้ และจำคุกกี้ไว้ ผ่านด่านยืนยันอายุหรือ Cloudflare ครั้ง⁠เดียว
            ครั้งต่อไปตัวดึงอัตโนมัติผ่านเองด้วย
          </div>
          {/* ปุ่มเปิดเว็บอยู่ในขั้นของมัน สีเข้มจนกว่าจะเปิด (BUGS ข้อ 584.11 พี่กันสั่ง "ปุ่มเปิดหน้าเว็บควรเด่นกว่านี้") */}
          <div>
            <button
              type="button"
              className={"btn " + (busy || !code.trim() ? "btn-wait" : opened ? "btn-ghost" : "btn-main")}
              aria-disabled={busy || !code.trim() || undefined}
              title={wait ?? (!code.trim() ? "กรอกรหัสหนังก่อน" : undefined)}
              onClick={() => {
                if (!busy && code.trim()) void openWeb();
              }}
              data-jav-web-open
            >
              <IcLink size={14} />
              {opened ? `เปิด ${name} อีกครั้ง` : `เปิด ${name} หน้า ${code.trim().toUpperCase() || "รหัสนี้"}`}
            </button>
          </div>
        </div>
      </div>
      <div className="jweb-step" data-now={opened || undefined}>
        <span className="jweb-n">3</span>
        <div className="jweb-body">
          <div className="jweb-t">อ่านข้อมูลจากหน้าเว็บ</div>
          <div className="small jweb-d" data-jav-web-hint>
            {opened
              ? "ปุ่มอ่านทั้งหน้ากับลากกรอบเลือกส่วนอยู่ในแถบบนของหน้าต่างเว็บแล้ว กดจากหน้าต่างเว็บได้เลย ไม่ต้องสลับกลับมา อ่านแล้วเลือกได้ว่าจะบันทึกช่องไหน"
              : "เปิดหน้าต่างเว็บในขั้นที่ 2 ก่อน ปุ่มอ่านทั้งหน้ากับลากกรอบเลือกส่วนจึงกดได้"}
          </div>
        </div>
      </div>
      <RegionPicked w={w} />
    </div>
  );
}

function RegionPicked({ w }: { w: JavWebCtx }) {
  const { pick, applyRegion } = w;
  if (!pick) return null;
  return (
    <div className="javcard" style={{ margin: 0 }}>
      <div className="small" style={{ fontWeight: 700 }}>
        ข้อมูลในกรอบที่ลาก
      </div>
      {pick.text && (
        <div className="small" style={{ color: "var(--txt)" }}>
          {pick.text}
        </div>
      )}
      {pick.imageUrl && (
        <div className="small" style={{ color: "var(--txt2)", overflowWrap: "anywhere" }}>
          รูป {pick.imageUrl}
        </div>
      )}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {pick.text && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void applyRegion("title")}>
            ใส่เป็นชื่อเรื่อง
          </button>
        )}
        {(pick.links.length > 0 || pick.text) && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void applyRegion("actresses")}>
            ใส่เป็นนักแสดง
          </button>
        )}
        {(pick.links.length > 0 || pick.text) && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void applyRegion("studio")}>
            ใส่เป็นค่าย
          </button>
        )}
        {pick.imageUrl && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void applyRegion("cover")}>
            ใส่เป็นลิงก์ปก
          </button>
        )}
      </div>
    </div>
  );
}
