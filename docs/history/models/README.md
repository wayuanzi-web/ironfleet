# 模型的圖與尺寸查證（06 做，21、22、23 用）

每個模型一份 `refs.json`，放在它自己的模型資料夾。這一頁只放總覽、讀法和要別人決定的事，數字不在這裡重寫。

## 批 1、2（工作 1-r，查證日 2026-12-29）

| 總表 | 模型 | 檔案 | 主尺寸 | 高度與側面靠什麼 | 最大的缺口 |
|---|---|---|---|---|---|
| 海02 | 矢矧 1945-04 | `packs/pacific/models/sea/yahagi-1945/refs.json` | 四個來源一致 | 1943-12 公試照（授權查不到，只核對） | 每座機砲的位置 |
| 海04 | 秋月型 1945-04 | `packs/pacific/models/sea/akizuki-1945/refs.json` | 全部一致 | ONI 1943-03 外形圖（公有領域，小圖） | 涼月方角艦橋的戰時照片 |
| 海05 | 夕雲型（朝霜） | `packs/pacific/models/sea/yugumo-1945/refs.json` | 全長四種說法，差 0.27 公尺 | 沒有，跟陽炎型 | 授權清楚的圖一張都沒有 |
| 海06 | 朝潮型（霞） | `packs/pacific/models/sea/asashio-1945/refs.json` | 一致 | NH 111755 側面圖 | 1944-09 以後又加了什麼 |
| 海07 | 初春型（初霜）與白露型 | `packs/pacific/models/sea/hatsuharu-1945/refs.json` | 兩型各自一致 | 沒有 | 授權清楚的圖一張都沒有 |
| 海15 | 妙高型 1942-05 | `packs/pacific/models/sea/myoko-1942/refs.json` | 長一致；寬有 19.5 與 20.7 兩種量法 | NH 111737 側面圖（公有領域） | 防雷凸出部的剖面 |
| 海16 | 飛鷹 1944-06 | `packs/pacific/models/sea/hiyo-1944/refs.json` | 三個來源一致 | 隼鷹 1945 年美軍照片 | 飛鷹和隼鷹的外形差別 |
| 海17 | 川崎型油船（玄洋丸） | `packs/pacific/models/sea/genyo-1944/refs.json` | 全長、吃水是推估 | ONI 208-J 第 277 頁照片（還沒看） | 玄洋丸自己的全長與 1944 年武裝 |
| 空04 | 零戰二一型 | `packs/pacific/models/air/a6m2/refs.json` | 長、翼展一致；高度打架 | 照片加螺旋槳直徑推算 | 授權清楚的三面圖 |
| 海12 | 翔鶴 1942-05 | `packs/pacific/models/sea/shokaku-1942-05/refs.json` | 一致 | 1941-08 竣工照 NH 73066 | 當天甲板字母在不在 |

瑞鶴 1942-05（海13）的外形查證也在翔鶴那一份裡。

## 批 3（工作 3-r，查證日 2026-12-29）：珍珠港

| 總表 | 模型 | 檔案 | 主尺寸 | 高度與側面靠什麼 | 最大的缺口 |
|---|---|---|---|---|---|
| 海20 | 內華達 | `packs/pacific/models/sea/nevada-1941/refs.json` | 全長、寬一致 | 同級奧克拉荷馬的官方總圖冊 | 自己的 1941 年總圖 |
| 海20 | 奧克拉荷馬 | `packs/pacific/models/sea/oklahoma-1941/refs.json` | 全長、寬一致 | 官方總圖冊 1941-02-13（這一批最好的來源） | 圖還沒打開量 |
| 海22 | 亞利桑那 | `packs/pacific/models/sea/arizona-1941/refs.json` | 長一致；寬、吃水單源 | 官方總圖冊 1941-06-03 | 總圖冊在檔案館的編號 |
| 海22 | 賓夕法尼亞（乾塢內） | `packs/pacific/models/sea/pennsylvania-1941/refs.json` | 長一致；寬、吃水單源 | 跟亞利桑那，加乾塢照片 | 艦橋、指揮塔的確切差別 |
| 海23 | 田納西、加利福尼亞 | `packs/pacific/models/sea/tennessee-1941/refs.json` | 一致 | 海上照片 | 籠式桅的尺寸 |
| 海24 | 西維吉尼亞、馬里蘭 | `packs/pacific/models/sea/colorado-1941/refs.json` | 長一致；兩艘的寬不同 | 馬里蘭 1942-02-09 照片 | 馬里蘭凸出部的剖面 |
| 空06 | P-40B | `packs/pacific/models/air/p40b/refs.json` | 長、翼展一致；高度打架 | 大修手冊 T.O. 01-25CE-3 | 螺旋槳直徑 |
| 空06 | P-36A | `packs/pacific/models/air/p36a/refs.json` | 翼展、高度一致；長差 10 公分 | 和 P-40B 的比對資料 | 主輪距、機首進氣口 |
| 空07 | 九七式艦攻 B5N2 | `packs/pacific/models/air/b5n2/refs.json` | 一致 | 照片 | 折翼後的寬與高 |
| 空08 | 九九式艦爆 D3A1 | `packs/pacific/models/air/d3a1/refs.json` | 長、翼展一致；高度打架 | 照片 | 翼尖折起後的寬 |
| 設01 | 珍珠港港區 | `packs/pacific/models/props/port-pearl/refs.json` | 乾塢與多數機庫有官方建物紀錄 | HABS、HAER 紀錄與航照 | 戰艦列繫泊墩、1010 碼頭 |
| 設02 | 歐胡島機場 | `packs/pacific/models/props/airfield-oahu/refs.json` | 韋勒機庫是推估 | 福特島同類機庫 | 韋勒、希卡姆機庫尺寸 |

地形、海岸線、水深與山形的高度資料不在這一批，來源與授權在 `packs/pacific/models/scene/pearl-harbor-1941/refs.json`（工作 1-gr）。

## 批 4、5（工作 4-r，查證日 2026-12-29）：潛艦與商船隊、不列顛空戰

