# vvenc ทุกค่า

> H.266 ด้วยซีพียู · 314 ค่า · ต้นทางเดียวกับ [data/vvenc.json](data/vvenc.json) ห้ามแก้ไฟล์นี้ตรง ๆ แก้ที่ `tools/th/vvenc.txt` แล้วสร้างใหม่
> ใน ffmpeg ใช้ `-c:v libvvenc -vvenc-params ชื่อ=ค่า:ชื่อ=ค่า`

## ค่าหลัก

| ค่า | ทำอะไร | ค่าตั้งต้น | ช่วง | ปรับยังไง | ffmpeg ที่แนบ |
|---|---|---|---|---|---|
| `preset` | ความเร็วแลกประสิทธิภาพ | medium | faster fast medium slow slower medium_lowDecEnergy | medium ก็ช้ากว่า x265 มากแล้ว lowDecEnergy ทำให้ถอดกินไฟน้อยลง | รับได้ |
| `qp` | คุณภาพคงที่ เลขน้อยดีกว่า | 32 | 0 ถึง 63 เป็นทศนิยมได้ | ราว 20 ถึง 26 คุณภาพสูง ใช้คู่ qpa | รับได้ |
| `qpa` | กระจายบิตตามที่ตาเห็น | 1 | 0 1 | เปิดไว้ ปิดเฉพาะวัดคะแนน PSNR | รับได้ |
| `bitrate` | บิตเรตเป้าหมาย | 0 ปิด | เช่น 1.5M | ใช้คู่กับสองรอบ | รับได้ |
| `maxrate` | เพดานบิตเรต | 0 ปิด | เช่น 3M หรือ 1.5x | — | รับได้ |
| `passes` | ทำกี่รอบ | 1 หรือ 2 ตามโหมด | 1 2 | — | ใช้ตัวเลือกของ ffmpeg `-pass` |
| `pass` | เลือกรอบ | -1 | -1 1 2 | ffmpeg ใช้ตัวเลือก pass ของตัวเอง | ใช้ตัวเลือกของ ffmpeg `-pass` |
| `rcstatsfile` | ไฟล์สถิติหลายรอบ | ไม่มี | ชื่อไฟล์ | ffmpeg ใช้ passlogfile | ใช้ตัวเลือกของ ffmpeg `-passlogfile` |
| `internal-bitdepth` | บิตของไฟล์ | 10 | 8 10 | ใช้ 10 | รับได้ |
| `threads` | จำนวนเธรด | -1 อัตโนมัติ | จำนวน | — | รับได้ |
| `mtprofile` | ชุดค่าเธรดสำเร็จรูป | -1 | -1 ถึง 3 | 3 ใช้เธรดมากสุด บีบแย่ลงเล็กน้อย | รับได้ |
| `Profile` | ความสามารถของสตรีม | auto | auto main_10 main_10_still_picture | — | รับได้ |
| `Level` | ระดับที่ตัวถอดต้องรองรับ | auto | 1.0 ถึง 6.3 | — | รับได้ |
| `Tier` | ระดับบิตเรตของ level | main | main high | — | รับได้ |
| `additional` | ใส่หลายค่าในคำเดียว | ไม่มี | ค่า=ค่า เว้นวรรค | — | รับได้ |
| `segment` | บอกว่าเป็นท่อนไหนตอนแบ่งแล้วต่อกัน | off | first mid last | ต้องบอกจำนวนเฟรมด้วย | รับได้ ต้องบอกจำนวนเฟรมด้วย |

## โครงเฟรม

