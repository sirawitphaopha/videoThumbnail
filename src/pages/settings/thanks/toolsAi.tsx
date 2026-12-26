/* หน้าขอบคุณ ตัวอ่านซับรูปกับ AI ที่ทำงานในเครื่อง ต่อท้ายกลุ่มเครื่องมือที่แนบมา (แยกจาก tools.tsx ตามตัวเฝ้าขนาดไฟล์) */
import { IbWand } from "../../../components/icons";
import type { ThanksGroup } from "./types";

export const AI_ROWS: ThanksGroup["rows"] = [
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
];