| 總表 | 模型 | 檔案 | 主尺寸 | 高度與側面靠什麼 | 最大的缺口 |
|---|---|---|---|---|---|
| 海28 | 小鯊魚級 1944 | `packs/pacific/models/sea/gato-1944/refs.json` | 一致 | 1943、1944 年船廠照片（美國海軍） | 耐壓艙直徑、艙室長度 |
| 海29 | 小鯊魚級 1942 | `packs/pacific/models/sea/gato-1942/refs.json` | 同上 | 刺鮁號 1942-08 照片 | 二型艦橋的高度 |
| 海30 | 1TL 型油船 | `packs/pacific/models/sea/tanker-1tl/refs.json` | 寬、深一致；垂線間長有 153 與 150 | ONI 208-J 側影圖（推估公有領域） | 船橋位置、油槽數 |
| 海31 | 2A 型貨船 | `packs/pacific/models/sea/cargo-2a/refs.json` | 大致一致（補上 0-8 的缺口） | ONI 208-J 側影圖 | 貨艙數、隔艙壁數 |
| 海32 | 客貨船、醫院船 | `packs/pacific/models/sea/liner-1942/refs.json` | 寬一致；全長沒有 | 冰川丸現存實船 | 全長、船樓高度 |
| 海34 | 海防艦丙型 | `packs/pacific/models/sea/escort-c-1944/refs.json` | 一致 | NH 96194、NH 102098 | 投射器的排列 |
| 海35 | 海防艦乙型 | `packs/pacific/models/sea/escort-b-1944/refs.json` | 寬、吃水一致；全長差 1.1 公尺 | 沒有 | 授權清楚的圖一張都沒有 |
| 空12 | 一式陸攻一一型 | `packs/pacific/models/air/g4m1/refs.json` | 長、翼展一致；高度是水平姿勢 | 照片 | 停在地上的高度、三面圖 |
| 空13 | 噴火一型 | `packs/europe/models/air/spitfire-1/refs.json` | 長、翼展一致；高度打架 | CH 740 編隊照 | 德哈維蘭螺旋槳直徑、散熱器 |
| 空14 | 颶風一型 | `packs/europe/models/air/hurricane-1/refs.json` | 一致 | CH 1500 仰視照 | 授權清楚的三面圖 |
| 空15 | Bf 109E | `packs/europe/models/air/bf109e/refs.json` | 翼展一致；全長、高度打架 | 原廠報告的螺旋槳直徑 3.10 | 停機姿勢 |
| 空16 | Do 17Z | `packs/europe/models/air/do17z/refs.json` | 一致 | 1940 年編隊照（公有領域） | 螺旋槳直徑 |
| 空17 | He 111H | `packs/europe/models/air/he111h/refs.json` | 一致，但推估同一個出處 | 照片 | 螺旋槳直徑 |
| 空18 | Bf 110C | `packs/europe/models/air/bf110/refs.json` | 翼展一致；全長、高度打架 | 照片（授權沒確認） | 授權清楚的照片 |
| 設03 | 英國雷達站 | `packs/europe/models/props/radar-chain-home/refs.json` | 塔高、平台高、機房都有官方紀錄 | 史蹟登錄與測繪報告 | 塔底寬 |
| 設04 | 英國海岸零件 | `packs/europe/models/props/coast-kent/refs.json` | 碼頭、機棚、烘花屋單源 | 當年地圖（授權見景02） | 田塊大小、農舍尺寸 |

岸線、水深、跑道位置、雷達站位置在 `packs/europe/models/scene/kent-1940/refs.json`（工作 1-gr）。

## 批 6（工作 6-r，查證日 2026-12-29）：美軍艦載機、航母、日軍艦載機、航空彈藥

| 總表 | 模型 | 檔案 | 主尺寸 | 高度與側面靠什麼 | 最大的缺口 |
|---|---|---|---|---|---|
| 海36 | 約克鎮級 1942 | `packs/pacific/models/sea/yorktown-1942/refs.json` | 全長一致；甲板寬、水線長打架 | 約克鎮總圖冊 1940-02（沒打開）、1942-05 照片 | 大黃蜂的差別、迷彩分色 |
| 海37 | 艾塞克斯級 | `packs/pacific/models/sea/essex-1944/refs.json` | 一致 | 大黃蜂 CV-12 的 1944-05-29 照片 | 每艘機砲位置，要數照片 |
| 海106 | 獨立級 | `packs/pacific/models/sea/independence-1944/refs.json` | 長寬一致；吃水打架 | 巴丹、普林斯頓 1944 照片 | 機砲位置、部分塗裝 |
| 海113 | 愛荷華級 | `packs/pacific/models/sea/iowa-1944/refs.json` | 長寬一致 | 80-G-235080、80-G-421138 | 兩艘艦橋的差別、紐澤西迷彩 |
| 空19 | SBD-3 | `packs/pacific/models/air/sbd3/refs.json` | 長、翼展一致；高度打架 | NH 100740 等中隊照片 | 螺旋槳直徑、停機角度 |
| 空20 | SBD-5 | `packs/pacific/models/air/sbd5/refs.json` | 同 SBD-3 | 史密森尼 SBD-6 實機照 | 三色迷彩的分界 |
| 空21 | F6F-3 | `packs/pacific/models/air/f6f3/refs.json` | 一致 | 80-G-204747-A、80-G-K-607 | 摺翼後的寬與高 |
| 空22 | F6F-5 | `packs/pacific/models/air/f6f5/refs.json` | 同 F6F-3 | 標準飛機性能表（影像，沒讀到） | 1945 年塗裝的出處 |
| 空23 | TBM-1C | `packs/pacific/models/air/tbm1c/refs.json` | 長、翼展一致；摺翼寬打架 | 80-G-238779 | 彈艙長寬、摺翼轉軸 |
| 空24 | TBM-3 | `packs/pacific/models/air/tbm3/refs.json` | 同 TBM-1C | 標準飛機性能表（影像，沒讀到） | 1945-04-07 各艦用哪一型 |
| 空25 | TBF-1 | `packs/pacific/models/air/tbf1/refs.json` | 同 TBM-1C | 照片 | 機首機槍在哪一側、標誌 |
| 空26 | SB2C-1C | `packs/pacific/models/air/sb2c1c/refs.json` | 長、翼展一致；高度打架 | 80-G-241043 | 摺翼後的寬與高 |
| 空60 | SB2C-3 | `packs/pacific/models/air/sb2c3/refs.json` | 同 SB2C-1C | 標準飛機性能表（影像，沒讀到） | 減速板前後期的分界 |
| 空27 | SB2C-4E | `packs/pacific/models/air/sb2c4e/refs.json` | 同 SB2C-1C | 同上 | 減速板孔數、當天各艦用哪一型 |
| 空28 | F4F-4 | `packs/pacific/models/air/f4f4/refs.json` | 長、翼展一致；高度打架 | 80-G-66154 摺翼照（1942-05-29） | 停機高度 |
| 空29 | F4F-3 | `packs/pacific/models/air/f4f3/refs.json` | 同 F4F-4 | 80-G-10613（1942-04-10） | 引擎罩是前期還是後期 |
| 空37 | FM-2 | `packs/pacific/models/air/fm2/refs.json` | 長、翼展一致 | 80-G-287497（薩馬島當天） | 自己的高度、備彈 |
| 空30 | F4U-1D | `packs/pacific/models/air/f4u1d/refs.json` | 翼展一致；全長差 4 公分 | 史密森尼實機 | 摺翼後的寬與高 |
| 空31 | TBD-1 | `packs/pacific/models/air/tbd1/refs.json` | 一致 | 80-G-17525（1942-05-04） | 摺翼寬、螺旋槳直徑 |
| 空32 | 天山一二型 | `packs/pacific/models/air/b6n/refs.json` | 長、翼展一致；摺翼寬打架 | 80-G-366987（1944-04-30） | 三面圖、雷達天線 |
| 空33 | 彗星一一型 | `packs/pacific/models/air/d4y1/refs.json` | 長、翼展一致；高度三種說法 | 沒有 | 三面圖、螺旋槳直徑、有沒有摺翼 |
| 空34 | 彗星三三型 | `packs/pacific/models/air/d4y3/refs.json` | 同一一型 | 80-G-328343（1945-03-18） | 垂尾有沒有加大 |
| 空35 | PBM-3D | `packs/pacific/models/air/pbm/refs.json` | 一致 | 80-G-K-13496 | 螺旋槳、雷達罩 |
| 空36 | SB2U-3、B-26 | `packs/pacific/models/air/midway-strike-bg/refs.json` | SB2U 長、翼展一致；高度打架 | 兩張照片，授權頁讀不到 | B-26 早期型全長 |
| 武06 | 美軍航空彈藥 | `packs/pacific/models/air/ord-us-air/refs.json` | 魚雷一致；炸彈多半同一本手冊 | 《美國炸彈與引信》1945 外形圖 | 鼻環、尾環、木尾框的尺寸 |

