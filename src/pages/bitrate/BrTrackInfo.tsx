/* รายการข้อมูลของแทร็กในแผงซ้าย เสียงกับวิดีโอใช้คนละชุดแถว
   แยกจาก BrPlot.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 844) เนื้อโค้ดเดิม */
import type { BrOpenCtx } from "./brCtx";
import { NA, chTxt, codecName, colorTxt, fmtName, mb, rate, scanTxt } from "./common";

type Info = NonNullable<BrOpenCtx["info"]>;

/** แทร็กเสียงใช้ชื่อแถวแบบหน้ากราฟเสียง */
export function AudioInfo({ info }: { info: Info }) {
  return (
    <dl className="brn-kv" data-brnaudioinfo>
      <dt>Codec</dt>
      <dd>
        {codecName(info.codec)}
        {info.profile ? <span className="small"> {info.profile}</span> : null}
      </dd>
      <dt>Channels</dt>
      <dd>
        {chTxt(info.channels)}
        <span className="small">
          {" "}
          ({info.channels} {info.channels === 1 ? "channel" : "channels"})
        </span>
      </dd>
      <dt>Sample rate</dt>
      <dd>{info.sample_rate ? `${+(info.sample_rate / 1000).toFixed(1)} kHz` : NA}</dd>
      <dt>Bit depth</dt>
      <dd>{info.bit_depth ? `${info.bit_depth}-bit` : NA}</dd>
      <dt>ภาษา</dt>
      <dd>{info.lang || NA}</dd>
      <dt>ชนิดไฟล์</dt>
      <dd>{fmtName(info.format)}</dd>
      <dt>ขนาดไฟล์</dt>
      <dd>{mb(info.size)}</dd>
      <dt>บิตเรตในไฟล์</dt>
      <dd title="บิตเรตที่ไฟล์เขียนไว้ เทียบกับค่าเฉลี่ยที่วัดได้จริงข้างบน">
        {info.stream_bitrate ? rate(info.stream_bitrate / 1000) : NA}
      </dd>
      <dt>แทร็ก</dt>
      <dd>
        {`เสียง ${Number(info.track.slice(1)) + 1} จาก ${info.audio}`}
        {info.video ? <span className="small"> และมีวิดีโอด้วย</span> : null}
      </dd>
    </dl>
  );
}

/** ชื่อแถวอยู่ครบเสมอ ยังไม่มีข้อมูลหรืออ่านไม่ได้ขึ้น – */
export function VideoInfo({ info }: { info: BrOpenCtx["info"] }) {
  return (
    <dl className="brn-kv">
      <dt>Codec</dt>
      <dd>
        {info ? (
          <>
            {codecName(info.codec)}
            {info.profile ? <span className="small"> {info.profile}</span> : null}
          </>
        ) : (
          NA
        )}
      </dd>
      <dt>ขนาดภาพ</dt>
      <dd>
        {info ? (
          <>
            {info.width} × {info.height}
            {scanTxt(info.field_order) ? <span className="small"> {scanTxt(info.field_order)}</span> : null}
          </>
        ) : (
          NA
        )}
      </dd>
      <dt>ความลึกสี</dt>
      <dd>
        {info && info.bit_depth ? (
          <>
            {info.bit_depth} บิต<span className="small"> ({info.pix_fmt})</span>
          </>
        ) : (
          NA
        )}
      </dd>
      <dt>มาตรฐานสี</dt>
      <dd>{info && colorTxt(info) ? colorTxt(info) : NA}</dd>
      <dt>Frame rate</dt>
      <dd>{info ? `${+info.fps.toFixed(3)} fps` : NA}</dd>
      <dt>ชนิดไฟล์</dt>
      <dd>{info ? fmtName(info.format) : NA}</dd>
      <dt>ขนาดไฟล์</dt>
      <dd>{info ? mb(info.size) : NA}</dd>
      <dt>บิตเรตในไฟล์</dt>
      <dd title="บิตเรตที่ไฟล์เขียนไว้ เทียบกับค่าเฉลี่ยที่วัดได้จริงข้างบน">
        {info && info.stream_bitrate ? rate(info.stream_bitrate / 1000) : NA}
      </dd>
      <dt>แทร็ก</dt>
      <dd>{info ? `วิดีโอ ${info.video} เสียง ${info.audio}` : NA}</dd>
    </dl>
  );
}