| ค่า | ทำอะไร | ค่าตั้งต้น | ช่วง | ปรับยังไง | ffmpeg ที่แนบ |
|---|---|---|---|---|---|
| `refreshtype` `DecodingRefreshType` | ชนิดเฟรมหลัก | cra | none cra idr rpsei cra_cre idr_no_radl | cra บีบดี idr กระโดดหาตำแหน่งสะอาดสุด | รับได้ |
| `refreshsec` | ระยะเฟรมหลักเป็นวินาที | 1 | วินาที | เก็บไฟล์ใช้ 5 ถึง 10 | รับได้ |
| `intraperiod` | ระยะเฟรมหลักเป็นเฟรม | 0 | เฟรม | — | รับได้ |
| `GOPSize` | ขนาดกลุ่มเฟรม | 32 | 16 32 | 32 บีบดีกว่า | รับได้ |
| `PicReordering` | ให้สลับลำดับเฟรม | 1 | 0 1 | 0 หน่วงต่ำ บีบแย่ลง | รับได้ |
| `POC0IDR` | เริ่มที่เฟรมหลักลำดับ 0 | -1 | -1 0 1 | — | รับได้ |
| `STA` | วางเฟรมหลักตามฉากตัด | -1 | -1 0 1 2 | เปิดไว้ | รับได้ |
| `MinIntraDistance` | ระยะใกล้สุดจากเฟรมหลักก่อน | -1 | เฟรม | ใช้คู่ STA | รับได้ |
| `AddGOP32refPics` | ใช้เฟรมอ้างอิงเพิ่มใน GOP 32 | แล้วแต่ preset | 0 1 | — | รับได้ |
| `NumRefPics` `NumRefPicsSCC` | จำนวนเฟรมอ้างอิง | แล้วแต่ preset | เลข | — | รับได้ |
| `IDRRefParamList` `ReWriteParamSets` `EnableDecodingParameterSet` | รายละเอียดหัวสตรีม | แล้วแต่ตัว | 0 1 | ReWriteParamSets ใส่หัวซ้ำทุกจุดเริ่มเล่น | รับได้ |
| `LookAhead` | วิเคราะห์ล่วงหน้าก่อนเข้ารหัส | -1 | -1 0 1 | ใช้กับบิตเรตรอบเดียว | รับได้ |
| `FirstPassMode` | ความเร็วของรอบแรก | 0 | 0 ถึง 4 | มากขึ้นเร็ว แม่นน้อยลง | รับได้ |
| `NumPasses` `TargetBitrate` `MaxBitrate` `PerceptQPA` | ชื่ออีกแบบของ passes bitrate maxrate qpa | ดูตัวหลัก | ดูตัวหลัก | — | ใช้ตัวเลือกของ ffmpeg `-pass` · รับได้ |

## QP และการกระจายบิต

| ค่า | ทำอะไร | ค่าตั้งต้น | ช่วง | ปรับยังไง | ffmpeg ที่แนบ |
|---|---|---|---|---|---|
| `RCInitialQP` | QP เริ่มต้นของโหมดบิตเรต | 0 อัตโนมัติ | 0 ถึง 63 | — | รับได้ |
| `PerceptQPATempFiltIPic` | ใช้ข้อมูลข้ามเฟรมคิด qpa ของเฟรมหลัก | -1 | -1 ถึง 2 | — | รับได้ |
| `MaxDeltaQP` | QP ในเฟรมต่างกันได้เท่าไหร่ | -2 | -2 ถึง 63 | — | รับได้ |
| `IntraQPOffset` | QP ของเฟรมหลักต่างจากฐาน | แล้วแต่ GOP | เลข | ลบแล้วเฟรมหลักดีขึ้น | รับได้ |
| `LambdaFromQpEnable` `LambdaModifier` `LambdaModifierI` `IQPFactor` | น้ำหนักบิตต่อคุณภาพ | แล้วแต่ตัว | เลข | สำหรับคนทดลอง | รับได้ |
| `MaxCuDQPSubdiv` `MaxCuChromaQpOffsetSubdiv` | ปรับ QP แยกบล็อกได้ละเอียดแค่ไหน | แล้วแต่ความละเอียด | เลข | — | รับได้ |
| `CbQpOffset` `CrQpOffset` `CbCrQpOffset` | QP ของสีต่างจากความสว่าง | 0 | -12 ถึง 12 | ลบให้บิตกับสีมากขึ้น | รับได้ |
| `CbQpOffsetDualTree` `CrQpOffsetDualTree` `CbCrQpOffsetDualTree` | แบบเดียวกันของเฟรมหลักที่แยกสีออก | 0 | -12 ถึง 12 | — | รับได้ |
| `SliceChromaQPOffsetPeriodicity` `SliceCbQpOffsetIntraOrPeriodic` `SliceCrQpOffsetIntraOrPeriodic` | ปรับ QP สีเป็นระยะ | 0 | เลข | — | รับได้ |
| `QpInValCb` `QpInValCr` `QpInValCbCr` `QpOutValCb` `QpOutValCr` `QpOutValCbCr` `SameCQPTablesForAllChroma` | ตารางแปลง QP ความสว่างเป็น QP สี | ตารางมาตรฐาน | รายการเลข | ตั้งใหม่ให้เหมาะ HDR ได้ | รับได้ |
| `LumaLevelToDeltaQPMode` | ปรับ QP ตามความสว่าง | 0 | -1 0 1 | ใช้กับ HDR | รับได้ |
| `GOPQPA` | กระจาย QP ในกลุ่มเฟรม | -1 | -1 0 1 | — | รับได้ |
| `BIM` | ให้บิตบล็อกที่ถูกอ้างต่อ เหมือน mbtree | แล้วแต่ preset | 0 1 2 | เปิดไว้ | รับได้ |
| `CuTreeStrength` | ความแรงเมื่อ BIM เป็น 1 | แล้วแต่รุ่น | 0 ถึง 8 | — | รับได้ |
| `CuTreeBlockSize` | ขนาดบล็อกตอนวิเคราะห์ | -1 | 16 32 -1 | — | รับได้ |

