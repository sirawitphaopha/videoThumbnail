# ค่าทั้งหมดของตัวเข้ารหัสวิดีโอ (ชุดแรกจาก StaxRip)

> 🔴 มีชุดใหม่ที่ครบกว่า ดึงจากต้นทาง มีคำอธิบายไทย และเทียบกับ ffmpeg แล้ว อยู่ [encode](encode/README.md) ใช้ชุดนั้นแทน ไฟล์นี้เก็บไว้ดูว่า StaxRip จัดหมวดยังไง

> รับ [BUGS](../bugs/BUGS-900-999.md) ข้อ 988.9 · เป็นเอกสารแนบของ[รายงานคุยระบบเข้ารหัสวิดีโอ](../REPORT-2026-12-22-คุยระบบเข้ารหัสวิดีโอ.md) หัวข้อ 9
> ดึงด้วยสคริปต์จากซอร์ส StaxRip (สัญญา MIT) commit 2283bfd0a8 โฟลเดอร์ Source/Encoding เมื่อ 22 ธ.ค. 2569 · 975 ค่า

- ชื่อค่าเป็นแบบบรรทัดคำสั่งของตัวเข้ารหัสแต่ละตัว ตอนส่งผ่าน ffmpeg รูปแบบจะต่างไป และค่ากลุ่ม Input Output บางตัวใช้กับ ffmpeg ไม่ได้
- ช่องค่าตั้งต้นที่เป็นขีด คือซอร์สไม่ได้เขียนไว้ หรือเปลี่ยนตาม preset กับ tune
- ช่วงตัวเลขเป็นช่วงที่หน้าจอ StaxRip ให้กรอก ไม่ใช่เพดานจริงของตัวเข้ารหัสเสมอไป
- ค่าที่มีค่าย่อยซ้อนอยู่ เช่น ความแรงกับเกณฑ์ของ deblock หรือตัวกรองของการ์ดจอ นับเป็นค่าเดียว ค่าย่อยยังไม่ได้แจกแจง
- ยังไม่ได้เทียบกับรุ่นของตัวเข้ารหัสใน ffmpeg ที่แนบ
- SVT-AV1 เป็นตัวหลัก ตัวแยกที่คนนอกทำ (PSYEX HDR Essential Tritium) มีค่าเพิ่มของตัวเอง ยังไม่รวมในตารางนี้

| ตัวเข้ารหัส | ใช้กับ | จำนวนค่า |
|---|---|:--:|
| x264 | H.264 ซีพียู | 141 |
| x265 | H.265 ซีพียู | 213 |
| SVT-AV1 | AV1 ซีพียู ตัวหลัก | 84 |
| aom | AV1 ซีพียู ตัวต้นแบบ | 165 |
| rav1e | AV1 ซีพียู เขียนด้วย Rust | 15 |
| vvenc | H.266 ซีพียู | 15 |
| NVENC | การ์ดจอ NVIDIA ผ่าน NVEncC | 131 |
| QSV | การ์ดจอ Intel ผ่าน QSVEncC | 120 |
| AMF | การ์ดจอ AMD ผ่าน VCEEncC | 91 |

## x264

### Basic

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--bitrate` `--qp` `--crf` `--pass` `--stats` | Mode | ตัวเลือก | — | Bitrate, Quantizer, Quality, Two Pass, Three Pass |
| `--preset` | Preset | ตัวเลือก | Medium | Ultra Fast, Super Fast, Very Fast, Faster, Fast, Medium, Slow, Slower, Very Slow, Placebo |
| `--tune` | Tune | ตัวเลือก | — | None, Film, Animation, Grain, Still Image, PSNR, SSIM, Fast Decode, Zero Latency, TouHou |
| `--output-depth` | Depth | ตัวเลือก | — | 8-Bit, 10-Bit |
| `--profile` | Profile | ตัวเลือก | — | Automatic, Baseline, Main, High, High 10, High 422, High 444 |
| `--level` | Level | ตัวเลือก | — | Automatic, 1, 1.1, 1.2, 1.3, 2, 2.1, 2.2, 3, 3.1, 3.2, 4, 4.1, 4.2, 5, 5.1, 5.2, 6, 6.1, 6.2 |
| `--crf` `--qp` | Quality | ตัวเลข | 23 | 0 ถึง 69 |
| `--bitrate` | Bitrate | ตัวเลข | 5000 | 0 ถึง 1000000 |

### Analysis

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--trellis` | Trellis | ตัวเลือก | — | Disabled, Enabled only on the final encode of a MB, Enabled on all mode decisions |
| `--cqm` | Quant Matrice Preset | ตัวเลือก | — | Flat, JVT |
| `--partitions` | i4x4 | เปิดปิด | — | — |
| `--8x8dct` | 8x8dct | เปิดปิด | — | — |
| `--psy-rd` | Psy RD | เปิดปิด | — | — |
| `--no-fast-pskip` | Fast Pskip | เปิดปิด | — | — |
| `--no-mixed-refs` | Mixed References | เปิดปิด | — | — |

### Analysis 2

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--deadzone-inter` | Deadzone Inter | ตัวเลข | — | 0 ถึง 32 |
| `--deadzone-intra` | Deadzone Intra | ตัวเลข | — | 0 ถึง 32 |
| `--mvrange` | MV Range | ตัวเลข | -1 | — |
| `--mvrange-thread` | MV Range Thread | ตัวเลข | -1 | — |
| `--nr` | Noise Reduction | ตัวเลข | — | — |

### Rate Control

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--zones` | Zones | ข้อความ | — | — |
| `--aq-mode` | AQ Mode | ตัวเลือก | — | Disabled, Variance AQ, Auto-variance AQ, Auto-variance AQ with bias to dark scenes |
| `--aq-strength` | AQ Strength | ตัวเลข | — | — |
| `--aq-bias-strength` | AQ Bias Strength | ตัวเลข | 1 | 0 ถึง 3 |
| `--ipratio` | IP Ratio | ตัวเลข | — | — |
| `--pbratio` | PB Ratio | ตัวเลข | — | — |
| `--qcomp` | QComp | ตัวเลข | — | — |
| `--vbv-maxrate` | VBV Maxrate | ตัวเลข | — | — |
| `--vbv-bufsize` | VBV Bufsize | ตัวเลข | — | — |
| `--vbv-init` | VBV Init | ตัวเลข | 0.9 | 0.5 ถึง 1.0 |
| `--crf-max` | Maximum CRF | ตัวเลข | — | — |
| `--qpmin` | Minimum QP | ตัวเลข | — | — |
| `--qpmax` | Maximum QP | ตัวเลข | 69 | — |
| `--fade-compensate` | Fade Compensate | ตัวเลข | — | -1 ถึง 10 |

### Rate Control 2

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--qpstep` | QP Step | ตัวเลข | 4 | — |
| `--ratetol` | Rate Tolerance | ตัวเลข | 1 | — |
| `--chroma-qp-offset` | Chroma QP Offset | ตัวเลข | — | — |
| `--cplxblur` | T. Blur Complexity | ตัวเลข | 20 | — |
| `--qblur` | Temp. Blur Quants | ตัวเลข | 0.5 | — |
| `--no-mbtree` | MB Tree | เปิดปิด | — | — |
| `--cqm4` | Set all 4x4 quant matrices | เปิดปิด | — | — |
| `--cqm8` | Set all 8x8 quant matrices | เปิดปิด | — | — |

### Rate Control 3

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--qpfile` | QP File | ข้อความ | — | — |
| `--cqmfile` | CQM File | ข้อความ | — | — |
| `--cqm4i` | cqm4i | ข้อความ | — | — |
| `--cqm4p` | cqm4p | ข้อความ | — | — |
| `--cqm8i` | cqm8i | ข้อความ | — | — |
| `--cqm8p` | cqm8p | ข้อความ | — | — |
| `--cqm4iy` | cqm4iy | ข้อความ | — | — |
| `--cqm4ic` | cqm4ic | ข้อความ | — | — |
| `--cqm4py` | cqm4py | ข้อความ | — | — |
| `--cqm4pc` | cqm4pc | ข้อความ | — | — |

### Motion Search

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--subme` | Subpel Refinement | ตัวเลือก | — | 0: Fullpel only (not recommended), 1: SAD mode decision, one qpel iteration, 2: SATD mode decision, 3: Progressively more qpel, 4: Progressively more qpel, 5: Progressively more qpel, 6: RD mode decision for I/P-frames, 7: RD mode decision for all frames, 8: RD refinement for I/P-frames, 9: RD refinement for all frames, 10: QP-RD - requires trellis=2, aq-mode>0, 11: Full RD disable all early terminations |
| `--me` | Motion Search Method | ตัวเลือก | — | Diamond Search, Radius 1 (fast), Hexagonal Search, Radius 2, Uneven Multi-Hexagon Search, Exhaustive Search, Hadamard Exhaustive Search (slow) |
| `--weightp` | Weight P Prediction | ตัวเลือก | — | Disabled, Weighted refs, Weighted refs + Duplicates |
| `--direct` | Direct MV Prediction | ตัวเลือก | — | None, Spatial, Temporal, Auto |
| `--merange` | ME Range | ตัวเลข | — | — |
| `--no-weightb` | Weighted prediction for B-frames | เปิดปิด | — | — |
| `--no-chroma-me` | Use chroma in motion estimation | เปิดปิด | เปิด | — |

### Slice Decision

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--b-adapt` | B-Adapt | ตัวเลือก | — | Disabled, Fast, Optimal |
| `--b-pyramid` | B-Pyramid | ตัวเลือก | Normal | None, Strict, Normal |
| `--bframes` | B-Frames | ตัวเลข | — | 0 ถึง 16 |
| `--b-bias` | B-Bias | ตัวเลข | — | — |
| `--rc-lookahead` | Lookahead | ตัวเลข | — | — |
| `--ref` | Ref Frames | ตัวเลข | — | — |
| `--scenecut` | Scenecut | ตัวเลข | — | — |
| `--keyint` | Max GOP Size | ตัวเลข | 250 | — |
| `--min-keyint` | Min GOP Size | ตัวเลข | — | — |
| `--slices` | Slices | ตัวเลข | — | — |
| `--slices-max` | Slices Max | ตัวเลข | — | — |
| `--slice-max-size` | Slice Max Size | ตัวเลข | — | — |
| `--slice-max-mbs` | Slice Max MBS | ตัวเลข | — | — |
| `--slice-min-mbs` | Slice Min MBS | ตัวเลข | — | — |

### Slice Decision 2

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--no-dct-decimate` | DCT Decimate | เปิดปิด | — | — |
| `--intra-refresh` | Periodic Intra Refresh instead of IDR frames | เปิดปิด | — | — |
| `--open-gop` | Open GOP | เปิดปิด | — | — |

### Statistic

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--log-file` | Log File | ข้อความ | — | — |
| `--log-file-level` | Log File Level | ตัวเลือก | Info | None, Error, Warning, Info, Debug |
| `--log-level` | Log Level | ตัวเลือก | Info | None, Error, Warning, Info, Debug |
| `--ssim` | SSIM | เปิดปิด | — | — |
| `--psnr` | PSNR | เปิดปิด | — | — |

### VUI

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--sar` | Sample AR | ข้อความ | auto | — |
| `--crop-rect` | Crop Rectangle | ข้อความ | — | — |
| `--videoformat` | Videoformat | ตัวเลือก | — | Undefined, Component, PAL, NTSC, SECAM, MAC |
| `--colorprim` | Colorprim | ตัวเลือก | — | Undefined, BT 2020, BT 470 BG, BT 470 M, BT 709, Film, SMPTE 170 M, SMPTE 240 M, SMPTE 428, SMPTE 431, SMPTE 432 |
| `--colormatrix` | Colormatrix | ตัวเลือก | — | Undefined, BT 2020 C, BT 2020 NC, BT 470 BG, BT 709, FCC, GBR, SMPTE 170 M, SMPTE 2085, SMPTE 240 M, YCgCo, Chroma Derived C, ICtCp |
| `--transfer` | Transfer | ตัวเลือก | — | Undefined, BT 1361 E, BT 2020-10, BT 2020-12, BT 470 BG, BT 470 M, BT 709, IEC 61966-2-1, IEC 61966-2-4, Linear, Log 100, Log 316, SMPTE 170 M, SMPTE 2084, SMPTE 240 M, SMPTE 428 |
| `--alternative-transfer` | Alternative Transfer | ตัวเลือก | — | Undefined, BT 1361 E, BT 2020-10, BT 2020-12, BT 470 BG, BT 470 M, BT 709, IEC 61966-2-1, IEC 61966-2-4, Linear, Log 100, Log 316, SMPTE 170 M, SMPTE 2084, SMPTE 240 M, SMPTE 428 |
| `--overscan` | Overscan | ตัวเลือก | — | Undefined, Show, Crop |
| `--range` | Range | ตัวเลือก | — | Auto, TV, PC |
| `--nal-hrd` | Signal HRD Info | ตัวเลือก | — | None, VBR, CBR |
| `--chromaloc` | Chromaloc | ตัวเลข | — | 0 ถึง 5 |
| `--filler` | Force hard-CBR and generate filler | เปิดปิด | — | — |
| `--pic-struct` | Force pic_struct in Picture Timing SEI | เปิดปิด | — | — |

### Input/Output

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--opencl-clbin` | OpenCl clbin | ข้อความ | — | — |
| `--dump-yuv` | Dump YUV | ข้อความ | — | — |
| `--tcfile-in` | TC File In | ข้อความ | — | — |
| `--tcfile-out` | TC File Out | ข้อความ | — | — |
| `--index` | Index File | ข้อความ | — | — |
| `--timebase` | Timebase | ข้อความ | — | — |
| `--input-fmt` | Input File Format | ข้อความ | — | — |
| `--demuxer` | Demuxer | ตัวเลือก | — | Automatic, RAW, Y4M, AVS, LAVF, FFMS |
| `--input-depth` | Input Depth | ตัวเลือก | — | Automatic, 8, 10, 12, 14, 16 |
| `--input-csp` | Input Csp | ตัวเลือก | — | Automatic, I420, YV12, NV12, NV21, I422, YV16, NV16, YUYV, UYVY, I444, YV24, BGR, BGRA, RGB |
| `--input-range` | Input Range | ตัวเลือก | — | Automatic, TV, PC |
| `--output-csp` | Output Csp | ตัวเลือก | — | Automatic, I420, I422, I444, RGB |
| `--muxer` | Output Format | ตัวเลือก | — | Automatic, RAW, MKV, FLV, MP4 |
| `--fps` | Frame Rate | ตัวเลือก | — | Automatic, 24000/1001, 24, 25, 30000/1001, 30, 50, 60000/1001, 60 |

