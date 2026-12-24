/* แถวหนึ่งข้อของหัวข้อการเล่นวิดีโอในหน้าตั้งค่า ใช้ใน SetVideo.tsx กับ SetVideoPlay.tsx */
import { Phr } from "../../components/ui";

export const row = (key: string, label: React.ReactNode, note: string, ctl: React.ReactNode) => (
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