美軍艦載機的三面圖以標準飛機性能表機會最大：檔案在，但整頁是影像，網頁讀取讀不出字，網址寫在各檔的 `images`。

## 批 7 與機場空戰（工作 7-r，查證日 2026-12-29）：中途島的艦隊、隆加機場

| 總表 | 模型 | 檔案 | 主尺寸 | 高度與側面靠什麼 | 最大的缺口 |
|---|---|---|---|---|---|
| 海38 | 飛龍 1942-06 | `packs/pacific/models/sea/hiryu-1942/refs.json` | 一致 | 飛行甲板離水 12.8（單源）；1942-06-04 空拍 | 日之丸的直徑與位置，要量空拍 |
| 海39 | 蒼龍 1942-06 | `packs/pacific/models/sea/soryu-1942/refs.json` | 一致 | 同上 | 艦橋平台伸出多少 |
| 海40 | 赤城 1942-06 | `packs/pacific/models/sea/akagi-1942/refs.json` | 一致；前升降機打架 | 同一天空拍 | 飛行甲板離水高度 |
| 海41 | 加賀 1942-06 | `packs/pacific/models/sea/kaga-1942/refs.json` | 一致；機砲數打架 | 飛行甲板離水 21.7（單源） | 1942 年的甲板照片 |
| 海42 | 霧島 1942 | `packs/pacific/models/sea/kirishima-1942/refs.json` | 長一致；寬、吃水打架 | NH 50904 等 1938-10-21 三張 | 移動後的機砲座位置 |
| 海43 | 榛名 1942 | `packs/pacific/models/sea/haruna-1942/refs.json` | 同霧島 | NH 73073 | 前煙囪矮多少 |
| 海44 | 利根型 | `packs/pacific/models/sea/tone-1942/refs.json` | 全長一致；寬打架 | NH 111736（大檔，先打開這張） | 砲塔站位 |
| 海45 | 長良 1942 | `packs/pacific/models/sea/nagara-1942/refs.json` | 一致 | 由良 1937 兩張、NH 111740 | 1942 年的輕武器、深水炸彈設備 |
| 海46 | 獨角鯨級（鸚鵡螺號）1942-06 | `packs/pacific/models/sea/narwhal-1942/refs.json` | 長寬一致；吃水打架 | 19-N-29177、19-N-29179（1942-04-15） | 總圖冊沒找到 |
| 空42 | P-400 | `packs/pacific/models/air/p400/refs.json` | 多半只有一個來源 | BW167 照片 | 三面圖、排氣管、顏色 |
| 空43 | 零戰三二型 | `packs/pacific/models/air/a6m3/refs.json` | 翼展一致；全長差 6 公分 | 布里斯本修復機照片 | 整流罩外形 |
| 設06 | 隆加機場設施 | `packs/pacific/models/props/airfield-lunga/refs.json` | 跑道一致（數字以場景 `lunga-1942` 為準） | 80-G-12216、寶塔照片 | 「寶塔」的長寬高 |

四艘航母的甲板標誌寫在各檔的 `decide`；**艦隊間距只寫在 `hiryu-1942` 的 `forBattle.formation`**，四艘共用，不要另外抄一份。

## 批 8、9（工作 8-r，查證日 2026-12-29）：雷伊泰、瓜達康納爾夜戰、沖繩防空

**8 甲：薩馬島**

| 總表 | 模型 | 檔案 | 主尺寸 | 高度與側面靠什麼 | 最大的缺口 |
|---|---|---|---|---|---|
| 海47 | 弗萊徹級 1944 | `packs/pacific/models/sea/fletcher-1944/refs.json` | 一致 | 同級總圖冊 1944、館藏照片 | 薩馬島各艦的迷彩 |
| 海48 | 卡薩布蘭加級 | `packs/pacific/models/sea/casablanca-1944/refs.json` | 一致 | 總圖冊 1945、館藏照片 | 1944-10 的機砲數 |
| 海49 | 巴特勒級 | `packs/pacific/models/sea/butler-1944/refs.json` | 一致 | 館藏照片 | 逐艦機砲數 |
| 海50 | 熊野 | `packs/pacific/models/sea/kumano-1944/refs.json` | 全長差 1 公尺 | 完工線圖（只核對） | 機砲 50 或 56 管 |
| 海51 | 鈴谷 | `packs/pacific/models/sea/suzuya-1944/refs.json` | 同熊野 | 同熊野 | 和熊野的外形差別 |
| 海52 | 鳥海 | `packs/pacific/models/sea/chokai-1944/refs.json` | 一致；寬三種說法 | NH 82080 右舷近照（約 1938，之後沒大改） | 單裝機砲位置 |
| 海53 | 金剛、榛名 1944 | `packs/pacific/models/sea/kongo-1944/refs.json` | 照霧島母檔 | 80-G-231831（1944-06） | 金剛 1944 年的照片 |
| 海54 | 長門 | `packs/pacific/models/sea/nagato-1944/refs.json` | 一致 | 汶萊停泊 NH 73090（1944-10） | 煙囪與主檣切短前的高度 |
| 海55 | 大和 1944-10 | `packs/pacific/models/sea/yamato-1944-10/refs.json` | 照大和 1945 | 1944-10-24 空拍 | 26 門單裝機砲的位置 |
| 海56 | 矢矧、能代 | `packs/pacific/models/sea/agano-1944/refs.json` | 照矢矧 1945 | 同型艦照片 | 能代的照片一張都沒有 |
| 海57 | 現代驅逐艦 | `packs/pacific/models/sea/ddg-modern/refs.json` | 長一致；寬有 18 與 20 兩種量法 | 官方照片（還要挑） | 桅與雷達面高度 |
| 武07 | Mark 15、九三式 | `packs/pacific/models/sea/ord-ship-torp/refs.json` | 各單源 | 館內照片 | 尾翼、塗色 |
| 武12 | 現代艦載彈藥與無人機 | `packs/pacific/models/sea/ord-naval-modern/refs.json` | 多半是官方頁，各單源 | 官方說明頁照片 | 助推段與摺翼外形 |

**8 乙：瓜達康納爾兩夜**