### Input/Output 2

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--pulldown` | Pulldown | ตัวเลือก | — | None, 22, 32, 64, Double, Triple, Euro |
| `--avcintra-class` | AVC Intra Class | ตัวเลือก | — | None, 50, 100, 200 |
| `--avcintra-flavor` | AVC Intra Flavor | ตัวเลือก | — | Panasonic, Sony |
| `--threads` | Threads | ตัวเลข | — | — |
| `--lookahead-threads` | Lookahead Threads | ตัวเลข | — | — |
| `--seek` | Seek | ตัวเลข | — | — |
| `--frames` | Frames | ตัวเลข | — | — |
| `--sync-lookahead` | Sync Lookahead | ตัวเลข | — | — |
| `--asm` | ASM | ตัวเลข | — | — |
| `--opencl-device` | OpenCl Device | ตัวเลข | — | — |
| `--sps-id` | SPS/PPS ID | ตัวเลข | — | — |

### Input/Output 3

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--fake-interlaced` | Fake Interlaced | เปิดปิด | — | — |
| `--stitchable` | Stitchable | เปิดปิด | — | — |
| `--sliced-threads` | Low-latency but lower-efficiency threading | เปิดปิด | — | — |
| `--thread-input` | Run Avisynth in its own thread | เปิดปิด | — | — |
| `--non-deterministic` | Non Deterministic | เปิดปิด | — | — |
| `--cpu-independent` | Ensure reproducibility across different CPUs | เปิดปิด | — | — |
| `--no-asm` | Disable all CPU optimizations | เปิดปิด | — | — |
| `--opencl` | Enable use of OpenCL | เปิดปิด | — | — |
| `--force-cfr` | Force constant framerate timestamp generation | เปิดปิด | — | — |
| `--bluray-compat` | Enable compatibility hacks for Blu-ray support | เปิดปิด | — | — |
| `--aud` | Use access unit delimiters | เปิดปิด | — | — |
| `--quiet` | Quiet Mode | เปิดปิด | — | — |
| `--verbose` | Print stats for each frame | เปิดปิด | — | — |
| `--dts-compress` | Eliminate initial delay with container DTS hack | เปิดปิด | — | — |
| `--progress-header` | Show progress header | เปิดปิด | เปิด | — |

### Misc

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--video-filter` | Video Filter | ข้อความ | — | — |
| `--tff` `--bff` | Interlaced | ตัวเลือก | — | Unset , Top Field First, Bottom Field First |
| `--frame-packing` | Frame Packing | ตัวเลือก | — | Checkerboard, Column Alternation, Row Alternation, Side By Side, Top Bottom, Frame Alternation, Mono, Tile Format |
| `--deblock` | Deblocking | เปิดปิด | — | — |
| `--slow-firstpass` | Slow Firstpass | เปิดปิด | — | — |
| `--constrained-intra` | Constrained Intra Prediction | เปิดปิด | — | — |
| `--no-cabac` | Cabac | เปิดปิด | — | — |

## x265

### Input

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--fps` | Frame Rate | ตัวเลือก | — | Automatic, 24000/1001, 24, 25, 30000/1001, 30, 50, 60000/1001, 60 |
| `--input-depth` | Input Depth | ตัวเลือก | — | Automatic, 8, 10, 12, 14, 16 |
| `--input-csp` | Input CSP | ตัวเลือก | — | Automatic, I400, I420, I422, I444, NV12, NV16 |
| `--dhdr10-info` | HDR10 Info File | ข้อความ | — | — |
| `--dhdr10-opt` | Limit frames for which tone mapping information is inserted as SEI message | เปิดปิด | — | — |
| `--dolby-vision-profile` | Dolby Vision Profile | ตัวเลือก | — | Undefined, 5, 8.1, 8.2, 8.4 |
| `--dolby-vision-rpu` | Dolby Vision RPU | ข้อความ | — | — |
| `--nalu-file` | Nalu File | ข้อความ | — | — |
| `--seek` | Seek | ตัวเลข | — | — |
| `--frames` | Frames | ตัวเลข | — | — |
| `--interlace` | Interlace | ตัวเลือก | — | Unset, Top Field First, Bottom Field First |
| `--field` | Field Coding | เปิดปิด | — | — |
| `--dither` | Dither (High Quality Downscaling) | เปิดปิด | — | — |
| `--copy-pic` | Copy Pic | เปิดปิด | เปิด | — |
| `--progress-readframes` | Progress Readframes | เปิดปิด | — | — |

### Output

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--log-level` | Logging Level | ตัวเลือก | Info | None, Error, Warning, Info, Debug, Full |
| `--log-file` | Log File | ข้อความ | — | — |
| `--log-file-level` | Log File Logging Level | ตัวเลือก | Info | None, Error, Warning, Info, Debug, Full |
| `--csv` | CSV | ข้อความ | — | — |
| `--csv-log-level` | CSV Logging Level | ตัวเลือก | — | Default, Summary, Frame |

### Basic

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--preset` | Preset | ตัวเลือก | Medium | Ultra Fast, Super Fast, Very Fast, Faster, Fast, Medium, Slow, Slower, Very Slow, Placebo |
| `--tune` | Tune | ตัวเลือก | — | None, PSNR, SSIM, Grain, Fast Decode, Zero Latency, Animation |
| `--output-depth` | Depth | ตัวเลือก | — | 8-Bit, 10-Bit, 12-Bit |
| `--profile` | Profile | ตัวเลือก | — | Automatic, Main, Main - Intra, Main Still Picture, Main 444 - 8, Main 444 - Intra, Main 444 - Still Picture |
| `--level-idc` | Level | ตัวเลือก | — | Automatic, 1, 2, 2.1, 3, 3.1, 4, 4.1, 5, 5.1, 5.2, 6, 6.1, 6.2, 8.5 |
| `--high-tier` | High Tier | ตัวเลือก | — | Undefined, Yes, No |
| `--crf` `--qp` | Quality | ตัวเลข | 28 | 0 ถึง 51 |
| `--bitrate` | Bitrate | ตัวเลข | 5000 | 0 ถึง 1000000 |
| `--uhd-bd` | Ultra HD Blu-ray | เปิดปิด | — | — |
| `--allow-non-conformance` | Allow non conformance | เปิดปิด | — | — |

### Quad-Tree

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--ctu` | Max CU size | ตัวเลือก | — | 64, 32, 16 |
| `--min-cu-size` | Min CU size | ตัวเลือก | — | 32, 16, 8 |
| `--max-tu-size` | Max TU Size | ตัวเลือก | — | 32, 16, 8, 4 |
| `--tu-intra-depth` | TU Intra Depth | ตัวเลข | — | 1 ถึง 4 |
| `--tu-inter-depth` | TU Inter Depth | ตัวเลข | — | 1 ถึง 4 |
| `--limit-tu` | Limit TU | ตัวเลข | — | 0 ถึง 4 |

### Analysis

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--rd` | RD | ตัวเลือก | — | 0 - SA8D mode and split decisions, intra w/ source pixels, 1 - Recon generated (better intra), RDO merge/skip selection, 2 - RDO splits and merge/skip selection, 3 - RDO mode and split decisions, chroma residual used for sa8d, 4 - Currently same as 3, 5 - Adds RDO prediction decisions, 6 - Currently same as 5 |
| `--psy-rd` | Psy RD | ตัวเลข | — | 0 ถึง 5 |
| `--rdoq-level` | RDOQ Level | ตัวเลข | — | 0 ถึง 2 |
| `--psy-rdoq` | Psy RDOQ | ตัวเลข | — | 0 ถึง 50 |
| `--dynamic-rd` | Dynamic RD | ตัวเลข | — | 0 ถึง 4 |
| `--ssim-rd` | SSIM RDO | เปิดปิด | — | — |
| `--rd-refine` | RD Refine | เปิดปิด | — | — |
| `--early-skip` | Early Skip | เปิดปิด | — | — |
| `--rskip` | Recursion Skip | ตัวเลือก | 1 - RD Level 0-4 Neighbour costs and CU homogenity, RD Level 5-6 Comparison with inter2Nx2N | 0 - Disabled, 1 - RD Level 0-4 Neighbour costs and CU homogenity, RD Level 5-6 Comparison with inter2Nx2N, 2 - RD Level 0-6 CU edge denstiy |
| `--rskip-edge-threshold` | RSkip Edge Threshold | ตัวเลข | 5 | 0 ถึง 100 |
| `--tskip-fast` | Only evaluate transform skip for NxN intra predictions (4x4 blocks) | เปิดปิด | — | — |
| `--splitrd-skip` | Enable skipping split RD analysis | เปิดปิด | — | — |
| `--nr-intra` | Intra Noise Reduct. | ตัวเลข | — | 0 ถึง 2000 |
| `--nr-inter` | Inter Noise Reduct. | ตัวเลข | — | 0 ถึง 2000 |
| `--ctu-info` | CTU Info | ตัวเลือก | — | 0, 1, 2, 4, 6 |

### Coding Tool

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--weightp` | Enable weighted prediction in P slices | เปิดปิด | — | — |
| `--weightb` | Enable weighted prediction in B slices | เปิดปิด | — | — |
| `--cu-lossless` | CU Lossless | เปิดปิด | — | — |
| `--signhide` | Hide sign bit of one coeff per TU (rdo) | เปิดปิด | — | — |
| `--tskip` | Enable evaluation of transform skip coding for 4x4 TU coded blocks | เปิดปิด | — | — |

### Temporal / Motion Search

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--max-merge` | Maximum Merge | ตัวเลข | — | 1 ถึง 5 |
| `--ref` | Ref Frames | ตัวเลข | — | 1 ถึง 16 |
| `--limit-refs` | Limit References | ตัวเลือก | 3 | 0, 1, 2, 3 |
| `--subme` | Subpel Refinement | ตัวเลือก | — | 0 - HPEL 1/4 - QPEL 0/4 - HPEL SATD false, 1 - HPEL 1/4 - QPEL 1/4 - HPEL SATD false, 2 - HPEL 1/4 - QPEL 1/4 - HPEL SATD true, 3 - HPEL 2/4 - QPEL 1/4 - HPEL SATD true, 4 - HPEL 2/4 - QPEL 2/4 - HPEL SATD true, 5 - HPEL 1/8 - QPEL 1/8 - HPEL SATD true, 6 - HPEL 2/8 - QPEL 1/8 - HPEL SATD true, 7 - HPEL 2/8 - QPEL 2/8 - HPEL SATD true |
| `--merange` | ME Range | ตัวเลข | — | — |
| `--rect` | Enable analysis of rectangular motion partitions Nx2N and 2NxN | เปิดปิด | — | — |
| `--amp` | Enable analysis of asymmetric motion partitions | เปิดปิด | — | — |
| `--limit-modes` | Limit Modes | เปิดปิด | — | — |
| `--temporal-mvp` | Enable temporal motion vector predictors in P and B slices | เปิดปิด | เปิด | — |
| `--hme` | 3-level Hierarchical Motion Estimation | เปิดปิด | — | — |
| `--hme-search` | HME Search | ข้อความ | — | — |
| `--hme-range` | HME Range | ข้อความ | 16,32,48 | — |

### Spatial / Intra

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--strong-intra-smoothing` | Enable strong intra smoothing for 32x32 intra blocks | เปิดปิด | เปิด | — |
| `--constrained-intra` | Constrained Intra Prediction | เปิดปิด | ปิด | — |
| `--b-intra` | Evaluate intra modes in B slices | เปิดปิด | — | — |
| `--fast-intra` | Fast Intra | เปิดปิด | — | — |
| `--rdpenalty` | RD Penalty | ตัวเลข | — | 0 ถึง 2 |

### Slice Decision

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--open-gop` | Open GOP | เปิดปิด | เปิด | — |
| `--cra-nal` | CRA to all frames | เปิดปิด | — | — |
| `--keyint` | Max GOP Size | ตัวเลข | 250 | 0 ถึง 10000 |
| `--min-keyint` | Min GOP Size | ตัวเลข | — | 0 ถึง 10000 |
| `--gop-lookahead` | Gop Lookahead | ตัวเลข | — | — |
| `--scenecut` | Scenecut | ตัวเลข | — | 0 ถึง 900 |
| `--scenecut-bias` | Scenecut Bias | ตัวเลข | 5 | 0 ถึง 100 |
| `--hist-scenecut` | Scenecut detection using luma edge and chroma histograms | เปิดปิด | — | — |
| `--fades` | Detection and handling of fade-in regions | เปิดปิด | — | — |
| `--scenecut-aware-qp` | Scenecut Aware Qp | ตัวเลือก | 0 - Disabled | 0 - Disabled, 1 - Forward masking, applies after the scenecut., 2 - Backward masking, applies before the scenecut., 3 - Bi-directional masking, applies before and after the scenecut. |
| `--radl` | Radl | ตัวเลข | — | — |
| `--intra-refresh` | Intra Refresh | เปิดปิด | — | — |

### Slice Decision 2

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--rc-lookahead` | RC Lookahead | ตัวเลข | — | 0 ถึง 250 |
| `--lookahead-slices` | Lookahead Slices | ตัวเลข | — | 0 ถึง 16 |
| `--lookahead-threads` | Lookahead Threads | ตัวเลข | — | — |
| `--bframes` | B-Frames | ตัวเลข | — | 0 ถึง 16 |
| `--bframe-bias` | B-Frame Bias | ตัวเลข | — | -90 ถึง 100 |
| `--b-adapt` | B-Adapt | ตัวเลือก | — | None, Fast, Full |
| `--b-pyramid` | B-Pyramid | เปิดปิด | เปิด | — |
| `--hrd-concat` | HRD Concat | เปิดปิด | ปิด | — |
| `--qpfile` | QP File | ข้อความ | — | — |
| `--force-flush` | Force Flush | ตัวเลือก | — | Flush the encoder only when all the input pictures are over, Flush all the frames even when the input is not over, Flush the slicetype decided frames only |

### Rate Control

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--crf-min` | Minimum CRF | ตัวเลข | 0 | — |
| `--crf-max` | Maximum CRF | ตัวเลข | 51 | — |
| `--vbv-bufsize` | VBV Bufsize | ตัวเลข | — | 0 ถึง 1000000 |
| `--vbv-maxrate` | VBV Maxrate | ตัวเลข | — | 0 ถึง 1000000 |
| `--vbv-init` | VBV Init | ตัวเลข | 0.9 | 0.5 ถึง 1.0 |
| `--vbv-end` | VBV End | ตัวเลข | — | 0 ถึง 1.0 |
| `--vbv-end-fr-adj` | VBV Adjust | ตัวเลข | — | 0 ถึง 1 |
| `--min-vbv-fullness` | Min VBV Fullness | ตัวเลข | 50 | 0 ถึง 100 |
| `--max-vbv-fullness` | Max VBV Fullness | ตัวเลข | 80 | 0 ถึง 100 |
| `--chunk-start` | Chunk Start | ตัวเลข | — | — |
| `--chunk-end` | Chunk End | ตัวเลข | — | — |
| `--lossless` | Lossless | เปิดปิด | — | — |
| `--multi-pass-opt-analysis` | Multipass analysis refinement along with multipass ratecontrol | เปิดปิด | — | — |
| `--multi-pass-opt-distortion` | Multipass refinement of qp based on distortion data | เปิดปิด | — | — |
| `--vbv-live-multi-pass` | VBV Live Multi Pass | เปิดปิด | — | — |
| `--analyze-src-pics` | Analyze SRC Pics | เปิดปิด | — | — |

