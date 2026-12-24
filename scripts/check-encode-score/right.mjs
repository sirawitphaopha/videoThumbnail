// ผลหา crf ถูกตามสัญญาไหม และที่เห็นบนจอตรงกับที่ Rust ส่งไหม คืนรายการที่ผิด ว่างคือถูก (แผน encode ชั้น 4.3)
// ฟังก์ชันล้วน ใช้ทั้งหน้าจำลอง ตัวแทนเครื่องยนต์ และโปรแกรมจริง
import { numbersIn, sizesIn } from "../check-lab/right.mjs";
import { KIND } from "./names.mjs";

const near = (a, b, off) => Math.abs(a - b) <= off;
/** เลขที่มีในข้อความ ไม่นับเลขในชื่อแบบวัด */
const numbers = (text) => numbersIn(Object.values(KIND).reduce((t, name) => t.replaceAll(name, ""), text));

/** คำตอบของ venc_find_crf ตามต้นไฟล์ 4.3-ตัวตรวจ.md · range คือ EncodeCodec.crf from กับ to ช่วงของเรื่องที่ต้องลอง */
export function answerWrong(answer, { range, target, from = 0, to }) {
  const bad = [],
    { rounds, scenes, crf } = answer,
    say = (ok, text) => ok || bad.push(text),
    /** น้อยคือชัดกว่า ไม่ว่าตัวเข้ารหัสนับทางไหน */
    loss = (v) => (range.higherIsBetter ? range.max - v : v - range.min),
    reached = rounds.filter((r) => r.got >= target);
  say(answer.target === target, `target ${answer.target} ไม่ใช่ ${target} ที่ตั้ง`);
  say(rounds.length >= 1 && rounds.length <= 6, `ลอง ${rounds.length} รอบ ต้องไม่เกินหก`);
  say(
    rounds.every((r, i) => r.round === i + 1),
    "เลขรอบไม่เรียง",
  );
  say(new Set(rounds.map((r) => r.crf)).size === rounds.length, `ลอง crf ซ้ำ ${rounds.map((r) => r.crf)}`);
  for (const r of rounds) {
    say(r.crf >= range.min && r.crf <= range.max, `crf ${r.crf} นอกช่วง ${range.min} ถึง ${range.max}`);
    const steps = (r.crf - range.min) / range.step;
    say(near(steps, Math.round(steps), 1e-4), `crf ${r.crf} ไม่ลงขั้น ${range.step}`);
    say(r.low1 <= r.mean + 0.001, `ร้อยละหนึ่งที่แย่สุด ${r.low1} มากกว่าค่าเฉลี่ย ${r.mean}`);
  }
  if (crf === null) {
    say(!reached.length, `บอกว่าทำไม่ได้ ทั้งที่รอบ crf ${reached.map((r) => r.crf)} ถึงคะแนน`);
    say(
      rounds.some((r) => loss(r.crf) === 0),
      "บอกว่าทำไม่ได้โดยยังไม่ได้ลองค่าที่ชัดสุด",
    );
    say(near(answer.got, Math.max(...rounds.map((r) => r.got)), 0.001), `got ${answer.got} ไม่ใช่คะแนนสูงสุดที่ได้`);
    say(answer.estimate === null, "ทำไม่ได้แต่ยังบอกขนาด");
    say(
      numbers(answer.why).some((n) => near(n, answer.got, 0.051)),
      `ไม่บอกคะแนนสูงสุดที่ทำได้ “${answer.why}”`,
    );
  } else {
    const mine = rounds.find((r) => r.crf === crf);
    say(!!mine, `crf ${crf} ไม่ใช่ค่าที่ลองแล้วจริง`);
    say(mine?.got === answer.got && mine?.mean === answer.mean, "คะแนนไม่ใช่ของ crf ที่เลือก");
    say(answer.got >= target, `ได้ ${answer.got} ต่ำกว่า ${target} ที่ตั้ง`);
    say(
      reached.every((r) => loss(r.crf) <= loss(crf)),
      `มีค่าที่ไฟล์เล็กกว่าและถึงคะแนนอยู่แล้ว ${reached.map((r) => r.crf)} แต่เลือก ${crf}`,
    );
    const { estimate: e } = answer;
    say(e?.low > 0 && e.low <= e.bytes && e.bytes <= e.high && e.seconds > 0, `ขนาดที่คาดผิด ${JSON.stringify(e)}`);
  }
  say(
    scenes.length >= 1 && scenes.length <= 20 && (to - from < 12 || scenes.length >= 6),
    `ลอง ${scenes.length} ฉาก ในเรื่องยาว ${to - from} วินาที`,
  );
  say(
    scenes.every(
      (s, i) =>
        s.from >= from - 0.05 && s.to <= to + 0.05 && s.to > s.from && (!i || s.from >= scenes[i - 1].to - 0.01),
    ),
    `ฉากซ้อนกันหรืออยู่นอกช่วง ${JSON.stringify(scenes)}`,
  );
  return bad;
}

/** ช่องคะแนนบนจอ มีชื่อแบบวัดกับเลขที่ถูก */
export function gotWrong(text, kind, got) {
  const bad = [];
  if (!text.includes(KIND[kind])) bad.push(`ไม่มีชื่อแบบวัด ${KIND[kind]} ใน “${text}”`);
  if (!numbers(text).some((n) => near(n, got, 0.051))) bad.push(`ต้องได้ ${got} เห็น “${text}”`);
  return bad;
}
/** กล่องผลบนจอ seen { crf, got, size, sizeTold, time } กับคำตอบของ Rust */
export function resultWrong(seen, answer) {
  const { estimate: e } = answer,
    close = (list, want) => list.some((n) => near(n, want, want * 0.011)),
    bad = gotWrong(seen.got, answer.kind, answer.got);
  if (!numbers(seen.crf).includes(answer.crf)) bad.push(`crf ต้องเป็น ${answer.crf} เห็น “${seen.crf}”`);
  if (!close(sizesIn(seen.size), e.bytes)) bad.push(`ขนาดต้องเป็น ${e.bytes} เห็น “${seen.size}”`);
  if (![e.low, e.high].every((n) => close(sizesIn(seen.sizeTold), n)))
    bad.push(`ไม่บอกช่วงของขนาด ${e.low} ถึง ${e.high} เห็น “${seen.sizeTold}”`);
  if (!/\d/.test(seen.time)) bad.push(`ไม่บอกเวลา “${seen.time}”`);
  return bad;
}