| 總表 | 模型 | 檔案 | 主尺寸 | 高度與側面靠什麼 | 最大的缺口 |
|---|---|---|---|---|---|
| 海58 | 弗萊徹級 1942 | `packs/pacific/models/sea/fletcher-1942/refs.json` | 照弗萊徹 1944 | 館藏照片 | 1942-11 的機砲 |
| 海59 | 紐奧良級 | `packs/pacific/models/sea/neworleans-1942/refs.json` | 一致 | 阿斯托利亞總圖冊 1941；舊金山 1942-12 兩張 | 20 公釐數目與位置 |
| 海60 | 波特蘭級、北安普頓級 | `packs/pacific/models/sea/portland-1942/refs.json` | 兩級各自一致 | 波特蘭 1942-06、1944-07；北安普頓 1942-04 | 桅與煙囪高度 |
| 海61 | 亞特蘭大級 | `packs/pacific/models/sea/atlanta-1942/refs.json` | 一致 | 80-G-266844（夜戰前 19 天） | 朱諾的迷彩 |
| 海62 | 比叡 | `packs/pacific/models/sea/hiei-1942/refs.json` | 照霧島 | NH 73075、73077（1942-07） | 艦橋各層高度 |
| 海63 | 北卡羅來納級 | `packs/pacific/models/sea/northcarolina-1942/refs.json` | 一致 | 華盛頓 1942-08 側面 | 28 公釐是 4 還是 6 座 |
| 海64 | 南達科他級 | `packs/pacific/models/sea/southdakota-1942/refs.json` | 一致 | 1942-07 試航、1942-10 戰場 | 28、40 公釐的位置 |
| 海65 | 愛宕、高雄 | `packs/pacific/models/sea/takao-1942/refs.json` | 一致；寬 20.7 或 20.4 | NH 63435 遠景 | 改裝後的側面照 |
| 海66 | 川內 | `packs/pacific/models/sea/sendai-1942/refs.json` | 全長差 0.9 公尺 | 神通照片（同型） | 1942 年的照片 |
| 海67 | 特型 | `packs/pacific/models/sea/fubuki-1942/refs.json` | 一致；曉型水線短 2 公尺 | 館藏目錄（年份待看） | 改裝後的煙囪與艦橋高度 |
| 海68 | 班森級、格里夫斯級 | `packs/pacific/models/sea/benson-1942/refs.json` | 一致 | 尼爾茲總圖冊 1942；拉菲 1942-09 | 早期艦 4 或 5 座砲 |
| 海107 | 金剛 1942-11 | `packs/pacific/models/sea/kongo-1942/refs.json` | 照霧島 | 霧島線圖（只核對） | 改裝後的照片 |
| 海111 | 班漢 | `packs/pacific/models/sea/benham-1942/refs.json` | 一致 | NH 90936（1942-02） | 剩下兩座魚雷管的位置 |
| 海112 | 普雷斯頓、庫欣 | `packs/pacific/models/sea/mahan-1942/refs.json` | 一致 | 庫欣總圖冊與 1942-07 俯視照兩張 | 桅 |
| 武08 | 照明彈與傘 | `packs/pacific/models/air/ord-star/refs.json` | 各單源 | 手冊剖面圖（轉載） | 傘的直徑 |

**8 丙：蘇里高**

| 總表 | 模型 | 檔案 | 主尺寸 | 高度與側面靠什麼 | 最大的缺口 |
|---|---|---|---|---|---|
| 海69 | 西姆斯級（沃克） | `packs/pacific/models/sea/sims-1942/refs.json` | 一致 | 沃克 1942-08 三張 | 20 公釐數目 |
| 海70 | 西維吉尼亞 1944 | `packs/pacific/models/sea/westvirginia-1944/refs.json` | 寬兩源一致 | 1944-07-02 三張 | 艦橋塔高度 |
| 海71 | 田納西級 1944 | `packs/pacific/models/sea/tennessee-1944/refs.json` | 長一致；寬、吃水單源 | 1943-05-12 兩張 | 加利福尼亞的差別 |
| 海72 | 賓夕法尼亞 1944 | `packs/pacific/models/sea/pennsylvania-1944/refs.json` | 長兩源；寬單源 | 約 1943 的側面與甲板線圖 | 1944-10 塗裝 |
| 海105 | 密西西比、愛達荷 | `packs/pacific/models/sea/newmexico-1944/refs.json` | 長兩源；寬單源 | NH 104835（1944-07）；愛達荷 1945 | 桅；密西西比的機砲數 |
| 海73 | 克里夫蘭級（丹佛） | `packs/pacific/models/sea/cleveland-1944/refs.json` | 一致 | 丹佛 1944-05 八張 | 其他艦的艦橋與機砲 |
| 海74 | 山城 | `packs/pacific/models/sea/yamashiro-1944/refs.json` | 一致 | 1944-10-24 空拍（還沒打開） | 三號砲塔朝向要看圖 |
| 海75 | 扶桑 | `packs/pacific/models/sea/fuso-1944/refs.json` | 一致 | 同上 | 斷兩截還是翻覆 |
| 海76 | 最上 1944 | `packs/pacific/models/sea/mogami-1944/refs.json` | 全長差 1 公尺 | 1943 年線圖（只核對）；1944-10-24 空拍 | 後甲板高度 |
| 海77 | 魚雷艇 80 呎 | `packs/pacific/models/sea/ptboat-1944/refs.json` | 長、寬有；吃水查不到 | PT-131 蘇里高當天 | 艇殼線型 |

**8 丁：錫布延海、恩加諾角**

| 總表 | 模型 | 檔案 | 主尺寸 | 高度與側面靠什麼 | 最大的缺口 |
|---|---|---|---|---|---|
| 海78 | 武藏 | `packs/pacific/models/sea/musashi-1944-10/refs.json` | 照大和 | NH 63473（沉沒前兩天） | 機砲座位置 |
| 海79 | 伊勢、日向 | `packs/pacific/models/sea/ise-1944/refs.json` | 一致；飛行甲板 70 或 60 | 1944 年線圖（只核對）；當天空拍 | 兩艘的差別 |
| 海80 | 瑞鳳、千歲、千代田 | `packs/pacific/models/sea/zuiho-1944/refs.json` | 一致；瑞鳳甲板加長過 | 80-G-47162 當天空拍 | 甲板迷彩圖案 |
| 海81 | 松型 | `packs/pacific/models/sea/matsu-1944/refs.json` | 一致；水線長打架 | 橘型照片（艦艏艉不同） | 授權清楚的松型照片 |
| 海82 | 大淀 | `packs/pacific/models/sea/oyodo-1944/refs.json` | 一致 | 從瑞鶴拍的移旗照 | 彈射器換成哪一種 |

**9：沖繩防空**