### Rate Control 2

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--slow-firstpass` | Slow Firstpass | เปิดปิด | เปิด | — |
| `--strict-cbr` | Strict CBR | เปิดปิด | — | — |
| `--analysis-save` | Analysis Save | ข้อความ | — | — |
| `--analysis-load` | Analysis Load | ข้อความ | — | — |
| `--analysis-reuse-file` | Analysis Reuse File | ข้อความ | — | — |
| `--analysis-save-reuse-level` | Save Reuse Level | ตัวเลือก | — |  0 - Default,  1 - Lookahead information,  2 - Level 1 + intra/inter modes, ref's,  3 - Level 1 + intra/inter modes, ref's,  4 - Level 1 + intra/inter modes, ref's,  5 - Level 2 + rect-amp,  6 - Level 2 + rect-amp,  7 - Level 5 + AVC size CU refinement,  8 - Level 5 + AVC size Full CU analysis-info,  9 - Level 5 + AVC size Full CU analysis-info, 10 - Level 5 + Full CU analysis-info |
| `--analysis-load-reuse-level` | Load Reuse Level | ตัวเลือก | — |  0 - Default,  1 - Lookahead information,  2 - Level 1 + intra/inter modes, ref's,  3 - Level 1 + intra/inter modes, ref's,  4 - Level 1 + intra/inter modes, ref's,  5 - Level 2 + rect-amp,  6 - Level 2 + rect-amp,  7 - Level 5 + AVC size CU refinement,  8 - Level 5 + AVC size Full CU analysis-info,  9 - Level 5 + AVC size Full CU analysis-info, 10 - Level 5 + Full CU analysis-info |
| `--refine-analysis-type` | Refine Analysis Type | ข้อความ | — | — |
| `--scale-factor` | Scale Factor | ตัวเลข | — | — |
| `--refine-intra` | Refine Intra | ตัวเลข | — | 0 ถึง 4 |
| `--refine-inter` | Refine Inter | ตัวเลข | — | 0 ถึง 3 |
| `--dynamic-refine` | Dynamic Refine | เปิดปิด | — | — |
| `--refine-mv` | Refine MV | ตัวเลือก | — | Disabled, Level 1: Search around scaled MV, Level 2: Level 1 + Search around best AMVP cand, Level 3: Level 2 + Search around the other AMVP cand |
| `--refine-ctu-distortion` | Store/normalize ctu distortion in analysis-save/load. | เปิดปิด | — | — |

### Rate Control 3

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--hevc-aq` | Mode for HEVC Adaptive Quantization | เปิดปิด | ปิด | — |
| `--aq-strength` | AQ Strength | ตัวเลข | — | 0 ถึง 3 |
| `--aq-bias-strength` | AQ Bias Strength | ตัวเลข | 1 | 0 ถึง 3 |
| `--qp-adaptation-range` | QP Adaptation Range | ตัวเลข | 1.0 | 1 ถึง 6 |
| `--aq-motion` | AQ Motion | เปิดปิด | — | — |
| `--sbrc` | Segment based rate control | เปิดปิด | — | — |
| `--qg-size` | QG Size | ตัวเลือก | 32 | 64, 32, 16, 8 |
| `--ipratio` | IP Ratio | ตัวเลข | — | 0 ถึง 1000 |
| `--pbratio` | PB Ratio | ตัวเลข | — | 0 ถึง 1000 |
| `--qcomp` | QComp | ตัวเลข | — | 0.5 ถึง 1 |
| `--qpmin` | QP Minimum | ตัวเลข | 0 | 0 ถึง 68 |
| `--qpmax` | QP Maximum | ตัวเลข | 69 | 1 ถึง 69 |
| `--qpstep` | QP Step | ตัวเลข | 4 | 1 ถึง 70 |

### Rate Control 4

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--cbqpoffs` | CB QP Offset | ตัวเลข | — | -12 ถึง 12 |
| `--crqpoffs` | CR QP Offset | ตัวเลข | — | -12 ถึง 12 |
| `--qblur` | Temporally Blur Quants | ตัวเลข | 0.5 | 0 ถึง 1 |
| `--cplxblur` | Temporally Blur Complexity | ตัวเลข | 20 | 0 ถึง 100 |
| `--scaling-list` | Scaling List | ข้อความ | — | — |
| `--lambda-file` | Lambda File | ข้อความ | — | — |

### Foveated Encoding

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--fovea-gaze` | Fovea Gaze X | ตัวเลข | -1 | — |
| `--fovea-delta` | Fovea Delta | ตัวเลข | 0 | — |
| `--fovea-sigma` | Fovea Sigma | ตัวเลข | 0 | — |
| `--fovea-gaze-file` | Fovea Gaze File | ข้อความ | — | — |
| `--cutree` | CU Tree | เปิดปิด | — | — |
| `--rc-grain` | Specialised ratecontrol for film grain content | เปิดปิด | — | — |
| `--const-vbv` | Enable VBV algorithm to be consistent across runs | เปิดปิด | — | — |
| `--zones` | Zones | ข้อความ | — | — |
| `--zonefile` | Zone File | ข้อความ | — | — |
| `--max-ausize-factor` | Max AU size | ตัวเลข | 1 | 0.5 ถึง 1.0 |

### Loop Filter

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--deblock` | Deblocking | เปิดปิด | — | — |
| `--sao` | Sample Adaptive Offset | เปิดปิด | — | — |
| `--sao-non-deblock` | Specify how to handle depencency between SAO and deblocking filter | เปิดปิด | — | — |
| `--limit-sao` | Limit Sample Adaptive Offset | เปิดปิด | — | — |
| `--selective-sao` | Selective SAO | ตัวเลือก | 0 - Disable SAO for all slices | 0 - Disable SAO for all slices, 1 - Enable SAO only for I-slices, 2 - Enable SAO for I-slices & P-slices, 3 - Enable SAO for all reference slices, 4 - Enable SAO for all slices |

### VUI

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--sar` | Sample Aspect Ratio | ข้อความ | auto | — |
| `--display-window` | Display Window | ตัวเลือก | — | Undefined, Left, Top, Right, Bottom |
| `--overscan` | Overscan | ตัวเลือก | — | Undefined, Show, Crop |
| `--videoformat` | Videoformat | ตัวเลือก | — | Undefined, Component, PAL, NTSC, SECAM, MAC |
| `--range` | Range | ตัวเลือก | — | Undefined, Limited, Full |
| `--colorprim` | Colorprim | ตัวเลือก | — | Undefined, BT 2020, BT 470 BG, BT 470 M, BT 709, Film, SMPTE 170 M, SMPTE 240 M, SMPTE 428, SMPTE 431, SMPTE 432 |
| `--transfer` | Transfer | ตัวเลือก | — | Undefined, ARIB-STD-B67, BT 1361 E, BT 2020-10, BT 2020-12, BT 470 BG, BT 470 M, BT 709, IEC 61966-2-1, IEC 61966-2-4, Linear, Log 100, Log 316, SMPTE 170 M, SMPTE 2084, SMPTE 240 M, SMPTE 428 |
| `--colormatrix` | Colormatrix | ตัวเลือก | — | Undefined, BT 2020 C, BT 2020 NC, BT 470 BG, BT 709, Chroma-Derived-C, Chroma-Derived-NC, FCC, GBR, ICTCP, SMPTE 170 M, SMPTE 2085, SMPTE 240 M, YCgCo |
| `--chromaloc` | Chromaloc | ตัวเลือก | Undefined | Undefined, 0, 1, 2, 3, 4, 5 |

### VUI 2

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--master-display` | Master Display | ข้อความ | — | — |
| `--max-cll` | Maximum CLL | ตัวเลข | — | — |
| `--cll` | Emit content light level info SEI | เปิดปิด | เปิด | — |
| `--hdr10` | HDR10 | ตัวเลือก | — | Undefined, Yes, No |
| `--hdr10-opt` | Block-level luma and chroma QP optimization for HDR10 content | เปิดปิด | — | — |
| `--min-luma` | Minimum Luma | ตัวเลข | — | — |
| `--max-luma` | Maximum Luma | ตัวเลข | — | — |

### Bitstream

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--repeat-headers` | Repeat Headers | เปิดปิด | — | — |
| `--info` | Info | เปิดปิด | เปิด | — |
| `--hrd` | HRD | เปิดปิด | — | — |
| `--idr-recovery-sei` | Recovery SEI | เปิดปิด | ปิด | — |
| `--single-sei` | Single SEI | เปิดปิด | ปิด | — |
| `--temporal-layers` | Temporal Layers | เปิดปิด | — | — |
| `--aud` | AUD | เปิดปิด | — | — |
| `--eob` | Emit end of bitstream nal unit | เปิดปิด | — | — |
| `--eos` | Emit end of sequence nal unit | เปิดปิด | — | — |

### Bitstream 2

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--hash` | Hash | ตัวเลือก | — | None, MD5, CRC, Checksum |
| `--atc-sei` | Alternative transfer SEI: | ตัวเลข | -1 | -1 ถึง 99 |
| `--pic-struct` | Picture structure in SEI: | ตัวเลข | -1 | -1 ถึง 12 |
| `--log2-max-poc-lsb` | Maximum Picture Order Count | ตัวเลข | 8 | — |
| `--vui-timing-info` | VUI Timing Info | เปิดปิด | เปิด | — |
| `--vui-hrd-info` | VUI HRD Info | เปิดปิด | เปิด | — |
| `--opt-qp-pps` | Optimize QP in PPS | เปิดปิด | ปิด | — |
| `--opt-ref-list-length-pps` | Optimize L0 and L1 Ref List Length in PPS | เปิดปิด | ปิด | — |
| `--multi-pass-opt-rps` | Enable Storing | เปิดปิด | ปิด | — |
| `--opt-cu-delta-qp` | Optimize CU level QPs | เปิดปิด | ปิด | — |

### Statistic

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--ssim` | SSIM | เปิดปิด | — | — |
| `--psnr` | PSNR | เปิดปิด | — | — |

### Reconstructed Video

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--recon` | Recon File | ข้อความ | — | — |
| `--recon-depth` | Recon Depth | ตัวเลข | — | — |
| `--lowpass-dct` | Lowpass DCT | เปิดปิด | — | — |
| `--frame-dup` | Frame Duplication | เปิดปิด | — | — |
| `--dup-threshold` | PSNR Threshold | ตัวเลข | 70 | 1 ถึง 99 |
| `--mcstf` | GOP-based Temporal Filter | เปิดปิด | ปิด | — |
| `--mcstf-ref-range` | Maximum number of range for MCSTF | ตัวเลข | 2 | 0 ถึง 4 |
| `--selective-mcstf` | Skip MCSTF for GOPs estimated as clean (low noise) | เปิดปิด | ปิด | — |
| `--alpha` | Alpha channel support | เปิดปิด | ปิด | — |
| `--format` | Format | ตัวเลือก | Normal | Normal, Side-by-Side, Over-Under |
| `--scc` | Screen Content Coding | ตัวเลือก | 0 - Disabled | 0 - Disabled, 1 - Intrablockcopy fast search with 1x2 CTUs search range, 2 - Intrablockcopy full search |
| `--abr-ladder` | ABR Ladder File | ข้อความ | — | — |

### Performance

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--asm` | ASM | ข้อความ | — | — |
| `--pools` | Pools | ข้อความ | — | — |
| `--slices` | Slices | ตัวเลข | 1 | — |
| `--frame-threads` | Frame Threads | ตัวเลข | — | — |
| `--wpp` | Wavefront Parallel Processing | เปิดปิด | เปิด | — |

## SVT-AV1

### Input/Output

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--progress` | Progress | ตัวเลือก | 1: Normal (default) | 0: No Output, 1: Normal (default), 2: Patman86/AOMEnc Style Output |
| `--frames` | Frames To Be Encoded | ตัวเลข | 0 | — |
| `--skip` | Frames To Be Skipped | ตัวเลข | 0 | — |
| `--color-format` | Encoder Color Format | ตัวเลือก | 1: YUV420 (default) | 0: YUV400, 1: YUV420 (default), 2: YUV422, 3: YUV444 |
| `--enable-stat-report` | Stat Report | ตัวเลือก | 0: Off (default) | 0: Off (default), 1: Calculates and outputs PSNR SSIM metrics at the end of encoding |
| `--asm` | Limit Assembly Instruction Set | ตัวเลือก | MAX | C, MMX, SSE, SSE2, SSE3, SSSE3, SSE4.1, SSE4.2, AVX, AVX2, AVX512, MAX |
| `--lp` | Level Of Parallelism | ตัวเลข | 0 | 0 ถึง 6 |
| `--pin` | Pinned Execution | ตัวเลข | 0 | — |
| `--ss` | Target Socket | ตัวเลข | -1 | -1 ถึง 1 |

### Basic

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--preset` | Preset | ตัวเลือก | 8: Faster (default) | -1: Debug Option, 0: Slowest, 1: Extreme Slow, 2: Ultra Slow, 3: Very Slow, 4: Slower, 5: Slow, 6: Medium, 7: Fast, 8: Faster (default), 9: Very Fast, 10: Mega Fast, 11: Ultra Fast, 12: Extreme Fast, 13: Fastest |
| `--profile` | Profile | ตัวเลือก | 0: Main (default) | 0: Main (default), 1: High, 2: Professional |
| `--level` | Level | ตัวเลือก | Autodetect from input | Autodetect from input, 2.0, 2.1, 2.2, 2.3, 3.0, 3.1, 3.2, 3.3, 4.0, 4.1, 4.2, 4.3, 5.0, 5.1, 5.2, 5.3, 6.0, 6.1, 6.2, 6.3, 7.0, 7.1, 7.2, 7.3 |
| `--tune` | Tune | ตัวเลือก | 1: PSNR (default) | 0: VQ, 1: PSNR (default), 2: SSIM, 3: Still Image Quality, 4: MS-SSIM/SSIMULACRA2, 5: VMAF [Video Only] |
| `--fast-decode` | Fast Decode | ตัวเลือก | 0: Off (default) | 0: Off (default), 1: On, 2: On (Fastest) |
| `--adaptive-film-grain` | Adaptive Film Grain | ตัวเลือก | 1: Adaptive Blocksize Behavior (default) | 0: Default Blocksize Behavior, 1: Adaptive Blocksize Behavior (default) |
| `--max-tx-size` | Max TX Size | ตัวเลือก | 64 (default) | 32, 64 (default) |

