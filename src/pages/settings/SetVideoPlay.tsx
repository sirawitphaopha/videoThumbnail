/* กลุ่มการเล่นของหัวข้อการเล่นวิดีโอ ดูต่อ ความดัง ข้าม ความเร็ว แถบฉาก และเพลงเปิดเพลงปิดของอนิเมะ (แยกจาก SetVideo.tsx BUGS ข้อ 1185) */
import InfoTip from "../../components/InfoTip";
import { Seg } from "../../components/ui";
import { inApp, introApi } from "../../lib/api";
import type { Tip } from "../../lib/codecAdv";
import { setWatchPrefs, useWatchPrefs } from "../../lib/watchPrefs";
import { row } from "./vidRow";
import { tip } from "../../lib/tips";

const SONG_TIP: Tip = tip("SetVideo.SONG_TIP");

export default function SetVideoPlay() {
  const vp = useWatchPrefs();
  return (
    <>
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
        "ลูกศรซ้ายขวา",
        "ข้ามไปข้างหน้าหรือย้อนกลับทีละกี่วินาที กด Ctrl ด้วยเดินทีละเฟรม กด Shift ด้วยไป keyframe",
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
    </>
  );
}