| 總表 | 模型 | 檔案 | 主尺寸 | 高度與側面靠什麼 | 最大的缺口 |
|---|---|---|---|---|---|
| 海83 | 薩姆納級 | `packs/pacific/models/sea/sumner-1945/refs.json` | 長、寬一致；吃水打架 | 總圖冊 1947、迷彩設計圖 | 哪幾艘先改了機砲 |
| 海84 | LCS(L)(3) | `packs/pacific/models/sea/lcs-1945/refs.json` | 長一致；寬差 0.1 公尺 | NavSource 轉載照片 | 艦橋高度、迷彩 |
| 海93 | LSM | `packs/pacific/models/sea/lsm-1945/refs.json` | 長、寬一致；吃水打架 | LSM-354 總圖冊 1944 | 艦橋塔與車艙尺寸 |
| 海85 | LSM(R) | `packs/pacific/models/sea/lsmr-1945/refs.json` | 一致 | LSM(R)-188 照片一組 | 火箭架排列 |
| 空38 | 隼 Ki-43 二型 | `packs/pacific/models/air/ki43/refs.json` | 一致 | 史密森尼實機 | 螺旋槳直徑、塗裝 |
| 空39 | 九九式艦爆二二型 | `packs/pacific/models/air/d3a2/refs.json` | 長、翼展一致；高度打架 | 三面圖（授權查不到） | 授權清楚的照片 |
| 空40 | 一式陸攻 G4M2e | `packs/pacific/models/air/g4m2e/refs.json` | 長、翼展一致；高度打架 | 掛櫻花的照片（授權查不到） | 授權清楚的二四型照片 |
| 空41 | 櫻花一一型 | `packs/pacific/models/air/ohka/refs.json` | 長一致；翼展 5.12 或 5.0 | NH 101690、博物館實機 | 塗色 |

武08 照明彈放在 `models/air/`，和武06 美軍航空彈藥同一個地方；武07、武12 放在 `models/sea/`。FM-2 在批 6 查過。
和手冊不合的地方與建議在 `docs/HANDOFF-06-r8.md`。

## 批 10（工作 9-r，查證日 2026-12-29）：登陸與陸戰

**10 甲：塔南博戈、馬坦尼考、樣板與共用件**

| 總表 | 模型 | 檔案 | 主尺寸 | 高度與側面靠什麼 | 最大的缺口 |
|---|---|---|---|---|---|
| 海86 | LCVP | `packs/pacific/models/sea/lcvp/refs.json` | 長一致；寬、空重打架 | ONI 226 線圖（還沒打開） | 1942-08 還沒普及，見交接檔 |
| 海87 | LCM(3) | `packs/pacific/models/sea/lcm3/refs.json` | 一致 | ONI 226 | 跳板與駕駛台 |
| 海101 | 布坎南號 1942-08 | `packs/pacific/models/sea/buchanan-1942/refs.json` | 照班森級母檔 | 彩色照片三張（1942-08） | 28 或 40 公釐、迷彩名稱 |
| 空59 | 東海 | `packs/pacific/models/air/tokai-1945/refs.json` | 一致 | 沒有授權清楚的圖 | 首次實戰年份、雷達天線 |
| 陸01 | M3 輕戰車 | `packs/pacific/models/land/m3-1942/refs.json` | 單源（技術手冊系） | 博物館實車照 | 那兩輛的砲塔型式 |
| 陸02 | 75 公釐自走砲 M3 | `packs/pacific/models/land/m3gmc-1942/refs.json` | 一致 | 博物館實車照 | 1942 年的標誌 |
| 陸03 | 九七式 | `packs/pacific/models/land/type97-1942/refs.json` | 單源 | 馬坦尼考當天照片 | 砲塔環、輪徑 |
| 陸04 | 九五式 | `packs/pacific/models/land/type95-1942/refs.json` | 單源；塔拉瓦 14 或 7 輛 | 80-G-211657 | 車體側面線圖 |
| 陸05 | 37 公釐 M3 砲 | `packs/pacific/models/guns/m3-37mm/refs.json` | 單源 | 條目照片 | 砲盾尺寸 |
| 陸29 | 現代主力戰車 | `packs/pacific/models/land/mbt-modern/refs.json` | 一致 | 國防部影像庫 | 路輪與履帶尺寸 |
| 設07 | 塔南博戈基地 | `packs/pacific/models/props/tanambogo-base/refs.json` | 用場景檔 | NH 97748 編號圖 | 堤道寬 |
| 設08 | 掩體與碉堡 | `packs/pacific/models/props/bunker-set/refs.json` | 單源但完整，阿金岸角是實測 | 戰時情報 18 張圖、史蹟登錄平面圖 | 塔南博戈的掩體 |
| 設10 | 椰林 | `packs/pacific/models/props/palm-set/refs.json` | 一致 | 林務資料 | 斷口近照 |

**10 乙：塔拉瓦、馬紹爾**

| 總表 | 模型 | 檔案 | 主尺寸 | 高度與側面靠什麼 | 最大的缺口 |
|---|---|---|---|---|---|
| 陸06 | M4A2 1943 | `packs/pacific/models/land/m4a2-1943/refs.json` | 單源（技術手冊系） | 80-G-57405 | 台車早晚期 |
| 陸07 | LVT-2 | `packs/pacific/models/land/lvt2-1943/refs.json` | 長寬兩源 | NH 104311-KN | 貨艙寬、水線 |
| 陸08 | LVT-1 | `packs/pacific/models/land/lvt1-1943/refs.json` | 長寬兩源 | NH-95704 | 履帶節數不合車長 |
| 陸09 | LVT(A)-1 | `packs/pacific/models/land/lvta1-1944/refs.json` | 長寬兩源 | 博物館實車照 | 砲塔外形 |
| 陸19 | 8 吋岸砲與砲座 | `packs/pacific/models/guns/gun-8in-1943/refs.json` | 砲座有 1945 年調查；砲管打架 | 調查圖（還沒打開） | 砲盾尺寸 |
| 陸20 | 中口徑海岸砲 | `packs/pacific/models/guns/gun-coast-mid/refs.json` | 14 公分多源；其他單源 | 公報 136-45、152-45 | 陸上砲盾尺寸 |
| 陸21 | 75 公釐砲 | `packs/pacific/models/guns/gun-75mm/refs.json` | 多源 | 戰時手冊插圖 | 各島型號與門數 |
| 陸22 | 反戰車砲 37、47 | `packs/pacific/models/guns/gun-antitank/refs.json` | 37 公釐一致；47 公釐全長寬高查不到 | 戰時手冊 Fig. 213 | 47 公釐外形尺寸 |
| 海88 | 馬里蘭 | `packs/pacific/models/sea/maryland-1943/refs.json` | 單源 | 80-G-54398 當天、19-N-63820 | 1943-11 塗裝 |
| 海89 | 攻擊運輸艦 | `packs/pacific/models/sea/transport-1943/refs.json` | 長一致；寬打架 | NavSource 照片 | 吊架型式 |
| 海90 | 船塢登陸艦 | `packs/pacific/models/sea/lsd-1943/refs.json` | 兩源一致 | ONI 226 | 塢艙尺寸 |
| 海110 | 科羅拉多 | `packs/pacific/models/sea/colorado-1943/refs.json` | 單源 | 80-G-56232 當天 | 機砲位置 |
| 設09 | 灘頭障礙 | `packs/pacific/models/props/obstacle-set/refs.json` | 單源（戰時情報） | 戰時情報 18 張圖 | 角錐高 |
| 設11 | 大型指揮所 | `packs/pacific/models/props/bunker-command/refs.json` | 貝蒂歐的尺寸查不到，用推估 | 現場照片 | 長寬高 |
| 設12 | 長碼頭與擱淺船 | `packs/pacific/models/props/betio-pier/refs.json` | 碼頭長打架 | USMC-67707 | 碼頭寬、貨輪尺寸 |
| 設13 | 彈藥掩體 | `packs/pacific/models/props/bunker-magazine/refs.json` | 標準型單源 | 爆炸照片 | 大的那一座尺寸 |