### Rate Control

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--rc` | Rate Control Mode | ตัวเลือก | — | Quality (default), Variable Bitrate, Constant Bitrate |
| `--crf` | Constant Rate Factor | ตัวเลข | 35 | 1 ถึง 70 |
| `--cqp` | Constant Quantization Parameter | ตัวเลข | 35 | 1 ถึง 70 |
| `--qp` | Quantization Parameter | ตัวเลข | 35 | 1 ถึง 63 |
| `--tbr` | Target Bitrate | ตัวเลข | 2000 | 100 ถึง 100000 |
| `--mbr` | Maximum Bitrate | ตัวเลข | 0 | 0 ถึง 100000 |
| `--max-qp` | Maximum Quantizer | ตัวเลข | 63 | 1 ถึง 63 |
| `--min-qp` | Minimum Quantizer | ตัวเลข | 1 | 1 ถึง 62 |
| `--tf-strength` | Temporal Filtering Strength | ตัวเลือก | 3 (default) | 0, 1, 2, 3 (default), 4 |
| `--luminance-qp-bias` | Luminance QP Bias | ตัวเลข | 0 | 0 ถึง 100 |
| `--sharpness` | Sharpness Bias | ตัวเลือก | 0 (default) | -7, -6, -5, -4, -3, -2, -1, 0 (default), 1, 2, 3, 4, 5, 6, 7 |
| `--pass` `--passes` `--stats` | Passes | ตัวเลือก | 1-pass encode | 1-pass encode, 2-pass encode |
| `--aq-mode` | Adaptive Quantization | ตัวเลือก | 2: Deltaq pred efficiency (default) | 0: Off, 1: Variance base using AV1 segments, 2: Deltaq pred efficiency (default) |
| `--hbd-mds` | High Bit Depth Mode Decisions | ตัวเลือก | -1: Off (default) | -1: Off (default), 0: Forces 8-bit, 1: Forces 10-bit, 2: 8/10-bit Hybrid |
| `--qp-scale-compress-strength` | QP Scale Compress Strength | ตัวเลข | 0 | 0 ถึง 3 |
| `--ac-bias` | AC Bias in Rate Distortion | ตัวเลข | 0.0 | 0 ถึง 8 |
| `--recode-loop` | Recode Loop | ตัวเลือก | 4: Preset based decision (default) | 0: Off, 1: Allow recode for KF and exceeding maximum frame bandwidth, 2: Allow recode only for key frames, alternate reference frames, and Golden frames, 3: Allow recode for all frame types based on bitrate constraints, 4: Preset based decision (default) |
| `--enable-qm` | Enable quantisation matrices | เปิดปิด | ปิด | — |
| `--qm-max` | Max quant matrix flatness | ตัวเลข | 15 | 0 ถึง 15 |
| `--qm-min` | Min quant matrix flatness | ตัวเลข | 8 | 0 ถึง 15 |

### GOP size/type

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--keyint` | Keyint / GOP Size | ตัวเลือก | -2: ~5 seconds (default) | -2: ~5 seconds (default), 0: ""infinite"", 1 second, 2 seconds, 3 seconds, 4 seconds, 5 seconds, 6 seconds, 7 seconds, 8 seconds, 9 seconds, 10 seconds |
| `--irefresh-type` | Intra Refresh Type | ตัวเลือก | 2: Key Frame (Closed GOP) (default) | 1: FWD Frame (Open GOP), 2: Key Frame (Closed GOP) (default) |
| `--scd` | Scene Change Detection Control | ตัวเลือก | 0: Off (default) | 0: Off (default), 1: On |
| `--lookahead` | Lookahead | ตัวเลข | -1 | -1 ถึง 120 |
| `--hierarchical-levels` | Hierarchical Levels | ตัวเลือก | 4: 5 temporal layers (default) | 0: flat, 1: 2 temporal layers, 2: 3 temporal layers, 3: 4 temporal layers, 4: 5 temporal layers (default), 5: 6 temporal layers |
| `--pred-struct` | Prediction Structure | ตัวเลือก | 2: Random Access (default) | 1: Low Delay, 2: Random Access (default) |
| `--enable-dg` | Dynamic GOP | ตัวเลือก | 1: On (default) | 0: Off, 1: On (default) |
| `--startup-mg-size` | Startup Mini-GOP Size | ตัวเลือก | 0: Off (default) | 0: Off (default), 2: 3 temporal layers, 3: 4 temporal layers, 4: 5 temporal layers |

### AV1 Specific 1

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--tile-rows` | Tile Rows | ตัวเลข | 0 | 0 ถึง 6 |
| `--tile-columns` | Tile Columns | ตัวเลข | 0 | 0 ถึง 4 |
| `--enable-dlf` | Deblocking Loop Filter | ตัวเลือก | 1: On (default) | 0: Off, 1: On (default), 2: Slower, more accurate filtering |
| `--enable-cdef` | Constrained Directional Enhancement Filter | เปิดปิด | เปิด | — |
| `--enable-restoration` | Loop Restoration Filter | เปิดปิด | เปิด | — |
| `--enable-tpl-la` | Temporal Dependency Model | เปิดปิด | เปิด | — |
| `--enable-mfmv` | Motion Field Motion Vector | ตัวเลข | -1 | -1 ถึง 1 |
| `--enable-tf` | ALT-REF Frames | ตัวเลือก | 1: On (default) | 0: Off, 1: On (default), 2: Aadaptive |
| `--enable-kf-tf` | Enable MCTF for key frames | ตัวเลือก | 1: On (default) | 0: Off, 1: On (default) |
| `--enable-overlays` | Insertion of Overlayer Pictures | เปิดปิด | ปิด | — |
| `--scm` | Screen Content Detection Level | ตัวเลือก | 2: Content Adaptive (default) | 0: None, 1: Block Copy + Palette, 2: Content Adaptive (default), 3: Content Adaptive (Anti-Alias Aware) |
| `--enable-intrabc` | Enable Intra Block Copy | ตัวเลือก | 1: On (default) | 0: Off, 1: On (default) |
| `--film-grain` | Film Grain Level | ตัวเลข | 0 | 0 ถึง 50 |
| `--film-grain-denoise` | Film Grain Denoise | ตัวเลือก | 0: No denoising, film grain data is still in frame header (default) | 0: No denoising, film grain data is still in frame header (default), 1: Level of denoising is set by the film-grain parameter |
| `--fgs-table` | FGS Table | ข้อความ | — | — |

### AV1 Specific 2

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--superres-mode` | Super-Resolution Mode | ตัวเลือก | 0: None, no frame super-resolution allowed (default) | 0: None, no frame super-resolution allowed (default), 1: All frames are encoded at the specified scale, 2: All frames are coded at a random scale, 3: Super-resolution scale for a frame is determined based on the q_index, 4: Automatically select the mode for appropriate frames |
| `--superres-denom` | SuperRes Denominator | ตัวเลือก | 8: No scaling (default) | 8: No scaling (default), 9: 8/9-scaling, 10: 8/10-scaling, 11: 8/11-scaling, 12: 8/12-scaling, 13: 8/13-scaling, 14: 8/14-scaling, 15: 8/15-scaling, 16: Half-scaling |
| `--superres-kf-denom` | SuperRes Denominator for KeyFrames | ตัวเลือก | 8: No scaling (default) | 8: No scaling (default), 9: 8/9-scaling, 10: 8/10-scaling, 11: 8/11-scaling, 12: 8/12-scaling, 13: 8/13-scaling, 14: 8/14-scaling, 15: 8/15-scaling, 16: Half-scaling |
| `--superres-qthres` | SuperRes q-threshold | ตัวเลข | 43 | 0 ถึง 63 |
| `--superres-kf-qthres` | SuperRes q-threshold for KeyFrames | ตัวเลข | 43 | 0 ถึง 63 |
| `--sframe-dist` | S-Frame Interval | ตัวเลข | 0 | — |
| `--sframe-mode` | S-Frame Insertion Mode | ตัวเลือก | 2: Next altref frame will be made into an S-Frame (default) | 1: Considered frame will be made into an S-Frame only if it is an altref frame, 2: Next altref frame will be made into an S-Frame (default) |
| `--resize-mode` | Resize Mode | ตัวเลือก | 0: None, no frame resize allowed (default) | 0: None, no frame resize allowed (default), 1: Fixed mode, all frames are encoded at the specified scale of 8/denom, 2: Random mode, all frames are coded at a random scale, 3: Dynamic mode, scale for a frame is determined based on buffer level and average qp in rate control, 4: Random access mode, scaling is controlled by scale events |
| `--resize-denom` | Resize Denominator | ตัวเลือก | 8: No scaling (default) | 8: No scaling (default), 9: 8/9-scaling, 10: 8/10-scaling, 11: 8/11-scaling, 12: 8/12-scaling, 13: 8/13-scaling, 14: 8/14-scaling, 15: 8/15-scaling, 16: Half-scaling |
| `--resize-kf-denom` | Resize Denominator for KeyFrames | ตัวเลือก | 8: No scaling (default) | 8: No scaling (default), 9: 8/9-scaling, 10: 8/10-scaling, 11: 8/11-scaling, 12: 8/12-scaling, 13: 8/13-scaling, 14: 8/14-scaling, 15: 8/15-scaling, 16: Half-scaling |
| `--frame-resz-events` | Resize Events | ข้อความ |  | — |
| `--frame-resz-denoms` | Resize Denominator In Event | ข้อความ |  | — |
| `--frame-resz-kf-denoms` | Resize Denominator for KeyFrames In Event | ข้อความ |  | — |
| `--lossless` | Lossless | เปิดปิด | ปิด | — |
| `--avif` | Avif (Still-Picture Coding) | เปิดปิด | ปิด | — |

### Color Description

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--color-primaries` | Color Primaries | ตัวเลือก | Unspecified | Unspecified, BT.709, BT.470 System M (historical), BT.470 System B, G (historical), BT.601, SMPTE 240, Generic film (color filters using illuminant C), BT.2020, BT.2100, SMPTE 428 (CIE 1921 XYZ), SMPTE RP 431-2, SMPTE EG 432-1, EBU Tech. 3213-E |
| `--transfer-characteristics` | Transfer Characteristics | ตัวเลือก | Unspecified | Unspecified, BT.709, BT.470 System M (historical), BT.470 System B, G (historical), BT.601, SMPTE 240 M, Linear, Logarithmic (100 : 1 range), Logarithmic (100 * Sqrt(10) : 1 range), IEC 61966-2-4, BT.1361, sRGB or sYCC, BT.2020 10-bit systems, BT.2020 12-bit systems, SMPTE ST 2084, ITU BT.2100 PQ, SMPTE ST 428, BT.2100 HLG, ARIB STD-B67 |
| `--matrix-coefficients` | Matrix Coefficients | ตัวเลือก | Unspecified | Unspecified, Identity matrix, BT.709, US FCC 73.628, BT.470 System B, G (historical), BT.601, SMPTE 240 M, YCgCo, BT.2020 non-constant luminance, BT.2100 YCbCr, BT.2020 constant luminance, SMPTE ST 2085 YDzDx, Chromaticity-derived non-constant luminance, Chromaticity-derived constant luminance, BT.2100 ICtCp |
| `--color-range` | Color Range | ตัวเลือก | 0: Studio (default) | 0: Studio (default), 1: Full |
| `--chroma-sample-position` | Chroma Sample Position | ตัวเลือก | 0: Unknown (default) | 0: Unknown (default), 1: Vertical/Left - horizontally co-located with luma samples, vertical position in the middle between two luma samples, 2: Colocated/Topleft - co-located with luma samples |
| `--mastering-display` | Master Display | ข้อความ | — | — |
| `--content-light` | Maximum CLL | ตัวเลข | 0 | 0 ถึง 65535 |

### Variance Boost Options

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--enable-variance-boost` | Enable Variance Boost | ตัวเลือก | 0: Off (default) | 0: Off (default), 1: On |
| `--variance-boost-strength` | Variance Boost Strength | ตัวเลือก | 2: Gentle (default) | 1: Mild, 2: Gentle (default), 3: Medium, 4: Aggressive |
| `--variance-octile` | Variance Octile | ตัวเลือก | 5: 5/8th (default) | 1: 1/8th, 2: 2/8th, 3: 3/8th, 4: 4/8th, 5: 5/8th (default), 6: 6/8th, 7: 7/8th, 8: 8/8th |

## aom

### Basic

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--cfg` | Config File | ข้อความ | — | — |
| `--debug` | Debug | เปิดปิด | — | — |
| `--codec` | Codec | ข้อความ | — | — |
| `--passes` `--pass` | Passes | ตัวเลือก | Two Pass | One Pass, Two Pass |
| `--skip` | Skip first n frames | ตัวเลข | — | — |
| `--limit` | Stop after n frames | ตัวเลข | — | — |
| `--good` | Good Quality Deadline | เปิดปิด | — | — |
| `--rt` | Realtime Quality Deadline | เปิดปิด | — | — |
| `--verbose` | Show encoder parameters | เปิดปิด | — | — |
| `--psnr` | Show PSNR in status line | ตัวเลือก | 1 - PSNR calculated using input bit-depth (default) | 0 - Disable PSNR status line display, 1 - PSNR calculated using input bit-depth (default), 2 - PSNR calculated using stream bit-depth |
| `--q-hist` | Q-Hist (n-buckets) | ตัวเลข | — | — |
| `--rate-hist` | Rate Hist (n-buckets) | ตัวเลข | — | — |
| `--disable-warnings` | Disable Warnings | เปิดปิด | — | — |
| `--test-decode` | Test Decode | ตัวเลือก | — | Off, Fatal, Warn |

### Input/Output

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--input-bit-depth` | Input Bit Depth | ตัวเลือก | — | Automatic, 8, 10, 12 |
| `--bit-depth` | Bit Depth | ตัวเลือก | 10 | 8, 10, 12 |
| `--ivf` | Output IVF | เปิดปิด | — | — |
| `--obu` | Output OBU | เปิดปิด | — | — |
| `--webm` | Output WEBM (enabled by default when WebM IO is enabled) | เปิดปิด | — | — |

