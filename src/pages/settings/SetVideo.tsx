/* หัวข้อการเล่นวิดีโอในหน้าตั้งค่า ค่าของหน้าดูหนัง (BUGS ข้อ 256 พี่กันบอก "มีแทบเล่นเสียง ยังไม่มีเล่นวิดีโอเลย" แล้วสั่ง "ทำเลย" ทั้ง 10 ข้อ)
   ① ภาษาเสียง ② ภาษาซับหรือปิดซับ ③ เล่นต่อจากที่ดูค้าง ④ ความดังตั้งต้น ⑤ ข้ามทีละกี่วินาที ⑥ ความเร็วตั้งต้น
   ⑦ ถอดรหัสด้วยการ์ดจอ ⑧ หนัง HDR ⑨ ขนาดซับ ⑩ พอดีจอหรือเต็มจอ · ค่าอยู่ lib/watchPrefs.ts มีผลตอนเปิดหนังเรื่องถัดไป
   ⑪ แถบฉากบนเส้นเวลา มีผลทันที (BUGS ข้อ 1112) · ⑫ ข้ามเพลงเปิดเพลงปิด มีผลทันที (BUGS ข้อ 1185)
   เรียงแนวแบบหัวข้อซับไตเติล (BUGS ข้อ 248.1) กลุ่มปุ่มกับดรอปดาวน์แนว 260 หรือ 391 จุดจากขอบขวา */
import SecCard from "./SecCard";
import Dropdown from "../../components/Dropdown";
import InfoTip from "../../components/InfoTip";
import { Phr, Seg } from "../../components/ui";
import { inApp, introApi } from "../../lib/api";
import type { Tip } from "../../lib/codecAdv";
import { setWatchPrefs, useWatchPrefs, WATCH_LANGS } from "../../lib/watchPrefs";
import type { SetOpen } from "./setCtx";
import { tip } from "../../lib/tips";

const HDR_TIP: Tip = tip("SetVideo.HDR_TIP");
const HW_TIP: Tip = tip("SetVideo.HW_TIP");
const SONG_TIP: Tip = tip("SetVideo.SONG_TIP");

