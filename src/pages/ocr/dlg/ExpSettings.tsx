/* คอลัมน์ตั้งค่าของหน้าต่างส่งออก (แยกจาก OcrExportDialog.tsx BUGS ข้อ 1194) */
import type { ExportDialogPg } from "./useExport";
import InfoTip from "../../../components/InfoTip";
import { ENC_TIP, FMT_TIP, listNums, POS_TIP } from "./expShared";
import Dropdown from "../../../components/Dropdown";
import { CardIcon, Phr, Seg, Switch } from "../../../components/ui";
import { IcFolder } from "../../../components/icons";
import { ExpHtml, ExpResult } from "./ExpResult";

/** ชนิดไฟล์กับที่เก็บ */
function ExpFormat({ pg }: { pg: ExportDialogPg }) {
  const { fmt, setCfg, setRun, list, fmts, target, busy, changeTarget } = pg;
  return (
    <>
      <div className="icv-head">
        ชนิดไฟล์
        <InfoTip title="ชนิดไฟล์" tip={FMT_TIP} />
      </div>
      {/* ห่ออีกชั้น ดรอปดาวน์แบบเต็มความกว้างตั้ง flex 1 ไว้ในตัว วางในคอลัมน์แล้วยืดลงเป็นช่องว่าง */}
      <div style={{ display: "flex" }} data-ocr-exp-fmt>
        <Dropdown
          label="ชนิดไฟล์"
          value={fmt.id}
          onChange={(v) => {
            setCfg({ fmt: v });
            setRun({ s: "idle" });
          }}
          search
          stretch
          hint="พิมพ์ค้น เช่น srt หรือ vtt"
          options={(list.some((f) => f.id === fmt.id) ? list : [fmt, ...list]).map((f) => ({
            value: f.id,
            label: `${f.name} ${f.ext}`.trim(),
          }))}
        />
      </div>
      <span className="small">
        <Phr>
          {fmts
            ? `ชนิดอื่นตามที่ Subtitle Edit เขียนได้ ${fmts.length.toLocaleString("en-US")} ชนิด พิมพ์ค้นในช่องได้`
            : "กำลังอ่านรายชื่อชนิดไฟล์ของ Subtitle Edit…"}
        </Phr>
      </span>
      <div className="icv-head">ที่เก็บ</div>
      <div className="ocr-pathrow">
        <span className="small icv-path ocr-pathbox" data-ocr-exp-target>
          {target}
        </span>
        <button
          type="button"
          className={"btn " + (busy ? "btn-wait" : "btn-ghost")}
          aria-disabled={busy || undefined}
          title={busy ? "กำลังส่งออก รอให้เสร็จก่อน" : "เลือกโฟลเดอร์และชื่อไฟล์ที่จะเขียน"}
          onClick={() => {
            if (!busy) void changeTarget();
          }}
          data-ocr-exp-pick
        >
          <IcFolder size={15} />
          เปลี่ยนที่เก็บ
        </button>
      </div>
    </>
  );
}

/** ซับที่อยู่บนจอ กับภาพที่ไม่ถูกส่งออก */
function ExpNotes({ pg }: { pg: ExportDialogPg }) {
  const { tops, cfg, setCfg, unread, empty, untimed } = pg;
  return (
    <>
      {untimed > 1 && (
        <div className="stat warn" data-ocr-exp-untimed>
          <CardIcon kind="warn" />
          <div className="grow">
            <b>{`มี ${untimed.toLocaleString("en-US")} ภาพที่ไม่รู้เวลา`}</b>
            <Phr>
              ชื่อไฟล์ภาพไม่ได้บอกเวลา ซับเหล่านี้จะเริ่มที่ 00:00:00 ทุกบรรทัด ต้องตั้งเวลาเองในหน้าแก้ซับ หรือตั้งชื่อภาพแบบ ชื่อ_1000-to-2500
              (มิลลิวินาที) แล้วเปิดใหม่
            </Phr>
          </div>
        </div>
      )}
      {tops.length > 0 && (
        <div className="stat warn ocr-posw" data-ocr-exp-top>
          <CardIcon kind="warn" />
          <div className="grow">
            <b>{`มี ${tops.length.toLocaleString("en-US")} ภาพที่ซับอยู่บนจอ`}</b>
            <Phr>{`ภาพ ${listNums(tops)} มีข้อความอยู่บนจอ เลือกว่าจะเก็บไว้อย่างไร`}</Phr>
            <div className="ocr-posopts">
              <Seg
                small
                label="ตำแหน่งบนจอ"
                value={cfg.top}
                onChange={(v) => setCfg({ top: v })}
                options={[
                  { value: "tag", label: "แยกแถว เก็บไว้บนจอ" },
                  { value: "down", label: "รวมไว้ล่างจอ" },
                ]}
              />
              <InfoTip title="ตำแหน่งบนจอตอนส่งออก" tip={POS_TIP} />
            </div>
          </div>
        </div>
      )}
      {(unread > 0 || empty > 0) && (
        <div className="stat info" data-ocr-exp-skip>
          <CardIcon kind="info" />
          <div className="grow">
            <Phr>
              {[
                unread ? `ยังไม่ได้อ่าน ${unread.toLocaleString("en-US")} ภาพ` : "",
                empty ? `ไม่มีข้อความ ${empty.toLocaleString("en-US")} ภาพ` : "",
              ]
                .filter(Boolean)
                .join(" และ") + "  ภาพเหล่านี้ไม่ถูกส่งออก"}
            </Phr>
          </div>
        </div>
      )}
    </>
  );
}

/** คอลัมน์ตั้งค่า */
export function ExpSettings({ pg }: { pg: ExportDialogPg }) {
  const { left, setCfg, cfg } = pg;
  return (
    <div className="ocr-expl" ref={left}>
      <ExpFormat pg={pg} />
      <ExpNotes pg={pg} />
      <div className="icv-row">
        <span className="icv-lbl">ตัวเอียง</span>
        <Switch on={cfg.italic} onChange={(v) => setCfg({ italic: v })} label="เก็บตัวเอียง" />
        <span className="small">{cfg.italic ? "เก็บเป็นแท็กตัวเอียง" : "ตัดตัวเอียงออก"}</span>
      </div>
      <div className="icv-row">
        <span className="icv-lbl">
          รหัสอักษร
          <InfoTip title="รหัสอักษร" tip={ENC_TIP} />
        </span>
        <Dropdown
          label="รหัสอักษร"
          value={cfg.enc}
          onChange={(v) => setCfg({ enc: v })}
          options={[
            { value: "utf8bom", label: "UTF-8 มี BOM" },
            { value: "utf8", label: "UTF-8 ไม่มี BOM" },
            { value: "utf16", label: "UTF-16" },
            { value: "tis", label: "TIS-620 ภาษาไทย" },
          ]}
        />
      </div>
      <ExpResult pg={pg} />
      <ExpHtml pg={pg} />
    </div>
  );
}