## กรองข้ามเฟรมและเกรน

| ค่า | ทำอะไร | ค่าตั้งต้น | ช่วง | ปรับยังไง | ffmpeg ที่แนบ |
|---|---|---|---|---|---|
| `MCTF` | รวมหลายเฟรมเป็นเฟรมอ้างอิงที่สะอาด | 2 | 0 1 2 | 0 เก็บเกรนมากขึ้น ไฟล์ใหญ่ขึ้น | รับได้ |
| `MCTFSpeed` | ความเร็วของ MCTF | แล้วแต่ preset | 0 ถึง 4 | — | รับได้ |
| `MCTFLevelTilt` | เพิ่มความแรงกับเฟรมชั้นบน | -1 | เลข | ใหม่กว่าตัวที่แนบ | ต้องใช้ตัวเข้ารหัสตรง ใหม่กว่าตัวที่แนบ |
| `MCTFUnitSize` `MCTFFutureReference` `MCTFFrame` `MCTFStrength` | ขนาดบล็อก เฟรมที่กรอง และความแรง | แล้วแต่ตัว | เลข | MCTFFrame กับ MCTFStrength ต้องตั้งคู่กัน | รับได้ · รับได้ ต้องตั้งคู่ MCTFStrength · รับได้ ต้องตั้งคู่ MCTFFrame |
| `fga` | วิเคราะห์เกรนให้เครื่องเล่นสร้างใหม่ | 0 | 0 1 2 | ยังเป็นของทดลอง | รับได้ |
| `fgastrength` | ความแรงของเกรนที่สร้าง | 1.0 | 0 ถึง 4 | ใช้คู่ fga | รับได้ |
| `FgaMaxTempDepth` | วิเคราะห์เกรนจากเฟรมชั้นไหน | 0 | เลข | ใหม่กว่าตัวที่แนบ | ต้องใช้ตัวเข้ารหัสตรง ใหม่กว่าตัวที่แนบ |

## บล็อก

| ค่า | ทำอะไร | ค่าตั้งต้น | ช่วง | ปรับยังไง | ffmpeg ที่แนบ |
|---|---|---|---|---|---|
| `CTUSize` | ขนาดบล็อกใหญ่สุด | 128 | 32 64 128 | 64 ใช้เธรดได้ดีกว่า | รับได้ |
| `MinQTISlice` `MinQTLumaISlice` `MinQTNonISlice` `MinQTChromaISliceInChromaSamples` | บล็อกเล็กสุดก่อนแบ่งแบบอื่น | แล้วแต่ preset | เลข | — | รับได้ |
| `MaxMTTDepth` `MaxMTTDepthI` `MaxMTTDepthISliceL` `MaxMTTDepthISliceC` | แบ่งบล็อกแบบสองสามส่วนได้ลึกแค่ไหน | แล้วแต่ preset | เลข | มากขึ้นบีบดีขึ้นและช้าลงมาก | รับได้ |
| `MaxBTLumaISlice` `MaxBTChromaISlice` `MaxBTNonISlice` `MaxTTLumaISlice` `MaxTTChromaISlice` `MaxTTNonISlice` | ขนาดบล็อกใหญ่สุดที่ยอมแบ่งสองหรือสามส่วน | แล้วแต่ preset | เลข | — | รับได้ |
| `DualITree` | แยกการแบ่งบล็อกของสีในเฟรมหลัก | 1 | 0 1 | เปิดไว้ | รับได้ |
| `Log2MaxTbSize` | ขนาดบล็อกแปลงใหญ่สุด เป็นเลขยกกำลังสอง | 6 | 5 6 | 5 ช่วยเก็บเกรน | รับได้ |
| `Log2MinCodingBlockSize` | ขนาดบล็อกเล็กสุด เป็นเลขยกกำลังสอง | 2 | 2 ขึ้นไป | — | รับได้ |
| `LCTUFast` `PBIntraFast` `FastMrg` `AMaxBT` `FastQtBtEnc` `ContentBasedFastQtbt` `FEN` `ECU` `FDM` `QtbttExtraFast` `FastTTSplit` `FastLocalDualTreeMode` `FastInferMerge` | ทางลัดของการเลือกแบ่งบล็อก | แล้วแต่ preset | เลข | มากขึ้นเร็วขึ้น บีบแย่ลง ปล่อยตาม preset | รับได้ |

