/* หน้าต่างคิวอัตโนมัติ เฝ้าโฟลเดอร์ คำสั่งเมื่อเสร็จ ชื่อไฟล์ และบรรทัดคำสั่ง (แผน encode ชั้น 5.4) */
import { useState } from "react";
import Dialog from "../../../components/Dialog";
import { IbCross, IcFolder } from "../../../components/icons";
import { IcFlag, IcRobot, IcTerminal, IcWords } from "../../../components/icons/encode";
import { Phr, Seg, Skel } from "../../../components/ui";
import "../../../styles/encode/auto.css";
import { marked, titled } from "../marks";
import type { EncodePg } from "../useEncodePage";
import AfterCommandTab from "./AfterCommandTab";
import FoldersTab from "./FoldersTab";
import LineTab from "./LineTab";
import NameTab from "./NameTab";
import { useAuto } from "./useAuto";

type Tab = "folders" | "command" | "name" | "line";

export default function AutoDialog({ pg }: { pg: EncodePg }) {
  const [tab, setTab] = useState<Tab>("folders"),
    tools = useAuto(pg),
    close = () => pg.setDlg(null);
  return (
    <Dialog
      open
      width={760}
      height="min(620px, 84vh)"
      onClose={close}
      title={titled(<IcRobot size={17} />, "คิวอัตโนมัติ")}
      actions={
        <button type="button" className="btn btn-ghost" onClick={close}>
          <IbCross size={14} />
          ปิด
        </button>
      }
    >
      <div className="enc-dlg auto" data-enc-dlg="auto" data-auto-tab={tab}>
        <Seg
          label="เรื่องที่ตั้ง"
          value={tab}
          onChange={setTab}
          options={[
            { value: "folders", label: marked(<IcFolder size={13} />, "เฝ้าโฟลเดอร์") },
            { value: "command", label: marked(<IcFlag size={13} />, "เมื่อเสร็จ") },
            { value: "name", label: marked(<IcWords size={13} />, "ชื่อไฟล์") },
            { value: "line", label: marked(<IcTerminal size={13} />, "บรรทัดคำสั่ง") },
          ]}
        />
        {tools.failed ? (
          <p className="enc-dlgbad" role="alert" data-auto-failed>
            <Phr>{tools.failed}</Phr>
          </p>
        ) : tab === "name" ? (
          <NameTab pg={pg} />
        ) : tab === "line" ? (
          <LineTab pg={pg} />
        ) : !tools.auto ? (
          <div className="auto-wait" aria-busy="true" data-auto-wait>
            <Skel w="100%" h={74} r={10} />
            <Skel w="100%" h={74} r={10} />
          </div>
        ) : tab === "folders" ? (
          <FoldersTab pg={pg} tools={tools} />
        ) : (
          <AfterCommandTab tools={tools} saved={tools.auto.command} />
        )}
      </div>
    </Dialog>
  );
}