**10 丙：塞班、塞班夜**

| 總表 | 模型 | 檔案 | 主尺寸 | 高度與側面靠什麼 | 最大的缺口 |
|---|---|---|---|---|---|
| 陸10 | M4A2 1944 | `packs/pacific/models/land/m4a2-1944/refs.json` | 單源 | 二戰博物館照片 | 56 或 47 度車體 |
| 陸11 | LVT(A)-4 | `packs/pacific/models/land/lvta4-1944/refs.json` | 長寬兩源 | NH 104307-KN | 砲塔線圖 |
| 陸12 | LVT-4 | `packs/pacific/models/land/lvt4-1944/refs.json` | 多源一致 | 同上 | 跳板尺寸 |
| 陸13 | 九七式改 | `packs/pacific/models/land/type97kai-1944/refs.json` | 長寬兩源；高打架 | 阿伯丁實車 | 塞班的比例 |
| 陸14 | 二式內火艇 | `packs/pacific/models/land/type2kami-1944/refs.json` | 單源 | 庫賓卡實車 | 水線、浮箱線圖 |
| 陸15 | M3A1 噴火戰車 | `packs/pacific/models/land/m3a1-flame/refs.json` | 照 M3 | 轉載照片 | 噴管尺寸 |
| 陸23 | 榴彈砲 | `packs/pacific/models/guns/gun-howitzer/refs.json` | 兩源一致 | 公報 152-45 | 各島型號 |
| 陸30 | 現代兩棲突擊車 | `packs/pacific/models/land/amphib-modern/refs.json` | 三種車對照 | 國防部影像庫 | 防浪板 |
| 海91 | 北卡羅來納級 1944 | `packs/pacific/models/sea/northcarolina-1944/refs.json` | 兩源一致 | 80-G-K-1794（1944-06 彩色） | 華盛頓塗裝 |
| 設14 | 糖廠 | `packs/pacific/models/props/sugar-mill/refs.json` | 塞班的查不到，用羅塔島同公司的廠 | 鋼架殘骸照片 | 煙囪高、廠房尺寸 |

**10 丁：硫磺島、沖繩**

| 總表 | 模型 | 檔案 | 主尺寸 | 高度與側面靠什麼 | 最大的缺口 |
|---|---|---|---|---|---|
| 陸16 | M4A3 | `packs/pacific/models/land/m4a3-1945/refs.json` | 單源（技術手冊系） | NH 104307-KN | 乾式或濕式 |
| 陸17 | M4 火焰戰車 | `packs/pacific/models/land/m4flame-1945/refs.json` | 照 M4A3 | 轉載照片 | 沖繩那營的車體 |
| 陸18 | M4 推土車 | `packs/pacific/models/land/m4dozer-1945/refs.json` | 鏟兩源一致 | 技術手冊 TM 9-719 | 推臂位置 |
| 陸24 | 320 公釐臼砲 | `packs/pacific/models/guns/gun-mortar/refs.json` | 多源一致 | 公報 136-45 照片 | 木平台尺寸 |
| 海92 | 內華達 1945 | `packs/pacific/models/sea/nevada-1945/refs.json` | 單源 | 迷彩設計圖 19-N-73630、73631 | 煙囪帽 |
| 海94 | LST | `packs/pacific/models/sea/lst-1944/refs.json` | 兩源一致 | 80-G-303099、ONI 226 | 艦艏門尺寸 |
| 海95 | LCI(G) | `packs/pacific/models/sea/lcig-1945/refs.json` | 兩源一致 | NH 65309 當天 | 火箭架外形 |
| 設15 | 洞穴砲台 | `packs/pacific/models/props/cave-battery/refs.json` | 厚度兩源；射口查不到 | 公報 136-45、射界圖 | 射口寬高 |
| 設16 | 洞口 | `packs/pacific/models/props/cave-mouth/refs.json` | 深度單源；寬高查不到 | 技術情報公報 10 | 洞口寬高 |
| 設17 | 沖繩村落與龜甲墓 | `packs/pacific/models/props/okinawa-village/refs.json` | 墓有發掘實測；房屋查不到 | 條目照片 | 房屋尺寸 |
| 設18 | 硫磺島機場 | `packs/pacific/models/props/airfield-iwo/refs.json` | 兩源一致 | 80-G-304729 登陸日 | 停機坪排列 |
| 設27 | 沖繩機場 | `packs/pacific/models/props/airfield-okinawa/refs.json` | 單源 | 讀谷完工航照 | 跑道方位 |

空42、空43、設06 在批 7 查過，海93 在批 9 查過，不重做。

**各島的高度與水深**：在場景查證（1-gr、2-gr）已經做完，數字只留在場景檔，這裡指過去。

| 島 | 檔案 | 高度 | 礁盤與水深 |
|---|---|---|---|
| 塔南博戈、加武圖 | `packs/pacific/models/scene/tanambogo-1942/refs.json` | 丘 36.9、45.1 公尺，多源 | 依戰史推定，沒有海圖數字 |
| 馬坦尼考 | `packs/pacific/models/scene/matanikau-1942/refs.json` | 量到 | 河深沒有數字 |
| 貝蒂歐（塔拉瓦） | `packs/pacific/models/scene/betio-1943/refs.json` | 最高 3 公尺，兩源；現在的高度檔不能用 | 礁上水深依戰史推定 |
| 羅伊—那慕爾 | `packs/pacific/models/scene/roi-namur-1944/refs.json` | 羅伊量到、那慕爾推估 | 礁盤寬單源、面高推定 |
| 塞班西南 | `packs/pacific/models/scene/saipan-sw-1944/refs.json` | 量到 | 潟湖水深量到 |
| 硫磺島 | `packs/pacific/models/scene/iwo-jima-1945/refs.json` | 折缽山 169 公尺，多源；島每年抬升，現在的高度檔不能用 | 外海量到，灘前推定 |
| 沖繩羽具志 | `packs/pacific/models/scene/hagushi-1945/refs.json` | 量到 | 外海量到，礁盤推定 |
| 嘉數 | `packs/pacific/models/scene/kakazu-1945/refs.json` | 量到 | 內陸，不需要 |

和手冊不合的地方與建議在 `docs/HANDOFF-06-r9.md`。

## 批 11、12（工作 10-r，查證日 2026-12-29）：空襲本土到終戰、本土登陸

**11 甲：1942-04-18 本土空襲**

