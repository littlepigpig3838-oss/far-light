# 遠方有光

太空探索遊戲。自由拼火箭、衛星與探測車，升空入軌、投放載具、回收第一節、登上近月，再帶樣本回家。

**[點這裡直接在瀏覽器裡玩](https://littlepigpig3838-oss.github.io/far-light/)**（約 13 MB，建議用電腦版 Chrome 或 Edge）

也可以自己打包：`npm install` 後執行 `npm run build`，再用瀏覽器打開 `release/遠方有光.html`，不必連網。

- `npm run dev`：開發（http://localhost:5201）
- `npm test`：物理測試，含電腦代飛整趟任務；`sh tools/test.sh` 分項平行跑，較快
- `npm run build`：產生 `release/遠方有光.html` 單一檔

## 設計規則
- `src/sim` 不碰畫面，可單獨測試；`src/render` 只讀模擬狀態。
- 所有星球一開始就在星圖上；去過才標「已探測」，地表地圖要自己飛過才有。
- 畫面以「隨星球自轉的座標」繪製，攝影機永遠在原點，避免大座標抖動。
- 改了火箭、大氣或返航流程後，跑 `node tools/cal.ts` 重新校正 `guide.ts` 的 `BURN`，落點才會在發射場附近。

## 操作
- 拼裝、按鍵、分節方向、飛行儀表都照坎巴拉的習慣：點零件整串拿起、右鍵拖曳轉視角、滾輪上下移動、Shift+滾輪縮放、X 對稱、C 角度吸附；飛行用 T/F、Shift/Ctrl、Z/X、F5/F9。D 是往東。
- 大氣頂 70 km，密度表在 `src/sim/universe.ts`；畫面的大氣高度在 `src/render/atmosphere.ts`（RA、HR），要一起改。

- 母星半徑 600 km、一天 6 小時，近地軌道約 2,250 m/s。
- 分級隨時能改：組裝時與飛行中都能拖圖示換節、拖編號搬整節、拖到兩節之間新增、按 + 加節；已啟動的節不能改。
- 旋轉：拿著零件按 WASDQE（Shift 為 5°，空白鍵還原），或用旋轉工具（3）拖彩色環。`G` 收放腳架。

## 物理
- 逐零件計算質量、慣量、氣動、溫度與碰撞；零件各有耐撞速度，受力過大會從接點斷開，會翻倒、彈跳、滑行。
- 降落傘分拉出、縮口半開、全開三段，傘是獨立擺動的質點；布面在 `src/render/chute.ts` 每幀變形，落地後塌下。
- `node tools/all.ts` 列出四艘範例的結果，`tools/chute.ts` 看開傘過程，`tools/burn.ts` 掃減速點。
- 模擬與畫面各有一份零件清單，要用 `Inst.k` 對應，不可比對物件。

## 建造廠
- 零件表在 `src/sim/parts.ts`，設計樹與自動分節在 `src/sim/design.ts`，外觀在 `src/render/rocket.ts`，介面在 `src/ui/vab.ts`。
- 飛行與「電腦試飛」用同一套物理（`Vessel`）；`node tools/fly.ts <編號>` 印出範例船的飛行紀錄。

## 登月
- `src/sim/bodies.ts` 天體、`moon.ts` 近月地形、`patch.ts` 跨引力圈軌道預測與機動點、`plan.ts` 航線計算、`lunar.ts` 登月導引
- `src/render/moonground.ts` 近月地表、`eva.ts` 出艙、`map.ts` 星圖與機動點把手
- 畫面一律用「母星固定座標」，近月物件以 `qM`／`qN` 轉進來
- `node tools/moon.ts` 印出整趟登月紀錄，`node tools/var.ts` 試多種登月船

## 零件與載具
- 508 種零件在 `parts.ts`，直徑固定、不自動縮放，各種尺寸由 `sizes.ts` 產生；原創廠牌在 `makers.ts`（檔尾 `MADE` 表把零件分給廠牌），比例參考坎巴拉 1.12.5（油箱滿重為空重 9 倍、推力、比衝、電力），名稱與外觀自製。
- 分離環以下若有指揮核心，`Vessel.next()` 會 `fork()` 出獨立載具，由 `main.ts` 的 `others` 接手；沒在看的載具用 `drift()` 走解析軌道，在大氣中才跑完整物理。 雙向分離環（`both`）的環一律自成一片 `kind: 'ring'` 的殘骸，往旁邊飄。
- `src/sim/fleet.ts` 存檔：在軌道上或停在別處的載具跨發射保留（localStorage：自由模式 `far-light-1-fleet`、生涯 `far-light-1-career-fleet`，上限 24；滿了會讓玩家挑）。
- 第一節回收：需要「推進節電腦＋腳架＋剩餘燃料」。`guide.ts` 的 `sendDeck` 先模擬落點再放回收船，`goBack` 負責著陸點火；`node tools/back.ts` 印出最後幾秒。
- 輪車、電力、整流罩、RCS、減速傘都在 `vessel.ts`；實驗在 `science.ts`。
- 零件模型同材質合併並快取（`rocket.ts` 的 `bake`），會動的部分要給群組名字。場景光源數量固定，不要動態增減。

## 模型與材質
- 零件模型由 GPT（Codex）製作，工作區在 `../far-light-models`：規範 `STYLE.md`、`run.sh <廠牌>` 開工、交件在 `out/`、貼圖在 `tex/` 與 `ground/`。
- `node tools/intake.mjs <廠牌>` 檢查後收進 `src/render/models/`；`python tools/tex.py` 轉貼圖到 `src/render/tex/`。材質與漆色在 `forge.ts`。
- 新廠牌的零件沒有模型時不列在組裝大樓（`forge.ts` 的 `ready`）。
- 地面：`planet.ts` 依坡度、高度、植被混合草、土、沙、岩四張貼圖；`grass.ts` 是發射場草叢；`moonground.ts` 用月壤貼圖。
- 名稱、造型、廠牌、標誌、配色與介面外觀都是原創；只有操作習慣沿用坎巴拉。

## 太陽系、生涯與教學
- 二十四顆天體（含太陽）在 `bodies.ts`，地表在 `worldground.ts`。
- 生涯：`career.ts`（對手、里程碑、科技樹、委託、經費），`clue.ts` 舊燈塔線索，介面在 `ui/hq.ts`、`ui/skin.css`。生涯與自由模式分開存檔。每個零件必須剛好屬於一個科技節點。
- 手動教學：`guide.ts` 給建議，`coach.ts` 翻成該按的鍵；`node tools/human.ts <船名>` 模擬只照提示按鍵的新手。改導引後要重跑。
- 對接、吊索在 `dock.ts`；`node tools/odd.ts` 逐項實測獨特零件。
- 第二外包：`../far-light-ag`（Antigravity），交件用 `tools/intake2.mjs` 檢查。

## 基地、組員與船艙
- 原創遊戲：操作習慣參考同類遊戲，名稱、角色、基地、任務、造型與介面都是自己的設計。
- 首頁是穗灣基地上空（`src/ui/base.ts`、`src/render/campus.ts`），點建築去各處。
- 組員是貓族（`src/render/crew.ts`，殼層毛皮），飛行時顯示在右下角；按 I 進船艙做實驗（`src/render/cabin.ts`）。
- 生涯從觀測氣球開始，任務要在任務所自己接，最多 3 個；科技 65 項。
- 側掛零件的畫面貼合由 `src/render/snug.ts` 計算，不影響物理。

## 階段
1～3 飛行、建造、登月（完成） 4. 觀測與發現（已由載具廠取代） 5. 其他星球、對接、跑道、生涯（完成，待試玩）
仍欠：遠行船不補給來回的驗證

## 劇情與過場
- 劇本在 `src/ui/scenes.ts`，角色對話在 `src/ui/story.ts`。海邊、雷達室等場景在 `src/render/film.ts`，星球與燈塔舞台在 `src/render/stage.ts`。
- 觸發時機在 `src/main.ts` 的 `films()`：只在滑行、停穩或回到基地時播放，播放時模擬暫停。看過的記在 `best['film:…']`，可在檔案館重看。

## 岩石碰撞與攀爬
- `src/sim/solid.ts`：畫面種下的岩石與燈塔在這裡登記，船和出艙的貓都用它判斷碰撞。
- 爬梯零件 `ladder`、`ladderL`；沒有梯子的高度會垂下繩子，爬得比較慢（`src/render/eva.ts` 的 `route`）。

## 配樂
- `src/music.ts`：原創、即時合成，沒有音檔。每個樂句十一拍、每分鐘六十拍，剛好十一秒，和劇情的燈同步。
- `trackOf()` 是各段曲子；星球用 `WORLD` 裡的調式重唱同一個主題。`filmMood()` 決定過場配哪一段，`main.ts` 的 `mood()` 決定遊戲中放哪一段。
- 音量三檔（開／小／關）存在 `far-light-music`；引擎越吵，配樂越小聲。

## 2026-12-26 第三批小廠與檢查
- 新廠牌：烽燧發動機、疊石衛星、長纜電力、聽風研究所、犁山履帶，模型都在 `src/render/models/nova.mjs`；`node tools/novacheck.mjs` 檢查尺寸與面數。
- 電動力纜：`Vessel.wireK`，磁場強度表 `MAG` 在 `vessel.ts`。履帶的履刺由 `rocket.ts` 的 `crawl` 沿路徑排列。
- 每顆星球的聲音與氣輝文字在 `science.ts` 的 `HEAR`、`SEE`。
- `node tools/fuzz.ts <種子> <毫秒>`：亂按測試，找例外與 NaN。
- 過場 `orbit:<星球>:2` 會多一艘船來對接。

## 新星球、過場與零件（2026-12-26）
- 新天體：鹽鏡、白羽（彗星）、蜂月、夜璃、絨月。新增天體要同步改 `worlds.ts`、`looks.ts`、`science.ts`、`eva.ts`、`music.ts`、`stage.ts` 與 `scenes.ts`。
- 過場共 87 段，地面段用真正的地形與材質（`stage.ts` 的 `land`），每句字幕換一個鏡頭（`CUT` 表）；`~` 代表目前所在的星球。
- 新零件模型在 `models/nova2.mjs`，檢查用 `node tools/novacheck.mjs`。`J` 彈跳、`U` 點亮回聲燈。

## 鏡像對稱、更換根零件與貓組員（2026-12-27）
- `R` 切換環繞／左右鏡像（`Node.mir`），另一份連同子零件一起翻面，計算在 `design.ts` 的 `layout`。
- `4` 更換根零件：`setRoot` 只反轉組裝的上下層關係，位置不變。飛行、試算、分節一律先經過 `flight(d)`，以指揮艙為根；新增會用到設計的地方也要照做。側掛零件不能當根。
- 貓組員的表情與小動作在 `crew.ts` 的 `update`，太空人中心的即時畫面在 `roster.ts`，離開頁面會釋放。

## 開場選擇模式（2026-12-27）
- `ui/start.ts` 在 `main.ts` 最前面用 `await choose()` 等玩家選生涯或自由，選了才載入，所以不用重新整理，聲音也能播放。遊戲裡切換模式時（`far-light-1-go`）會略過這一頁。
- 每次打開遊戲、選完模式都會自動播開場動畫；在遊戲裡切換模式時，只有沒看過的模式才播（`best.intro`）。

## 存檔檔案（`ui/store.ts`）
- 玩家選一個資料夾，生涯和自由各寫成 `遠方有光-生涯存檔.farlight`、`遠方有光-自由存檔.farlight`（內容是 JSON；舊的 `.json` 仍能讀，寫好新檔並讀回確認後才移除舊檔）。資料夾的把手記在 IndexedDB `far-light-file`。
- 遊戲照舊讀寫 localStorage；`Storage.prototype.setItem` 被包一層，存檔用的鍵（`KEYS`）有變動時 1.5 秒後寫檔，切走視窗時立刻寫。新增存檔鍵時要加進 `KEYS`。
- 打開時以檔案為準。`far-light-1-file-*` 的 `d:1` 表示上次沒寫完，這時改用瀏覽器裡的那份。兩邊對不上或檔案損壞時，先另存備份再處理。
- 不支援 `showDirectoryPicker` 的瀏覽器（Firefox、Safari、內建瀏覽器）改用匯出、匯入。

## 一步一步的引導（`sim/steps.ts`）
- 氣球和固態小火箭：`plan()` 依零件和分節排出步驟，`Walk` 只往前走，做完一步才換下一步。條件只看船的狀態，提早做也算數。
- 入軌飛行：`leg()` 把飛行分成八段，`coach.ts` 的 `one()` 一次只挑一個按鍵。
- 玩家按空白鍵走 `Vessel.tap()`：點火後還沒離地時，多按的不算。氣球停在地面時，第一下是充氣；氣球還撐著時，降落傘不會張開。
- `tools/first.ts` 模擬第一次玩的人，包含一開始連按空白鍵的情況。

## 重新開始生涯
- 開場畫面的「重新開始生涯」先備份再清空：有資料夾時另存 `遠方有光-生涯存檔-重新開始前-時間.farlight`，瀏覽器裡也留一份（`far-light-1-old-career`）。備份失敗就不清。
- 「復原上一個生涯」會和現在的生涯對調，所以可以再換回來。自由模式不受影響。

## 入軌引導的修正（2026-12-27，在畫面上照提示飛完整趟後）
- 步驟框的標題由 `coach.ts` 的 `head()` 對齊按鍵，標題和按鍵永遠講同一件事。
- 剛起飛就往下掉時（`Vessel.saving`）先叫玩家救船，持續到真的往上爬，不會直接叫人丟掉推進節。
- 船身快過熱時（`Tip.hot`）收油門排第一；側掛降落傘的耐熱上限是 1150 K。
- 長時間滑行（`Advice.rest`）不要求轉向，改提示用 `.` 和 `,` 調整時間快轉。
- `leg()` 只往前走。`tools/clumsy.ts` 模擬升空途中油門收過頭的新手。

## 巨行星衛星、離開太陽系與地面（2026-12-27）
- 天體含太陽共 24 顆。新增牧石、陰晴（環冠）與潮痕、紅珊（靛淵）；高度在 `worlds.ts`，外觀在 `looks.ts`（`SOIL` 是兩種土色與小坑）。
- 夜空：`sky.ts` 的銀河與密星；`main.ts` 的 `shine` 算巨行星反照光，寫進 `planetShine` 給地面著色器用。
- 離開太陽系：目標 `beyond`，邊界是 `bodies.ts` 的 `EDGE`；航線在 `voyage.ts` 的 `leave`，範例船「漂流瓶」。`node tools/out.ts` 模擬整趟。
- 星球圖鑑：檔案館裡，`src/ui/atlas.ts`；列出所有天體。
- 遠航引導：`lunar.ts`。`along` 讓抵達巨行星時順著衛星方向繞、`brief` 讓小衛星提前排煞車、`early` 避免低軌長點火掉回大氣。改動後用 `node tools/faraway.ts 遠行 <星球>` 模擬只照步驟框操作的新手。
- 岩石有三級簡化模型（`slim`），小貼圖座標先揉彎再取樣（`qw`、`qr`），不然從高處看會排成格子。

## 組裝時看任務（2026-12-27）
- 面板在 `vab.ts` 的 `jobs()`，資料由 `main.ts` 的 `vab.tasks` 提供。新增任務時，到 `src/sim/pack.ts` 的 `RULE` 補上「要帶哪些零件」。
- 傘繩的接點由 `rocket.ts` 的 `packTop` 從模型外框算出，換模型不用改。

## 商業航天、航班與太空站
- 飛機在入軌後才開放（科技 `plane`）。載客在 `trade.ts`，機場在 `terrain.ts` 的 `FIELDS`；`node tools/pilot.ts <反應秒> x <船名> <機場>` 模擬照提示飛航線。停在機場結束可全額收回飛機，只扣油錢。
- 第一節回收：`guide.ts` 的 `sendDeck` 先試飛回發射場的兩座回收坪（`ZONES`），燃料不夠才改落回收船。
- 太空站在 `station.ts`：補給、研究、每 30 天寄成果。補給吃完只停工，不會有事。
- 星圖的軌道規劃面板在 `ui/orbiter.ts`；第一次飛行的按鈕鎖定在 `ui/tutor.ts`，條件在 `main.ts` 的 `lesson1()`。
- 客艙與太空站的過場場景在 `render/inside.ts`。

## 玩法與指引
- 飛行學校十堂課在 `src/sim/school.ts`；救援、探勘、定軌、煙火在 `extras.ts`；設備指引（一次教一樣，學會就不再出現）在 `gear.ts`。
- 指引都從 `main.ts` 的 `sideSay()`／`gearTip()` 進步驟框。改指引後要跑 `tools/school.ts`、`tools/rescue.ts`、`tools/roundtrip.ts <船> <機場>`，它們只照提示操作。
- 海水深淺用固定細節的 `aD` 上色，不要改用 `aH`，否則遠近網格交界會出現色塊。

## 效能（2026-12-27）
- `src/render/post.ts`：後製只有場景做 4×MSAA，光暈疊加併進最後一步。
- `src/render/jobs.ts`＋`jobs.worker.ts`＋`src/sim/tiles.ts`：地形塊與星球地圖在背景執行緒算，開不起來會退回主執行緒，結果逐值相同。
- `src/render/fuse.ts`：發射場固定的零碎模型依材質合併；會動的群組要列進 `movers`。
- 外星地面的凹凸方向用 `uNoiseG`（同一張雜訊、過濾倍率 2），顏色仍用 `uNoise`（倍率 8）；顏色那份降倍率會看得出來，不要動。
- 地形塊 `renderOrder = 1`，最後畫，被擋住的地面不用算。

## Mac
`src/ui/keys.ts`：文字一律照 Windows 鍵盤寫，顯示時用 `key()` 換成 Mac 的名稱（只包顯示文字，不包鍵碼）；`btn()` 讓 control＋點一下等於右鍵。只用模擬檢查過，沒有在真的 Mac 上跑過。

## 自由模式：沒有劇情、星球全開（2026-12-27）
- `films()`、`playOpening()`、檔案館的過場與燈塔故事都只在生涯出現（看 `career` 是否存在）。
- `Knowledge.unlock()` 把所有天體設為已探測，只在自由模式呼叫；地表測繪仍要自己飛過。

## 範例用途與電腦示範（2026-12-27）
- 範例的用途、玩法、建議目標寫在 `src/sim/demo.ts`；新增範例一定要補（有測試把關）。原樣的範例發射時會自動選好 `go` 的目標。
- `Advice.drop / unfold / done` 只有電腦示範會照做：放出載具、展開太陽能板、收尾。手動飛時只是提示。
- 沒有降落傘的船（太空站、衛星）不會被帶回家。飛往近月固定順著同一個方向繞，才追得上那裡的船。
- 改導引後用 `node tools/demos.ts <船名> <目標> <每步秒數>` 檢查，至少試 .0167 與 .04。

## 電腦代飛選單（2026-12-27）
- 介面 `src/ui/autofly.ts`，任務規則 `src/sim/order.ts`：目的地 × 繞行／投放／落地／車落地／落地再回家，另有回母星、飛出太陽系、會合。
- `s.order` 只在電腦飛時有效（`!s.hand`），手動飛照平常的提示。`cannot()` 說明做不到的原因。
- `FLOWN` 是整趟試飛成功過的「範例 × 任務 × 星球」。改導引或範例後，用 `node tools/orders.ts <船> <任務> <星球> <每步秒數>` 重飛，再更新這張表。

## 星球任務、火箭倉庫與先進零件（2026-12-27）
- 星球任務：`src/sim/missions.ts`。每顆星球同一枚火箭，載荷三選一（探測衛星、登陸船、登陸車）；巨行星與太陽只有衛星。`sh tools/missions.sh [每步秒數] [名稱]` 重飛全部。
- 整枚回收：近月、遠月用冷盾引擎（尾巴朝下重返）＋腳架，`Vessel.homer` 為真；第一節留兩成燃料（`keep`）。遊戲內代飛放完東西會接著飛回家（`sentHome`）。
- 火箭倉庫：`src/sim/depot.ts`，回收的整船或單節入庫，造船時整件用得到就自動抵用，只付整備費；介面在 `src/ui/shelf.ts`。飛機也入庫，停回機場的只收油錢（`Unit.oil`）。
- 回收開關：核心零件的 `node.rec === false` 表示這一節不回收；`Vessel.wants`／`setWants`／`boosterG`，介面在分節列表與飛行右側面板。
- 熱光殼：`main.ts` 的 `wrapHeat` 讓它貼著船的最前端，寬度跟著直徑與整流罩。
- 先進零件：`src/sim/future.ts`，四家廠牌 lingfeng、yaohe（GPT 製作）、shenhan、xuansi（Gemini 製作），直徑到 6.5 m；`node tools/shape.ts` 看長寬比，範例不可太細長。
- 新功能小教學：`src/ui/tour.ts`，觸發條件在 `main.ts` 的 `tours`；過場 `depot`、`whole` 的佈景在 `src/render/hall.ts`。過場只在生涯播。
- `plan.ts` 的 `correct` 花費超過 260 m/s 時會改找新航線，避免把燃料推光。
- 星圖：左鍵拖曳移動（`StarMap.drag`，位移併進座標原點）、右鍵旋轉、`wide()` 看全星系；`#fleet` 在星圖裡列出所有載具，點名字以它為中心，按「操控」切換。
- 回基地：`#gohome` 在飛行助手裡，載具能留得住（`keeps`）時出現，目標做完會變成「做完了，回基地」。
- 星球任務火箭的第一節（`missions.ts` 的 `BACK`，直徑 6.5 m）全部可回收；旁邊已有回收船時，推進節用柵格翼滑過去（`goBack` 的 `wide`）。沒有指揮核心的一節會提示變成殘骸。
- 範例與星球任務的造型原則：一節比一節收窄，用錐形油箱接起來（星球任務 6.5→4.5→3 m，一般範例 3→2 m），級間黑色段跟上面那節一樣寬。改完要重飛 `tools/demos.ts`、`tools/missions.sh`，並跑 `tools/clumsy.ts` 確認新手失誤還救得回來。
- 近月、遠月的探測衛星放在箭身中段的貨艙，分離時艙門會自動打開；載荷不一定要放頂端。
- `render/fuse.ts` 的 `pack`：飛行中把整枚火箭固定的外殼合成幾大塊，分離、拋罩或損壞時（`CraftModel.loose`）換回一件一件。

## 依檢查報告修改（2026-12-29）
- 存檔一律走 `ui/store.ts` 的 `commit()`：主進度和艦隊一起寫，失敗整批退回。只有真正在飛（`aloft()`）才寫回艦隊，課堂和組裝不會寫。讀檔先過 `inspect()`。
- F5／F9 連任務、經費、星圖、紀錄一起倒回（`rewind`）。離開飛行一律經過 `depart()`。
- 委託判定只認這趟真的做到的事（`fresh`、`flag:星`、`sample:星`、`fastin`）；重造折扣比對設計指紋，不看船名。
- `Career.swap()` 一個月可換一件委託；`pack.ts` 的 `wantOf` 讓缺件提示直接找零件；`compare.ts` 是首飛的地面／高空對比；`fall` 是開傘後快轉到離地 100 公尺；`map.local/trace` 是低空近景星圖。

## 玩法擴充 A–F（2026-12-29）
- A 首飛、任務分類、試驗場、機組返航：`sim/{proof,series,lab,skill,homing}.ts`、`ui/lab.ts`
- B 救援與太空人名冊：`sim/{people,rescue}.ts`、`ui/crewdesk.ts`
- C 據點、通訊網、補給航線：`sim/{outpost,net,route}.ts`、`ui/yard.ts`、`render/camp.ts`
- D 六塔解謎、天氣、出發時機：`sim/{tower,weather,depart}.ts`、`ui/towerdesk.ts`、`render/airfx.ts`
- E 其他國家的船與合作：`sim/{nation,nspot}.ts`、`ui/worldnews.ts`。外國船不占 24 艘上限，也不能操控
- F 設施 `sim/facility.ts`、章節與終章後 `sim/chapter.ts`、相簿 `ui/album.ts`（圖片在 IndexedDB `far-light-photos`，主存檔只留索引）、頁面 `ui/home.ts`、園區分組 `render/campus.ts` 的 `stage()`
- 新的世界資料都在 `sim/world.ts`，隨主存檔、匯出和 F9 一起走。舊檔沒有 `built` 時，做到過的設施直接給
- 攝影 F4；`Career.perk` 每次由 `world.built` 帶入

飛行畫面：F1 或上方「?」開關飛行助手；鏡頭中心、導航球大小、飛行提示程度都在暫停選單；右下設備超過五顆會收進「+N」；分節的「＋」滑過去才出現。
- 命名存檔：`ui/saves.ts`（清單視窗）＋ `store.ts` 的 `saveAs/rename/drop/use/adopt`。有資料夾時一份一檔，否則放 IndexedDB `far-light-file` 的 `slot:名稱`。
- 基地鋪面：`sim/plan.site.ts` 的 `ROADS/PADS/LOTS/LAWN` 是唯一來源，烤成距離圖給地表著色器（柏油、水泥、路緣、泥邊），草叢與樹也看它。要改路就改這裡，不要另外鋪網格。
- 托臂塔：位置與開關在 `terrain.ts` 的 `ARMS/arms`，判定在 `Vessel.caught()`，導引是 `goBack` 的 `TW`，模型在 `render/arms.ts`。沒有腳架但有推進節電腦的第一節會飛去那裡（`zone === ZONE_ARMS`）。生涯要先蓋設施 `arms`。`node tools/catch.ts 留油比例 dt 船名` 可試飛。
- 倉庫：`career.buy()` 大量採購（折扣 `depot.ts` 的 `LOTS`）、`career.name()` 命名；取過名字的排在最後才用，除非船名相同或在發射台指名。


## 載具廠、機庫與購買（2026-12-29）
- 三棟各做各的：組裝大樓做火箭、載具廠做衛星與探測車、機庫做飛機。分類在 `src/sim/shop.ts` 的 `homeOf()`，`Vab.enter()` 換棟，設計圖分開存（`-sat`、`-air`）。舊存檔第一次打開會自動分類。
- 裝上火箭：開啟 → 載具，`payload()` 自動附分離環或側掛分離器；零件上的 `nm` 記住載具名，放出去以後用 `podName()` 取回。
- 生涯：「購買」進倉庫，「購買並發射」一次付清。基地點發射台或跑道會開 `src/ui/launchpad.ts` 挑倉庫裡的。
- 機庫把整間屋子轉九十度，飛機看起來平放；零件座標不變。
- `node tools/dead.mjs` 找沒人用的程式和樣式。
## 軌道計算（2026-12-30）
- 會合：兩艘船高度相同時，`meet()` 會先換到快一點或慢一點的軌道多繞幾圈，等目標靠過來。`closest()` 往後找十幾圈內最近的時刻。
- 軌道斜太多、反方向或燃料不夠時，建議會帶 `no`，代飛就停下來說明原因，不硬飛。
- 回家：選「回母星」後，不管有沒有落地過都會記得目的地。繞得比自轉慢的高軌道、斜的和很扁的軌道也能算出減速時機。
- 檢查：`node tools/meet.ts`、`node tools/meet2.ts 0 17`（怪軌道會合）、`node tools/odd2.ts 0 1 [名稱]`（怪軌道變軌、去別處、回家）。

## 救援、試驗場、燈光（2026-12-30）
- 救援：同一艘船再次求救會開新案；只救回一部分人記成 `half`，獎勵照比例；沒有人可救的舊案自動結束。滿座的兩艘船可以直接對換。
- 試驗場：同一節先分離再點火；旋翼和吸氣引擎在真空沒有推力；用油照實際引擎數。
- 探照燈：星球地面自己算光，`LAMPLIGHT`（`render/atmosphere.ts`）把燈加進三種地面。
- 職業：機長下降時穩船並報偏移（`sim/drift.ts`）；醫官延長補給；科學官離線採集也有加成。
- 相簿：匯入會去掉重複並守住 240 張。
- 代飛：引擎開著時接手會先關引擎，不會誤當成要回家。

## 存檔與資料完整性（2026-12-30）
- 自動備份放不下時至少留一份舊的；都放不下就原樣不動，換存檔前改存成有名字的一份。存不進瀏覽器時，仍可下載或寫進資料夾。
- F9 依存檔當時那艘船重建船體，時間、行程、設施加成一起還原。
- 對接合併實驗資料與備件；分離時客人只跟一艘，備件跟工程師。
- 補給航線：倉庫滿（含已在路上的貨）不派船；用掉的庫存會出庫，玩家取過名字的不動用。

## 第四輪檢查後的規則（2026-12-30）
- 章節 `chapter.ts` 的任務看 `career.best`（`Ctx.jobs`），塔看 `Ctx.lit`，登陸看 `career.runs` 的 `land:`。補給累計是 `world.sent`，只有整班送到才加。
- 每艘船自己記 `born`（第一次進太空）和 `light`（帶著第幾段話），不用船名認。舊存檔由 `world.ts` 的 `tagShips` 轉一次。
- 重返第一次登陸處：要離開 1.5 公里以上再降落，靠 `feats` 的 `atfirst`。
- 天線倍率 `setAmp()` 每半秒套一次，換船、分離、讀檔都算。
- 攝影模式的按鍵不會動到船。鏡頭中心和導航球大小在暫停時處理。
- 發射台選哪一件倉庫，就用哪一件：`career.pay(圖, 庫存編號)`。
- F5 也記吊索和會合目標（`links`）。
- `tools/test.sh` 有失敗時會回傳 1。

## 第五輪檢查後的規則（2026-12-30）
- `Vessel.orbited` 是「這趟入軌過」（返航導引、任務用），`Vessel.inOrbit` 是「現在真的在穩定軌道」。別混用。
- 樣本留在船上（`samples`），平安回家才進博物館；連線時只多一筆「（分析紀錄）」，不能當成帶回實物。
- 離線做的實驗會把當下的證據存在 `data[].p`，傳到家才採認。通訊一律看 `linked(s, sats())`，沒有另一套距離判斷。
- 每次發射的實付比例、舊件次數、取名與設計圖記在 `Career.lau[發射編號]`；船靠 `lau:編號` 找自己的帳。
- 百日駐站看 `person.out.base`，由太空站和據點結算時累加，路上不算。
- 課程只是暫時打開教學提示；拍照從暫停選單進去，拍完回到選單。

## 第六輪檢查後的規則（介面，2026-12-30）
- 組裝上方的工具、船名、右側按鈕由 `vab.fitTop()` 量實際寬度決定排一列或兩列；不要再用固定寬度猜。窄於 1220 時任務清單預設收起。
- 星圖按鈕列的位置只在 `dock()` 決定：寬於 1000 放左下一排，其餘置中並讓開速度框；換尺寸時要清掉行內樣式。
- 基地標籤由近到遠定位，後面的往上讓，引線長度用 `--ln`。
- 課程卡片的「重新開始／離開學校」固定在捲動區底部。
- 任務的高度一律是海拔（`maxAlt`）；高度表會標「海拔」或「離地」。

## 總檢查後的規則
- **存檔**：讀別份、匯入、回溯之前，先打開資料夾並備份裡面的進度，再覆蓋。寫不進瀏覽器時，最新進度留在記憶體並照樣寫進資料夾。
- **釋放畫面資源**：換場景用 `src/render/free.ts`。先 `mark()`，結束時 `wipe(root, since)`；共用的模型和材質要標 `keep()`，不可直接 dispose。
- **電力**：沒電的無人船連快轉時也轉不了方向。無人的遠航設計要有同位素電池或太陽能板。
- **快照**：`snap()`／`restore()` 會深複製，試算不可改到原船。
- **測試**：`tools/test.sh` 用完整名稱比對，測試名稱不可重複。

## 第二輪總檢查後的規則（2026-12-31）
- **載具廠的載具**（節點帶 `nm`）自動分節時先放出，之後才點自己的引擎；一般貨物的分節不變。
- **入庫**：對接過的零件帶 `fix`（實際位置），`depot.ts` 的 `loose()` 會還原成一般接法再存。
- **上面級返場**：落點在山坡上時，`shy()` 算出高空要輕煞多少（1 m/s 約挪 2 公里），`flat()` 再挑 300 公尺內的平地。
- **好天氣**：一律用 `clearDay()`，只看早上，和實際發射時刻一致。
- **貼圖**：要改重複次數時用 `forge.ts` 的 `copy()`，圖還沒載入也不會出錯。
- **航線**：`lambert()` 遇到正對面（180°）會用指定平面內插，不會再算不出來。

## 地表不可看出方塊（2026-12-31）
- 每塊地形帶著上一層粗細的位置、法線、顏色（`tiles.ts` 的 p2／n2／c2），`planet.ts` 的 `morph()` 依距離與載入時間漸變；調 `SPLIT` 時漸變範圍要一起調（起點約 SPLIT+.65，終點約 2×SPLIT−1.4）。
- 地面著色器用到的週期都要整除貼圖範圍（母星與外星 16384、近月 8192 公尺），轉過角度的取樣要用 3-4-5 比例，否則塊的交界會斷成直線。有測試把關。
- 天體遠離後會釋放細的地形塊；頂點資料送進顯示卡後不留副本。
