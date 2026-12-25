/* การ์ดตั้งค่า แถบล่าง และแผงตั้งค่าเสียง ของหน้าแปลงเสียง (แยกจาก ConvertPane.tsx BUGS ข้อ 1194) */
import type { ConvPg } from "./useConvPane";
import Dropdown from "../../../components/Dropdown";
import { asTrack, baseName, dirOf, specLabel } from "./convText";
import { clearDone, setAll, setItemSpec, setOutDir, startQueue, stopQueue } from "../../../lib/convertJob";
import { IbStop, IbTrash, IcFile, IcFolder, IcMix, IcSettings } from "../../../components/icons";
import { Keep, Seg } from "../../../components/ui";
import CodecPanel from "../../../components/CodecPanel";

/** การ์ดตั้งทีเดียวทั้งคิว กับที่เก็บไฟล์ใหม่ */
export function ConvAll({ pg }: { pg: ConvPg }) {
  const { pending, presetOf, q, allSame, presets, specOf, openPanel, pickDir, n } = pg;
  return (
    <div className="cqcards">
      <div className="card">
        <h3>ตั้งทีเดียวทั้งคิว</h3>
        <div className="optline">
          <Dropdown
            stretch
            search
            hint="พิมพ์ค้น เช่น alac 5.1 320"
            label="ตั้งทีเดียวทั้งคิว"
            value={pending.length === 0 ? presetOf(q.all) : allSame ? presetOf(pending[0].spec) : ""}
            options={presets}
            display={(o) =>
              o?.label ??
              (pending.length === 0 ? specLabel(q.all) : allSame ? specLabel(pending[0].spec) : "ตั้งทีละไฟล์ (ตามแถว)")
            }
            onChange={(v) => {
              const sp = specOf(v);
              if (sp) setAll(sp);
            }}
          />
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => openPanel("all")} data-qall>
            <IcSettings size={15} />
            เปิดแผงตั้งค่าเสียง
          </button>
        </div>
        <div className="small" style={{ marginTop: 6 }}>
          ใช้กับทุกไฟล์ที่ยังไม่เริ่มและไฟล์ที่เพิ่มต่อจากนี้ ข้อมูลเพลงกับรูปปกติดไปด้วย ส่วน Monkey's Audio กับ TAK มีเฉพาะหน้านี้
        </div>
      </div>
      <div className="card">
        <h3>ที่เก็บไฟล์ใหม่</h3>
        <div className="optline">
          <Seg
            small
            label="ที่เก็บไฟล์ใหม่"
            value={q.outDir ? "dir" : "beside"}
            onChange={(v) => (v === "beside" ? setOutDir(null) : pickDir())}
            options={[
              {
                value: "beside",
                label: (
                  <>
                    <IcFile size={14} />
                    ข้างไฟล์เดิม
                  </>
                ),
              },
              {
                value: "dir",
                label: (
                  <>
                    <IcFolder size={14} />
                    เลือกโฟลเดอร์
                  </>
                ),
              },
            ]}
          />
        </div>
        <div className="small" style={{ marginTop: 6, overflowWrap: "anywhere" }} data-qdir>
          {q.outDir ? `เก็บที่ ${q.outDir}` : n ? `เช่น ${dirOf(q.items[0].path)}` : ""}
          {n || q.outDir ? " " : ""}ใช้ชื่อเดิมกับนามสกุลใหม่ ถ้าชื่อชนจะต่อท้ายด้วย (2) และไม่เขียนทับ
        </div>
      </div>
    </div>
  );
}

/** แถบล่าง เอาที่เสร็จออก หยุด และเริ่มแปลง */
export function ConvFoot({ pg }: { pg: ConvPg }) {
  const { done, q, convShort, ticked, wait, n } = pg;
  return (
    <div className="cqfoot">
      <div className="cqfoot-l">
        {done > 0 && !q.running && (
          <button type="button" className="btn btn-ghost" onClick={clearDone} data-qclear>
            <IbTrash size={15} />
            เอาไฟล์ที่เสร็จออกจากคิว
          </button>
        )}
      </div>
      <div className="cqfoot-r">
        {q.running && (
          <button
            type="button"
            className="btn btn-bad"
            onClick={stopQueue}
            aria-disabled={q.stopping || undefined}
            data-qstop
          >
            <Keep icon={<IbStop size={15} />} all={["กำลังหยุด…", "หยุดทั้งคิว"]}>
              {q.stopping ? "กำลังหยุด…" : "หยุดทั้งคิว"}
            </Keep>
          </button>
        )}
        {q.running ? (
          <button type="button" className="btn btn-wait" style={{ padding: "0 26px" }} aria-disabled data-qstart>
            <Keep icon={<IcMix size={15} />} all={["กำลังแปลง 000 จาก 000…", "แปลง 000 ไฟล์"]}>
              กำลังแปลง {Math.min(q.runDone + 1, q.runIds.length)} จาก {q.runIds.length}
            </Keep>
          </button>
        ) : (
          <>
            {convShort && (
              <div className="hint" style={{ color: "#94680f", margin: 0, whiteSpace: "nowrap" }} data-space-short>
                {convShort}
              </div>
            )}
            <button
              type="button"
              className={"btn " + (ticked && !convShort ? "btn-main" : "btn-wait")}
              style={{ padding: "0 26px" }}
              aria-disabled={!ticked || !!convShort || undefined}
              title={
                convShort ??
                (ticked ? undefined : wait ? "ติ๊กไฟล์ที่จะแปลงก่อน" : n ? "ไม่มีไฟล์ที่รอแปลง" : "ลากไฟล์เสียงมาวางก่อน")
              }
              onClick={() => ticked && !convShort && startQueue()}
              data-qstart
            >
              <Keep icon={<IcMix size={15} />} all={["กำลังแปลง 000 จาก 000…", "แปลง 000 ไฟล์"]}>
                {ticked ? `แปลง ${ticked} ไฟล์` : "แปลง"}
              </Keep>
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/** แผงตั้งค่าเสียงของแถวหรือทั้งคิว */
export function ConvPanel({ pg }: { pg: ConvPg }) {
  const { panel, ref, allSame, pending, q, panelItem, encs, setPanel } = pg;
  return (
    <>
      {panel && (
        <CodecPanel
          convertPage
          track={asTrack(
            ref?.file ?? null,
            panel === "all" ? (allSame && pending[0] ? pending[0].spec : q.all) : (panelItem?.spec ?? q.all),
          )}
          encoders={encs}
          title={
            panel === "all"
              ? `ตั้งทีเดียวทั้งคิว ${pending.length} ไฟล์ที่ยังไม่เริ่ม`
              : panelItem
                ? baseName(panelItem.path)
                : undefined
          }
          onClose={() => setPanel(null)}
          onApply={(spec) => {
            if (spec) {
              if (panel === "all") setAll(spec);
              else setItemSpec(panel, spec);
            }
            setPanel(null);
          }}
        />
      )}
    </>
  );
}
