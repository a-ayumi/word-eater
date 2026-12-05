export type DevilTier = 'boss' | 'counter' | 'daily'

export type NewsCategory = 'top' | 'society' | 'economy' | 'science' | 'world' | 'occult'

export interface DevilSkill {
  id: string
  name: string
  telegraphSec: number
  damage: number
  /** このIDの悪魔が既に喰われていると、概念欠損で不発になり敵が大きく怯む */
  blockedByDevilId?: string
  blockedMessage?: string
  visual: 'blast' | 'slash' | 'beam' | 'storm' | 'lock' | 'pulse'
}

export interface DevilCounterInfo {
  devilId: string
  effectLabel: string
  clue: string
}

export interface DevilNewsHook {
  title: string
  summary: string
  body: string
  category: NewsCategory
  source: string
  minutesAgo: number
}

export interface DevilSpec {
  id: string
  name: string
  concept: string
  subtitle: string
  /** 正体を伏せた異常事案ラベル（未解決ファイル表示用） */
  incidentLabel?: string
  tier: DevilTier
  danger: 1 | 2 | 3 | 4 | 5
  /** 基礎恐怖度（1..100）。人間が恐れる概念ほど強い */
  baseFear: number
  /** 捕食されるとニュース全体から消滅する語彙 */
  words: string[]
  /** 戦闘ステータス */
  maxHp: number
  atk: number
  armor: number
  speed: number
  armorBrokenByDevilId?: string
  powerCutByDevilId?: string
  skills: DevilSkill[]
  counters: DevilCounterInfo[]
  colorPrimary: string
  colorSecondary: string
  silhouette:
    | 'bomb'
    | 'powder'
    | 'fuse'
    | 'steel'
    | 'typhoon'
    | 'rain'
    | 'thunder'
    | 'eye'
    | 'lens'
    | 'signal'
    | 'coin'
    | 'clock'
    | 'wheel'
    | 'voice'
    | 'number'
    | 'border'
    | 'ice'
    | 'key'
  /** 普通のニュースやオカルト記事に溶け込む事件記事（悪魔名は一切書かない） */
  news: DevilNewsHook
}