### Encoder Global 1

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--yv12` | YV12 | เปิดปิด | — | — |
| `--i420` | I420 | เปิดปิด | เปิด | — |
| `--i422` | I422 | เปิดปิด | — | — |
| `--i444` | I444 | เปิดปิด | — | — |
| `--usage` | Usage | ตัวเลข | — | — |
| `--threads` | Threads | ตัวเลข | 32 | — |
| `--profile` | Profile | ตัวเลข | — | — |
| `--width` | Width | ตัวเลข | — | — |
| `--height` | Height | ตัวเลข | — | — |

### Encoder Global 2

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--forced_max_frame_width` | Force Width | ตัวเลข | — | — |
| `--forced_max_frame_height` | Force Height | ตัวเลข | — | — |
| `--stereo-mode` | Stereo Mode | ตัวเลือก | — | Disabled, Mono, Left-Right, Bottom-Top, Top-Bottom, Right-Left |
| `--timebase` | Timebase precision | ข้อความ | — | — |
| `--fps` | Frame Rate | ข้อความ | — | — |
| `--global-error-resilient` | Global Error Resilient | ข้อความ | — | — |
| `--lag-in-frames` | Lag In Frames | ตัวเลข | 35 | 0 ถึง 999 |
| `--large-scale-tile` | Large Scale Tile Coding | ตัวเลือก | — | Off, On |
| `--monochrome` | Monochrome | เปิดปิด | — | — |
| `--full-still-picture-hdr` | Full header for still picture | เปิดปิด | — | — |
| `--use-16bit-internal` | Force 16-bit pipeline | เปิดปิด | — | — |

### Rate Control 1

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--drop-frame` | Drop Frame | ตัวเลข | — | — |
| `--resize-mode` | Resize Mode | ตัวเลข | — | — |
| `--resize-denominator` | Resize Denominator | ตัวเลข | — | — |
| `--resize-kf-denominator` | Resize KF Denominator | ตัวเลข | — | — |
| `--superres-mode` | SuperRes | ตัวเลข | — | — |
| `--superres-denominator` | SuperRes Denominator | ตัวเลข | — | — |
| `--superres-kf-denominator` | SuperRes KF Denominator | ตัวเลข | — | — |
| `--superres-qthresh` | SuperRes qThresh | ตัวเลข | — | — |
| `--superres-kf-qthresh` | SuperRes KF qThresh | ตัวเลข | — | — |
| `--end-usage` | Rate Mode | ตัวเลือก | Q (Constant Quality) | VBR, CBR, CQ (Constrained Quality), Q (Constant Quality) |
| `--cq-level` | CQ Level | ตัวเลข | 24 | — |
| `--target-bitrate` | Target Bitrate | ตัวเลข | 5000 | 0 ถึง 1000000 |
| `--min-q` | Minimum Quantizer | ตัวเลข | — | — |
| `--max-q` | Maximum Quantizer | ตัวเลข | — | — |

### Rate Control 2

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--undershoot-pct` | Datarate undershoot (min) target (%) | ตัวเลข | — | — |
| `--overshoot-pct` | Datarate overshoot (max) target (%) | ตัวเลข | — | — |
| `--buf-sz` | Client buffer size | ตัวเลข | — | — |
| `--buf-initial-sz` | Client initial buffer size (ms) | ตัวเลข | — | — |
| `--buf-optimal-sz` | Client optimal buffer size (ms) | ตัวเลข | — | — |
| `--bias-pct` | CBR/VBR bias (0=CBR, 100=VBR) | ตัวเลข | — | 0 ถึง 100 |
| `--minsection-pct` | GOP min bitrate (% of target) | ตัวเลข | — | — |
| `--maxsection-pct` | GOP max bitrate (% of target) | ตัวเลข | — | — |

### Keyframe Placement

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--enable-fwd-kf` | Enable forward reference keyframes | ตัวเลข | — | — |
| `--kf-min-dist` | Min keyframe interval | ตัวเลข | 0 | 0 ถึง 9999 |
| `--kf-max-dist` | Max keyframe interval | ตัวเลข | 9999 | 1 ถึง 9999 |
| `--disable-kf` | Disable keyframe placement | เปิดปิด | — | — |

### AV1 Specific 1

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--cpu-used` | CPU Used | ตัวเลือก | — | 0 - Slowest, 1 - Very Slow, 2 - Slower, 3 - Slow, 4 - Medium, 5 - Fast, 6 - Faster, 7 - Very Fast, 8 - Ultra Fast, 9 - Fastest |
| `--auto-alt-ref` | Auto Alt Ref | ตัวเลข | 1 | — |
| `--sharpness` | Sharpness | ตัวเลข | 0 | 0 ถึง 7 |
| `--static-thresh` | Static Threshold | ตัวเลข | 0 | 0 ถึง 9999 |
| `--row-mt` | Multi-Threading | เปิดปิด | เปิด | — |
| `--tile-columns` | Tile Columns | ตัวเลข | 0 | — |
| `--tile-rows` | Tile Rows | ตัวเลข | 0 | — |
| `--enable-tpl-model` | TPL model | ตัวเลือก | — | 0 - Off, 1 - Backward source based |
| `--enable-keyframe-filtering` | Keyframe Filtering | ตัวเลือก | 1 - Filter without overlay (default) | 0 - No filter, 1 - Filter without overlay (default), 2 - Filter with overlay (Experimental) |
| `--arnr-maxframes` | ARNR Max Frames | ตัวเลข | 7 | 0 ถึง 15 |
| `--arnr-strength` | ARNR Filter Strength | ตัวเลข | 5 | 0 ถึง 6 |

### AV1 Specific 2

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--tune` | Tune | ตัวเลือก | — | psnr, ssim, vmaf_with_preprocessing, vmaf_without_preprocessing, vmaf, vmaf_neg, butteraugli |
| `--max-intra-rate` | Max Intra Rate | ตัวเลข | — | — |
| `--max-inter-rate` | Max Inter Rate | ตัวเลข | — | — |
| `--gf-cbr-boost` | GF CBR Boost | ตัวเลข | — | — |
| `--lossless` | Lossless | เปิดปิด | — | — |
| `--enable-cdef` | CDEF | เปิดปิด | เปิด | — |
| `--enable-restoration` | Restoration | ตัวเลือก | On (default in Non-realtime mode) | Off (default in Realtime mode), On (default in Non-realtime mode) |
| `--enable-rect-partitions` | Rectangular partitions | เปิดปิด | เปิด | — |
| `--enable-ab-partitions` | AB partitions | เปิดปิด | เปิด | — |
| `--enable-1to4-partitions` | 14 And 41 partitions | เปิดปิด | เปิด | — |
| `--min-partition-size` | Min partition size | ตัวเลือก | — | 0 - Disabled, 4 - 4x4, 8 - 8x8, 16 - 16x16, 32 - 32x32, 64 - 64x64, 128 - 128x128 |
| `--max-partition-size` | Max partition size | ตัวเลือก | — | 0 - Disabled, 4 - 4x4, 8 - 8x8, 16 - 16x16, 32 - 32x32, 64 - 64x64, 128 - 128x128 |

### AV1 Specific 3

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--enable-dual-filter` | Dual filter | เปิดปิด | เปิด | — |
| `--enable-chroma-deltaq` | Chroma delta quant | เปิดปิด | ปิด | — |
| `--enable-intra-edge-filter` | Intra edge filtering | เปิดปิด | เปิด | — |
| `--enable-order-hint` | Order hint | เปิดปิด | เปิด | — |
| `--enable-tx64` | 64-pt transform | เปิดปิด | เปิด | — |
| `--enable-flip-idtx` | Extended transform type | เปิดปิด | เปิด | — |
| `--enable-rect-tx` | Rectangular transform | เปิดปิด | เปิด | — |
| `--enable-dist-wtd-comp` | Distance-weighted compound | เปิดปิด | เปิด | — |
| `--enable-masked-comp` | Masked (wedge/diff-wtd) compound | เปิดปิด | เปิด | — |
| `--enable-onesided-comp` | One sided compound | เปิดปิด | เปิด | — |
| `--enable-interintra-comp` | Interintra compound | เปิดปิด | เปิด | — |
| `--enable-smooth-interintra` | Smooth interintra mode | เปิดปิด | เปิด | — |
| `--enable-diff-wtd-comp` | Difference-weighted compound | เปิดปิด | เปิด | — |
| `--enable-interinter-wedge` | Interinter wedge compound | เปิดปิด | เปิด | — |
| `--enable-interintra-wedge` | Interintra wedge compound | เปิดปิด | เปิด | — |

### AV1 Specific 4

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--enable-global-motion` | Global motion | เปิดปิด | เปิด | — |
| `--enable-warped-motion` | Local warped motion | เปิดปิด | เปิด | — |
| `--enable-filter-intra` | Filter intra prediction mode | เปิดปิด | เปิด | — |
| `--enable-smooth-intra` | Smooth intra prediction modes | เปิดปิด | เปิด | — |
| `--enable-paeth-intra` | Paeth intra prediction mode | เปิดปิด | เปิด | — |
| `--enable-cfl-intra` | Chroma from luma intra prediction mode | เปิดปิด | เปิด | — |
| `--force-video-mode` | Force video mode | เปิดปิด | เปิด | — |
| `--enable-obmc` | OBMC | เปิดปิด | เปิด | — |
| `--enable-overlay` | Coding overlay frames | เปิดปิด | เปิด | — |
| `--enable-palette` | Palette prediction mode | เปิดปิด | เปิด | — |
| `--enable-intrabc` | Intra block copy prediction mode | เปิดปิด | เปิด | — |
| `--enable-angle-delta` | Intra angle delta | เปิดปิด | เปิด | — |
| `--disable-trellis-quant` | Disable Trellis Quant | ตัวเลือก | 3 - True for estimare yrd search (default) | 0 - False, 1 - True, 2 - True for RD Search, 3 - True for estimare yrd search (default) |
| `--enable-qm` | Enable QM | เปิดปิด | ปิด | — |
| `--qm-min` | Min QM Flatness | ตัวเลข | 8 | 0 ถึง 15 |
| `--qm-max` | Max QM Flatness | ตัวเลข | 15 | 0 ถึง 15 |

### AV1 Specific 5

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--reduced-tx-type-set` | Reduced set of transform types | เปิดปิด | — | — |
| `--use-intra-dct-only` | DCT only for INTRA modes | เปิดปิด | — | — |
| `--use-inter-dct-only` | DCT only for INTER modes | เปิดปิด | — | — |
| `--use-intra-default-tx-only` | Default-transform only for INTRA modes | เปิดปิด | — | — |
| `--quant-b-adapt` | Adaptive quantize_b | ตัวเลือก | Off | Off, On |
| `--coeff-cost-upd-freq` | Update freq for coeff costs | ตัวเลือก | Undefined | Undefined, 0 - SB, 1 - SB Row per Tile, 2 - Tile, 3 - Off |
| `--mode-cost-upd-freq` | Update freq for mode costs | ตัวเลือก | Undefined | Undefined, 0 - SB, 1 - SB Row per Tile, 2 - Tile, 3 - Off |
| `--mv-cost-upd-freq` | Update freq for mv costs | ตัวเลือก | Undefined | Undefined, 0 - SB, 1 - SB Row per Tile, 2 - Tile, 3 - Off |
| `--frame-parallel` | Frame Parallel | เปิดปิด | ปิด | — |
| `--error-resilient` | Error Resilient | เปิดปิด | ปิด | — |
| `--aq-mode` | AQ Mode | ตัวเลือก | — | Disabled, Variance, Complexity, Cyclic Refresh |
| `--deltaq-mode` | Delta QIndex Mode (req. enable-tpl-model) | ตัวเลือก | 1 - Deltaq Objective (default) | 0 - Disabled, 1 - Deltaq Objective (default), 2 - Deltaq placeholder, 3 - key frame visual quality, 4 - user rating based visual quality optimization |
| `--deltaq-strength` | Delta QIndex Strengh % | ตัวเลข | 100 | 0 ถึง 1000 |
| `--delta-lf-mode` | Delta-lf-Mode | เปิดปิด | ปิด | — |
| `--frame-boost` | Enable frame periodic boost | เปิดปิด | ปิด | — |
| `--noise-sensitivity` | Noise Sensitivity | ตัวเลข | — | — |
| `--tune-content` | Tune Content | ตัวเลือก | — | Default, Screen, Film |

### AV1 Specific 6

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--cdf-update-mode` | CDF Update | ตัวเลือก | Update CDF on all frames(default) | No Update, Update CDF on all frames(default), Selectively Update CDF on some frames |
| `--color-primaries` | Color Primaries | ตัวเลือก | — | unspecified, BT2020, BT601, BT709, BT470M, BT470BG, SMPTE170, XYZ, SMPTE240, SMPTE431, SMPTE432, FILM, EBU3213 |
| `--transfer-characteristics` | Transfer Characteristics | ตัวเลือก | — | unspecified, BT709, BT470M, BT470BG, BT601, SMPTE240, LIN, LOG100, LOG100SQ 10, IEC 61966, BT 1361, SRGB, BT2020-10bit, BT2020-12bit, SMPTE2084, HLG, SMPTE428 |
| `--matrix-coefficients` | Matrix Coefficients | ตัวเลือก | — |  unspecified, identity, BT470BG, BT601, BT709, BT2020NCL, BT2020CL, CHROMNCL, CHROMCL, FCC73, ICTCP, SMPTE2085, SMPTE240, YCGCO |
| `--chroma-sample-position` | Chroma Sample Position | ตัวเลือก | — | Unknown, Vertical, Colocated |
| `--min-gf-interval` | Min GF Interval | ตัวเลข | — | — |
| `--max-gf-interval` | Max GF Interval | ตัวเลข | — | — |
| `--gf-min-pyr-height` | Min height for GF gr. pyr. struct. | ตัวเลข | 0 | 0 ถึง 5 |
| `--gf-max-pyr-height` | Max height for GF gr. pyr. struct. | ตัวเลข | 5 | 0 ถึง 5 |
| `--sb-size` | Superblock size | ตัวเลือก | — | Dynamic, 64, 128 |
| `--num-tile-groups` | Num Tile Groups | ตัวเลข | 1 | — |
| `--mtu-size` | MTU Size | ตัวเลข | — | — |
| `--timing-info` | Timing info | ตัวเลือก | — | Unspecified, Constant, Model |

### AV1 Specific 7

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--max-reference-frames` | Max ref frames per frame | ตัวเลข | 7 | 3 ถึง 7 |
| `--reduced-reference-set` | Rreduced set of refs | เปิดปิด | ปิด | — |
| `--enable-ref-frame-mvs` | Temporal mv prediction | ตัวเลข | 1 | — |
| `--target-seq-level-idx` | Target sequence level index | ข้อความ | — | — |
| `--min-cr` | Minimum compression ratio | ตัวเลข | 0 | — |
| `--vbr-corpus-complexity-lap` | Average corpus complexity for 1pass VBR | ตัวเลข | 0 | 0 ถึง 10000 |
| `--input-chroma-subsampling-x` | Chroma subsampling x value | ตัวเลข | — | — |
| `--input-chroma-subsampling-y` | Chroma subsampling y value | ตัวเลข | — | — |
| `--sframe-dist` | S-Frame interval | ตัวเลข | — | — |
| `--sframe-mode` | S-Frame insertion mode | ตัวเลข | 1 | 1 ถึง 2 |
| `--annexb` | Save as Annex-B | ข้อความ | — | — |