## การทำนายในเฟรม

| ค่า | ทำอะไร | ค่าตั้งต้น | ช่วง | ปรับยังไง | ffmpeg ที่แนบ |
|---|---|---|---|---|---|
| `MIP` `FastMIP` | ทำนายด้วยตารางสำเร็จ | แล้วแต่ preset | 0 ถึง 4 | — | รับได้ |
| `MRL` | ใช้ขอบอ้างอิงหลายแถว | แล้วแต่ preset | 0 1 | — | รับได้ |
| `ISP` | แบ่งบล็อก intra เป็นแถบ | แล้วแต่ preset | 0 ถึง 3 | — | รับได้ |
| `LMChroma` | ทำนายสีจากความสว่าง | 1 | 0 1 | เปิดไว้ | รับได้ |
| `IBC` `IBCFastMethod` | คัดลอกบล็อกในเฟรมเดียวกัน | แล้วแต่ภาพ | 0 1 2 | ภาพหน้าจอเท่านั้น | รับได้ |
| `BDPCM` | เข้ารหัสส่วนต่างต่อจุด | แล้วแต่ภาพ | 0 1 2 | ภาพหน้าจอเท่านั้น | รับได้ |
| `DisableIntraInInter` `FastUDIUseMPMEnabled` `FastIntraTools` `IntraEstDecBit` `NumIntraModesFullRD` `ReduceIntraChromaModesFullRD` | ทางลัดของการหาโหมด intra | แล้วแต่ preset | เลข | ปล่อยตาม preset | รับได้ |

## การทำนายข้ามเฟรม

| ค่า | ทำอะไร | ค่าตั้งต้น | ช่วง | ปรับยังไง | ffmpeg ที่แนบ |
|---|---|---|---|---|---|
| `FastSearch` `FastSearchSCC` | วิธีค้นหาการเคลื่อนไหว | แล้วแต่ preset | 0 ถึง 4 | — | รับได้ |
| `SearchRange` `BipredSearchRange` `MinSearchWindow` | รัศมีการค้นหา | 384 และแล้วแต่ preset | จุดภาพ | — | รับได้ |
| `ASR` `HadamardME` `FastHAD` `ClipForBiPredMEEnabled` `FastMEAssumingSmootherMVEnabled` `FastMEForGenBLowDelayEnabled` `IntegerET` `FastSubPel` `ReduceFilterME` | รายละเอียดและทางลัดการค้นหา | แล้วแต่ preset | เลข | ปล่อยตาม preset | รับได้ |
| `MaxNumMergeCand` `MaxNumAffineMergeCand` | จำนวนตัวเลือกยืมการเคลื่อนไหว | แล้วแต่ preset | เลข | มากขึ้นบีบดีขึ้น | รับได้ |
| `Affine` `AffineType` `PROF` | การเคลื่อนไหวแบบหมุนและซูม | แล้วแต่ preset | 0 ขึ้นไป | — | รับได้ |
| `Geo` `MaxNumGeoCand` | แบ่งบล็อกแนวเฉียง | แล้วแต่ preset | เลข | — | รับได้ |
| `BDOF` `BIO` `DMVR` | ให้ตัวถอดปรับการเคลื่อนไหวละเอียดขึ้น | 1 | 0 1 | เปิดไว้ | รับได้ |
| `SMVD` `AMVR` `IMV` `FastAMVR` `MMVD` `MmvdDisNum` `AllowDisFracMMVD` | วิธีเก็บเวกเตอร์การเคลื่อนไหว | แล้วแต่ preset | เลข | FastAMVR ใหม่กว่าตัวที่แนบ | รับได้ · ต้องใช้ตัวเข้ารหัสตรง ใหม่กว่าตัวที่แนบ |
| `SbTMVP` `TMVPMode` | ใช้การเคลื่อนไหวของเฟรมก่อน | 1 | 0 1 2 | — | รับได้ |
| `CIIP` | รวม inter กับ intra | แล้วแต่ preset | 0 ถึง 3 | — | รับได้ |
| `BCW` | ถ่วงน้ำหนักสองเฟรม | แล้วแต่ preset | 0 1 2 | ช่วยฉากค่อยมืดค่อยสว่าง | รับได้ |

