/* หน้าเกี่ยวกับชื่อ Medikammer ในหัวข้อเกี่ยวกับของหน้าตั้งค่า
   พี่กันสั่ง 7 ธ.ค. 2569 "สร้างหน้าอธิบายที ในตั้งค่า" (BUGS ข้อ 298) หลังเปลี่ยนชื่อจาก ชั้นหนัง (ข้อ 297)
   ความหมาย อีสเตอร์เอ้ก และหัวใจของโปรแกรม ฉบับเต็มของหัวใจอยู่ docs/WHY.md
   ข้อ 300 เคยตัดเรื่องเพศออก แล้วพี่กันสั่ง "เอาเรื่องเพศกลับมา เปลี่ยนๆ และใส่อีกข้อ Kam มันอ่านว่า แคม ได้ ที่สื่อถึงอวัยวะเพศหญิง" (BUGS ข้อ 300.1) คืนครบ */
import { Phr } from "../../components/ui";
import type { SetOpen } from "./setCtx";

/** ส่วนของชื่อ แต่ละส่วนมีคำ เสียงอ่าน และความหมาย */
const PARTS: { part: string; say: string; mean: string }[] = [
  { part: "Medi", say: "มิดิ", mean: "มาจาก media คือสื่อทุกชนิดที่โปรแกรมนี้ดูแล ทั้งวิดีโอ เสียง ซับไตเติล และภาพ" },
  { part: "kammer", say: "คัมเมอร์", mean: "ภาษาเยอรมันแปลว่าห้อง มาจาก Wunderkammer ห้องเก็บของสะสมหายากของนักสะสมยุโรปสมัยก่อน" },
];

/** ชื่อเดิม ผูกด้วยตัวเชื่อมคำ (U+2060) ไม่ให้ตัวตัดบรรทัดไทยตัดเป็น ชั้น กับ หนัง คนละบรรทัด */
const OLD_NB = "ชั้น\u2060หนัง";

/** อีสเตอร์เอ้กที่ซ่อนในชื่อ เจ้าของโปรแกรมเจอเองระหว่างตั้งชื่อ */
const EGGS: { title: string; text: string }[] = [
  { title: "ห้องยา", text: "คนเยอรมันอาจอ่าน Medikammer เป็นห้องยา เพราะใกล้คำว่า Medikament ที่แปลว่ายา เจ้าของโปรแกรมเป็นเภสัชกร ชื่อนี้จึงกลายเป็นห้องยาของเภสัชกรไปด้วย" },
  { title: "Kama", text: "เสียงคัมกลางชื่อพ้องกับ Kama (กามะ) แบบ Kama Sutra (กามสูตร) คำสันสกฤตแปลว่าความปรารถนาและกามารมณ์ ภาษาไทยยืมมาเป็นคำว่ากาม ตรงกับจุดเริ่มต้นของโปรแกรม" },
  { title: "แคม", text: "Kam อ่านแบบไทยได้อีกเสียงว่าแคม คำไทยที่หมายถึงอวัยวะเพศหญิง ซ่อนอยู่กลางชื่อแบบที่คนไทยเท่านั้นจะเห็น" },
  { title: "Cumming", text: "kammer ออกเสียงพ้องกับ cumming คำแสลงภาษาอังกฤษที่แปลว่าถึงจุด\u2060สุด\u2060ยอด เจ้าของโปรแกรมจับได้เองระหว่างตั้งชื่อ ซ่อนอยู่ท้ายชื่อแบบที่แทบไม่มีใครนึกถึง" },
  { title: "จุดเริ่มต้น", text: "โปรแกรมนี้เริ่มจากเจ้าของแค่อยากทำปกให้คลังหนังผู้ใหญ่ของตัวเอง ทำไปแล้วความนอสทัลเจีย (nostalgia) กลับมา จึงรวมโปรแกรมที่เคยใช้เมื่อสิบปีก่อนเข้ามาทีละตัว จนโตเกินชื่อเดิม " + OLD_NB },
];

export default function SetName({ pg }: { pg: SetOpen }) {
  const { sec } = pg;
  return (
    <div className="setcard" data-setcard="name" hidden={sec !== "name"}>
      <h3>ชื่อ Medikammer</h3>
      <div className="nm-hero" data-name-hero>
        <div className="nm-word">Medikammer</div>
        <div className="small" data-name-say>อ่านว่า มิดิคัมเมอร์ ออกเสียงแคมหรือคามก็ได้</div>
      </div>
      <div className="small"><Phr>{`ชื่อเดิมของโปรแกรมคือ ${OLD_NB} พอโปรแกรมโตจนรวมเครื่องมือทำไฟล์หนัง เสียง และซับไว้ครบ ชื่อเดิมจึงแคบเกินไป เปลี่ยนเป็น Medikammer เมื่อ 7 ธันวาคม 2569`}</Phr></div>

      <h4 className="imghead">ความหมาย</h4>
      <div className="nm-parts nm-eggs">
        {PARTS.map((p) => <div key={p.part} className="nm-part" data-name-part={p.part}>
          <div className="nm-parthead"><b>{p.part}</b><span className="small">{p.say}</span></div>
          <div className="nm-text"><Phr>{p.mean}</Phr></div>
        </div>)}
      </div>
      <div className="small" style={{ marginTop: 8 }}><Phr>รวมกันคือห้องสะสมสื่อ ที่เก็บคลังหนังที่รักไว้ พร้อมเครื่องมือดูแลทุกไฟล์ในห้องเดียว</Phr></div>

      <h4 className="imghead">อีสเตอร์เอ้ก</h4>
      <div className="nm-parts nm-eggs">
        {EGGS.map((e) => <div key={e.title} className="nm-part" data-name-egg={e.title}>
          <div className="nm-parthead"><b>{e.title}</b></div>
          <div className="nm-text"><Phr>{e.text}</Phr></div>
        </div>)}
      </div>

      <h4 className="imghead">หัวใจของโปรแกรม</h4>
      <div className="small"><Phr>โปรแกรมที่เจ้าของเมื่อสิบปีก่อนอยากได้ รวมเครื่องมือที่เคยเปิดสลับกันหลายตัว ทั้ง MKVToolNix ffmpeg Spek MediaInfo Aegisub Subtitle Edit และ MPC-HC ไว้ในโปรแกรมเดียว พร้อมผนังโปสเตอร์ให้เดินดูคลังของตัวเอง ซื่อตรงเรื่องคุณภาพ แม่นระดับเฟรม และไม่ทำลายไฟล์ต้นฉบับ</Phr></div>
      <div className="small nm-ask" data-name-ask><Phr>ทุกการตัดสินใจถามว่า คนเนิร์ดโคเดกที่รักคลังหนังของตัวเอง จะชอบแบบนี้ไหม</Phr></div>
    </div>
  );
}