### Grain Synthesis

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--film-grain-test` | Film grain test vectors | ตัวเลือก | — | None (default), test-1, test-2, test-3, test-4, test-5, test-6, test-7, test-8, test-9, test-10, test-11, test-12, test-13, test-14, test-15, test-16 |
| `--film-grain-table` | Film Grain Table | ข้อความ | — | — |
| `--denoise-noise-level` | Denoise Level | ตัวเลข | — | 0 ถึง 50 |
| `--denoise-block-size` | Denoise Block Size | ตัวเลข | 32 | 0 ถึง 64 |
| `--enable-dnl-denoising` | Apply Denoise Level Denoising | เปิดปิด | เปิด | — |

## rav1e

### Main

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--tune` | Tune | ตัวเลือก | — | PSNR, Psychovisual |
| `--first-pass` `--second-pass` | Passes | ตัวเลือก | — | One Pass, Two Passes |
| `--speed` | Speed | ตัวเลข | 6 | 0 ถึง 10 |
| `--quantizer` | Quantizer | ตัวเลข | 100 | 0 ถึง 255 |
| `--keyint` | Keyframe Interval | ตัวเลข | 240 | 0 ถึง 300 |
| `--min-keyint` | Min Keyframe | ตัวเลข | 12 | 0 ถึง 300 |
| `--threads` | Threads | ตัวเลข | — | 0 ถึง 20 |
| `--limit` | Limit | ตัวเลข | — | — |
| `--low-latency` | Low Latency | เปิดปิด | — | — |

### VUI

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--mastering-display` | Master Display | ข้อความ | — | — |
| `--content_light` | Content Light | ตัวเลข | — | — |
| `--primaries` | Primaries | ตัวเลือก | Unspecified | BT709, Unspecified, BT470M, BT470BG, ST170M, ST240M, Film, BT2020, ST428, P3DCI, P3Display, Tech3213 |
| `--matrix` | Matrix | ตัวเลือก | Unspecified | Identity, BT709, Unspecified, BT470M, BT470BG, ST170M, ST240M, YCgCo, BT2020NonConstantLuminance, BT2020ConstantLuminance, ST2085, ChromaticityDerivedNonConstantLuminance, ChromaticityDerivedConstantLuminance, ICtCp |
| `--transfer` | Transfer | ตัวเลือก | Unspecified | BT1886, Unspecified, BT470M, BT470BG, ST170M, ST240M, Linear, Logarithmic100, Logarithmic316, XVYCC, BT1361E, SRGB, BT2020Ten, BT2020Twelve, PerceptualQuantizer, ST428, HybridLogGamma |
| `--range` | Range | ตัวเลือก | — | Unspecified, Limited, Full |

## vvenc

### Basic

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--TargetBitrate` `--QP` `--Pass` `--NumPasses` `--RCStatsFile` | Mode | ตัวเลือก | — | Bitrate, Quantizer, Two Pass |
| `--TargetBitrate` | Target Bitrate | ตัวเลข | 5000 | 0 ถึง 1000000 |
| `--QP` | Quantizer | ตัวเลข | 32 | 0 ถึง 63 |
| `--preset` | Preset | ตัวเลือก | Medium | None, Faster, Fast, Medium, Slow, Slower, Medium_LowDecEnergy, Firstpass, ToolTest |
| `--Profile` | Profile | ตัวเลือก | — | Automatic, main_10, main_10_still_picture |
| `--Level` | Level | ตัวเลือก | — | Automatic, 1.0, 2.0, 2.1, 3.0, 3.1, 4.0, 4.1, 5.0, 5.1, 5.2, 6.0, 6.1, 6.2, 6.3, 15.5 |
| `--Tier` | Tier | ตัวเลือก | — | Main, High |
| `--Verbosity` | Verbosity | ตัวเลือก | 5: Verbose (Default) | 0: Silent, 1: Error, 2: Warning, 3: Info, 4: Notice, 5: Verbose (Default), 6: Debug |
| `--SIMD` | SIMD | ตัวเลือก | — | Automatic, SCALAR, SSE41, SSE42, AVX, AVX2, AVX512 |

### I/O

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--OutputBitDepth` | Output Bit-Depth | ตัวเลือก | — | Automatic, 8, 10, 12 |
| `--FrameSkip` | Frames To Be Skipped | ตัวเลข | — | — |
| `--FramesToBeEncoded` | Frames To Be Encoded | ตัวเลข | — | — |

### Threading

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--Threads` | Threads | ตัวเลข | — | 0 ถึง 128 |
| `--MaxParallelFrames` | Max Parallel Frames | ตัวเลข | -1 | -1 ถึง 128 |

### Rate Control

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--LookAhead` | LookAhead | ตัวเลข | -1 | -1 ถึง 1 |

## NVENC

### Input/Output

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--interlace` | Interlace | ตัวเลือก | — | Disabled, Top Field First, Bottom Field First, Auto |
| `--input-option` | Input Option | ข้อความ | — | — |
| `--input-analyze` | Input Analyze | ตัวเลข | 5 | 1 ถึง 600 |

### Basic

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--qvbr` `--cqp` `--cbr` `--vbr` | Mode | ตัวเลือก | — | QVBR: Constant Quality Mode, CQP: Constant QP, CBR: Constant Bitrate, VBR: Variable Bitrate |
| `--codec` | Codec | ตัวเลือก | — | H.264, H.265, AV1 |
| `--preset` | Preset | ตัวเลือก | P4 (Default) | Default, Quality, Performance, P1 (Performance), P2, P3, P4 (Default), P5, P6, P7 (Quality) |
| `--tune` | Tune | ตัวเลือก | Undefined (Default) | Undefined (Default), HQ, Low Latency, Ultra Low Latency, Lossless |
| `--output-depth` | Output Depth | ตัวเลือก | 8-Bit | 8-Bit, 10-Bit |
| `--output-csp` | Colorspace | ตัวเลือก | — | YUV420 (Default), YUV422, YUV444, RGB, YUVA420 |
| `--profile` | Profile | ตัวเลือก | Main | Auto, Baseline, Main, High, High 444 |
| `--tier` | Tier | ตัวเลือก | — | Main, High |
| `--level` | Level | ตัวเลือก | — | Auto, 1, 1.1, 1.2, 1.3, 2, 2.1, 2.2, 3, 3.1, 3.2, 4, 4.1, 4.2, 5, 5.1, 5.2 |
| `--cbr` `--vbr` | Bitrate | ตัวเลข | 5000 | 0 ถึง 1000000 |
| `--vbr-quality` | VBR Quality | ตัวเลข | 0 | 0 ถึง 51 |
| `--qvbr` | VBR Quality | ตัวเลข | 28 | 0 ถึง 51 |
| `--cqp` | QP | ตัวเลข | 18 | 0 ถึง 63 |

### Rate Control

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--dynamic-rc` | Dynamic RC | ข้อความ | — | — |
| `--multipass` | Multipass | ตัวเลือก | — | None, 2Pass-Quarter, 2Pass-Full |
| `--qp-init` | Initial QP | ตัวเลข | 20 | 0 ถึง 51 |
| `--qp-max` | Maximum QP | ตัวเลข | 51 | 0 ถึง 51 |
| `--qp-min` | Minimum QP | ตัวเลข | 0 | 0 ถึง 51 |
| `--chroma-qp-offset` | QP offset for chroma | ตัวเลข | — | — |
| `--vbv-bufsize` | VBV Bufsize | ตัวเลข | — | 0 ถึง 1000000 |
| `--max-bitrate` | Max Bitrate | ตัวเลข | — | 0 ถึง 1000000 |
| `--aq` | Adaptive Quantization (Spatial) | เปิดปิด | — | — |
| `--aq-strength` | AQ Strength | ตัวเลข | — | 0 ถึง 15 |
| `--aq-temporal` | Adaptive Quantization (Temporal) | เปิดปิด | — | — |
| `--lossless` | Lossless | เปิดปิด | — | — |

### Slice Decision

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--direct` | B-Direct Mode | ตัวเลือก | — | Automatic, None, Spatial, Temporal |
| `--bref-mode` | B-Frame Ref. Mode | ตัวเลือก | — | Auto, Disabled, Each, Middle |
| `--bframes` | B-Frames | ตัวเลข | 3 | 0 ถึง 16 |
| `--ref` | Ref Frames | ตัวเลข | 3 | 0 ถึง 16 |
| `--refs-forward` | Refs Forward | ตัวเลือก | — | 0 - Auto, 1 - Last, 2 - Last2, 3 - Last3, 4 - Golden |
| `--refs-backward` | Refs Backward | ตัวเลือก | — | 0 - Auto, 1 - Backward, 2 - Altref2, 3 - Altref |
| `--lookahead` | Lookahead | ตัวเลข | — | 0 ถึง 32 |
| `--lookahead-level` | Lookahead Level | ตัวเลข | 0 | 0 ถึง 3 |
| `--gop-len` | GOP Length | ตัวเลข | — | — |
| `--slices` | Slices | ตัวเลข | — | — |
| `--multiref-l0` | Multi Ref L0 | ตัวเลข | — | 0 ถึง 7 |
| `--multiref-l1` | Multi Ref L1 | ตัวเลข | — | 0 ถึง 7 |
| `--strict-gop` | Strict GOP | เปิดปิด | — | — |
| `--no-b-adapt` | B-Adapt | เปิดปิด | เปิด | — |
| `--no-i-adapt` | I-Adapt | เปิดปิด | เปิด | — |
| `--nonrefp` | Enable adapt. non-reference P frame insertion | เปิดปิด | — | — |

### Analysis

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--adapt-transform` | Adaptive Transform | ตัวเลือก | — | Automatic, Enabled, Disabled |
| `--cu-min` | Minimum CU Size | ตัวเลข | — | 0 ถึง 32 |
| `--cu-max` | Maximum CU Size | ตัวเลข | — | 0 ถึง 64 |
| `--tf-level` | Temporal Filtering | ตัวเลือก | — | 0 (default), 4 |
| `--part-size-min` | Part Size Min | ตัวเลือก | — | 0 (auto), 4, 8, 16, 32, 64 |
| `--part-size-max` | Part Size Max | ตัวเลือก | — | 0 (auto), 4, 8, 16, 32, 64 |
| `--tile-columns` | Tile Columns | ตัวเลือก | — | 0 (auto), 1, 2, 4, 8, 16, 32, 64 |
| `--tile-rows` | Tile Rows | ตัวเลือก | — | 0 (auto), 1, 2, 4, 8, 16, 32, 64 |
| `--temporal-layers` | Temporal Layers | ตัวเลข | — | — |
| `--weightp` | Enable weighted prediction in P slices | เปิดปิด | — | — |

### VPP › Misc

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-curves` | Curves | ข้อความ | — | — |
| `--vpp-overlay` | Overlay | ข้อความ | — | — |
| `--vpp-subburn` | Subburn | ข้อความ | — | — |
| `--vpp-rotate` | Rotate | ตัวเลือก | — | Disabled, 90, 180, 270 |
| `--vpp-rff` | Enable repeat field flag | เปิดปิด | — | — |
| `--vpp-select-every` | Select Every | เปิดปิด | — | — |

### VPP › Misc 2

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-tweak` | Tweaking | เปิดปิด | — | — |
| `--vpp-pad` | Padding | เปิดปิด | — | — |
| `--vpp-smooth` | Smooth | เปิดปิด | — | — |

### VPP › Misc 3

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-transform` | Flip X | เปิดปิด | — | — |
| `--vpp-decimate` | Decimate | ข้อความ | — | — |
| `--vpp-mpdecimate` | MP Decimate | ข้อความ | — | — |

### VPP › Colorspace

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-colorspace` | Colorspace | เปิดปิด | — | — |

### VPP › Ngx-TrueHDR

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-ngx-truehdr` | — | เปิดปิด | — | — |

### VPP › Deband

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-deband` | Deband | เปิดปิด | — | — |

### VPP › Deinterlace

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-deinterlace` | Deinterlace Mode | ตัวเลือก | — | Normal, Adaptive, Bob |
| `--vpp-yadif` | Yadif Mode | ตัวเลือก | — | Auto, TFF, BFF, Bob, Bob TFF, Bob BFF |
| `--vpp-afs` | INI | ข้อความ | — | — |
| `--vpp-decomb` | Full | ตัวเลือก | On (Default) | Off, On (Default) |
| `--vpp-nnedi` | Field | ตัวเลือก | — | auto, top, bottom, bob, bob_tff, bob_bff |

### VPP › Denoise

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-fft3d` | FFT3D | เปิดปิด | — | — |
| `--vpp-knn` | Denoise using K-nearest neighbor | เปิดปิด | — | — |

### VPP › Denoise 2

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-convolution3d` | 3D noise reduction | เปิดปิด | — | — |
| `--vpp-pmd` | Denoise using PMD | เปิดปิด | — | — |

### VPP › Denoise 3

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-gauss` | Gauss | ตัวเลือก | — | Disabled, 3, 5, 7 |
| `--vpp-denoise-dct` | Denoise DCT | เปิดปิด | — | — |
| `--vpp-nvvfx-denoise` | Webcam denoise filter | เปิดปิด | — | — |
| `--vpp-nvvfx-artifact-reduction` | Artifact reduction filter | เปิดปิด | — | — |
| `--vpp-nlmeans` | Nlmeans | เปิดปิด | — | — |

### VPP › LibPlacebo › Deband

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-libplacebo-deband` | LibPlacebo-Deband | เปิดปิด | — | — |

### VPP › LibPlacebo › Shader

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-libplacebo-shader` | LibPlacebo-Shader | เปิดปิด | — | — |