## การแปลงและปัดค่า

| ค่า | ทำอะไร | ค่าตั้งต้น | ช่วง | ปรับยังไง | ffmpeg ที่แนบ |
|---|---|---|---|---|---|
| `MTS` `MTSImplicit` `MTSIntraMaxCand` | เลือกชนิดการแปลงหลายแบบ | แล้วแต่ preset | เลข | — | รับได้ |
| `SBT` | แปลงแค่ส่วนของบล็อก | แล้วแต่ preset | 0 ถึง 3 | — | รับได้ |
| `LFNST` | แปลงซ้ำอีกชั้นของ intra | แล้วแต่ preset | 0 1 | — | รับได้ |
| `TransformSkip` `TransformSkipLog2MaxSize` `ChromaTS` | ข้ามการแปลง | แล้วแต่ภาพ | 0 1 2 | ภาพหน้าจอ | รับได้ |
| `JointCbCr` | รวมข้อมูลสีสองช่อง | 1 | 0 1 | — | รับได้ |
| `DepQuant` | ปัดค่าแบบพึ่งค่าก่อนหน้า | 1 | 0 1 | บีบดีขึ้นชัดเจน | รับได้ |
| `RDOQ` `RDOQTS` `SelectiveRDOQ` | คิดบิตต่อคุณภาพตอนปัดค่า | แล้วแต่ preset | 0 1 2 | — | รับได้ |
| `SignHideFlag` | ซ่อนเครื่องหมายเพื่อประหยัดบิต | 0 | 0 1 | ใช้แทน DepQuant ไม่พร้อมกัน | รับได้ |
| `QuantThrVal` `SbbSkipThr` | เกณฑ์ตัดค่าที่เล็กมาก | แล้วแต่ตัว | เลข | SbbSkipThr ใหม่กว่าตัวที่แนบ | รับได้ · ต้องใช้ตัวเข้ารหัสตรง ใหม่กว่าตัวที่แนบ |
| `CabacInitPresent` `CabacZeroWordPaddingEnabled` | รายละเอียดการเข้ารหัสเอนโทรปี | แล้วแต่ตัว | 0 1 | — | รับได้ |
| `CostMode` | วิธีคิดต้นทุน | lossy | lossy sequence_level_lossless lossless mixed | lossless เก็บภาพทุกจุด | รับได้ |

## ตัวกรองหลังเข้ารหัส

