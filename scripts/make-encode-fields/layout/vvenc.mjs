// ค่าของ vvenc อยู่แท็บไหน หัวข้อไหน (รายงานข้อ 15.1.1) · ชื่อยาวของค่าเดียวกันชี้ไปตัวที่ปรับได้ผ่าน same
import { readFileSync } from "node:fs";
import { choices, plain } from "../shape.mjs";

/** ชนิดกับช่วงจากซอร์ส แม่นกว่าคู่มือซึ่งเขียนแค่ว่า เลข */
const { flags, range } = JSON.parse(readFileSync("docs/research/encode/data/vvenc-source.json", "utf8"));
const fromSource = {
  ...Object.fromEntries(Object.entries(range).map(([n, r]) => [n, { kind: "number", ...r, step: 1 }])),
  ...Object.fromEntries(flags.map((n) => [n, { kind: "switch" }])),
};

const any = { kind: "text" };
const pick = (text) => ({ kind: "choice", choices: plain(text) });
const auto = (min, max) => ({
  kind: "number",
  min,
  ...(max !== undefined && { max }),
  step: 1,
  words: [{ value: String(min), label: "อัตโนมัติ" }],
});
const texts = (names) => Object.fromEntries(names.split(" ").map((n) => [n, any]));

export default {
  sections: [
    ["main", "ชุดค่าและมาตรฐาน", "preset Profile Level Tier internal-bitdepth"],
    ["main", "คุณภาพ", "qp qpa bitrate maxrate passes"],
    ["main", "เกรนสังเคราะห์", "fga fgastrength FgaMaxTempDepth"],
    [
      "frame",
      "เฟรมหลัก",
      "refreshtype DecodingRefreshType refreshsec intraperiod POC0IDR MinIntraDistance IDRRefParamList ReWriteParamSets EnableDecodingParameterSet",
    ],
    [
      "frame",
      "โครงเฟรมและมองล่วงหน้า",
      "GOPSize PicReordering STA AddGOP32refPics NumRefPics NumRefPicsSCC LookAhead FirstPassMode",
    ],
    ["frame", "กรองข้ามเฟรม", "MCTF MCTFSpeed MCTFLevelTilt MCTFUnitSize MCTFFutureReference MCTFFrame MCTFStrength"],
    [
      "frame",
      "กรองขอบบล็อก",
      "LoopFilterDisable LoopFilterBetaOffset_div2 LoopFilterTcOffset_div2 LoopFilterCbBetaOffset_div2 LoopFilterCbTcOffset_div2 LoopFilterCrBetaOffset_div2 LoopFilterCrTcOffset_div2 LoopFilterOffsetInPPS DeblockLastTLayers DisableLoopFilterAcrossTiles DisableLoopFilterAcrossSlices EncDbOpt EDO",
    ],
    [
      "frame",
      "กรองหลังเข้ารหัส",
      "SAO SaoEncodingRate SaoEncodingRateChroma SaoLumaOffsetBitShift SaoChromaOffsetBitShift ALF ALFSpeed CCALF UseNonLinearAlfLuma UseNonLinearAlfChroma MaxNumAlfAlternativesChroma ALFTempPred ALFUnitSize ExplicitAPSid",
    ],
    [
      "rate",
      "QP",
      "RCInitialQP MaxDeltaQP IntraQPOffset MaxCuDQPSubdiv MaxCuChromaQpOffsetSubdiv CbQpOffset CrQpOffset CbCrQpOffset CbQpOffsetDualTree CrQpOffsetDualTree CbCrQpOffsetDualTree SliceChromaQPOffsetPeriodicity SliceCbQpOffsetIntraOrPeriodic SliceCrQpOffsetIntraOrPeriodic",
    ],
    [
      "rate",
      "กระจายบิต",
      "PerceptQPATempFiltIPic LumaLevelToDeltaQPMode GOPQPA BIM CuTreeStrength CuTreeBlockSize LambdaFromQpEnable LambdaModifier LambdaModifierI IQPFactor",
    ],
    [
      "rate",
      "ตารางแปลง QP ของสี",
      "SameCQPTablesForAllChroma QpInValCb QpInValCr QpInValCbCr QpOutValCb QpOutValCr QpOutValCbCr",
    ],
    ["rate", "หลายรอบ", "pass rcstatsfile"],
    [
      "analysis",
      "ขนาดบล็อก",
      "CTUSize MinQTISlice MinQTLumaISlice MinQTNonISlice MinQTChromaISliceInChromaSamples MaxMTTDepth MaxMTTDepthI MaxMTTDepthISliceL MaxMTTDepthISliceC MaxBTLumaISlice MaxBTChromaISlice MaxBTNonISlice MaxTTLumaISlice MaxTTChromaISlice MaxTTNonISlice DualITree Log2MaxTbSize Log2MinCodingBlockSize",
    ],
    [
      "analysis",
      "ลัดให้เร็วขึ้น",
      "LCTUFast PBIntraFast FastMrg AMaxBT FastQtBtEnc ContentBasedFastQtbt FEN ECU FDM QtbttExtraFast FastTTSplit FastLocalDualTreeMode FastInferMerge",
    ],
    [
      "analysis",
      "ทำนายในเฟรม",
      "MIP FastMIP MRL ISP LMChroma IBC IBCFastMethod BDPCM DisableIntraInInter FastUDIUseMPMEnabled FastIntraTools IntraEstDecBit NumIntraModesFullRD ReduceIntraChromaModesFullRD",
    ],
    [
      "analysis",
      "ค้นหาการเคลื่อนไหว",
      "FastSearch FastSearchSCC SearchRange BipredSearchRange MinSearchWindow ASR HadamardME FastHAD ClipForBiPredMEEnabled FastMEAssumingSmootherMVEnabled FastMEForGenBLowDelayEnabled IntegerET FastSubPel ReduceFilterME",
    ],
    [
      "analysis",
      "ทำนายข้ามเฟรม",
      "MaxNumMergeCand MaxNumAffineMergeCand Affine AffineType PROF Geo MaxNumGeoCand BDOF BIO DMVR SMVD AMVR IMV FastAMVR MMVD MmvdDisNum AllowDisFracMMVD SbTMVP TMVPMode CIIP BCW",
    ],
    [
      "analysis",
      "การแปลงและปัดค่า",
      "MTS MTSImplicit MTSIntraMaxCand SBT LFNST TransformSkip TransformSkipLog2MaxSize ChromaTS JointCbCr DepQuant RDOQ RDOQTS SelectiveRDOQ SignHideFlag QuantThrVal SbbSkipThr CabacInitPresent CabacZeroWordPaddingEnabled CostMode",
    ],
    [
      "misc",
      "ป้ายสีและ HDR",
      "sdr hdr range VideoFullRange ColourPrimaries TransferCharacteristics MatrixCoefficients ColourDescriptionPresent MasteringDisplayColourVolume MaxContentLightLevel PreferredTransferCharacteristics ChromaLocInfoPresent ChromaSampleLocType HorCollocatedChroma VerCollocatedChroma",
    ],
    [
      "misc",
      "ป้ายข้อมูลภาพ",
      "Sar SarWidth SarHeight AspectRatioIdc AspectRatioInfoPresent OverscanInfoPresent OverscanAppropriate ChromaFormatIDC UseIdentityTableForNon420Chroma InternalBitDepth MSBExtendedBitDepth MSBExtendedBitDepthC",
    ],
    [
      "misc",
      "โครงสตรีม",
      "accessunitdelimiter vuiparameterspresent hrdparameterspresent SEIBufferingPeriod SEIPictureTiming SEIDecodingUnitInfo decodedpicturehash SEIDecodedPictureHash SubProfile MaxBitDepthConstraint IntraConstraintFlag MaxPicSize MaxPicWidth MaxPicHeight ConformanceWindowMode ConfWinLeft ConfWinRight ConfWinTop ConfWinBottom HorizontalPadding VerticalPadding",
    ],
    [
      "misc",
      "เธรดและการแบ่งภาพ",
      "threads mtprofile Tiles TileColumnWidthArray TileRowHeightArray EnablePicPartitioning ifp IFPLines FppLinesSynchro WaveFrontSynchro WppBitEqual EntryPointsPresent MaxParallelFrames NumParallelGOPs TileParallelCtuEnc SIMD TreatAsSubPic RPR ForceSCC",
    ],
    [
      "misc",
      "โปรแกรมจัดการให้",
      "additional segment NumPasses TargetBitrate MaxBitrate PerceptQPA input InputFile output BitstreamFile size SourceWidth SourceHeight format framerate framescale fps tickspersec TicksPerSecond frames FramesToBeEncoded LeadFrames TrailFrames FrameSkip InputBitDepth InputBitDepthC InputChromaFormat PackedInput ReconFile OutputBitDepth OutputBitDepthC PYUV y4m logofile ClipInputVideoToRec709Range ClipOutputVideoToRec709Range Verbosity stats c WriteConfig WarnUnknowParameter MSEBasedSequencePSNR PrintHexPSNR PrintFrameMSE PrintSequenceMSE SummaryOutFilename SummaryPicFilenameBase SummaryVerboseness tracechannellist tracerule tracefile",
    ],
  ],
  bind: {
    qp: "rate.crf",
    bitrate: "rate.kbps",
    maxrate: "rate.maxKbps",
    passes: "rate.passes",
    "internal-bitdepth": "bits",
    range: "color.range",
    ColourPrimaries: "color.primaries",
    TransferCharacteristics: "color.transfer",
    MatrixCoefficients: "color.matrix",
  },
  program: {
    additional: "ใช้ช่องพิมพ์ค่าเพิ่มเองข้างล่างแทน",
    segment: "ใช้ตอนแบ่งหนังเป็นท่อน โปรแกรมตั้งให้เอง",
    pass: "โปรแกรมสั่งทีละรอบให้เอง",
    rcstatsfile: "โปรแกรมตั้งชื่อไฟล์จดของหลายรอบให้เอง",
    ChromaFormatIDC: "โปรแกรมตั้งให้จากสีของภาพ",
    HorizontalPadding: "ใช้เติมขอบจากหัวข้อปรับภาพ",
    VerticalPadding: "ใช้เติมขอบจากหัวข้อปรับภาพ",
    IntraConstraintFlag: "โปรไฟล์ Main 10 ไม่มีค่านี้",
    MaxPicSize: "ตัวเข้ารหัสที่แนบไม่รับค่านี้",
    MaxBitDepthConstraint: "ต้องเท่ากับโปรไฟล์ โปรแกรมปล่อยให้ตัวเข้ารหัสตั้งเอง",
    SaoLumaOffsetBitShift: "ใช้ได้เฉพาะภาพเกิน 10 บิต ซึ่งตัวเข้ารหัสนี้ทำไม่ได้",
    SaoChromaOffsetBitShift: "ใช้ได้เฉพาะภาพเกิน 10 บิต ซึ่งตัวเข้ารหัสนี้ทำไม่ได้",
  },
  /** ที่ซอร์สเก็บเป็นทศนิยม นอกนั้นปัดทิ้งเงียบ ๆ */
  decimal: "qp fgastrength CuTreeStrength SaoEncodingRate SaoEncodingRateChroma IQPFactor".split(" "),
  crash: ["DisableLoopFilterAcrossSlices", "SEIBufferingPeriod", "PicReordering"],
  same: {
    DecodingRefreshType: "refreshtype",
    BIO: "BDOF",
    IMV: "AMVR",
    IFPLines: "ifp",
    FppLinesSynchro: "ifp",
    EDO: "EncDbOpt",
    MinQTLumaISlice: "MinQTISlice",
    MaxMTTDepthISliceL: "MaxMTTDepthI",
    VideoFullRange: "range",
    InternalBitDepth: "internal-bitdepth",
    SEIDecodedPictureHash: "decodedpicturehash",
    NumPasses: "passes",
    TargetBitrate: "bitrate",
    MaxBitrate: "maxrate",
    PerceptQPA: "qpa",
  },
  parent: {
    fgastrength: ["fga", "0"],
    MCTFSpeed: ["MCTF", "0"],
    MCTFUnitSize: ["MCTF", "0"],
    MCTFFutureReference: ["MCTF", "0"],
    PerceptQPATempFiltIPic: ["qpa", "0"],
    LoopFilterBetaOffset_div2: ["LoopFilterDisable", "1"],
    LoopFilterTcOffset_div2: ["LoopFilterDisable", "1"],
    LoopFilterCbBetaOffset_div2: ["LoopFilterDisable", "1"],
    LoopFilterCbTcOffset_div2: ["LoopFilterDisable", "1"],
    LoopFilterCrBetaOffset_div2: ["LoopFilterDisable", "1"],
    LoopFilterCrTcOffset_div2: ["LoopFilterDisable", "1"],
    ALFSpeed: ["ALF", "0"],
    CCALF: ["ALF", "0"],
    FastMIP: ["MIP", "0"],
    IBCFastMethod: ["IBC", "0"],
    ChromaTS: ["TransformSkip", "0"],
    RDOQTS: ["TransformSkip", "0"],
    SignHideFlag: ["DepQuant", "1"],
  },
  set: {
    ...fromSource,
    ...Object.fromEntries(
      "ChromaLocInfoPresent MCTFFutureReference TileParallelCtuEnc WaveFrontSynchro"
        .split(" ")
        .map((n) => [n, { kind: "switch" }]),
    ),
    ...Object.fromEntries(
      "ConfWinLeft ConfWinRight ConfWinTop ConfWinBottom"
        .split(" ")
        .map((n) => [n, { kind: "number", min: 0, step: 2, unit: "จุดภาพ" }]),
    ),
    ...Object.fromEntries("MinQTISlice MinQTNonISlice".split(" ").map((n) => [n, pick("4 8 16 32 64 128")])),
    MinQTChromaISliceInChromaSamples: pick("2 4 8 16 32 64"),
    ALFUnitSize: pick("32 64 128"),
    ALFSpeed: { kind: "number", min: 0, max: 2, step: 1 },
    CostMode: pick("lossy sequence_level_lossless lossless"),
    refreshtype: pick("cra idr cra_cre idr_no_radl"),
    CuTreeStrength: { kind: "number", min: 0, max: 7.9, step: 0.1 },
    IQPFactor: { kind: "number", step: 0.05 },
    refreshsec: { kind: "number", min: 1, step: 1, unit: "วินาที" },
    FastSearchSCC: pick("0 2 3"),
    Log2MinCodingBlockSize: { kind: "number", min: 2, max: 5, step: 1 },
    MaxNumGeoCand: { kind: "number", min: 2, step: 1, words: [{ value: "0", label: "ปิด" }] },
    MSBExtendedBitDepth: pick("10 12"),
    MSBExtendedBitDepthC: pick("10 12"),
    SaoEncodingRate: { kind: "number", min: 0, max: 1, step: 0.05 },
    SaoEncodingRateChroma: { kind: "number", min: 0, max: 1, step: 0.05 },
    preset: pick("faster fast medium slow slower medium_lowDecEnergy"),
    mtprofile: {
      kind: "choice",
      choices: choices(["-1", "0", "1", "2", "3"], "", { "-1": "อัตโนมัติ", 0: "ปิด" }),
    },
    Level: pick("auto 1.0 2.0 2.1 3.0 3.1 4.0 4.1 5.0 5.1 5.2 6.0 6.1 6.2 6.3"),
    threads: auto(-1),
    MaxParallelFrames: auto(-1),
    NumParallelGOPs: auto(-1),
    MinIntraDistance: auto(-1),
    MaxDeltaQP: auto(-2, 63),
    maxrate: { kind: "number", min: 0, step: 1, unit: "kbit/s" },
    bitrate: { kind: "number", min: 0, step: 1, unit: "kbit/s" },
    CuTreeBlockSize: pick("-1 16 32"),
    // ซอร์สบอกแค่เพดาน คำอธิบายในซอร์สมีถึง -2 ลองแล้วรับ
    PerceptQPATempFiltIPic: { kind: "number", min: -2, max: 4, step: 1 },
    SIMD: pick("SCALAR SSE41 SSE42 AVX AVX2 AVX512"),
    ...texts(
      "Tiles TileColumnWidthArray TileRowHeightArray QpInValCb QpInValCr QpInValCbCr QpOutValCb QpOutValCr QpOutValCbCr LambdaModifier LambdaModifierI MCTFFrame MCTFStrength MasteringDisplayColourVolume MaxContentLightLevel Sar ColourPrimaries TransferCharacteristics MatrixCoefficients",
    ),
    ColourDescriptionPresent: { kind: "switch" },
    AspectRatioInfoPresent: { kind: "switch" },
    SarWidth: { kind: "number", min: 0, step: 1 },
    SarHeight: { kind: "number", min: 0, step: 1 },
    AspectRatioIdc: { kind: "number", min: 0, max: 255, step: 1 },
    UseIdentityTableForNon420Chroma: { kind: "switch" },
  },
};