| 總表 | 模型 | 檔案 | 主尺寸 | 高度與側面靠什麼 | 最大的缺口 |
|---|---|---|---|---|---|
| 海96 | 大黃蜂號 1942-04 | `packs/pacific/models/sea/hornet-1942-04/refs.json` | 一致；水線長與 20 公釐數打架 | 80-G-41196、80-G-16865 | 斑塊迷彩圖樣 |
| 海97 | 大鯨號（改裝中） | `packs/pacific/models/sea/taigei-1942/refs.json` | 兩源一致；被打的位置打架 | 沒有授權清楚的當時照片 | 1942-04 改裝到哪裡 |
| 海98 | 監視艇 | `packs/pacific/models/sea/picket-1942/refs.json` | 長單源；寬、桅高推估 | NH 97500 遠景 | 寬、深、桅高 |
| 空44 | B-25B | `packs/pacific/models/air/b25b/refs.json` | 一致；高度三說 | 80-G-41196、NH 53420 | 螺旋槳直徑、中央紅點 |
| 空45 | 九七式戰鬥機 | `packs/pacific/models/air/ki27/refs.json` | 多源一致 | ONI 232 | 日方當天升空紀錄 |
| 陸25 | 陸用高射砲 | `packs/pacific/models/guns/gun-flak-1944/refs.json` | 砲身單源；掩體有官方手冊 | 照片判讀指南第二部 | 8.8、12 公分的外形尺寸 |
| 陸26 | 陸用探照燈 | `packs/pacific/models/props/searchlight-land/refs.json` | 只有反射鏡直徑 | 美國陸軍手冊圖 313 | 整體尺寸 |
| 設19 | 橫須賀軍港 | `packs/pacific/models/props/port-yokosuka/refs.json` | 船塢六座都有 | 官方報告的航線 | 龍門吊高、大鯨號在幾號塢 |
| 設20 | 市區街廓 | `packs/pacific/models/props/city-blocks/refs.json` | 橋都有；長屋推估 | HAER UT-92 日本村測繪圖 | 長屋、學校實測 |

**11 乙：1944 到 1945 年的空中**

| 總表 | 模型 | 檔案 | 主尺寸 | 高度與側面靠什麼 | 最大的缺口 |
|---|---|---|---|---|---|
| 空46 | B-29 標準型 | `packs/pacific/models/air/b29-1944/refs.json` | 一致；高度兩說 | 空軍博物館實機 | 機身直徑、彈艙 |
| 空47 | B-29 夜間低空型 | `packs/pacific/models/air/b29-night-1945/refs.json` | 照標準型 | 官方戰史（文字） | 黑腹開始的月份 |
| 空48 | B-29 特別改裝型 | `packs/pacific/models/air/b29-special-1945/refs.json` | 照標準型 | 史密森尼實機 | 螺旋槳直徑 |
| 空49 | 加油機 | `packs/pacific/models/air/b29-tanker/refs.json` | 照標準型；軟管推估 | KB-29 條目照片 | 軟管出口 |
| 空50 | P-51D | `packs/pacific/models/air/p51d/refs.json` | 兩源一致 | 史密森尼實機（CC0） | 當天的副油箱 |
| 空51 | 三式戰 | `packs/pacific/models/air/ki61/refs.json` | 長短機首各兩源以上 | TAIC 手冊 | 螺旋槳直徑 |
| 空52 | 二式複戰 | `packs/pacific/models/air/ki45/refs.json` | 兩源；翼展差 0.05 | TAIC 手冊、史密森尼機身 | 螺旋槳直徑 |
| 空53 | 二式戰 | `packs/pacific/models/air/ki44/refs.json` | 兩源一致 | TAIC 手冊 | 沒有完整實機 |
| 空54 | 四式戰 | `packs/pacific/models/air/ki84/refs.json` | 一致；槳徑有 | CINCPAC 105-45 | 排氣管外形 |
| 空55 | 月光 | `packs/pacific/models/air/j1n1/refs.json` | 全長打架 | 史密森尼 7334 號 | 雷達天線 |
| 空56 | 雷電 | `packs/pacific/models/air/j2m/refs.json` | 長一致；高與重量打架；槳徑有 | TAIC 手冊 | 空重 |
| 空57 | 紫電改 | `packs/pacific/models/air/n1k2/refs.json` | 多源一致 | 空軍博物館實機 | 槳徑只有前一型的 |
| 設21 | 航空發動機廠 | `packs/pacific/models/props/engine-plant/refs.json` | 只有面積與層數 | 1945-02 廠區圖（還沒打開） | 各棟長寬高 |
| 設22 | 馬里亞納機場 | `packs/pacific/models/props/airfield-marianas/refs.json` | 跑道寬查到了：61 公尺 | 80-G-306715 | 停機位直徑、裝彈坑 |
| 設23 | 日軍雷達站 | `packs/pacific/models/props/radar-jp/refs.json` | 12 號、13 號有；11 號與陸軍型推估 | 美軍調查報告 | 11 號與陸軍乙型尺寸 |
| 設24 | 靶船與靶環 | `packs/pacific/models/props/range-targets/refs.json` | 靶船長單源（論壇） | 條目照片 | 靶環標準尺寸 |
| 武09 | 大型特殊炸彈外形 | `packs/pacific/models/air/ord-special/refs.json` | 外形有；儀器筒推估 | 條目照片 | 細長型尾翼 |
| 武10 | 燃燒集束彈 | `packs/pacific/models/air/ord-cluster/refs.json` | 小彈有；流線型外殼推估 | 1945 炸彈手冊（還沒打開） | 外殼長與直徑 |

**12：本土登陸（假想）**

| 總表 | 模型 | 檔案 | 主尺寸 | 高度與側面靠什麼 | 最大的缺口 |
|---|---|---|---|---|---|
| 海99 | 小型潛艇（蛟龍、海龍） | `packs/pacific/models/sea/midget-1945/refs.json` | 多源一致 | 80-G-339831 等三張 | 司令塔高 |
| 海100 | 水上特攻艇 | `packs/pacific/models/sea/boat-attack-1945/refs.json` | 單源 | 沒有授權清楚的線圖 | 塗裝 |
| 空58 | 教練機：白菊 | `packs/pacific/models/air/trainer-1945/refs.json` | 單源 | 沒有授權清楚的線圖 | 塗裝、掛彈位置 |
| 陸27 | M26 | `packs/pacific/models/land/m26-1945/refs.json` | 兩源一致 | 條目照片 | 砲塔線圖 |
| 陸28 | 三式中戰車 | `packs/pacific/models/land/type-home-1945/refs.json` | 兩份差 0.1 公尺以內 | 土浦實車（只能看） | 砲塔平面 |
| 設25 | 九州地景 | `packs/pacific/models/props/kyushu-set/refs.json` | 農舍有登錄尺寸；其他推估 | 1947 年美軍航照（還沒打開） | 田格、堤防、松林 |
| 設26 | 假陣地與假砲 | `packs/pacific/models/props/decoy-set/refs.json` | 查不到尺寸 | 照片判讀指南第二部 | 九州實例 |

日軍戰鬥機的外形：動工第一步先開 TAIC 第 1 號手冊（美國海軍 1945 年的識別手冊），網址寫在 `ki61`、`ki45` 等每一份的 `images`。
武09、武10 放在 `models/air/`，和武06 同一個地方；陸用探照燈放在 `models/props/`。
和手冊不合的地方與建議在 `docs/HANDOFF-06-r10.md`。

## 補查（工作 10-r2，查證日 2026-12-29）：前面幾批漏掉的

把手冊7「全部模型總表」247 列逐列對過，下面這些還沒有查，這次補齊。

