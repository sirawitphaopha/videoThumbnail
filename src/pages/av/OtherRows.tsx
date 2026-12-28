/* แถวไฟล์แนบ Chapter กับแถวแยกแบบ gMKVExtractGUI ต่อท้ายแถวแทร็กในตารางของหน้าเสียงและซับ (แบ่งไฟล์ BUGS ข้อ 1294) */
import { Swap } from "../../components/icons";
import { Check as LuCheck, File as LuFile, Image as LuImage, List as LuList } from "lucide-react";
import InfoTip from "../../components/InfoTip";
import { kb } from "../../lib/popup";
import { FtChip } from "../../lib/ftypes";
import { BUSY, DtLine } from "./parts";
import type { AvCtx } from "./avCtx";

export default function OtherRows({ pg }: { pg: AvCtx }) {
  const { av, goSlot, method, output, postOpen, setChapOpen, trackPicks, working, xExtra, xOthers, xToggle } = pg;
  return (
    <>
      {/* ไฟล์แนบกับบทของหนังเป็นแถวในตาราง ติ๊กแยกจากแถวนั้นได้ (BUGS ข้อ 35 ต่อ พี่กันสั่ง 12 พ.ย. 2569 "เราอยากให้เเถว cover มันเเสดงที่เเทร็กเลย เเละ extrack ออกจากจุดนั้นได้เลย")
                เดิมอยู่ในการ์ดไฟล์แนบและบทใต้การ์ดวิธี · ตอนรวมแถวบอกว่าติดไปกับไฟล์ใหม่ตามเดิม ปกบอกให้ไปจัดการที่ช่องโปสเตอร์ */}
      {xOthers.map((x) => {
        const xMode = method === "extract";
        const on = av.xPick.includes(x.key);
        const why = x.item ? undefined : "ชิ้นนี้แยกเป็นไฟล์ไม่ได้";
        const row = (k: string) => x.s.rows.find((r) => r[0] === k)?.[1] ?? "";
        const isMenu = x.s.kind === "menu";
        const mime = row("MIME type"),
          img = mime.startsWith("image/");
        const isCover = img && /^(small_)?cover/i.test(x.label);
        const land = isCover && /cover_land/i.test(x.label);
        const slotName = land ? "ปกนอน" : "ปกตั้ง";
        const go = !xMode && isCover ? () => goSlot(land ? "cover_land" : "cover") : undefined;
        const chip = isMenu ? "XML" : (x.s.ext ?? "").toUpperCase() || "ไฟล์";
        const title = isMenu ? "Chapter ของหนัง" : isCover ? `${slotName} ${x.label}` : x.label;
        const what = xMode
          ? isMenu
            ? `แยกเป็นไฟล์ .${x.item?.ext ?? "xml"} ที่เปิดในโปรแกรมทำบทได้`
            : "ชื่อไฟล์ที่ได้ต่อท้ายชื่อหนัง"
          : isMenu
            ? "Chapter ติดไปกับไฟล์ใหม่ตามเดิม"
            : isCover
              ? `กดเพื่อไปที่ช่อง${slotName}ของโปสเตอร์ข้างล่าง`
              : // MP4 เก็บไฟล์แนบไม่ได้ ฝั่ง Rust ข้ามแล้วบอกหลังรวมเท่านั้น (AUDIT ข้อ 96)
                output === "mp4"
                ? "MP4 เก็บไฟล์แนบไม่ได้ ไฟล์นี้จะไม่ติดไป"
                : "ติดไปกับไฟล์ใหม่ตามเดิม";
        const dims = row("Dimensions").replace(/ pixels?$/, "");
        const pills = [
          <span key="a" className="tpill in">
            ในไฟล์
          </span>,
          xMode && x.item ? <span key="x" className="tpill conv">{`แยกเป็น .${x.item.ext}`}</span> : null,
        ].filter(Boolean);
        return (
          <div
            key={x.key}
            role="listitem"
            className={"trk xrow" + (xMode ? " xmode" : "") + (go ? " xgo" : "") + (go && postOpen ? " sel" : "")}
            data-xother={x.key}
            data-kind={isMenu ? "menu" : "attachment"}
            onClick={go}
            title={go ? `ไปที่ช่อง${slotName}ของโปสเตอร์` : undefined}
            tabIndex={go ? 0 : undefined}
            onKeyDown={
              go
                ? (e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      go();
                    }
                  }
                : undefined
            }
          >
            <div className={"mv" + (xMode ? " xpick" : "")} onClick={(e) => e.stopPropagation()}>
              {xMode && (
                <span
                  className={"chk" + (why ? " off" : "")}
                  aria-checked={on}
                  aria-disabled={!!why || undefined}
                  aria-label={`เลือก ${title} เพื่อแยกเป็นไฟล์`}
                  title={why}
                  {...kb(() => {
                    if (!why) xToggle(x.key);
                  })}
                  role="checkbox"
                  data-xpick={x.key}
                >
                  <span className={"cbx " + (on ? "on" : "off")}>
                    {on && (
                      <Swap
                        L={LuCheck}
                        c={
                          <svg
                            width="11"
                            height="11"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="#fff"
                            strokeWidth="4"
                            aria-hidden="true"
                          >
                            <path d="M5 12.5l4.5 4.5L19 7.5" />
                          </svg>
                        }
                      />
                    )}
                  </span>
                </span>
              )}
            </div>
            <span className="kind x" aria-hidden="true">
              {isMenu ? (
                <Swap
                  L={LuList}
                  c={
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
                    </svg>
                  }
                />
              ) : img ? (
                <Swap
                  L={LuImage}
                  c={
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <rect x="3" y="4" width="18" height="16" rx="2" />
                      <circle cx="9" cy="10" r="2" />
                      <path d="M21 17l-5-5-9 8" />
                    </svg>
                  }
                />
              ) : (
                <Swap
                  L={LuFile}
                  c={
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <path d="M14 3H6a2 2 0 00-2 2v14a2 2 0 002 2h12a2 2 0 002-2V9z" />
                      <path d="M14 3v6h6" />
                    </svg>
                  }
                />
              )}
            </span>
            <div>
              <FtChip name={chip} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div className="nm">{title}</div>
              <div className="dt">
                <DtLine
                  parts={[
                    ...pills,
                    isMenu ? "Chapter ของหนัง" : img ? (dims ? `รูป ${dims}` : "รูป") : "ไฟล์แนบ",
                    row("Size"),
                  ].filter(Boolean)}
                />
              </div>
            </div>
            {/* ประโยคอธิบายอยู่ในช่องว่างของคอลัมน์ภาษาถึงแปลง แถวสูงเท่าแถวแทร็ก ไม่ตกบรรทัดที่สาม
                      แถวบทของหนังตอนรวม มีปุ่มดูและแก้บทในช่องแปลง (BUGS ข้อ 99) */}
            {isMenu && method === "merge" ? (
              <>
                <span className="small xnote" style={{ gridColumn: "5 / 8" }} data-chapnote>
                  {av.chapters
                    ? av.chapters.length
                      ? `แก้ Chapter แล้ว ${av.chapters.length} อัน จะลงไฟล์ใหม่ตอนรวม`
                      : "ลบ Chapter หมดแล้ว ไฟล์ใหม่จะไม่มี Chapter"
                    : what}
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm trk-actbtn"
                  style={{ gridColumn: "8" }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setChapOpen(true);
                  }}
                  aria-disabled={working || undefined}
                  title={working ? BUSY : "เปิดรายการ Chapter ดูเวลาและชื่อ แก้ เพิ่ม หรือลบ"}
                  data-chapopen
                >
                  <Swap
                    L={LuList}
                    c={
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        aria-hidden="true"
                      >
                        <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
                      </svg>
                    }
                  />
                  ดูและแก้ Chapter
                </button>
              </>
            ) : (
              <span className="small xnote" style={{ gridColumn: "5 / 9" }}>
                {what}
              </span>
            )}
            <div className="avacts" />
          </div>
        );
      })}
      {method === "extract" &&
        xExtra.map((x) => {
          const on = av.xPick.includes(x.key);
          const why = x.kind === "timestamps" && !trackPicks.length ? "ติ๊กแทร็กภาพ เสียง หรือซับก่อน" : undefined;
          return (
            <div key={x.key} role="listitem" className="trk xrow xmode" data-xextra={x.key} data-kind="menu">
              <div className="mv xpick" onClick={(e) => e.stopPropagation()}>
                <span
                  className={"chk" + (why ? " off" : "")}
                  aria-checked={on}
                  aria-disabled={!!why || undefined}
                  aria-label={`เลือก ${x.title} เพื่อแยกเป็นไฟล์`}
                  title={why}
                  {...kb(() => {
                    if (!why) xToggle(x.key);
                  })}
                  role="checkbox"
                  data-xpick={x.key}
                >
                  <span className={"cbx " + (on ? "on" : "off")}>
                    {on && (
                      <Swap
                        L={LuCheck}
                        c={
                          <svg
                            width="11"
                            height="11"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="#fff"
                            strokeWidth="4"
                            aria-hidden="true"
                          >
                            <path d="M5 12.5l4.5 4.5L19 7.5" />
                          </svg>
                        }
                      />
                    )}
                  </span>
                </span>
              </div>
              <span className="kind x" aria-hidden="true">
                <Swap
                  L={LuFile}
                  c={
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <path d="M14 3H6a2 2 0 00-2 2v14a2 2 0 002 2h12a2 2 0 002-2V9z" />
                      <path d="M14 3v6h6" />
                    </svg>
                  }
                />
              </span>
              <div>
                <FtChip name={x.chip} />
              </div>
              <div style={{ minWidth: 0 }}>
                <div className="nm">
                  {x.title} <InfoTip title={x.title} tip={x.tip} />
                </div>
                <div className="dt">
                  <DtLine
                    parts={[
                      <span key="a" className="tpill in">
                        ในไฟล์
                      </span>,
                      <span key="x" className="tpill conv">{`แยกเป็น .${x.ext}`}</span>,
                    ]}
                  />
                </div>
              </div>
              <span className="small xnote" style={{ gridColumn: "5 / 9" }}>
                {x.what}
              </span>
              <div className="avacts" />
            </div>
          );
        })}
    </>
  );
}
