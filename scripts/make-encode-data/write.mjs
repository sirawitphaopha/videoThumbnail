// รูปแบบไฟล์ข้อมูลของระบบ encode · หนึ่งค่าต่อหนึ่งบรรทัด ไฟล์เล็กแต่ยังอ่านผลต่างใน git ได้ (BUGS ข้อ 1068)

const line = (value) => JSON.stringify(value);
/** แบบเว้นวรรคให้คนอ่าน ใช้กับชุดตั้งต้น */
const airy = (value) => JSON.stringify(value, null, 1).replace(/\n */g, " ");

const block = (indent, rows) => rows.map((r) => indent + r).join(",\n");

const presetText = ({ spec, ...head }) => {
  const { container, video, picture, audio, ...keep } = spec,
    { encoder, rate, bits, chroma, params, ...rest } = video;
  const inner = (obj) => airy(obj).slice(2, -2);
  return [
    `  {`,
    `    ${inner(head)},`,
    `    "spec": {`,
    `      "container": ${airy(container)},`,
    `      "video": {`,
    `        ${inner({ encoder, rate })},`,
    `        ${inner({ bits, chroma, params })},`,
    `        ${inner(rest)}`,
    `      },`,
    `      "picture": ${airy(picture)},`,
    `      "audio": ${airy(audio)},`,
    `      ${inner(keep)}`,
    `    }`,
    `  }`,
  ].join("\n");
};

export const presetsText = (list) => `[\n${list.map(presetText).join(",\n")}\n]\n`;

/** ค่าที่มีค่าย่อยเยอะ (การ์ดจอ) แยกค่าย่อยบรรทัดละตัวด้วย */
const itemText = ({ subs, ...item }) =>
  subs ? `${line(item).slice(0, -1)},"subs":[\n${block("      ", subs.map(line))}\n    ]}` : line(item);

export function paramsText({ items, ...head }) {
  const top = Object.entries(head).map(([k, v]) => `  ${line(k)}: ${line(v)},`);
  return `{\n${top.join("\n")}\n  "items": [\n${block("    ", items.map(itemText))}\n  ]\n}\n`;
}

export const README = `# ข้อมูลของระบบ encode ในโปรแกรม

🔴 ไฟล์ในโฟลเดอร์นี้สร้างด้วย \`node scripts/make-encode-data.mjs\` ห้ามแก้ด้วยมือ แก้ที่ต้นทาง \`docs/research/encode\` แล้วรันใหม่ · ตรวจด้วย \`node scripts/check-encode-data.mjs\`

| ไฟล์ | มีอะไร |
|---|---|
| \`presets.json\` | ชุดตั้งต้น \`[{id, group, name, note, limits?, spec}]\` · spec คือ VideoEncodeSpec ครบทุกช่อง · id ห้ามเปลี่ยน ไฟล์ที่แปลงแล้วจำไว้ |
| \`params/<ตัวเข้ารหัส>.json\` | ค่าทุกตัวพร้อมคำอธิบายไทย · \`ffmpeg\` คือ ok ส่งได้ own ใช้ตัวเลือกของ ffmpeg ใน ffmpegNote no ต้องใช้ตัวเข้ารหัสตรง cli เรื่องไฟล์ warn ห้ามใช้ |
| \`params/gpu.json\` | ค่าของการ์ดจอสามยี่ห้อ ชื่อตาม NVEncC QSVEncC VCEEncC · \`ffmpeg\` บอกตัวเลือกที่ตรงกันของ ffmpeg ต่อยี่ห้อ |

ใน presets.json ค่าของการ์ดจอ VP9 ProRes DNxHR CineForm และ FFV1 ใช้ชื่อตัวเลือกของ ffmpeg · ตัวอื่นใช้ชื่อใน params
`;