### VPP › LibPlacebo › Tonemapping

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-libplacebo-tonemapping` | LibPlacebo-Tonemapping | เปิดปิด | — | — |

### VPP › LibPlacebo › Tonemapping 2

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-libplacebo-tonemapping-lut` |      LUT File Path | ข้อความ | — | — |

### VPP › Resize

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-resize` | Resize | เปิดปิด | — | — |

### VPP › Sharpness

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-edgelevel` | Edgelevel filter to enhance edge | เปิดปิด | — | — |
| `--vpp-unsharp` | Unsharp Filter | เปิดปิด | — | — |
| `--vpp-warpsharp` | Warpsharp filter | เปิดปิด | — | — |

### VUI

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--master-display` | Master Display | ข้อความ | — | — |
| `--sar` | Sample Aspect Ratio | ข้อความ | auto | — |
| `--dhdr10-info` | HDR10 Info File | ข้อความ | — | — |
| `--dolby-vision-profile` | Dolby Vision Profile | ตัวเลือก | — | Undefined, 5, 8.1, 8.2, 8.4 |
| `--dolby-vision-rpu` | Dolby Vision RPU | ข้อความ | — | — |
| `--videoformat` | Videoformat | ตัวเลือก | — | Undefined, NTSC, Component, PAL, SECAM, MAC |
| `--colormatrix` | Colormatrix | ตัวเลือก | — | Undefined, BT 2020 C, BT 2020 NC, BT 470 BG, BT 709, FCC, GBR, SMPTE 170 M, SMPTE 240 M, YCgCo |
| `--colorprim` | Colorprim | ตัวเลือก | — | Undefined, BT 2020, BT 470 BG, BT 470 M, BT 709, Film, SMPTE 170 M, SMPTE 240 M |
| `--transfer` | Transfer | ตัวเลือก | — | Undefined, ARIB-STD-B67, Auto, BT 1361 E, BT 2020-10, BT 2020-12, BT 470 BG, BT 470 M, BT 709, IEC 61966-2-1, IEC 61966-2-4, Linear, Log 100, Log 316, SMPTE 170 M, SMPTE 240 M, SMPTE 2084, SMPTE 428 |
| `--colorrange` | Colorrange | ตัวเลือก | — | Undefined, Auto, Limited, TV, Full, PC |
| `--atc-sei` | ATC SEI | ตัวเลือก | Unknown | Undef, Unknown, Auto, Auto_Res, BT 709, SMPTE 170 M, BT 470 M, BT 470 BG, SMPTE 240 M, Linear, Log 100, Log 316, IEC 61966-2-4, BT 1361 E, IEC 61966-2-1, BT 2020-10, BT 2020-12, SMPTE 2084, SMPTE 428, ARIB-STD-B67 |
| `--split-enc` | Split Enc | ตัวเลือก | — | Split frame forced mode disabled, split frame auto mode enabled., Split frame forced mode enabled w/ no. of strips auto-selected by driver., Forced 2-strip split frame encoding (if NVENC <= 1 1-strip encode)., Forced 3-strip split frame encoding (if NVENC > 2, NVENC no# of strips otherwise)., Forced 4-strip split frame encoding (if NVENC > 3, NVENC no# of strips otherwise)., Both split frame auto mode and forced mode are disabled. |

### VUI 2

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--max-cll` | Maximum CLL | ตัวเลข | — | — |
| `--chromaloc` | Chromaloc | ตัวเลข | — | 0 ถึง 5 |
| `--pic-struct` | Set the picture structure and emits it in the picture timing SEI message | เปิดปิด | — | — |
| `--aud` | Insert Access Unit Delimiter NAL | เปิดปิด | — | — |
| `--repeat-headers` | Output VPS, SPS and PPS for every IDR frame | เปิดปิด | — | — |

### Performance

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--thread-affinity` | Thread Affinity | ข้อความ | — | — |
| `--perf-monitor` | Perf. Monitor | ข้อความ | — | — |
| `--cuda-schedule` | Cuda Schedule | ตัวเลือก | CPU will sleep when waiting GPU tasks | Let cuda driver to decide, CPU will spin when waiting GPU tasks, CPU will yield when waiting GPU tasks, CPU will sleep when waiting GPU tasks |
| `--output-buf` | Output Buffer | ตัวเลือก | — | 8, 16, 32, 64, 128 |
| `--output-thread` | Output Thread | ตัวเลือก | — | Automatic, Disabled, One Thread |
| `--perf-monitor-interval` | Perf. Mon. Interval | ตัวเลข | 500 | — |
| `--max-procfps` | Limit performance to lower resource usage | เปิดปิด | — | — |
| `--lowlatency` | Low Latency | เปิดปิด | — | — |
| `--task-perf-monitor` | Task Perf Monitor | เปิดปิด | — | — |

### Statistic

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--log` | Log File | ข้อความ | — | — |
| `--log-level` | Log Level | ตัวเลือก | — | Info, Debug, Warn, Error, Quiet |
| `--disable-nvml` | NVML GPU Monitoring | ตัวเลือก | — | Enabled NVML (default), Disable NVML when system has one CUDA devices, Always disable NVML |
| `--ssim` | SSIM | เปิดปิด | — | — |
| `--psnr` | PSNR | เปิดปิด | — | — |
| `--vmaf` | VMAF | เปิดปิด | — | — |

### Misc

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--keyfile` | Keyframes File | ข้อความ | — | — |
| `--timecode` | Timecode File | ข้อความ | — | — |
| `--data-copy` | Data Copy | ข้อความ | — | — |
| `--mv-precision` | MV Precision | ตัวเลือก | — | Automatic, Q-pel, Half-pel, Full-pel |
| `--cabac` `--cavlc` | Cabac/Cavlc | ตัวเลือก | — | Disabled, Cabac, Cavlc |
| `--device` | Device | ตัวเลข | -1 | -1 ถึง 16 |
| `--deblock` | Deblock | เปิดปิด | เปิด | — |
| `--bluray` | Blu-ray | เปิดปิด | — | — |

## QSV

### Basic

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--device` | Device | ตัวเลือก | — | Automatic, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12 |
| `--avbr` `--cbr` `--cqp` `--icq` `--la` `--la-hrd` `--la-icq` `--qvbr` `--vbr` `--vcm` | Mode | ตัวเลือก | ICQ - Intelligent Constant Quality | AVBR - Average Variable Bitrate, CBR - Constant Bitrate, CQP - Constant QP, ICQ - Intelligent Constant Quality, LA - VBR Lookahead, LA-HRD - VBR HRD Lookahead, LA-ICQ - Intelligent Constant Quality Lookahead, QVBR - Quality-Defined Variable Bitrate, VBR - Variable Bitrate, VCM - Video Conferencing Mode |
| `--codec` | Codec | ตัวเลือก | — | H.264, H.265, MPEG-2, VP9, AV1 |
| `--quality` | Preset | ตัวเลือก | Balanced | Best, Higher, High, Balanced, Fast, Faster, Fastest |
| `--profile` | Profile | ตัวเลือก | — | Automatic, Baseline, Main, High |
| `--tier` | Tier | ตัวเลือก | — | Main, High |
| `--level` | Level | ตัวเลือก | — | Automatic, 1, 1b, 1.1, 1.2, 1.3, 2, 2.1, 2.2, 3, 3.1, 3.2, 4, 4.1, 4.2, 5, 5.1, 5.2 |
| `--tune` | Tune | ตัวเลือก | — | Default, PSNR, SSIM, MS_SSIM, VMAF, Perceptual |
| `--output-depth` | Output Depth | ตัวเลือก | 8-Bit | 8-Bit, 10-Bit |
| `--output-csp` | Colorspace | ตัวเลือก | — | YUV420 (Default), YUV444, RGB, YUVA420 |
| `--cqp` | QP | ตัวเลข | 18 | 0 ถึง 63 |
| `--bitrate` | Bitrate | ตัวเลข | 5000 | 0 ถึง 1000000 |
| `--qvbr-quality` | QVBR Quality | ตัวเลข | 18 | 0 ถึง 51 |

### Analysis

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--trellis` | Trellis | ตัวเลือก | — | Automatic, Off, I, IP, All |
| `--ctu` | CTU | ตัวเลือก | — | 16, 32, 64 |
| `--repartition-check` | Repartition Check | เปิดปิด | — | — |

### Slice Decision

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--la-quality` | LA Quality | ตัวเลือก | — | Automatic, Fast, Medium, Slow |
| `--slices` | Slices | ตัวเลข | — | — |
| `--la-depth` | Lookahead Depth | ตัวเลข | — | 0 ถึง 100 |
| `--la-window-size` | LA Window Size | ตัวเลข | — | — |
| `--bframes` | B-Frames | ตัวเลข | 3 | 0 ถึง 16 |
| `--ref` | Ref Frames | ตัวเลข | — | 0 ถึง 16 |
| `--gop-len` | GOP Length | ตัวเลข | — | — |
| `--b-pyramid` | B-Pyramid | เปิดปิด | — | — |
| `--b-adapt` | Adaptive B-Frame Insert | เปิดปิด | — | — |
| `--i-adapt` | Adaptive I-Frame Insert | เปิดปิด | — | — |
| `--adapt-ltr` | Adaptive LTR frames | เปิดปิด | — | — |
| `--extbrc` | Extended Rate Control | เปิดปิด | — | — |
| `--direct-bias-adjust` | Direct Bias Adjust | เปิดปิด | — | — |
| `--strict-gop` | Strict Gop | เปิดปิด | — | — |
| `--open-gop` | Open Gop | เปิดปิด | — | — |

### Rate Control

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vbv-bufsize` | VBV Bufsize | ตัวเลข | — | 0 ถึง 1000000 |
| `--max-bitrate` | Max Bitrate | ตัวเลข | — | — |
| `--qp-max` | Maximum QP | ตัวเลข | 51 | 0 ถึง 51 |
| `--qp-min` | Minimum QP | ตัวเลข | 0 | 0 ถึง 51 |
| `--qp-offset` | QP Offset I | ตัวเลข | — | — |
| `--avbr-unitsize` | AVBR Unitsize | ตัวเลข | 90 | — |
| `--mbbrc` | Per macro block rate control | เปิดปิด | — | — |

### Motion Search

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--mv-scaling` | MV Scaling | ตัวเลือก | — | Default, MV cost to be 0, MV cost 1/2 of default, MV cost 1/4 of default, MV cost 1/8 of default |
| `--weightb` | B-Frame Weight Prediction | เปิดปิด | — | — |
| `--weightp` | P-Frame Weight Prediction | เปิดปิด | — | — |

### Performance

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--output-buf` | Output Buffer | ตัวเลือก | — | 8, 16, 32, 64, 128 |
| `--hyper-mode` | Hyper Mode | ตัวเลือก | — | Off (Default), On - Use Hyper Encode, Adaptive - Use Hyper Encode whenever possible |
| `--input-buf` | Input Buffer | ตัวเลข | — | 0 ถึง 16 |
| `--mfx-thread` | Input Threads MFX | ตัวเลข | — | — |
| `--output-thread` | Output Thread | ตัวเลข | — | 0 ถึง 64 |
| `--async-depth` | Async Depth | ตัวเลข | — | 0 ถึง 64 |
| `--min-memory` | Minimize memory usage | เปิดปิด | — | — |
| `--max-procfps` | Limit performance to lower resource usage | เปิดปิด | — | — |

### VPP › Misc

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-subburn` | Subburn | ข้อความ | — | — |
| `--vpp-rotate` | Rotate | ตัวเลือก | — | Disabled, 90, 180, 270 |
| `--vpp-image-stab` | Image Stabilizer | ตัวเลือก | — | Disabled, Upscale, Box |
| `--vpp-mirror` | Mirror Image | ตัวเลือก | — | Disabled, H, V |
| `--vpp-detail-enhance` | Detail Enhance | ตัวเลข | — | 0 ถึง 100 |
| `--vpp-rff` | RFF | เปิดปิด | เปิด | — |
| `--vpp-perc-pre-enc` | Perceptual Pre Encode | เปิดปิด | — | — |
| `--vpp-mctf` | Enable Mctf | เปิดปิด | — | — |

### VPP › Misc 2

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-tweak` | Tweaking | เปิดปิด | — | — |
| `--vpp-pad` | Padding | เปิดปิด | — | — |
| `--vpp-smooth` | Smooth | เปิดปิด | — | — |

### VPP › Misc 3

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-denoise-dct` | Denoise DCT | เปิดปิด | — | — |
| `--vpp-fft3d` | FFT3D | เปิดปิด | — | — |

### VPP › Misc 4

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-transform` | Flip X | เปิดปิด | — | — |
| `--vpp-decimate` | Decimate | ข้อความ | — | — |
| `--vpp-mpdecimate` | MP Decimate | ข้อความ | — | — |

### VPP › Colorspace

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-colorspace` | Colorspace | เปิดปิด | — | — |

### VPP › Deband

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-deband` | Deband | เปิดปิด | — | — |

### VPP › Deinterlace

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-deinterlace` | Deinterlace | ตัวเลือก | — | None, Normal, Inverse Telecine, Double Framerate |
| `--vpp-decomb` | Decomb | เปิดปิด | — | — |

### VPP › Denoise

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-nlmeans` | Nlmeans | เปิดปิด | — | — |
| `--vpp-pmd` | Pmd | เปิดปิด | — | — |
| `--vpp-denoise` | Denoise | เปิดปิด | — | — |

### VPP › LibPlacebo › Deband

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-libplacebo-deband` | LibPlacebo-Deband | เปิดปิด | — | — |

### VPP › LibPlacebo › Shader

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-libplacebo-shader` | LibPlacebo-Shader | เปิดปิด | — | — |

### VPP › LibPlacebo › Tonemapping

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-libplacebo-tonemapping` | LibPlacebo-Tonemapping | เปิดปิด | — | — |

### VPP › LibPlacebo › Tonemapping 2

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-libplacebo-tonemapping-lut` |      LUT File Path | ข้อความ | — | — |

### VPP › Resize

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-resize` | Resize | เปิดปิด | — | — |
| `--vpp-resize-mode` | Resize Mode | ตัวเลือก | — | Auto, Lowpower, Quality |

