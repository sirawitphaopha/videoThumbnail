// หมวด x264 กับ x265 ของคู่มือ MediaInfo (BUGS ข้อ 1038.2) ความหมายของค่าในบรรทัด Encoding settings
// ใช้: node scripts/mi-wiki-codec.mjs · อ่าน docs/research/encode/data/x264.json x265.json ที่แกะจากต้นทาง เขียน src/lib/miWiki/x264.json x265.json
// รายชื่อค่าอ่านจากฟังก์ชัน param2string ของซอร์ส x264 (common/base.c) กับ x265 (source/common/param.cpp) ซึ่งเป็นตัวเขียนบรรทัดนั้นลงไฟล์
import { readFileSync, writeFileSync } from "node:fs";

const KEYS = {
  x264: "cabac ref deblock analyse me subme psy psy_rd mixed_ref me_range chroma_me trellis 8x8dct cqm deadzone fast_pskip chroma_qp_offset threads lookahead_threads sliced_threads slices slices_max slice_max_size slice_max_mbs slice_min_mbs nr decimate interlaced bluray_compat stitchable constrained_intra bframes b_pyramid b_adapt b_bias direct weightb open_gop weightp keyint keyint_min scenecut intra_refresh rc_lookahead rc mbtree crf qp bitrate ratetol qcomp qpmin qpmax qpstep cplxblur qblur vbv_maxrate vbv_bufsize crf_max nal_hrd filler ip_ratio pb_ratio aq zones cll crop_rect",
  x265: "cpuid frame-threads numa-pools wpp pmode pme psnr ssim log-level input-csp input-res interlace total-frames level-idc high-tier uhd-bd ref allow-non-conformance repeat-headers annexb aud eob eos hrd info hash temporal-layers open-gop min-keyint keyint gop-lookahead bframes b-adapt b-pyramid bframe-bias rc-lookahead lookahead-slices scenecut hist-scenecut radl intra-refresh ctu min-cu-size rect amp max-tu-size tu-inter-depth tu-intra-depth limit-tu rdoq-level dynamic-rd ssim-rd signhide tskip nr-intra nr-inter constrained-intra strong-intra-smoothing max-merge limit-refs limit-modes me subme merange temporal-mvp frame-dup hme weightp weightb analyze-src-pics deblock sao sao-non-deblock rd selective-sao early-skip rskip fast-intra tskip-fast cu-lossless b-intra splitrd-skip rdpenalty psy-rd psy-rdoq rd-refine lossless cbqpoffs crqpoffs rc crf bitrate qcomp qpstep stats-write stats-read cplxblur qblur vbv-maxrate vbv-bufsize vbv-init crf-max crf-min ipratio pbratio aq-mode aq-strength cutree zone-count strict-cbr qg-size rc-grain qpmax qpmin const-vbv sar overscan videoformat range colorprim transfer colormatrix chromaloc display-window cll min-luma max-luma log2-max-poc-lsb vui-timing-info vui-hrd-info slices opt-qp-pps opt-ref-list-length-pps multi-pass-opt-rps scenecut-bias opt-cu-delta-qp aq-motion hdr10 hdr10-opt dhdr10-opt idr-recovery-sei limit-sao ctu-info lowpass-dct copy-pic qp-adaptation-range",
};
/** ค่าที่ชื่อในไฟล์ไม่ตรงกับชื่อตัวเลือก หรือรวมหลายตัวเลือกไว้ในค่าเดียว */
const OWN = {
  x264: {
    ref: "จำนวนเฟรมที่ใช้อ้างอิงในการทำนายภาพ มากบีบดีขึ้นแต่ช้าลง",
    deblock: "ลบรอยบล็อก ตัวแรกคือเปิดหรือปิด สองตัวหลังคือความแรงกับความไว เช่น 1:0:0 คือเปิดที่ค่าปกติ",
    analyse: "ขนาดบล็อกที่ยอมให้ลองแบ่ง เขียนเป็นเลขฐานสิบหกสองชุด ชุดแรกสำหรับเฟรม I ชุดหลังสำหรับเฟรม P และ B",
    psy: "เปิดการปรับที่เน้นความสวยตามที่ตาเห็น แทนการเน้นคะแนนวัดคุณภาพ",
    psy_rd: "เน้นรักษารายละเอียดที่ตาเห็นแทนตัวเลข ตัวแรกคือความแรงหลัก ตัวหลังคือความแรงของ trellis",
    mixed_ref: "ให้แต่ละส่วนของบล็อกอ้างเฟรมคนละเฟรมได้",
    deadzone: "ตัดรายละเอียดเล็กน้อยทิ้งแค่ไหน ตัวแรกสำหรับบล็อก inter ตัวหลังสำหรับ intra มีผลเมื่อปิด trellis",
    decimate: "ทิ้งบล็อกที่เหลือข้อมูลน้อยมาก ช่วยลดขนาดไฟล์",
    interlaced: "เข้ารหัสแบบสลับเส้นหรือไม่ 0 คือเต็มเฟรม",
    keyint_min: "ระยะใกล้สุดระหว่างเฟรมหลัก (IDR)",
    rc: "วิธีคุมขนาดไฟล์ crf คือคุมคุณภาพให้คงที่ abr คือคุมบิตเรตเฉลี่ย 2pass คือสองรอบ และ cqp คือ QP คงที่",
    aq: "กระจายบิตในเฟรม ตัวแรกคือวิธี ตัวหลังคือความแรง เช่น 1:1.00",
    zones: "ช่วงของเรื่องที่ตั้งคุณภาพแยกจากส่วนอื่น",
    slices: "จำนวนส่วนที่แบ่งในหนึ่งเฟรม",
  },
  x265: {
    cpuid: "ชุดคำสั่งของซีพียูที่ใช้ตอนเข้ารหัส เป็นเลขรหัส ไม่มีผลกับภาพ",
    "numa-pools": "กลุ่มเธรดที่ใช้ตอนเข้ารหัส ไม่มีผลกับภาพ",
    "total-frames": "จำนวนเฟรมทั้งหมดที่แจ้งไว้ก่อนเริ่ม 0 คือไม่ได้แจ้ง",
    "log-level": "ความละเอียดของข้อความที่ตัวเข้ารหัสพิมพ์ ไม่มีผลกับภาพ",
    rc: "วิธีคุมขนาดไฟล์ crf คือคุมคุณภาพให้คงที่ abr คือคุมบิตเรตเฉลี่ย และ cqp คือ QP คงที่",
    "stats-write": "กำลังเขียนไฟล์สถิติของการเข้ารหัสหลายรอบหรือไม่",
    "stats-read": "อ่านไฟล์สถิติจากรอบก่อนหรือไม่ เลขมากกว่า 0 คือรอบที่สองขึ้นไป",
    "zone-count": "จำนวนช่วงที่ตั้งคุณภาพแยกจากส่วนอื่น",
    deblock: "ลบรอยบล็อก สองตัวคือความไวกับความแรง เช่น 0:0 คือค่าปกติ",
  },
};
const INTRO = {
  x264: "ค่าที่ตัวเข้ารหัส x264 (H.264) เขียนไว้ในบรรทัด Encoding settings รูปแบบคือ ชื่อ=ค่า คั่นด้วย / ค่าที่มีแค่เปิดกับปิด เลข 1 คือเปิด และ 0 คือปิด",
  x265: "ค่าที่ตัวเข้ารหัส x265 (H.265) เขียนไว้ในบรรทัด Encoding settings ชื่อที่ขึ้นต้นด้วย no- คือปิดความสามารถนั้น",
};
const plain = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
for (const enc of ["x264", "x265"]) {
  const src = JSON.parse(readFileSync(`docs/research/encode/data/${enc}.json`, "utf8")).items,
    by = new Map();
  for (const i of src) for (const n of [plain(i.name), plain(i.name.replace(/^no-/, ""))]) if (!by.has(n)) by.set(n, i);
  const miss = [],
    items = [];
  for (const k of new Set(KEYS[enc].split(" "))) {
    const i = by.get(plain(k)),
      w = OWN[enc][k] ?? i?.what;
    if (!w) miss.push(k);
    else
      items.push({
        k,
        w,
        ...(i?.tip && !OWN[enc][k] ? { t: i.tip.replaceAll(" · ", " โดย ") } : {}),
        ...(i?.default && !OWN[enc][k] ? { d: String(i.default) } : {}),
      });
  }
  writeFileSync(
    `src/lib/miWiki/${enc}.json`,
    JSON.stringify({ id: enc, label: enc, intro: INTRO[enc], items }, null, 1),
  );
  console.log(enc, items.length, "ค่า ไม่มีคำอธิบาย", miss.join(" ") || "ไม่มี");
}
