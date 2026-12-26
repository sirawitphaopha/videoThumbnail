/* หน้าขอบคุณ เครื่องมือที่แนบมากับโปรแกรม · เลขรุ่นตาม vendor/README.md (แยกจาก settings/data.tsx BUGS ข้อ 726) */
import { IbEye, IbPlay, IbWand, IcFile, IcMix, IcPoster, IcSettings } from "../../../components/icons";
import { IcSkipSong } from "../../../components/icons/watch";
import type { ThanksGroup } from "./types";

export const TOOLS: ThanksGroup[] = [
  {
    title: "เครื่องมือที่แนบมาทำงานจริง",
    note: "ใช้ตามสัญญาอนุญาตของแต่ละตัว ข้อความเต็มอยู่ในโฟลเดอร์ tools\\licenses",
    files: [""],
    rows: [
      {
        icon: <IbPlay />,
        name: "FFmpeg",
        ver: "9.1",
        what: "ถอด แปลง ตรวจไฟล์เสีย วาดกราฟเสียง อ่านบิตเรต\nใช้ชุดจาก gyan.dev ไอคอนจาก Icons8",
        tag: "GPLv3",
        url: "ffmpeg.org",
      },
      // ตัวทำลายนิ้วมือเสียงอยู่ใน ffmpeg ที่แนบแล้ว รุ่นที่ฝังมา ffmpeg ไม่บอก (BUGS ข้อ 1185)
      {
        icon: <IcSkipSong size={18} />,
        name: "Chromaprint",
        what: "ลายนิ้วมือเสียงที่ใช้หาเพลงเปิดเพลงปิด\nในหน้าดูหนัง อยู่ใน ffmpeg ที่แนบ",
        tag: "ใน ffmpeg, LGPLv2.1",
        url: "github.com/acoustid/chromaprint",
      },
      // BUGS ข้อ 1074 · ไฟล์น้ำหนักที่ตัวกรอง nnedi ของ FFmpeg ต้องอ่าน · รุ่นกับสัญญาจากหน้าที่เก็บของผู้ทำ 23 ธ.ค. 2569
      {
        icon: <IbPlay />,
        name: "nnedi3",
        ver: "12",
        what: "รวมภาพสลับเส้นให้คมที่สุดในหน้า encode\nตัวกรองต้นฉบับของ tritical\nไฟล์น้ำหนักจากชุดของ dubhater",
        tag: "GPLv2",
        url: "github.com/dubhatervapoursynth/vapoursynth-nnedi3",
      },
      {
        icon: <IcFile />,
        name: "MKVToolNix",
        ver: "103.0",
        what: "ห่อเป็น MKV แนบปก แยกแทร็ก",
        tag: "GPLv2",
        url: "mkvtoolnix.download",
      },
      { icon: <IbEye />, name: "MediaInfo", ver: "26.12", what: "รายละเอียดไฟล์", tag: "BSD-2", url: "mediaarea.net" },
      { icon: <IcMix />, name: "FLAC", ver: "1.5.0", what: "แปลงเสียง FLAC", tag: "GPLv2, BSD", url: "xiph.org/flac" },
      {
        icon: <IcMix />,
        name: "LAME กับ libmpg123",
        ver: "4.1",
        what: "แปลงเสียง MP3 ใช้ชุดจาก RareWares",
        tag: "LGPL",
        url: "lame.sourceforge.io",
      },
      {
        icon: <IcMix />,
        name: "opus-tools",
        ver: "0.2, libopus 1.6.1",
        what: "แปลงเสียง Opus ใช้ชุดจาก RareWares",
        tag: "BSD-2",
        url: "opus-codec.org",
      },
      { icon: <IcMix />, name: "WavPack", ver: "5.9.0", what: "แปลงเสียง WavPack", tag: "BSD-3", url: "wavpack.com" },
      // qaac เป็น Public Domain · ตัวเข้ารหัส ALAC ข้างในเป็นของ Apple (Apache 2.0) · ไม่แนบ ผู้ใช้วางเอง (อ่าน COPYING ของ qaac 10 พ.ย. 2569)
      {
        icon: <IcMix />,
        name: "qaac กับ refalac",
        ver: "3.07",
        what: "แปลงเสียง AAC ด้วยตัวของ Apple (ต้องติดตั้ง iTunes เอง) และ ALAC แนบมากับโปรแกรม",
        tag: "Public Domain, ALAC Apache 2.0",
        url: "github.com/nu774/qaac",
      },
      {
        icon: <IcMix />,
        name: "Monkey's Audio",
        ver: "13.72",
        what: "แปลงเสียง APE",
        tag: "BSD-3",
        url: "monkeysaudio.com",
      },
      {
        icon: <IcMix />,
        name: "TAK",
        ver: "2.3.3",
        what: "แปลงเสียง TAK แนบไฟล์เดิมทั้งชุด",
        tag: "ฟรีใช้ส่วนตัว",
        url: "thbeck.de/Tak",
      },
      {
        icon: <IcPoster />,
        name: "libheif กับ libde265",
        ver: "1.23.7, 1.1.3",
        what: "บันทึกรูปกราฟเป็น HEIC ใช้ชุดจาก conda-forge",
        tag: "LGPLv3",
        url: "github.com/strukturag/libheif",
      },
      {
        icon: <IcPoster />,
        name: "x265",
        ver: "3.5",
        what: "เข้ารหัสภาพใน HEIC",
        tag: "GPLv2",
        url: "bitbucket.org/multicoreware/x265_git",
      },
      {
        icon: <IcPoster />,
        name: "aom, dav1d, libsharpyuv",
        ver: "3.15.3, 1.5.4, 1.6.0",
        what: "ไฟล์ที่ libheif ต้องใช้",
        tag: "BSD",
        url: "aomedia.org, videolan.org, chromium.googlesource.com/webm/libwebp",
      },
      {
        icon: <IcSettings />,
        name: "Visual C++ Runtime",
        ver: "14.51",
        what: "ไฟล์ของ Microsoft ที่ libheif ต้องใช้",
        tag: "ข้อตกลง MS",
        url: "microsoft.com",
      },
      // BUGS ข้อ 122 · libmpv-2.dll แนบมาตั้งแต่ commit 7e618cb · รุ่นอ่านจากในไฟล์ DLL (mpv v0.42.0-38-gbcde6b93c ชุด mpv-dev 20261111) · สัญญาตาม vendor/README.md หัวข้อ libmpv
      {
        icon: <IbPlay />,
        name: "mpv (libmpv)",
        ver: "0.42.0",
        what: "เล่นหนังในหน้าแก้ซับ ถอดภาพด้วยการ์ดจอ\nและวาดซับ ASS ครบทุกแท็ก\nโดยใช้ชุดจาก shinchiro",
        tag: "GPLv2 ขึ้นไป",
        url: "mpv.io",
      },
      // ตัวสร้าง PGS แบบมาตรฐาน Blu-ray ในหน้าต่างส่งออก PGS (พี่กันสั่ง 14 พ.ย. 2569 "เอาระบบ PGS ตัวไหนมา ใส่หน้าขอบคุณด้วย") · รุ่นจาก SUPer_CLI --version · สัญญา GPL-3.0 จากที่เก็บของผู้ทำ
      {
        icon: <IbPlay />,
        name: "SUPer",
        ver: "0.3.0",
        what: "ตัวสร้าง PGS แบบมาตรฐาน Blu-ray\nที่เลือกได้ในหน้าต่างส่งออก PGS\nโดยมี libimagequant ช่วยลดสี",
        tag: "GPLv3",
        url: "github.com/cubicibo/SUPer",
      },
      // ทำ GIF จากฉาก (แผน encode ชั้น 2.3 · BUGS ข้อ 1113) · รุ่นจาก gifski --version · สัญญา tools\licenses\gifski-AGPL-3.0.txt
      {
        icon: <IbPlay />,
        name: "gifski",
        ver: "1.34.0",
        what: "ทำภาพเคลื่อนไหว GIF จากฉากในหนัง\nไล่สีเนียนกว่า GIF ทั่วไป\nแม้มีได้ภาพละ 256 สี",
        tag: "AGPLv3",
        url: "github.com/ImageOptim/gifski",
      },
      // แปลงซับภาพเป็นซับภาพ (BUGS ข้อ 125 พี่กันสั่ง 15 พ.ย. 2569 "เอามาก็ดีนะ ตอนระบบแปลงจากซับภาพเป็นซับภาพ") · รุ่น 1.0.5 ชุด mingw 64 บิตของ TheGreatMcPain
      // สัญญา Apache-2.0 จากที่เก็บของผู้ทำ สำเนาอยู่ tools\licenses\BDSup2SubPlusPlus-Apache-2.0.txt · ไอคอนดึงจากในไฟล์ bdsup2sub++.exe
      {
        icon: <IbPlay />,
        name: "BDSup2Sub++",
        ver: "1.0.5",
        what: "แปลงซับภาพในหน้าต่างแปลงซับภาพ\nเป็น PGS VobSub หรือ BDN XML\nพร้อมย่อขยายและเปลี่ยนอัตราเฟรม",
        tag: "Apache-2.0",
        url: "github.com/TheGreatMcPain/BDSup2SubPlusPlus",
      },
      // BUGS ข้อ 122 เดิมอยู่กลุ่มไอเดีย (วิธีฝัง libmpv ในหน้าต่างโปรแกรม ไม่ได้ใช้โค้ด) · BUGS ข้อ 123 แนบตัวแปลง SeConv มาเป็นตัวสร้าง PGS ตัวที่สาม จึงย้ายมากลุ่มนี้ (15 พ.ย. 2569)
      // รุ่นกับสัญญาเช็กจากหน้ารุ่นบน GitHub 14 พ.ย. 2569 (v5.4.0 สัญญา MIT) · สัญญาเต็มอยู่ tools\licenses\SubtitleEdit-SeConv-MIT.txt
      // แผน OCR (BUGS ข้อ 143) แปลระบบ OCR จากซอร์ส se4 ใส่ประกาศลิขสิทธิ์เดิมหัวไฟล์ · แนบฐาน nOCR Binary OCR และรายการแก้คำของ Subtitle Edit · SeConv ส่งออกซับชนิดอื่น (ขั้น 12)
      {
        icon: <IbPlay />,
        name: "Subtitle Edit",
        ver: "5.4.0",
        what: "ระบบ OCR แปลวิธีจากซอร์สของ Subtitle Edit\nพร้อมฐานตัวอักษรกับรายการแก้คำที่แนบมา\nและ SeConv สร้าง PGS กับส่งออกซับชนิดอื่น",
        tag: "MIT",
        url: "github.com/SubtitleEdit/subtitleedit",
      },
      // แผน OCR ขั้น 0 กับขั้น 3 · โมเดลชุด *_onnx บน Hugging Face ของ PaddlePaddle รุ่นตาม vendor/README.md · สัญญา tools\licenses\PaddleOCR-models-Apache-2.0.txt
      {
        icon: <IbWand />,
        name: "PaddleOCR",
        what: "โมเดล PP-OCRv6 กับ PP-OCRv5 อ่านซับรูป\nเป็นตัวหนังสือในหน้า OCR หลายภาษา\nโดยทำงานในเครื่อง ไม่ส่งภาพออกเน็ต",
        tag: "Apache-2.0",
        url: "github.com/PaddlePaddle/PaddleOCR",
      },
      // onnxruntime.dll 1.32.0 (vendor/README.md) · สัญญา tools\licenses\onnxruntime-MIT.txt
      {
        icon: <IbWand />,
        name: "ONNX Runtime",
        ver: "1.32.0",
        what: "ตัวรันโมเดล PaddleOCR ในเครื่อง\nโดย crate ort (ห้องสมุด Rust) เรียกใช้",
        tag: "MIT",
        url: "onnxruntime.ai",
      },
      // AI แนะนำช่วงในหน้าติดแท็ก (BUGS ข้อ 1231) · ที่อยู่กับ SHA-256 ทุกไฟล์อยู่ src-tauri/src/filmtag/hint/models.rs · สัญญา tools\licenses\JoyTag-Apache-2.0.txt
      {
        icon: <IbWand />,
        name: "JoyTag",
        what: "โมเดลดูภาพของ AI แนะนำช่วง\nบอกว่าช่วงไหนน่าจะเป็นท่าอะไร\nโดยทำงานในเครื่อง ไม่ส่งภาพออกเน็ต",
        tag: "Apache-2.0",
        url: "huggingface.co/fancyfeast/joytag",
      },
      // ไม่ได้แนบมา ผู้ใช้กดโหลดในหน้าติดแท็ก · สัญญาตามหน้าต้นทาง whisper.cpp MIT anime-whisper MIT kotoba-whisper Apache-2.0
      {
        icon: <IbWand />,
        name: "whisper.cpp",
        what: "ฟังคำพูดภาษาญี่ปุ่นให้ AI แนะนำช่วง\nด้วยโมเดล anime-whisper ของ Aratako\nและ kotoba-whisper ของ Kotoba Tech",
        tag: "MIT, Apache-2.0",
        url: "github.com/ggml-org/whisper.cpp",
      },
      {
        icon: <IbWand />,
        name: "AST",
        what: "โมเดลแยกชนิดเสียงของ AI แนะนำช่วง\nงานวิจัย Audio Spectrogram Transformer\nโดยใช้ชุด ONNX ของ Xenova",
        tag: "BSD-3-Clause",
        url: "github.com/YuanGongND/ast",
      },
      // Tesseract553.zip ชุดที่ Subtitle Edit ใช้ กับชุดภาษา tessdata_best · สัญญา tools\licenses\Tesseract-Apache-2.0.txt กับ tessdata_best-Apache-2.0.txt
      {
        icon: <IbWand />,
        name: "Tesseract",
        ver: "5.5.3",
        what: "ตัวอ่าน OCR อีกตัวในหน้า OCR\nพร้อมชุดภาษาแบบ best ของ tessdata\nโดยใช้ชุดเดียวกับ Subtitle Edit",
        tag: "Apache-2.0",
        url: "github.com/tesseract-ocr/tesseract",
      },
      // พจนานุกรม en_US en_GB th_TH จาก LibreOffice/dictionaries (ลิงก์เดียวกับ Subtitle Edit) · สัญญาตาม tools\licenses\Hunspell-README_*.txt
      {
        icon: <IbWand />,
        name: "Hunspell",
        what: "พจนานุกรมตรวจคำที่ไม่รู้จักในหน้า OCR\nทั้ง en_US en_GB และ th_TH\nโดยใช้ชุดจาก LibreOffice",
        tag: "ตามแต่ละชุด",
        url: "github.com/LibreOffice/dictionaries",
      },
    ],
  },
];
