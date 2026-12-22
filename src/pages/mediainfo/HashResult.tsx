/* ผลค่า hash ค่าทีละแบบ ปุ่มคัดลอกกับบันทึก · แยกจาก FileInfoPage.tsx ตอนจัดบรรทัดแล้วยาวเกินเกณฑ์ (BUGS ข้อ 1048) เนื้อโค้ดยกมาทั้งก้อน */
import { Copy as LuCopy } from "lucide-react";
import { IbSave, IbTick, IcCopy, IcFolder, IcRefresh, Swap } from "../../components/icons";
import { CardIcon, Keep, Phr } from "../../components/ui";
import type { Hashes } from "../../lib/api/index";
import { fmtDateTime } from "../../lib/format";
import HashPaste from "./HashPaste";
import type { HashState } from "./useHash";

export default function HashResult({ hash, h }: { hash: HashState; h: Hashes }) {
  const { inLib, at, stored, elsewhere, settings, saveSt, saveHash, start, rows, val, missing, copy } = hash;
  return (
    <>
      {rows.map(([k, l]) => (
        <div key={k} className="hrow">
          <span className="halg">{l}</span>
          <code className="hval">{val(k)}</code>
          <button
            type="button"
            className="icon-btn"
            aria-label={`คัดลอกค่า ${l}`}
            title="คัดลอก"
            onClick={() => copy(val(k), `ค่า ${l}`)}
          >
            <Swap
              L={LuCopy}
              c={
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <rect x="9" y="9" width="11" height="11" rx="2" />
                  <path d="M5 15V5a2 2 0 012-2h10" />
                </svg>
              }
            />
          </button>
        </div>
      ))}
      <div className="small">
        คำนวณเมื่อ <span className="nw">{at ? fmtDateTime(at) : ""}</span> ใช้เวลา{" "}
        <span className="nw">{Math.max(1, Math.round(h.seconds))} วินาที</span>
        {inLib && h.sha256 && (!stored || stored.toLowerCase() === h.sha256.toLowerCase())
          ? " และค่า SHA-256 ถูกจำไว้ใช้ตอนตรวจแบบเร็วครั้งต่อไป"
          : ""}
      </div>
      {h.sha256 && stored && stored.toLowerCase() !== h.sha256.toLowerCase() && (
        <div className="stat warn" data-hashchanged>
          <CardIcon kind="warn" />
          <div>
            <b>ค่า SHA-256 ไม่ตรงกับที่จดไว้ตอนตรวจครั้งก่อน</b>
            <Phr>ไฟล์อาจถูกเปลี่ยนหรือเสียระหว่างย้ายไดรฟ์ ค่าที่จดไว้ไม่ถูกเปลี่ยน แต่ชั้นวางจะขึ้นว่าไฟล์ถูกเปลี่ยน ควรตรวจละเอียด</Phr>
          </div>
        </div>
      )}
      <div className="minirow">
        {/* ติ๊กชนิดที่ยังไม่มีค่าเพิ่ม ปุ่มเป็นปุ่มหลักสีเข้มแบบตอนยังไม่เคยคำนวณ บอกว่าต้องกด (BUGS ข้อ 84 · พี่กันสั่ง 13 พ.ย. 2569 "ตอนเราติ๊กเพิ่ม อยากให้ปุ่ม คำนวณใหม่มันกลายเป้นสีเข้ม") */}
        <button
          type="button"
          className={"btn btn-sm " + (missing.length && !elsewhere ? "btn-main" : "btn-ghost")}
          onClick={start}
          data-hash-redo={missing.length ? "need" : "done"}
          title={missing.length ? `ติ๊ก ${missing.join(" ")} ไว้แต่ยังไม่ได้คำนวณ กดเพื่อคำนวณ` : undefined}
        >
          <IcRefresh size={15} />
          คำนวณใหม่
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => copy(rows.map(([k, l]) => `${l}: ${val(k)}`).join("\n"), "ค่า hash ทั้งหมด")}
        >
          <IcCopy size={14} />
          คัดลอกทั้งหมด
        </button>
        <button
          type="button"
          className={"btn btn-sm " + (h.sha256 && saveSt !== "saving" ? "btn-ghost" : "btn-wait")}
          aria-disabled={!h.sha256 || saveSt === "saving" || undefined}
          title={
            !h.sha256
              ? "ติ๊ก SHA-256 แล้วคำนวณใหม่ก่อน"
              : saveSt === "saving"
                ? "กำลังบันทึก รอสักครู่"
                : settings?.hashSaveAsk !== false
                  ? "เลือกที่บันทึก ตั้งให้บันทึกข้างไฟล์หนังทันทีได้ในหน้าตั้งค่า"
                  : "บันทึกข้างไฟล์หนัง ตั้งให้ถามที่บันทึกได้ในหน้าตั้งค่า"
          }
          onClick={() => saveHash()}
          data-hash-save
        >
          <Keep
            icon={saveSt === "done" ? <IbTick size={15} /> : <IbSave size={15} />}
            all={["บันทึกเป็นไฟล์ .sha256", "กำลังบันทึก…", "บันทึกแล้ว"]}
          >
            {saveSt === "saving" ? "กำลังบันทึก…" : saveSt === "done" ? "บันทึกแล้ว" : "บันทึกเป็นไฟล์ .sha256"}
          </Keep>
        </button>
      </div>
      <HashSaved hash={hash} />
      <HashPaste hash={hash} />
    </>
  );
}

/** บันทึกแล้วอยู่ที่ไหน หรือมีไฟล์ชื่อเดียวกันที่ค่าไม่ตรง */
function HashSaved({ hash }: { hash: HashState }) {
  const { saved, setSaved, saveHash, reveal } = hash;
  return (
    <>
      {saved && saved.status !== "conflict" && (
        <div className="small hashsaved" data-hash-saved={saved.status}>
          <span className="hs-path">
            {saved.status === "exists" ? "มีไฟล์ .sha256 ที่ค่าตรงกันอยู่แล้วที่ " : "บันทึกไว้ที่ "}
            <b>{saved.path}</b>
            {saved.status === "exists" ? " จึงไม่ได้สร้างไฟล์ซ้ำ" : ""}
          </span>
          <button type="button" className="btn btn-ghost btn-xs" onClick={() => reveal(saved.path)} data-hash-reveal>
            <IcFolder size={14} />
            เปิดโฟลเดอร์
          </button>
        </div>
      )}
      {saved?.status === "conflict" && (
        <div className="stat warn" data-hash-conflict>
          <CardIcon kind="warn" />
          <div>
            <b>มีไฟล์ชื่อนี้อยู่แล้ว แต่ค่าในไฟล์ไม่ตรงกับที่คำนวณได้</b>
            {/* เนื้อความย่อหน้าเดียว ที่อยู่ไฟล์อยู่ในประโยค ไม่แยกบรรทัด (กฎแบ่งบรรทัด CLAUDE.md) */}
            <div>
              ไฟล์เดิม <span className="hs-file">{saved.path}</span>{" "}
              <Phr>{"ไม่ถูกเขียนทับ  จะบันทึกเป็นชื่อใหม่ต่อท้ายด้วย (2) ก็ได้"}</Phr>
            </div>
            <div className="minirow">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => saveHash(true, saved.target)}
                data-hash-newname
              >
                <IbSave size={15} />
                บันทึกเป็นชื่อใหม่
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => reveal(saved.path)}>
                <IcFolder size={14} />
                เปิดโฟลเดอร์
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSaved(null)}>
                ยกเลิก
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
