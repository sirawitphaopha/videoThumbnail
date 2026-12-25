/* แถวซ้อมก่อนแปลงทั้งเรื่อง ในหน้าตั้งค่าหัวข้อตัวเข้ารหัสวิดีโอ (BUGS ข้อ 1212 · AUDIT encode ข้อ 104) · ตัวซ้อมอยู่ vencode/rehearsal.rs */
import InfoTip from "../../components/InfoTip";
import { Phr, Switch } from "../../components/ui";
import { ENCODE_SET_DEFAULT } from "../../lib/api";
import { useSettings } from "../../lib/settings";
import { tip } from "../../lib/tips";

export default function RehearseRow() {
  const { settings, update } = useSettings(),
    encode = settings?.encode ?? ENCODE_SET_DEFAULT,
    on = encode.rehearse ?? true;
  return (
    <div className="setrow" data-enc-rehearse={on ? "on" : "off"}>
      <div className="lbl">
        <span>
          ซ้อมก่อนแปลงทั้งเรื่อง <InfoTip title="ซ้อมก่อนแปลงทั้งเรื่อง" tip={tip("encode.rehearse")} />
        </span>
        <span className="small">
          <Phr>ลองแปลงสองวินาทีกลางเรื่องให้ครบทุกขั้น ผ่านแล้วจึงเริ่มของจริง</Phr>
        </span>
      </div>
      <Switch
        on={on}
        label="ซ้อมก่อนแปลงทั้งเรื่อง"
        onChange={(rehearse) => void update({ encode: { ...encode, rehearse } })}
      />
    </div>
  );
}