export const DEVILS: DevilSpec[] = [
  // =========================================================
  // 大悪魔（高恐怖度・ボス級）× 3
  // =========================================================
  {
    id: 'bomb',
    name: '爆弾の悪魔',
    concept: '爆弾',
    subtitle: '臨海工業地帯の連続爆音を引き起こす高恐怖概念体',
    incidentLabel: '事案#01：臨海第4埠頭の連続爆音と鉄片飛散（立ち入り規制継続中）',
    tier: 'boss',
    danger: 5,
    baseFear: 92,
    words: ['爆弾', '爆発', '爆破', '起爆', '爆風', '爆音', 'ボム'],
    maxHp: 280,
    atk: 28,
    armor: 0.48,
    speed: 1.04,
    armorBrokenByDevilId: 'steel',
    powerCutByDevilId: 'gunpowder',
    skills: [
      {
        id: 'bomb-powder-burst',
        name: '黒色火薬バースト',
        telegraphSec: 0.85,
        damage: 30,
        blockedByDevilId: 'gunpowder',
        blockedMessage: '概念欠損【火薬】→ 燃焼剤が存在せず不発！',
        visual: 'blast',
      },
      {
        id: 'bomb-fuse-nova',
        name: '導火線カウント・大爆破',
        telegraphSec: 1.05,
        damage: 46,
        blockedByDevilId: 'fuse',
        blockedMessage: '概念欠損【導火線】→ 起爆プロセスが消滅し大爆発が不発！',
        visual: 'blast',
      },
      {
        id: 'bomb-shockwave',
        name: '衝撃波スラム',
        telegraphSec: 0.75,
        damage: 19,
        visual: 'pulse',
      },
    ],
    counters: [
      {
        devilId: 'gunpowder',
        effectLabel: '攻撃力 -38% ＆「黒色火薬バースト」が不発',
        clue: '現場に漂う強烈な黒色火薬の匂いと連続発火',
      },
      {
        devilId: 'fuse',
        effectLabel: '必殺「導火線カウント・大爆破」が不発＋大怯み',
        clue: '焦げた長い紐状の燃え殻が規則正しく残されていた',
      },
      {
        devilId: 'steel',
        effectLabel: '硬質な鉄装甲（軽減 48%）が完全に消滅',
        clue: '分厚い鉄と鋼の破片が倉庫の壁を貫通していた',
      },
    ],
    colorPrimary: '#ff4d2e',
    colorSecondary: '#ffb84d',
    silhouette: 'bomb',
    news: {
      title: '臨海第4埠頭の旧倉庫で連続爆音、現場に鉄片と強烈な火薬臭',
      summary: '未明から断続的な衝撃波が発生し周辺道路が封鎖された。焦げた導火線状の紐も複数見つかり、警察が経緯を調べている。',
      body: '14日未明、臨海工業地帯の第4埠頭にある旧倉庫付近で、地面を揺らすほどの爆音が数回にわたって響き渡った。駆けつけた消防と警察は周辺への立ち入りを規制し、ドローンで内部の状況を調べている。\n\n現場付近には分厚い鉄と鋼の破片が広範囲に飛び散り、黒色火薬に似た強い焦げ臭さが立ち込めていた。さらに倉庫の入り口では、燃え尽きた長い導火線のような紐状の残骸が複数確認されている。\n\n近隣の港湾作業員は「倉庫には可燃物も爆薬も保管していなかったはずだ。鉄のシャッターが内側から吹き飛ぶような爆風が二度起きた」と不安を口にした。',
      category: 'top',
      source: 'DAILY PULSE 社会',
      minutesAgo: 9,
    },
  },
  {
    id: 'typhoon',
    name: '暴風の悪魔',
    concept: '台風・嵐',
    subtitle: '沿岸沖に停滞する異常低気圧の化身',
    incidentLabel: '事案#02：沿岸沖に居座る異常な低気圧の渦と孤立被害',
    tier: 'boss',
    danger: 5,
    baseFear: 82,
    words: ['台風', '暴風', '嵐', '強風', '突風', '竜巻'],
    maxHp: 250,
    atk: 25,
    armor: 0.32,
    speed: 1.2,
    powerCutByDevilId: 'rain',
    skills: [
      {
        id: 'typhoon-squall',
        name: '豪雨スコール障壁',
        telegraphSec: 0.8,
        damage: 25,
        blockedByDevilId: 'rain',
        blockedMessage: '概念欠損【雨】→ 雲と豪雨が消滅し不発！',
        visual: 'storm',
      },
      {
        id: 'typhoon-lightning',
        name: 'スーパーセル落雷',
        telegraphSec: 0.9,
        damage: 40,
        blockedByDevilId: 'thunder',
        blockedMessage: '概念欠損【雷】→ 放電現象が存在せず不発！',
        visual: 'beam',
      },
      {
        id: 'typhoon-gale',
        name: 'かまいたち連撃',
        telegraphSec: 0.7,
        damage: 18,
        visual: 'slash',
      },
    ],
    counters: [
      {
        devilId: 'rain',
        effectLabel: '攻撃力 -38% ＆「豪雨スコール障壁」が不発',
        clue: '渦の外縁に分厚い雨雲と局地豪雨がまとわりついている',
      },
      {
        devilId: 'thunder',
        effectLabel: '必殺「スーパーセル落雷」が完全不発＋大怯み',
        clue: '中心部から毎秒のように激しい雷と電気が放たれている',
      },
    ],
    colorPrimary: '#2cb5e8',
    colorSecondary: '#a6f0ff',
    silhouette: 'typhoon',
    news: {
      title: '沿岸沖に季節外れの巨大な渦が停滞、突風と連続落雷で漁港が孤立',
      summary: '気象レーダーの予測を外れて同じ海域に居座り続けている。分厚い雨雲と激しい稲妻を伴い、自治体が警戒を強めている。',
      body: '太平洋沿岸の沖合およそ15キロの海上で、昨日から巨大な低気圧の渦がほとんど移動せず停滞している。季節外れの台風にも匹敵する強風が吹き荒れ、沿岸の漁港では防波堤を越える高波が相次いだ。\n\n気象台の観測によると、渦の周囲には異様なほど濃い雨雲が巻き付き、中心部では1分間に数十回もの落雷が記録されている。通常の気象モデルでは説明がつかない現象として研究者が分析を急いでいる。\n\n地元の漁業関係者は「海の上だけ嵐が閉じ込められているようだ。激しい雨と雷の音で一晩中眠れなかった」と語った。',
      category: 'society',
      source: 'DAILY PULSE 気象',
      minutesAgo: 26,
    },
  },
  {
    id: 'surveillance',
    name: '監視の悪魔',
    concept: '監視・報道',
    subtitle: '都市のカメラと画面から対象を追尾し続ける視線',
    incidentLabel: '事案#03：都心部防犯カメラの同時誤作動と視線追尾',
    tier: 'boss',
    danger: 5,
    baseFear: 86,
    words: ['監視', 'カメラ', '衛星', '報道', '追跡', '調査', '視線'],
    maxHp: 260,
    atk: 26,
    armor: 0.36,
    speed: 1.16,
    armorBrokenByDevilId: 'lens',
    skills: [
      {
        id: 'surv-lock',
        name: '全天球レンズ照準',
        telegraphSec: 0.75,
        damage: 31,
        blockedByDevilId: 'lens',
        blockedMessage: '概念欠損【レンズ】→ 焦点を結べず照準失敗！',
        visual: 'lock',
      },
      {
        id: 'surv-jam',
        name: '広域電波ジャミング砲',
        telegraphSec: 0.9,
        damage: 38,
        blockedByDevilId: 'signal',
        blockedMessage: '概念欠損【電波】→ 信号が途絶え攻撃が不発！',
        visual: 'beam',
      },
      {
        id: 'surv-gaze',
        name: '冷たい視線',
        telegraphSec: 0.72,
        damage: 17,
        visual: 'pulse',
      },
    ],
    counters: [
      {
        devilId: 'lens',
        effectLabel: '装甲消滅 ＆「全天球レンズ照準」が不発',
        clue: '無数のガラスとレンズ越しに通行人を一斉捕捉している',
      },
      {
        devilId: 'signal',
        effectLabel: '必殺「広域電波ジャミング砲」が不発＋大怯み',
        clue: '電源を落としても都市の電波網から微弱信号が流れ続けている',
      },
    ],
    colorPrimary: '#a855f7',
    colorSecondary: '#f472b6',
    silhouette: 'eye',
    news: {
      title: '都心部の防犯カメラが一斉に通行人を追尾、電源切断後もレンズが稼働する怪現象',
      summary: '複数の駅前で監視機器やサイネージが同じ一点を向き続ける事案が続発。管理会社は不正アクセスと電波干渉の両面で調査している。',
      body: '都心の主要駅周辺で、設置されている防犯カメラや屋外モニターが同時に旋回し、特定の通行人を追い続ける奇妙な現象が相次いでいる。SNS上では「誰かに見られている感覚が消えない」といった投稿が拡散された。\n\n機器を管理する警備会社によると、配線を外した端末でも光学レンズの焦点調整音が鳴り止まず、周辺では通常より強い電波信号が観測されたという。サイバー攻撃の痕跡は今のところ見つかっていない。\n\nオカルト研究家の間では「都市の監視網そのものが意思を持ち始めたのではないか」という都市伝説めいた憶測も広がっている。',
      category: 'occult',
      source: 'DAILY PULSE 都市取材班',
      minutesAgo: 44,
    },
  },

  // =========================================================
  // 弱点関連の悪魔（ニュースから推理して先に食べられる！）× 7
  // =========================================================
  {
    id: 'gunpowder',
    name: '火薬の悪魔',
    concept: '火薬・炎',
    subtitle: '火気のない場所で自然発火を繰り返す黒色粒子',
    tier: 'counter',
    danger: 3,
    baseFear: 73,
    words: ['火薬', '弾薬', '発火', '火災', '火事', '炎', '火'],
    maxHp: 132,
    atk: 17,
    armor: 0.12,
    speed: 1.06,
    skills: [
      { id: 'gp-spark', name: '閃光発火', telegraphSec: 0.78, damage: 18, visual: 'blast' },
      { id: 'gp-ash', name: '黒煙ラッシュ', telegraphSec: 0.7, damage: 14, visual: 'pulse' },
    ],
    counters: [],
    colorPrimary: '#f97316',
    colorSecondary: '#fde047',
    silhouette: 'powder',
    news: {
      title: '旧花火製造所の跡地で火気ゼロの自然発火が連続、黒い粉塵が宙に舞う',
      summary: '10年以上前に閉鎖された倉庫で夜な夜な炎が上がる騒ぎが発生。消防の調べでも出火原因は特定できていない。',
      body: '郊外の旧花火製造所跡地で、ここ1週間ほど夜間に突然炎が上がる怪現象が連続している。建物内はすでに清掃済みで電気も通っておらず、放火の形跡も見つかっていない。\n\n通報した近隣住民は「真っ暗な窓の奥で黒い粉が渦を巻き、火花が散った直後に火柱が立った」と証言する。現場からは強い硝煙と火薬の匂いが漂い続けているという。',
      category: 'society',
      source: 'DAILY PULSE 地域',
      minutesAgo: 17,
    },
  },
  {
    id: 'fuse',
    name: '導火線の悪魔',
    concept: '導火線・線',
    subtitle: 'じりじりと火花を散らしながら這い回る細長い存在',
    tier: 'counter',
    danger: 2,
    baseFear: 58,
    words: ['導火線', '導線', '電線', '配線', '線路', '紐', '線'],
    maxHp: 105,
    atk: 14,
    armor: 0.08,
    speed: 1.18,
    skills: [
      { id: 'fuse-whip', name: '赤熱コード鞭', telegraphSec: 0.72, damage: 15, visual: 'slash' },
      { id: 'fuse-tick', name: '点火カウント', telegraphSec: 0.85, damage: 18, visual: 'blast' },
    ],
    counters: [],
    colorPrimary: '#facc15',
    colorSecondary: '#fb7185',
    silhouette: 'fuse',
    news: {
      title: '地下共同溝で「燃え進む紐」が生き物のように這う映像が波紋、点検員が遭遇',
      summary: '定期点検中に先端から火花を散らす黒い線状の物体を目撃。通信配線や線路沿いでも類似の目撃談が寄せられている。',
      body: '市内の地下共同溝で深夜の設備点検を行っていた作業員が、先端を赤く焦がしながら床を這う長い紐状の物体をスマートフォンで撮影した。映像には「チリチリ」という導火線が燃えるような乾いた音も記録されている。\n\n作業員がライトを当てると、物体は配線の隙間へ素早く消えたという。ネット上では「古い電線の漏電ではないか」とする意見と「地下に棲む怪異だ」という声が対立している。',
      category: 'occult',
      source: 'DAILY PULSE 不思議・怪異',
      minutesAgo: 23,
    },
  },
  {
    id: 'steel',
    name: '鋼鉄の悪魔',
    concept: '鉄・金属',
    subtitle: '解体済みの鉄骨を吸い寄せる重装甲の概念体',
    tier: 'counter',
    danger: 3,
    baseFear: 58,
    words: ['鉄', '鋼', '金属', '鉄骨', '装甲', '鉄鋼', 'アルミ'],
    maxHp: 138,
    atk: 15,
    armor: 0.24,
    speed: 0.88,
    skills: [
      { id: 'steel-press', name: '鉄骨プレス', telegraphSec: 0.9, damage: 19, visual: 'pulse' },
      { id: 'steel-edge', name: '鋼刃スイング', telegraphSec: 0.78, damage: 15, visual: 'slash' },
    ],
    counters: [],
    colorPrimary: '#94a3b8',
    colorSecondary: '#e2e8f0',
    silhouette: 'steel',
    news: {
      title: '湾岸スクラップ置き場で数十トンの鉄骨が一晩で積み上がる怪事、重機の跡なし',
      summary: '無人の解体ヤードで鋼板や鉄パイプが人型に近い塔のように組み上がっていた。警備カメラは肝心の時間帯だけ砂嵐になっていた。',
      body: '湾岸エリアの製鉄所隣接ヤードで、解体後に平積みされていた鉄骨や鋼材が、翌朝には高さ5メートル以上の塊へと組み上がっていたことが分かった。出入口は施錠されており、クレーンを動かした形跡もない。\n\n現場責任者は「磁石でも動かせる重さではない。鉄そのものが意思を持って集まったとしか思えない」と首をかしげた。',
      category: 'economy',
      source: 'DAILY PULSE 産業',
      minutesAgo: 34,
    },
  },
  {
    id: 'rain',
    name: '雨雲の悪魔',
    concept: '雨・雲',
    subtitle: '晴天の街角に局地豪雨を降らせ続ける灰色の塊',
    tier: 'counter',
    danger: 2,
    baseFear: 34,
    words: ['雨', '豪雨', '大雨', '降水', '雨雲', '雲', '天気', '梅雨'],
    maxHp: 94,
    atk: 12,
    armor: 0.06,
    speed: 1.0,
    skills: [
      { id: 'rain-drop', name: '豪雨ドロップ', telegraphSec: 0.78, damage: 13, visual: 'storm' },
      { id: 'rain-mist', name: '濃霧の幕', telegraphSec: 0.82, damage: 11, visual: 'pulse' },
    ],
    counters: [],
    colorPrimary: '#38bdf8',
    colorSecondary: '#bae6fd',
    silhouette: 'rain',
    news: {
      title: '快晴の商店街だけ半径50メートルが土砂降り、アーケード上に浮かぶ小さな灰色雲',
      summary: '周囲は雲一つない青空にもかかわらず、特定の区画だけ朝から激しい雨が降り続いている。気象レーダーにも映らないという。',
      body: '市内中心部の商店街の一角で、半径およそ50メートルの範囲だけ強い雨が降り続ける珍しい現象が起きた。通りを挟んだ向かい側では傘を差す人もおらず、境界線がくっきりと分かれている。\n\n見物客の一人は「屋根のすぐ上に、ぼんやりと黒い目のような模様がある小さな雨雲が浮かんでいた」と話しており、SNSには傘を差して境界線をまたぐ動画が多数投稿された。',
      category: 'occult',
      source: 'DAILY PULSE 地域・怪異',
      minutesAgo: 40,
    },
  },
  {
    id: 'thunder',
    name: '雷鳴の悪魔',
    concept: '雷・電気',
    subtitle: '送電線を飛び移る青白い高圧放電体',
    tier: 'counter',
    danger: 3,
    baseFear: 74,
    words: ['雷', '落雷', '稲妻', '電気', '電力', '停電', '電池', '充電'],
    maxHp: 134,
    atk: 18,
    armor: 0.1,
    speed: 1.24,
    skills: [
      { id: 'th-bolt', name: '高圧スパーク', telegraphSec: 0.68, damage: 19, visual: 'beam' },
      { id: 'th-arc', name: '放電チェーン', telegraphSec: 0.78, damage: 16, visual: 'slash' },
    ],
    counters: [],
    colorPrimary: '#eab308',
    colorSecondary: '#67e8f9',
    silhouette: 'thunder',
    news: {
      title: '晴れた夜空の鉄塔間を往復する青白い稲妻、郊外の変電所周辺で瞬間停電が相次ぐ',
      summary: '積乱雲がないにもかかわらず放電現象と轟音が連日発生。電力会社は設備の異常ではないとして原因調査を続けている。',
      body: '郊外の変電所付近で、晴天の夜間に送電鉄塔どうしを青白い電気の帯が往復する様子が複数の住民に撮影された。光が走るたびに周辺では数秒間の停電やスマートフォンの誤作動が起きている。\n\n電力会社の担当者は「機器の故障は確認されていない。自然の落雷とも波形が異なり、球電現象の一種かどうか専門機関に照会している」と説明した。',
      category: 'science',
      source: 'DAILY PULSE 科学',
      minutesAgo: 53,
    },
  },
  {
    id: 'lens',
    name: '硝子レンズの悪魔',
    concept: '鏡・レンズ',
    subtitle: '光を歪め無数の視界を映し出す多面体',
    tier: 'counter',
    danger: 2,
    baseFear: 52,
    words: ['鏡', 'ガラス', '硝子', 'レンズ', '映像', '画面', '視界'],
    maxHp: 102,
    atk: 14,
    armor: 0.14,
    speed: 1.1,
    skills: [
      { id: 'lens-ray', name: '収束プリズム光線', telegraphSec: 0.76, damage: 16, visual: 'beam' },
      { id: 'lens-shard', name: '破片スキャッター', telegraphSec: 0.72, damage: 13, visual: 'slash' },
    ],
    counters: [],
    colorPrimary: '#c084fc',
    colorSecondary: '#f0abfc',
    silhouette: 'lens',
    news: {
      title: '光学機器展で鏡に「誰もいない別の廊下」が映る怪異、来場者から戸惑いの声',
      summary: '展示中の大型レンズや鏡が一斉に奇妙な像を反射し、一部ブースが一時閉鎖された。主催者は照明のいたずらとみている。',
      body: '都内で開催中の光学機器展示会で、展示ケース内の鏡や望遠鏡用レンズに会場とは無関係な暗い廊下のような映像が映り込む騒ぎがあった。複数の来場者が「自分の姿が一瞬だけ消えた」と証言している。\n\n会場スタッフは「ガラスの多重反射による錯覚ではないか」と話すが、展示ケースの奥に重なり合った円盤状の影を見たという声も残っている。',
      category: 'occult',
      source: 'DAILY PULSE 不思議・怪異',
      minutesAgo: 62,
    },
  },
  {
    id: 'signal',
    name: '電波の悪魔',
    concept: '電波・通信',
    subtitle: '基地局の帯域を占拠する不可視のノイズ波形',
    tier: 'counter',
    danger: 3,
    baseFear: 50,
    words: ['電波', '通信', '回線', 'ネット', '信号', 'SNS', 'AI', 'データ'],
    maxHp: 112,
    atk: 15,
    armor: 0.1,
    speed: 1.16,
    skills: [
      { id: 'sig-wave', name: '高周波ノイズ波', telegraphSec: 0.74, damage: 16, visual: 'pulse' },
      { id: 'sig-ping', name: 'パケット貫通弾', telegraphSec: 0.7, damage: 14, visual: 'lock' },
    ],
    counters: [],
    colorPrimary: '#22d3ee',
    colorSecondary: '#818cf8',
    silhouette: 'signal',
    news: {
      title: '電波塔の周辺でスマホが一斉に謎の文字列を受信、圏外表示のまま通知が止まらず',
      summary: '通信各社の回線が一時不安定になり、通行人の端末に意味不明な波形画像が届く事案が発生。総務省も情報収集を進めている。',
      body: '都心の電波塔から半径300メートル圏内で、利用者のスマートフォンが圏外になった直後に、ノイズ波形と数字の羅列だけが書かれた通知を連続受信するトラブルが発生した。\n\n通信事業者は「基地局に外部からの強い電波干渉があったとみられるが、発信源は特定できていない」としている。近隣ではWi-FiやAIスピーカーの誤作動も報告された。',
      category: 'science',
      source: 'DAILY PULSE IT・通信',
      minutesAgo: 71,
    },
  },

  // =========================================================
  // 日常の小悪魔（低〜中恐怖度。放置・不在中にも自律捕食される）× 8
  // =========================================================
  {
    id: 'coin',
    name: '貨幣の悪魔',
    concept: 'お金・経済',
    subtitle: '硬貨の音を響かせ路地裏を漂う小概念体',
    tier: 'daily',
    danger: 2,
    baseFear: 38,
    words: ['円', 'ドル', 'お金', '資金', '価格', '物価', '値上げ', '株価', '経済', '市場', '予算', '税', '金'],
    maxHp: 84,
    atk: 11,
    armor: 0.06,
    speed: 1.0,
    skills: [
      { id: 'coin-toss', name: '硬貨シャワー', telegraphSec: 0.78, damage: 12, visual: 'slash' },
      { id: 'coin-tax', name: '強制徴収ショック', telegraphSec: 0.85, damage: 14, visual: 'pulse' },
    ],
    counters: [],
    colorPrimary: '#f59e0b',
    colorSecondary: '#fef08a',
    silhouette: 'coin',
    news: {
      title: '金融街の自販機から誰も触れていないのに硬貨が溢れ出す珍事、防犯映像にも姿なし',
      summary: '証券会社が並ぶ路地裏で深夜に金属音が鳴り響いた。故障とみられるが、周辺の釣銭機でも同様の誤動作が起きている。',
      body: '東京の金融街にある路地裏で、自動販売機の返却口から小銭が次々と転がり落ちる珍事があった。管理会社の点検では機械の破損はなく、防犯映像にも不審な人物は映っていなかったという。\n\n近隣の飲食店主は「最近、夜になるとジャラジャラと硬貨が擦れるような音だけが通り過ぎていくことがある」と苦笑した。',
      category: 'economy',
      source: 'DAILY PULSE 経済',
      minutesAgo: 79,
    },
  },
  {
    id: 'clock',
    name: '時間の悪魔',
    concept: '時間・時計',
    subtitle: '針を逆回転させる小さな懐中時計の怪異',
    tier: 'daily',
    danger: 2,
    baseFear: 36,
    words: ['時間', '時計', '今日', '明日', '昨日', '午前', '午後', '分', '秒', '年', '月', '日'],
    maxHp: 80,
    atk: 11,
    armor: 0.05,
    speed: 1.12,
    skills: [
      { id: 'clk-hand', name: '秒針スラッシュ', telegraphSec: 0.74, damage: 12, visual: 'slash' },
      { id: 'clk-chime', name: '時報ベル', telegraphSec: 0.85, damage: 13, visual: 'pulse' },
    ],
    counters: [],
    colorPrimary: '#6366f1',
    colorSecondary: '#c7d2fe',
    silhouette: 'clock',
    news: {
      title: '駅前の大時計と通行人の腕時計が同時に3分間停止、スマホの時刻表示も一瞬空白に',
      summary: '待ち合わせ広場を通過した人たちの時計が一斉に狂う現象が話題。磁気異常か電波時計の不具合かと議論を呼んでいる。',
      body: '繁華街の駅前広場で、シンボルとなっている時計台の針が突然逆回転して止まり、居合わせた通行人の腕時計やスマートフォンの時刻表示も一斉に空白になる現象が起きた。\n\n約3分後には何事もなかったかのように復旧したが、一部の利用者は「時計台の文字盤の裏で歯車が噛み合うような異音が聞こえた」と話している。',
      category: 'occult',
      source: 'DAILY PULSE 街角トピック',
      minutesAgo: 92,
    },
  },
  {
    id: 'wheel',
    name: '車輪の悪魔',
    concept: '車・交通',
    subtitle: '車体を持たず道路を疾走する回転体',
    tier: 'daily',
    danger: 1,
    baseFear: 32,
    words: ['自動車', '電車', '鉄道', '新幹線', '交通', '運転', '道路', '空港', 'バス', '車'],
    maxHp: 76,
    atk: 10,
    armor: 0.05,
    speed: 1.22,
    skills: [{ id: 'wh-roll', name: '暴走ホイール', telegraphSec: 0.74, damage: 12, visual: 'slash' }],
    counters: [],
    colorPrimary: '#ef4444',
    colorSecondary: '#fca5a5',
    silhouette: 'wheel',
    news: {
      title: '深夜の環状線をタイヤ1本だけが猛スピードで疾走、ドラレコ映像がSNSで拡散',
      summary: '周囲に脱落元の車両が見当たらないまま交差点を右折していく様子が記録され、「現代版・片輪車では」と話題になっている。',
      body: '幹線道路の交差点で、車体のないタイヤだけが火花を散らしながら走り抜けるドライブレコーダー映像が注目を集めている。警察に脱落事故の届け出は出ておらず、映像ではタイヤが自らカーブを曲がるように進路を変えていた。\n\n民俗学の愛好家からは「古来の怪異『片輪車』の現代版ではないか」といったコメントも寄せられている。',
      category: 'occult',
      source: 'DAILY PULSE 交通・話題',
      minutesAgo: 106,
    },
  },
  {
    id: 'voice',
    name: '声の悪魔',
    concept: '声・発言',
    subtitle: '人のささやきを集めて反響させる小概念体',
    tier: 'daily',
    danger: 1,
    baseFear: 34,
    words: ['発言', '会見', '発表', '説明', '言葉', 'コメント', '語る', '話す', '声'],
    maxHp: 74,
    atk: 10,
    armor: 0.04,
    speed: 1.04,
    skills: [{ id: 'vc-echo', name: 'ハウリング波', telegraphSec: 0.78, damage: 11, visual: 'pulse' }],
    counters: [],
    colorPrimary: '#ec4899',
    colorSecondary: '#fbcfe8',
    silhouette: 'voice',
    news: {
      title: '記者会見場のスピーカーから登壇者が話していない言葉が漏れる怪現象、音響会社も困惑',
      summary: '複数のホールでマイクの電源を切った後も小さなささやき声が反響し続けるトラブルが発生。混信の可能性を調べている。',
      body: '都内の複数の会見場やイベントホールで、マイク設備のスイッチを切った後もスピーカーから人の声のようなささやきが聞こえ続ける不具合が報告された。\n\n録音データを確認した音響技術者は「無線マイクの混信にしては声質がバラバラで、過去の会見の単語が継ぎ接ぎされたように聞こえる」と首をひねっている。',
      category: 'society',
      source: 'DAILY PULSE メディア',
      minutesAgo: 121,
    },
  },
  {
    id: 'number',
    name: '数字の悪魔',
    concept: '数字・統計',
    subtitle: '帳票やグラフから数値を貪る小さな算術体',
    tier: 'daily',
    danger: 2,
    baseFear: 28,
    words: ['パーセント', '％', '%', '万人', '億円', '兆円', '万', '億', '人', '件', '回', '位', '割'],
    maxHp: 78,
    atk: 10,
    armor: 0.06,
    speed: 1.06,
    skills: [{ id: 'num-zero', name: 'ゼロ除算ショック', telegraphSec: 0.8, damage: 12, visual: 'lock' }],
    counters: [],
    colorPrimary: '#10b981',
    colorSecondary: '#a7f3d0',
    silhouette: 'number',
    news: {
      title: '研究機関の公開レポートから数値とパーセント表記だけが消失する謎のシステム障害',
      summary: '文章はそのまま残っているのに数字の欄だけが次々と空白になる現象が発生。印刷物でも一部インクが薄れる奇妙な一致があった。',
      body: '公的統計を扱う研究所の公開サイトで、グラフや本文中の数字・単位だけが自動的に消え去る不具合が相次いだ。エンジニアがバックアップから復元しても、数時間後には再び数値だけが抜け落ちるという。\n\nさらに職員が机上に置いていた紙の資料でも数字の印字だけがかすれていたとの報告があり、関係者は原因究明に追われている。',
      category: 'science',
      source: 'DAILY PULSE 科学',
      minutesAgo: 136,
    },
  },
  {
    id: 'border',
    name: '国境の悪魔',
    concept: '国名・政府',
    subtitle: '地図の輪郭から滲み出た薄い紙片の概念体',
    tier: 'daily',
    danger: 2,
    baseFear: 48,
    words: ['日本', '東京', '米国', 'アメリカ', '中国', '欧州', '世界', '国内', '海外', '政府', '首相', '大統領', '市', '県'],
    maxHp: 96,
    atk: 13,
    armor: 0.1,
    speed: 0.96,
    skills: [{ id: 'bd-wall', name: '境界スライス', telegraphSec: 0.8, damage: 14, visual: 'slash' }],
    counters: [],
    colorPrimary: '#14b8a6',
    colorSecondary: '#99f6e4',
    silhouette: 'border',
    news: {
      title: '古地図資料館で展示中の世界地図から国境線が滲み動く現象、学芸員が記録公開',
      summary: 'ガラスケース内の紙の地図で輪郭線が日ごとに位置を変えているように見えるという。温湿度管理に異常はない。',
      body: '国際会議場に近い古地図資料館で、展示されている世界地図の国名や境界線が日ごとに薄れたりずれたりして見える現象が話題を呼んでいる。\n\n学芸員は「顔料の劣化だけでは説明しづらい変化だ。まるで国や境界の線そのものが紙の上を這っているように見える」と話した。',
      category: 'world',
      source: 'DAILY PULSE 国際',
      minutesAgo: 152,
    },
  },
  {
    id: 'ice',
    name: '氷の悪魔',
    concept: '氷・寒気',
    subtitle: '白い霜をまき散らしながら通過する結晶体',
    tier: 'daily',
    danger: 2,
    baseFear: 46,
    words: ['氷', '雪', '大雪', '寒波', '気温', '冷', '寒', '冬', '凍'],
    maxHp: 90,
    atk: 12,
    armor: 0.08,
    speed: 1.0,
    skills: [{ id: 'ice-lance', name: 'つらら弾', telegraphSec: 0.76, damage: 13, visual: 'slash' }],
    counters: [],
    colorPrimary: '#60a5fa',
    colorSecondary: '#e0f2fe',
    silhouette: 'ice',
    news: {
      title: '暖房の効いた地下街で通路のガラスが一瞬で真っ白に凍結、気温計が氷点下を記録',
      summary: '駅直結のショッピング通路で局地的な冷気が発生。数秒後に元の温度へ戻ったが、床には霜の足跡のような模様が残った。',
      body: '都心の地下街で昨日夕方、暖房が稼働しているにもかかわらず特定の通路だけが突然氷点下まで冷え込み、自動ドアのガラス一面に厚い氷の結晶が張る騒ぎがあった。\n\n冷気は十数秒で収まったが、居合わせた買い物客は「白い息を吐いた瞬間、透明な氷の塊がすれ違った気がした」と話している。',
      category: 'society',
      source: 'DAILY PULSE 街角',
      minutesAgo: 168,
    },
  },
  {
    id: 'key',
    name: '鍵の悪魔',
    concept: '鍵・規制',
    subtitle: '古びた南京錠の音を鳴らし続ける小概念体',
    tier: 'daily',
    danger: 1,
    baseFear: 32,
    words: ['鍵', '扉', '封鎖', '閉鎖', '規制', '制限', '対策', '禁止', '安全'],
    maxHp: 78,
    atk: 10,
    armor: 0.1,
    speed: 0.96,
    skills: [{ id: 'key-lock', name: '施錠クラッシュ', telegraphSec: 0.82, damage: 12, visual: 'lock' }],
    counters: [],
    colorPrimary: '#a78bfa',
    colorSecondary: '#ddd6fe',
    silhouette: 'key',
    news: {
      title: 'ターミナル駅のコインロッカーが一斉に施錠・解錠を繰り返す騒動、鍵穴から黒い煙',
      summary: '利用客が荷物を出せなくなる一時的トラブルが発生。電気系統とは無関係な旧式ロッカーでも同じ現象が起きていた。',
      body: '主要ターミナル駅の地下コンコースで、並んでいた数十台のコインロッカーが突然カチャカチャと一斉に施錠と解錠を繰り返す騒ぎがあった。\n\n奇妙なことに、電子制御ではない昔ながらの物理鍵式ロッカーでも同じタイミングで扉が開閉しており、駅員が点検したところ数か所の鍵穴の周囲が黒く煤けていたという。',
      category: 'society',
      source: 'DAILY PULSE 社会',
      minutesAgo: 184,
    },
  },
]

export const DEVIL_MAP: ReadonlyMap<string, DevilSpec> = new Map(DEVILS.map((d) => [d.id, d]))

export function getDevilById(id: string): DevilSpec | undefined {
  return DEVIL_MAP.get(id)
}
