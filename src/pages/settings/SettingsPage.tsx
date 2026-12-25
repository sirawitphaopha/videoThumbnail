/* หน้า 4 ตั้งค่า (ต้นแบบบรรทัด 1002–1100 · สเปกข้อ 9 · ขั้น 7)
   ตั้งแล้วมีผลทันที ไม่ต้องกดบันทึก · สวิตช์ชมพู = เปิด · ค่าเก็บในไฟล์ค่าตั้งของโปรแกรมผ่าน set_settings (store.rs เขียนแบบปลอดภัยมีสำรอง)
   ค่าที่นี่คือค่าตั้งต้น ทุกครั้งที่ใส่โปสเตอร์หรือตรวจไฟล์ยังเปลี่ยนเฉพาะครั้งนั้นได้
   จัดโครงตามความหมาย 24 พ.ย. 2569 (BUGS ข้อ 155 ขั้น 8) ค่าอยู่ useSetBase useSetChecks ตัวจัดการค่าอยู่ setBits การ์ดอยู่ SetCards* เมนูหัวข้ออยู่ SetNav */
import "../../styles/av.css";
import { Skel } from "../../components/ui";
import { useSetBase } from "./useSetBase";
import { useSetChecks } from "./useSetChecks";
import { setBits } from "./setBits";
import SetNav from "./SetNav";
import SecCard, { SecGroup, WarmSections } from "./SecCard";
import ExeCard from "../encode/exe/ExeCard";
import RehearseRow from "../encode/RehearseRow";
import SetCardsFiles from "./SetCardsFiles";
import SetCardsLinkAv from "./SetCardsLinkAv";
import SetCardsShelf from "./SetCardsShelf";
import SetCardsMedia from "./SetCardsMedia";
import SetThanks from "./SetThanks";
import SetFonts from "./SetFonts";
import SetName from "./SetName";
import SetPageDialogs from "./SetPageDialogs";
import SetSubtitle from "./SetSubtitle";
import SetLines from "./lines/SetLines";
import SetKeys from "./keys/SetKeys";
import SetPlayback from "./SetPlayback";
import SetVideo from "./SetVideo";
import SetFrames from "./SetFrames";
import SetCtxMenus from "./SetCtxMenus";
import SetTips from "./tips/SetTips";
import SetAdultPages from "./SetAdultPages";
import SetAdultCovers from "./SetAdultCovers";
import SetKanji from "./kanji/SetKanji";
import SetSites from "./sites/SetSites";

export default function SettingsPage() {
  const c0 = useSetBase();
  const c1 = { ...c0, ...useSetChecks(c0) };
  const { settings } = c1;
  if (!settings)
    return (
      <div className="setwrap" aria-busy="true">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="setcard">
            <Skel w="40%" h={14} />
            <Skel w="90%" h={12} style={{ marginTop: 14 }} />
            <Skel w="70%" h={12} style={{ marginTop: 10 }} />
          </div>
        ))}
      </div>
    );

  const pg = { ...c1, ...setBits(c1) };
  return (
    <div className="setpage">
      <SetNav pg={pg} />
      <div className="setwrap" data-settings>
        <WarmSections>
          <SecGroup ids={["folders", "poster"]} sec={c1.sec}>
            <SetCardsFiles pg={pg} />
          </SecGroup>
          <SecGroup ids={["link", "av", "check"]} sec={c1.sec}>
            <SetCardsLinkAv pg={pg} />
          </SecGroup>
          <SecGroup ids={["tone", "shelf", "player", "tools", "log"]} sec={c1.sec}>
            <SetCardsShelf pg={pg} />
          </SecGroup>
          <SecGroup ids={["fonts"]} sec={c1.sec}>
            <SetFonts pg={pg} />
          </SecGroup>
          <SecGroup ids={["adult"]} sec={c1.sec} hide>
            <SetAdultPages pg={pg} />
          </SecGroup>
          <SecGroup ids={["adultCovers"]} sec={c1.sec} hide>
            <SetAdultCovers pg={pg} />
          </SecGroup>
          <SecGroup ids={["sites"]} sec={c1.sec} hide>
            <SetSites pg={pg} />
          </SecGroup>
          <SecGroup ids={["kanji"]} sec={c1.sec} hide>
            <SetKanji pg={pg} />
          </SecGroup>
          <SecGroup ids={["encoders", "graph", "types"]} sec={c1.sec}>
            <SetCardsMedia pg={pg} />
          </SecGroup>
          <SecGroup ids={["vencoders"]} sec={c1.sec}>
            <SecCard id="vencoders" sec={c1.sec}>
              <ExeCard shown={c1.sec === "vencoders"} />
              <RehearseRow />
            </SecCard>
          </SecGroup>
          <SecGroup ids={["playback"]} sec={c1.sec}>
            <SetPlayback pg={pg} />
          </SecGroup>
          <SecGroup ids={["video"]} sec={c1.sec}>
            <SetVideo pg={pg} />
          </SecGroup>
          <SecGroup ids={["frames"]} sec={c1.sec}>
            <SetFrames pg={pg} />
          </SecGroup>
          <SecGroup ids={["subtitle"]} sec={c1.sec}>
            <SetSubtitle pg={pg} />
          </SecGroup>
          <SecGroup ids={["name"]} sec={c1.sec}>
            <SetName pg={pg} />
          </SecGroup>
          <SecGroup ids={["thanks"]} sec={c1.sec}>
            <SetThanks pg={pg} />
          </SecGroup>
          <SecGroup ids={["hotkeys"]} sec={c1.sec}>
            <SetKeys pg={pg} />
          </SecGroup>
          <SecGroup ids={["ctxmenu"]} sec={c1.sec}>
            <SetCtxMenus pg={pg} />
          </SecGroup>
          <SecGroup ids={["tips"]} sec={c1.sec}>
            <SetTips pg={pg} />
          </SecGroup>
          <SecGroup ids={["lines"]} sec={c1.sec}>
            <SetLines pg={pg} />
          </SecGroup>
        </WarmSections>
        <SetPageDialogs pg={pg} />
      </div>
    </div>
  );
}