### VPP › Sharpness

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-edgelevel` | Edgelevel filter to enhance edge | เปิดปิด | — | — |
| `--vpp-unsharp` | Unsharp Filter | เปิดปิด | — | — |
| `--vpp-warpsharp` | Warpsharp filter | เปิดปิด | — | — |

### VUI

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--master-display` | Master Display | ข้อความ | — | — |
| `--sar` | Sample Aspect Ratio | ข้อความ | auto | — |
| `--dhdr10-info` | HDR10 Info File | ข้อความ | — | — |
| `--dolby-vision-profile` | Dolby Vision Profile | ตัวเลือก | — | Undefined, 5, 8.1, 8.2, 8.4 |
| `--dolby-vision-rpu` | Dolby Vision RPU | ข้อความ | — | — |
| `--videoformat` | Videoformat | ตัวเลือก | — | Undefined, NTSC, Component, PAL, SECAM, MAC |
| `--colormatrix` | Colormatrix | ตัวเลือก | — | Undefined, Auto, BT 709, SMPTE 170 M, BT 470 BG, SMPTE 240 M, YCgCo, FCC, GBR, BT 2020 NC, BT 2020 C |
| `--colorprim` | Colorprim | ตัวเลือก | — | Undefined, Auto, BT 709, SMPTE 170 M, BT 470 M, BT 470 BG, SMPTE 240 M, Film, BT 2020 |
| `--transfer` | Transfer | ตัวเลือก | — | Undefined, Auto, BT 709, SMPTE 170 M, BT 470 M, BT 470 BG, SMPTE 240 M, Linear, Log 100, Log 316, IEC 61966-2-4, BT 1361 E, IEC 61966-2-1, BT 2020-10, BT 2020-12, SMPTE 2084, SMPTE 428, ARIB-STD-B67 |
| `--colorrange` | Colorrange | ตัวเลือก | — | Limited, Full, Auto |
| `--atc-sei` | ATC SEI | ตัวเลือก | Unknown | Undef, Unknown, Auto, Auto_Res, BT 709, SMPTE 170 M, BT 470 M, BT 470 BG, SMPTE 240 M, Linear, Log 100, Log 316, IEC 61966-2-4, BT 1361 E, IEC 61966-2-1, BT 2020-10, BT 2020-12, SMPTE 2084, SMPTE 428, ARIB-STD-B67 |
| `--max-cll` | Maximum CLL | ตัวเลข | — | — |
| `--chromaloc` | Chromaloc | ตัวเลข | — | 0 ถึง 5 |
| `--pic-struct` | Set the picture structure and emits it in the picture timing SEI message | เปิดปิด | — | — |
| `--fullrange` | Fullrange | เปิดปิด | — | — |
| `--aud` | AUD | เปิดปิด | — | — |

### Input/Output

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--input-option` | Input Option | ข้อความ | — | — |
| `--interlace` | Interlace | ตัวเลือก | — | Disabled, Top Field First, Bottom Field First, Auto |
| `--input-csp` | Input CSP | ตัวเลือก | YV12 | Invalid, NV12, YV12, YUV420P, YUV422P, YUV444P, YUV420P9LE, YUV420P10LE, YUV420P12LE, YUV420P14LE, YUV420P16LE, P010, YUV422P9LE, YUV422P10LE, YUV422P12LE, YUV422P14LE, YUV422P16LE, YUV444P9LE, YUV444P10LE, YUV444P12LE, YUV444P14LE, YUV444P16LE |

### Misc

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--data-copy` | Data Copy | ข้อความ | — | — |
| `--thread-affinity` | Thread Affinity | ข้อความ | — | — |
| `--disable-d3d` `--d3d9` `--d3d11` `--d3d` | D3D | ตัวเลือก | D3D9/D3D11 | Disabled, D3D9, D3D11, D3D9/D3D11 |
| `--log-level` | Log Level | ตัวเลือก | — | Info, Debug, Warn, Error, Quiet |
| `--sao` | SAO | ตัวเลือก | — | Auto, None, Luma, Chroma, All |
| `--max-framesize` | Max frame size in bytes | ตัวเลข | — | — |
| `--max-framesize-i` | Max frame size in bytes for I-frames | ตัวเลข | — | — |
| `--max-framesize-p` | Max frame size in bytes for P/B frames | ตัวเลข | — | — |
| `--tile-row` | Number of tile rows | ตัวเลข | 2 | — |
| `--tile-col` | Number of tile columns | ตัวเลข | 1 | 0 ถึง 100 |

### Misc 2

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--no-deblock` | No Deblock | เปิดปิด | — | — |
| `--fallback-rc` | Enable fallback for unsupported modes | เปิดปิด | เปิด | — |
| `--timer-period-tuning` | Timer Period Tuning | เปิดปิด | เปิด | — |
| `--fixed-func` | Use fixed func instead of GPU EU | เปิดปิด | — | — |
| `--hevc-gpb` | Use GPB for P-frames | เปิดปิด | — | — |
| `--bluray` | Blu-ray | เปิดปิด | — | — |
| `--tskip` | Transform Skip | เปิดปิด | — | — |
| `--fade-detect` | Fade Detection | เปิดปิด | — | — |
| `--lowlatency` | Low Latency | เปิดปิด | — | — |
| `--timecode` | Output timecode file | เปิดปิด | — | — |

## AMF

### Basic

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--codec` | Codec | ตัวเลือก | — | H.264, H.265, AV1 |
| `--output-depth` | Depth | ตัวเลือก | — | 8-Bit, 10-Bit |
| `--preset` | Preset | ตัวเลือก | Balanced | Fast, Balanced, Slow, Slower |
| `--profile` | Profile | ตัวเลือก | — | Automatic, Baseline, Main, High, High444 |
| `--level` | Level | ตัวเลือก | — | Unrestricted, 1, 1.1, 1.2, 1.3, 2, 2.1, 2.2, 3, 3.1, 3.2, 4, 4.1, 4.2, 5, 5.1, 5.2 |
| `--tier` | Tier | ตัวเลือก | — | Main, High |
| `--cqp` | QP | ตัวเลข | 18 | 0 ถึง 63 |
| `--bitrate` | Bitrate | ตัวเลข | 5000 | 0 ถึง 1000000 |
| `--qvbr-quality` | QVBR Quality | ตัวเลข | 28 | 0 ถึง 51 |

### Slice Decision

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--slices` | Slices | ตัวเลข | 1 | — |
| `--bframes` | B-Frames | ตัวเลข | — | 0 ถึง 16 |
| `--ref` | Ref Frames | ตัวเลข | 0 | 0 ถึง 16 |
| `--gop-len` | GOP Length | ตัวเลข | — | — |
| `--ltr` | LTR Frames | ตัวเลข | — | — |
| `--adapt-minigop` | Adapt MiniGop | เปิดปิด | — | — |
| `--b-pyramid` | B-Pyramid | เปิดปิด | — | — |

### Rate Control

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--max-bitrate` | Max Bitrate | ตัวเลข | 0 | — |
| `--vbv-bufsize` | VBV Bufsize | ตัวเลข | 0 | 0 ถึง 500000 |
| `--qp-max` | Maximum QP | ตัวเลข | 51 | 0 ถึง 51 |
| `--qp-min` | Minimum QP | ตัวเลข | 0 | 0 ถึง 51 |
| `--b-deltaqp` | Non-ref Bframe QP Offset | ตัวเลข | — | — |
| `--bref-deltaqp` | Ref Bframe QP Offset | ตัวเลข | — | — |

### Pre...

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--pe` | Pre-Encode assisted rate control | เปิดปิด | — | — |
| `--pa` | Pre-Analysis to enhance quality | เปิดปิด | — | — |

### Codec Specific

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--tiles` | Tiles | ตัวเลข | 0 | 0 ถึง 64 |
| `--temporal-layers` | Temporal Layers | ตัวเลข | — | 0 ถึง 1000 |
| `--aq-mode` | AQ Mode | ตัวเลือก | None | None, CAQ |
| `--cdef-mode` | CDEF Mode | ตัวเลือก | Off | Off, On |
| `--screen-content-tools` | Screen Content Tools | เปิดปิด | ปิด | — |
| `--cdf-update` | CDF Update | เปิดปิด | ปิด | — |
| `--cdf-frame-end-update` | CDF Frame End Update | เปิดปิด | ปิด | — |

### VPP › Misc

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-subburn` | Subburn | ข้อความ | — | — |
| `--vpp-rotate` | Rotate | ตัวเลือก | — | Disabled, 90, 180, 270 |

### VPP › Misc 2

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-tweak` | Tweaking | เปิดปิด | — | — |
| `--vpp-pad` | Padding | เปิดปิด | — | — |
| `--vpp-smooth` | Smooth | เปิดปิด | — | — |

### VPP › Misc 3

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-transform` | Flip X | เปิดปิด | — | — |
| `--vpp-decimate` | Decimate | ข้อความ | — | — |
| `--vpp-mpdecimate` | MP Decimate | ข้อความ | — | — |
| `--vpp-rff` | RFF | เปิดปิด | เปิด | — |

### VPP › Colorspace

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-colorspace` | Colorspace | เปิดปิด | — | — |

### VPP › Deband

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-deband` | Deband | เปิดปิด | — | — |

### VPP › Deinterlace

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-yadif` | Yadif Mode | ตัวเลือก | — | Auto, TFF, BFF, Bob, Bob TFF, Bob BFF |
| `--vpp-nnedi` | Field | ตัวเลือก | — | auto, top, bottom |

### VPP › Deinterlace 2

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-afs` | INI | ข้อความ | — | — |
| `--vpp-decomb` | Decomb | เปิดปิด | — | — |

### VPP › Denoise

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-knn` | Denoise using K-nearest neighbor | เปิดปิด | — | — |
| `--vpp-pmd` | Denoise using PMD | เปิดปิด | — | — |
| `--vpp-denoise-dct` | Denoise DCT | เปิดปิด | — | — |

### VPP › Denoise 2

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-fft3d` | FFT3D | เปิดปิด | — | — |
| `--vpp-nlmeans` | Nlmeans | เปิดปิด | — | — |

### VPP › LibPlacebo › Deband

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-libplacebo-deband` | LibPlacebo-Deband | เปิดปิด | — | — |

### VPP › LibPlacebo › Shader

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-libplacebo-shader` | LibPlacebo-Shader | เปิดปิด | — | — |

### VPP › LibPlacebo › Tonemapping

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-libplacebo-tonemapping` | LibPlacebo-Tonemapping | เปิดปิด | — | — |

### VPP › LibPlacebo › Tonemapping 2

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-libplacebo-tonemapping-lut` |      LUT File Path | ข้อความ | — | — |

### VPP › Resize

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-resize` | Resize | เปิดปิด | — | — |
| `--vpp-scaler-sharpness` | Scaler Sharpness | ตัวเลข | 0.5 | 0 ถึง 2 |

### VPP › Sharpness

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--vpp-edgelevel` | Edgelevel filter to enhance edge | เปิดปิด | — | — |
| `--vpp-unsharp` | Unsharp Filter | เปิดปิด | — | — |
| `--vpp-warpsharp` | Warpsharp filter | เปิดปิด | — | — |

### VUI

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--dhdr10-info` | HDR10 Info File | ข้อความ | — | — |
| `--dolby-vision-profile` | Dolby Vision Profile | ตัวเลือก | — | Undefined, 5, 8.1, 8.2, 8.4 |
| `--dolby-vision-rpu` | Dolby Vision RPU | ข้อความ | — | — |
| `--master-display` | Master Display | ข้อความ | — | — |
| `--videoformat` | Videoformat | ตัวเลือก | — | Undefined, NTSC, Component, PAL, SECAM, MAC |
| `--colormatrix` | Colormatrix | ตัวเลือก | — | Undefined, Auto, BT 709, SMPTE 170 M, BT 470 BG, SMPTE 240 M, YCgCo, FCC, GBR, BT 2020 NC, BT 2020 C |
| `--colorprim` | Colorprim | ตัวเลือก | — | Undefined, Auto, BT 709, SMPTE 170 M, BT 470 M, BT 470 BG, SMPTE 240 M, Film, BT 2020 |
| `--transfer` | Transfer | ตัวเลือก | — | Undefined, Auto, BT 709, SMPTE 170 M, BT 470 M, BT 470 BG, SMPTE 240 M, Linear, Log 100, Log 316, IEC 61966-2-4, BT 1361 E, IEC 61966-2-1, BT 2020-10, BT 2020-12, SMPTE 2084, SMPTE 428, ARIB-STD-B67 |
| `--colorrange` | Colorrange | ตัวเลือก | — | Limited, Full, Auto |
| `--atc-sei` | ATC SEI | ตัวเลือก | Unknown | Undef, Unknown, Auto, Auto_Res, BT 709, SMPTE 170 M, BT 470 M, BT 470 BG, SMPTE 240 M, Linear, Log 100, Log 316, IEC 61966-2-4, BT 1361 E, IEC 61966-2-1, BT 2020-10, BT 2020-12, SMPTE 2084, SMPTE 428, ARIB-STD-B67 |
| `--max-cll` | Maximum CLL | ตัวเลข | — | — |
| `--chromaloc` | Chromaloc | ตัวเลข | — | 0 ถึง 5 |
| `--sar` | Sample Aspect Ratio | ข้อความ | auto | — |
| `--aud` | Insert Access Unit Delimiter NAL | เปิดปิด | — | — |
| `--repeat-headers` | Output VPS, SPS and PPS for every IDR frame | เปิดปิด | — | — |
| `--enforce-hrd` | Enforce HRD compatibility | เปิดปิด | — | — |

### Statistic

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--ssim` | SSIM | เปิดปิด | — | — |
| `--psnr` | PSNR | เปิดปิด | — | — |

### Input/Output

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--input-option` | Input Option | ข้อความ | — | — |
| `--interlace` | Interlace | ตัวเลือก | — | Disabled, Top Field First, Bottom Field First, Auto |
| `--input-analyze` | Input Analyze | ตัวเลข | 5 | 1 ถึง 600 |

### Misc

| ค่า | ชื่อ | แบบ | ค่าตั้งต้น | ช่วงหรือตัวเลือก |
|---|---|---|---|---|
| `--chapter` | Chapters | ข้อความ | — | — |
| `--log` | Log File | ข้อความ | — | — |
| `--timecode` | Timecode File | ข้อความ | — | — |
| `--log-level` | Log Level | ตัวเลือก | — | Info, Debug, Warn, Error |
| `--motion-est` | Motion Estimation | ตัวเลือก | — | Q-pel, Full-pel, Half-pel |
| `--chapter-copy` | Copy Chapters | เปิดปิด | — | — |
| `--vbaq` | Adaptive quantization in frame | เปิดปิด | — | — |
| `--no-deblock` | Disable deblock filter | เปิดปิด | — | — |
| `--filler` | Use filler data | เปิดปิด | — | — |
| `--thread-affinity` | Thread Affinity | ข้อความ | — | — |