| ค่า | ทำอะไร | ค่าตั้งต้น | ช่วง | ปรับยังไง | ffmpeg ที่แนบ |
|---|---|---|---|---|---|
| `LoopFilterDisable` | ปิดการลดขอบบล็อก | 0 | 0 1 | — | รับได้ |
| `LoopFilterBetaOffset_div2` `LoopFilterTcOffset_div2` | เกณฑ์กับความแรงของการลดขอบบล็อก ความสว่าง | 0 | -12 ถึง 12 | ลบคมขึ้น | รับได้ |
| `LoopFilterCbBetaOffset_div2` `LoopFilterCbTcOffset_div2` `LoopFilterCrBetaOffset_div2` `LoopFilterCrTcOffset_div2` | แบบเดียวกันของสี | 0 | -12 ถึง 12 | — | รับได้ |
| `LoopFilterOffsetInPPS` `DeblockLastTLayers` `DisableLoopFilterAcrossTiles` `DisableLoopFilterAcrossSlices` | ขอบเขตของการลดขอบบล็อก | แล้วแต่ตัว | เลข | — | รับได้ |
| `EncDbOpt` `EDO` | คิดผลของการลดขอบบล็อกตอนเลือกโหมด | แล้วแต่ preset | 0 1 2 | — | รับได้ |
| `SAO` | ชดเชยค่าจุดภาพ | 1 | 0 1 2 | — | รับได้ |
| `SaoEncodingRate` `SaoEncodingRateChroma` `SaoLumaOffsetBitShift` `SaoChromaOffsetBitShift` | รายละเอียดของ SAO | แล้วแต่ตัว | เลข | — | รับได้ |
| `ALF` `ALFSpeed` | กรองปรับตามเนื้อภาพ | 1 | 0 1 | ช่วยมาก เปิดไว้ | รับได้ |
| `CCALF` | ใช้ความสว่างช่วยกรองสี | 1 | 0 1 | — | รับได้ |
| `UseNonLinearAlfLuma` `UseNonLinearAlfChroma` `MaxNumAlfAlternativesChroma` `ALFTempPred` `ALFUnitSize` `ExplicitAPSid` | รายละเอียดของ ALF | แล้วแต่ preset | เลข | — | รับได้ |

## เธรดและการแบ่งภาพ

| ค่า | ทำอะไร | ค่าตั้งต้น | ช่วง | ปรับยังไง | ffmpeg ที่แนบ |
|---|---|---|---|---|---|
| `Tiles` `TileColumnWidthArray` `TileRowHeightArray` `EnablePicPartitioning` | แบ่งภาพให้ถอดพร้อมกันได้ | 1x1 | คอลัมน์xแถว | — | รับได้ |
| `ifp` `IFPLines` `FppLinesSynchro` | ทำหลายเฟรมเหลื่อมกัน | -1 | -1 0 1 | FppLinesSynchro เลิกใช้แล้ว | รับได้ |
| `WaveFrontSynchro` `WppBitEqual` `EntryPointsPresent` | ทำหลายแถวพร้อมกัน | แล้วแต่ตัว | เลข | — | รับได้ |
| `MaxParallelFrames` `NumParallelGOPs` `TileParallelCtuEnc` | ทำกี่เฟรมหรือกี่ GOP พร้อมกัน | -1 | เลข | มากขึ้นกินแรม | รับได้ |
| `SIMD` | ชุดคำสั่งซีพียู | สูงสุดของเครื่อง | SCALAR ถึง AVX512 | — | รับได้ |
| `TreatAsSubPic` `RPR` | สตรีมภาพย่อยและเปลี่ยนขนาด | แล้วแต่ตัว | เลข | สตรีมเท่านั้น | รับได้ |
| `ForceSCC` | บังคับว่าเป็นภาพหน้าจอหรือไม่ | 0 | 0 ถึง 3 | หนังใช้ 1 | รับได้ |

## ป้ายสีและ HDR

| ค่า | ทำอะไร | ค่าตั้งต้น | ช่วง | ปรับยังไง | ffmpeg ที่แนบ |
|---|---|---|---|---|---|
| `sdr` | ตั้งป้ายภาพธรรมดาทั้งชุด | off | off sdr_709 sdr_2020 sdr_470bg | — | รับได้ |
| `hdr` | ตั้งป้าย HDR ทั้งชุด | off | off pq pq_2020 hlg hlg_2020 | หนัง HDR10 ใช้ pq_2020 | รับได้ |
| `range` `VideoFullRange` | ช่วงความสว่าง | unknown | unknown limited full | — | รับได้ |
| `ColourPrimaries` `TransferCharacteristics` `MatrixCoefficients` `ColourDescriptionPresent` | แม่สี เส้นโค้ง และสูตรแปลงสี | ไม่ระบุ | ชื่อหรือเลข | — | รับได้ |
| `MasteringDisplayColourVolume` | ข้อมูลจอที่ใช้เกรด HDR10 | ไม่มี | เลข 10 ตัว | คัดลอกจากต้นฉบับ | รับได้ |
| `MaxContentLightLevel` | ความสว่างสูงสุดและเฉลี่ย | ไม่มี | MaxCLL,MaxFALL | คัดลอกจากต้นฉบับ | รับได้ |
| `PreferredTransferCharacteristics` | เส้นโค้งที่ควรใช้ของ HLG | ไม่ตั้ง | 0 ถึง 18 | — | รับได้ |
| `ChromaLocInfoPresent` `ChromaSampleLocType` `HorCollocatedChroma` `VerCollocatedChroma` | ตำแหน่งจุดสี | อัตโนมัติ | เลข | — | รับได้ |
| `Sar` `SarWidth` `SarHeight` `AspectRatioIdc` `AspectRatioInfoPresent` | สัดส่วนของจุดภาพ | ไม่ระบุ | กว้างxสูง | — | รับได้ |
| `OverscanInfoPresent` `OverscanAppropriate` | ขอบภาพให้แสดงหรือตัด | 0 | 0 1 | — | รับได้ |
| `ChromaFormatIDC` `UseIdentityTableForNon420Chroma` | รูปแบบสี | 420 | 400 420 422 444 | — | รับได้ |
| `InternalBitDepth` `MSBExtendedBitDepth` `MSBExtendedBitDepthC` | บิตที่ใช้คำนวณ | 10 | 8 10 | — | รับได้ |