| 總表 | 模型 | 檔案 | 主尺寸 | 高度與側面靠什麼 | 最大的缺口 |
|---|---|---|---|---|---|
| 海11 | 瑞鶴號 1944-06 | `packs/pacific/models/sea/zuikaku-1944-06/refs.json` | 船殼照 `shokaku-1942-05`；機砲數打架 | NH 73067 | 1944-06 的塗裝 |
| 海14 | 陽炎型 1942 | `packs/pacific/models/sea/kagero-1942/refs.json` | 多源一致 | 舞風號 1941-07-15（授權查不到） | 艦橋、桅高 |
| 海18 | 大鳳號 | `packs/pacific/models/sea/taiho-1944/refs.json` | 一致；甲板離水高有 | NH 111668 識別圖 | 甲板標線 |
| 海25 | 布魯克林級 | `packs/pacific/models/sea/helena-1941/refs.json` | 兩源一致 | NH 95812、19-N-28993 | 桅、煙囪高 |
| 海26 | 港內其他艦船（八艘） | `packs/pacific/models/sea/harbor-ships-1941/refs.json` | 每艘一個來源 | NH 71234、80-G-19943 | 四艘輔助艦的側面圖 |
| 海27 | 其餘停泊艦（七種外形） | `packs/pacific/models/sea/harbor-silhouettes/refs.json` | 長寬夠用 | NH 50933 空拍 | 母艦、修理艦的尺寸 |
| 海33 | 小型貨船、機帆船 | `packs/pacific/models/sea/coaster-1945/refs.json` | 貨船一致；機帆船由模型換算 | ONI 208-J 補編 3 | 機帆船的寬、桅高 |
| 海102 | 現代潛艦 | `packs/pacific/models/sea/ssn-modern/refs.json` | 官方資料 | 美國海軍照片 | 帆罩尺寸 |
| 海103 | 奧馬哈級 | `packs/pacific/models/sea/omaha-1941/refs.json` | 多源一致 | 19-N-30915、19-N-28442 | 煙囪、前桅高 |
| 海104 | 青葉型與古鷹型 | `packs/pacific/models/sea/aoba-1942/refs.json` | 兩源一致 | NH 97698、NH 97733 識別圖 | 艦橋高、煙囪尺寸 |
| 海108 | 隼鷹號 | `packs/pacific/models/sea/junyo-1944/refs.json` | 和飛鷹號相同 | 80-G-701429、USMC 150351 | 和飛鷹號的細部差別 |
| 海109 | 龍鳳號 | `packs/pacific/models/sea/ryuho-1944/refs.json` | 一致；水線長、排水量打架 | 沒有 1944-06 的近照 | 甲板離水高、煙囪位置 |
| 空03 | 零式水上偵察機 | `packs/pacific/models/air/e13a/refs.json` | 一致；全長有兩說 | 條目照片（只能看） | 螺旋槳直徑、摺翼位置 |
| 空09 | PBY | `packs/pacific/models/air/pby/refs.json` | 多源一致 | NH 97430、80-G-32943 | 螺旋槳直徑 |
| 空10 | B-17 | `packs/pacific/models/air/b17/refs.json` | 長寬有；高取 G 型 | SC 127002 | 遙控式機腹砲塔 |
| 空11 | OS2U | `packs/pacific/models/air/os2u/refs.json` | 博物館實機 | 80-G-K-13592 | 螺旋槳直徑、主浮筒長 |
| 設05 | 攔阻氣球 | `packs/common/models/props/balloon/refs.json` | 英國的單源；日本的推估 | 沒有授權清楚的照片 | 鋼索粗細、日本氣球大小 |
| 武01 | 現代航空彈藥 | `packs/common/models/air/ord-modern/refs.json` | 官方資料 | 官方資料頁照片 | F/A-18E 各掛點 |
| 武02 | 日軍航空彈藥 | `packs/pacific/models/air/ord-jp-air/refs.json` | 魚雷、通常彈有 | OP 1667（還沒打開） | 穿甲彈直徑、木尾翼尺寸 |
| 武03 | 潛艦魚雷 | `packs/pacific/models/sea/ord-sub-torp/refs.json` | 單源 | 沒找到 | 尾段外形、顏色 |
| 武04 | 深水炸彈 | `packs/pacific/models/sea/ord-depth/refs.json` | 兩源一致；Mark 7 沒有 | OP 1507（還沒打開） | 日本投射器 |
| 武05 | 德軍炸彈 | `packs/europe/models/air/ord-eu/refs.json` | SC 250 兩源；其他單源 | 沒找到 | 曳光顏色 |
| 武11 | 現代線導魚雷 | `packs/pacific/models/sea/ord-torp-modern/refs.json` | 官方資料 | 官方資料頁照片 | 導線線軸的位置 |
| 武13 | 現代化外掛套件 | `packs/common/models/air/kit-modern/refs.json` | 莢艙與雷達有；其他推估 | 官方資料頁照片 | 熱像鏡盒、干擾彈發射器尺寸 |

沒有另外查的：海01、海03、海08、海09、海10、空01、空02、人01 是經典版直接搬；海13 瑞鶴號 1942-05 已經寫在 `shokaku-1942-05` 那一份；人02、人03、人04 是 24 線的人物，要另外查。
設05、武01、武13 照手冊7、手冊8 放共用包 `packs/common/`。和手冊不合的地方與建議在 `docs/HANDOFF-06-r10.md` 最後一節，已經寫進 `docs/AMENDMENTS.md`。

## 查到什麼程度（每一批都一樣）

- 讀的是網頁摘錄，不是原書、原圖。**一張圖都沒有打開，沒有量過比例。** 動工的對話線要自己打開圖核對。
- 二手網站很可能抄同一份日本海軍要目表，「多源一致」不等於互相獨立。
- 官方原件目前只確認「有」：東京大學平賀讓典藏的妙高、那智圖，日本國會圖書館 CPD-1 艦艇圖面。前者的影像使用條件沒讀到，後者的艦名清單讀不到。
- 東卡羅來納大學的 ONI 41-42 掃描（日艦識別手冊，1942 起）多數頁面被網站擋下，沒有繞過。
- 維基共享資源的檔案頁多數讀不到，所以有些照片只有標題，授權寫「查不到」。

## 怎麼讀 `refs.json`

| 欄位 | 意思 |
|---|---|
| `sources` | 來源代號 → 標題、網址、種類、授權 |
| `dims` | 尺寸與數量。`src` 是同意這個值的來源；`alt` 是不同的說法；`conf` 是可信度 |
| `yearDiff` | 各年份狀態差在哪裡，差分模型照這裡做 |
| `images` | 圖的網址、作者或機構、年份、授權、用來定什麼 |
| `license` | 一句話：哪幾張可以標出處核對，哪些只能看 |
| `decide` | 來源衝突時選哪個、為什麼 |
| `conflicts` | 打架的說法，全部列出 |
| `todo` | 待查證 |
| `forBattle` | 有些才有：歷史上被打中的位置與經過，給沉沒情境與小卡 |
| `source`、`deviations` | 給 `meta.json` 抄的，模型做好時由做模型的人填 |

`conf` 只用這幾種說法：多源一致、兩源一致、單源、打架、推估、待查證（前面可加「大致」）。它說的是「來源同不同意」，不是「對過原件」。

書只寫書名，不寫作者姓名；館方記的捐贈者姓名也不寫。
