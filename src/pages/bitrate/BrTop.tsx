/* แถบไฟล์กับชุดสีของหน้าบิตเรต (แยกจาก BrControls.tsx BUGS ข้อ 1194) */
import { ChevronLeft as LuChevronLeft } from "lucide-react";
import type { BrOpenCtx } from "./brCtx";
import { IbStop, IcBitrate, IcFile, IcRefresh, Swap } from "../../components/icons";
import { thumbUrl } from "../../lib/api";
import { BV, chTxt, clock, codecName, fmtName, mb } from "./common";
import Dropdown from "../../components/Dropdown";
import { PadCustom } from "../../components/ColorPick";

/** แถบไฟล์ กลับหน้ารวม ชื่อไฟล์ และปุ่มหยุด */
export function BrTop({ pg, path }: { pg: BrOpenCtx; path: string }) {
  const { home, th, name, info, audio, err, open, modeSel, pick, running, stop } = pg;
  return (
    <div className="agtop">
      <button type="button" className="btn btn-ghost" onClick={home} title="กลับหน้ารวม ดูไฟล์ที่เปิดล่าสุด" data-brnhome>
        <Swap
          L={LuChevronLeft}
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
              aria-hidden="true"
            >
              <path d="M15 18l-6-6 6-6" />
            </svg>
          }
        />
        หน้ารวม
      </button>
      <div className="fchip">
        {th ? (
          <img className="fthumb" src={thumbUrl(th) ?? ""} alt="" />
        ) : (
          <div className="fnote brn-fnote">
            <IcBitrate size={22} />
          </div>
        )}
        <div style={{ minWidth: 0 }}>
          <div className="nm" title={path}>
            {name.replace(/\.[^.]+$/, "")}
            <span className="ext">{name.match(/\.[^.]+$/)?.[0] ?? ""}</span>
          </div>
          <div className="meta">
            {info ? (
              (audio
                ? [
                    codecName(info.codec),
                    chTxt(info.channels),
                    `${+(info.sample_rate / 1000).toFixed(1)} kHz`,
                    fmtName(info.format),
                    mb(info.size),
                    `ยาว ${clock(info.duration)}`,
                  ]
                : [
                    codecName(info.codec),
                    `${info.width} × ${info.height}`,
                    `${+info.fps.toFixed(3)} fps`,
                    fmtName(info.format),
                    mb(info.size),
                    `ยาว ${clock(info.duration)}`,
                  ]
              ).join(", ")
            ) : err ? (
              <span className="brn-err">อ่านไฟล์นี้ไม่ได้</span>
            ) : (
              "กำลังอ่านข้อมูลไฟล์…"
            )}
          </div>
        </div>
      </div>
      {/* สลับแทร็กแบบหน้ากราฟเสียง (พี่กันสั่ง 10 พ.ย. 2569 "ไฟล์ที่มีหลายเสียง สามารถกดเลือกดูข้อมูลอื่นได้") */}
      {info && info.tracks.length > 1 && (
        <span data-brntrack>
          <Dropdown
            label="แทร็ก"
            value={info.track}
            onChange={(v) => void open(path, modeSel, false, v)}
            options={info.tracks.map((t) => ({ value: t.id, label: t.label }))}
          />
        </span>
      )}
      <button type="button" className="btn btn-ghost" onClick={pick} data-brnopen>
        <IcFile size={16} />
        เปิดไฟล์อื่น
      </button>
      {running ? (
        <button type="button" className="btn btn-ghost" onClick={stop} data-brnstop>
          <IbStop size={16} />
          หยุดอ่าน
        </button>
      ) : (
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => void open(path, modeSel, true)}
          title="อ่านไฟล์ใหม่ทั้งไฟล์ (F5)"
          data-brnreload
        >
          <IcRefresh size={16} />
          อ่านใหม่
        </button>
      )}
    </div>
  );
}

/** ชุดสีกราฟกับสีกำหนดเอง */
export function BrColors({ pg }: { pg: BrOpenCtx }) {
  const { pal, setPal, custom, palSnap, setPalSnap, setCustom } = pg;
  return (
    <div className="sws brn-pal" role="group" aria-label="ชุดสีกราฟ" data-keepcolor data-brnpal>
      <button
        type="button"
        className={"sw" + (pal === "tone" ? " on" : "")}
        aria-pressed={pal === "tone"}
        aria-label="สีตามโทนของโปรแกรม"
        title="สีตามโทนของโปรแกรม เปลี่ยนโทนในหน้าตั้งค่าแล้วกราฟเปลี่ยนตาม"
        onClick={() => setPal("tone")}
        data-pal="tone"
        style={{ background: "linear-gradient(135deg, var(--accent-soft), var(--accent) 60%, var(--accent-d))" }}
      />
      <button
        type="button"
        className={"sw" + (pal === "bv" ? " on" : "")}
        aria-pressed={pal === "bv"}
        aria-label="สีแบบ Bitrate Viewer"
        title="สีแบบโปรแกรม Bitrate Viewer แท่งม่วงฟ้า ส่วนเหนือค่าเฉลี่ยสีชมพู"
        onClick={() => setPal("bv")}
        data-pal="bv"
        style={{ background: `linear-gradient(135deg, ${BV.lo0}, ${BV.lo1} 55%, ${BV.hi1})` }}
      />
      <PadCustom
        pad={custom}
        what="สีกราฟ"
        custom={pal === "custom"}
        panelStyle={{ left: "auto", right: 0, zIndex: 30 }}
        oldColor={palSnap?.color}
        onOpen={() => setPalSnap({ pal, color: custom })}
        onOk={() => setPal("custom")}
        onCancel={() => {
          const sn = palSnap;
          if (sn) {
            setPal(sn.pal);
            setCustom(sn.color);
          }
        }}
        onPad={(cl) => {
          setCustom(cl);
          setPal("custom");
        }}
        trigger={(open, toggle) => (
          <button
            type="button"
            className={"sw sw-custom" + (pal === "custom" ? " on" : "")}
            aria-expanded={open}
            aria-label="สีกำหนดเอง"
            title="สีกำหนดเอง เลือกสีเดียว โปรแกรมใช้สีนั้นทั้งกราฟ"
            onClick={toggle}
            data-pal="custom"
            style={{
              padding: 2,
              background: `linear-gradient(${custom}, ${custom}) content-box, linear-gradient(white, white) padding-box, conic-gradient(#e0457b,#f0a23b,#e8d23a,#4cc38a,#3b8fe0,#8a5ae0,#e0457b) border-box`,
            }}
          />
        )}
      />
    </div>
  );
}