## โครงสตรีม

| ค่า | ทำอะไร | ค่าตั้งต้น | ช่วง | ปรับยังไง | ffmpeg ที่แนบ |
|---|---|---|---|---|---|
| `accessunitdelimiter` | ใส่ตัวคั่นหน้าทุกเฟรม | -1 | -1 0 1 | จำเป็นใน TS | รับได้ |
| `vuiparameterspresent` | ใส่ป้ายข้อมูลภาพ | -1 | -1 0 1 | — | รับได้ |
| `hrdparameterspresent` `SEIBufferingPeriod` `SEIPictureTiming` `SEIDecodingUnitInfo` | ใส่ข้อมูลบัฟเฟอร์ | แล้วแต่ตัว | 0 1 | — | รับได้ |
| `decodedpicturehash` `SEIDecodedPictureHash` | ใส่ลายนิ้วมือภาพให้ตัวถอดตรวจ | 0 | 0 1 2 3 | — | รับได้ |
| `SubProfile` `MaxBitDepthConstraint` `IntraConstraintFlag` `MaxPicSize` `MaxPicWidth` `MaxPicHeight` | ข้อจำกัดที่ประกาศในสตรีม | 0 | เลข | — | รับได้ · รับได้ ต้องเปิด RPR ด้วย |
| `ConformanceWindowMode` `ConfWinLeft` `ConfWinRight` `ConfWinTop` `ConfWinBottom` `HorizontalPadding` `VerticalPadding` | เติมขอบให้ลงตัวแล้วบอกเครื่องเล่นให้ตัด | แล้วแต่ขนาดภาพ | เลข | — | รับได้ |

## ไฟล์และการทำงานของ vvencapp

| ค่า | ทำอะไร | ค่าตั้งต้น | ช่วง | ปรับยังไง | ffmpeg ที่แนบ |
|---|---|---|---|---|---|
| `input` `InputFile` `output` `BitstreamFile` `size` `SourceWidth` `SourceHeight` `format` `framerate` `framescale` `fps` `tickspersec` `TicksPerSecond` `frames` `FramesToBeEncoded` `LeadFrames` `TrailFrames` `FrameSkip` `InputBitDepth` `InputBitDepthC` `InputChromaFormat` `PackedInput` `ReconFile` `OutputBitDepth` `OutputBitDepthC` `PYUV` `y4m` `logofile` `ClipInputVideoToRec709Range` `ClipOutputVideoToRec709Range` | เรื่องไฟล์เข้าออก | ตามไฟล์ | แล้วแต่ตัว | ใช้ผ่าน ffmpeg แล้ว ffmpeg ทำให้ | ffmpeg จัดการเอง · รับได้ · ใช้ตัวเลือกของ ffmpeg `-pix_fmt` |
| `Verbosity` `stats` `c` `WriteConfig` `WarnUnknowParameter` `MSEBasedSequencePSNR` `PrintHexPSNR` `PrintFrameMSE` `PrintSequenceMSE` `SummaryOutFilename` `SummaryPicFilenameBase` `SummaryVerboseness` `tracechannellist` `tracerule` `tracefile` | การรายงานผลและไล่ปัญหา | แล้วแต่ตัว | แล้วแต่ตัว | ไม่เปลี่ยนภาพ | รับได้ · ffmpeg จัดการเอง |