export default function SetVideo({ pg }: { pg: SetOpen }) {
  const vp = useWatchPrefs();
  const row = (key: string, label: React.ReactNode, note: string, ctl: React.ReactNode) => (
    <div className="setrow" data-vid-row={key}>
      <div className="lbl">
        {label}
        <span className="small">
          <Phr>{note}</Phr>
        </span>
      </div>
      <span className="subctl">{ctl}</span>
    </div>
  );
  const langDd = (k: "alang" | "slang", label: string) => (
    <Dropdown
      label={label}
      value={vp[k]}
      onChange={(v) => setWatchPrefs({ [k]: v })}
      options={WATCH_LANGS.map((l) => ({ value: l.value, label: l.label }))}
    />
  );
  return (
    <SecCard id="video" sec={pg.sec}>
      <h3>การเล่นวิดีโอ</h3>
      <div className="small" style={{ marginBottom: 6 }}>
        <Phr>ค่าของหน้าดูหนัง มีผลตอนเปิดหนังเรื่องถัดไป ค่าตั้งต้นเท่าที่หน้าดูหนังทำมาเดิม</Phr>
      </div>

      <h4 className="imghead">เสียงและซับ</h4>
      {row(
        "alang",
        "ภาษาเสียงที่เลือกก่อน",
        "ไฟล์มีหลายแทร็ก ตัวเล่นเลือกภาษานี้ก่อน ไม่มีภาษานี้ใช้แทร็กที่ไฟล์ตั้งไว้",
        langDd("alang", "ภาษาเสียงที่เลือกก่อน"),
      )}
      {row("slang", "ภาษาซับที่เลือกก่อน", "เลือกภาษานี้ก่อนทั้งซับในไฟล์และซับที่จับคู่ไว้", langDd("slang", "ภาษาซับที่เลือกก่อน"))}
      {row(
        "suboff",
        "ซับตอนเปิดหนัง",
        "ปิดซับไว้ก่อน แล้วเปิดเองจากเมนูคลิกขวาได้",
        <Seg
          small
          label="ซับตอนเปิดหนัง"
          value={vp.subOff ? "off" : "on"}
          onChange={(v) => setWatchPrefs({ subOff: v === "off" })}
          options={[
            { value: "on", label: "เปิดซับ" },
            { value: "off", label: "ปิดซับไว้ก่อน" },
          ]}
        />,
      )}
      {row(
        "subscale",
        "ขนาดซับ",
        "ขนาดซับตัวหนังสือที่ตัวเล่นแสดง ซับภาพไม่เปลี่ยน",
        <Seg
          small
          label="ขนาดซับ"
          value={String(vp.subScale)}
          onChange={(v) => setWatchPrefs({ subScale: Number(v) })}
          options={[0.75, 1, 1.25, 1.5, 2].map((n) => ({ value: String(n), label: n === 1 ? "ปกติ" : `${n} เท่า` }))}
        />,
      )}

      <h4 className="imghead">การเล่น</h4>
      {row(
        "resume",
        "เปิดเรื่องเดิม",
        "เล่นต่อจากที่ดูค้าง ดูจบแล้วเปิดใหม่เริ่มต้นเรื่อง",
        <Seg
          small
          label="เปิดเรื่องเดิม"
          value={vp.resume ? "on" : "off"}
          onChange={(v) => setWatchPrefs({ resume: v === "on" })}
          options={[
            { value: "on", label: "ดูต่อจากที่ค้าง" },
            { value: "off", label: "เริ่มต้นเรื่อง" },
          ]}
        />,
      )}
      {row(
        "volume",
        "ความดังตอนเปิดหนัง",
        "ใช้ความดังล่าสุดหรือตั้งค่าเดียวทุกเรื่อง",
        <Seg
          small
          label="ความดังตอนเปิดหนัง"
          value={String(vp.volume)}
          onChange={(v) => setWatchPrefs({ volume: Number(v) })}
          options={[
            { value: "-1", label: "ล่าสุด" },
            { value: "50", label: "50%" },
            { value: "75", label: "75%" },
            { value: "100", label: "100%" },
            { value: "130", label: "130%" },
          ]}
        />,
      )}
      {row(
        "seek",
        "Shift กับลูกศรซ้ายขวา",
        "ข้ามไปข้างหน้าหรือย้อนกลับทีละกี่วินาที ลูกศรอย่างเดียวเดินทีละเฟรมเหมือนเดิม",
        <Seg
          small
          label="ข้ามทีละกี่วินาที"
          value={String(vp.seekSec)}
          onChange={(v) => setWatchPrefs({ seekSec: Number(v) })}
          options={[5, 10, 15, 30, 60].map((n) => ({ value: String(n), label: n === 60 ? "1 นาที" : `${n} วินาที` }))}
        />,
      )}
      {row(
        "speed",
        "ความเร็วตอนเปิดโปรแกรม",
        "เปลี่ยนระหว่างดูได้จากเมนูคลิกขวา ความเร็วที่เปลี่ยนค้างข้ามเรื่องจนปิดโปรแกรม",
        <Seg
          small
          label="ความเร็วตอนเปิดโปรแกรม"
          value={String(vp.speed)}
          onChange={(v) => setWatchPrefs({ speed: Number(v) })}
          options={[0.5, 1, 1.25, 1.5, 2].map((n) => ({ value: String(n), label: n === 1 ? "ปกติ" : `${n} เท่า` }))}
        />,
      )}
      {row(
        "scenemarks",
        "แถบฉากบนเส้นเวลา",
        "แถบสีเหนือเส้นเวลาบอกฉากที่จำไว้ กดแล้วไปต้นฉาก เปลี่ยนแล้วเห็นผลทันที",
        <Seg
          small
          label="แถบฉากบนเส้นเวลา"
          value={vp.sceneMarks ? "on" : "off"}
          onChange={(v) => setWatchPrefs({ sceneMarks: v === "on" })}
          options={[
            { value: "on", label: "แสดง" },
            { value: "off", label: "ซ่อน" },
          ]}
        />,
      )}

      {row(
        "songs",
        <span>
          เพลงเปิดเพลงปิดของอนิเมะ <InfoTip title="เพลงเปิดเพลงปิดของอนิเมะ" tip={SONG_TIP} />
        </span>,
        "ขึ้นปุ่มข้ามตอนหนังเล่นถึงเพลง หรือให้ข้ามเองทุกตอน เปลี่ยนแล้วเห็นผลทันที",
        <Seg
          small
          label="เพลงเปิดเพลงปิดของอนิเมะ"
          value={vp.songs}
          onChange={(v) => {
            setWatchPrefs({ songs: v });
            // ปิดแล้วเลิกอ่านเสียงของตอนที่ยังรอในโฟลเดอร์ด้วย
            if (v === "off" && inApp) void introApi.stop().catch(() => {});
          }}
          options={[
            { value: "button", label: "ขึ้นปุ่มข้าม" },
            { value: "auto", label: "ข้ามให้เอง" },
            { value: "off", label: "ไม่หา" },
          ]}
        />,
      )}

      <h4 className="imghead">ภาพ</h4>
      {row(
        "hwdec",
        <span>
          ถอดรหัสด้วยการ์ดจอ <InfoTip title="ถอดรหัสด้วยการ์ดจอ" tip={HW_TIP} />
        </span>,
        "เปิดไว้เครื่องเย็นกว่า ภาพเพี้ยนกับไฟล์ไหนลองปิด",
        <Seg
          small
          label="ถอดรหัสด้วยการ์ดจอ"
          value={vp.hwdec ? "on" : "off"}
          onChange={(v) => setWatchPrefs({ hwdec: v === "on" })}
          options={[
            { value: "on", label: "เปิด" },
            { value: "off", label: "ปิด" },
          ]}
        />,
      )}
      {row(
        "hdr",
        <span>
          หนัง HDR <InfoTip title="หนัง HDR" tip={HDR_TIP} />
        </span>,
        "แปลงเป็นภาพปกติให้จอทั่วไป หรือส่ง HDR ให้จอ HDR",
        <Seg
          small
          label="หนัง HDR"
          value={vp.hdrPass ? "pass" : "map"}
          onChange={(v) => setWatchPrefs({ hdrPass: v === "pass" })}
          options={[
            { value: "map", label: "แปลงเป็นภาพปกติ" },
            { value: "pass", label: "ส่ง HDR ให้จอ" },
          ]}
        />,
      )}
      {row(
        "fill",
        "ภาพในกรอบ",
        "พอดีกรอบเห็นภาพครบมีขอบดำ หรือเต็มกรอบตัดขอบภาพออกบางส่วน",
        <Seg
          small
          label="ภาพในกรอบ"
          value={vp.fill ? "fill" : "fit"}
          onChange={(v) => setWatchPrefs({ fill: v === "fill" })}
          options={[
            { value: "fit", label: "พอดีกรอบ" },
            { value: "fill", label: "เต็มกรอบ" },
          ]}
        />,
      )}
    </SecCard>
  );
}
