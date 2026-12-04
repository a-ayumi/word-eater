export type DevilTier = 'boss' | 'counter' | 'daily'

export type NewsCategory = 'top' | 'society' | 'economy' | 'science' | 'world' | 'anomaly'

export interface DevilSkill {
  id: string
  name: string
  telegraphSec: number
  damage: number
  /** このIDの悪魔が既に喰われていると、概念欠損で不発になりボスが怯む */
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
  /** 何分前の記事として並べるか */
  minutesAgo: number
}

export interface DevilSpec {
  id: string
  name: string
  concept: string
  subtitle: string
  tier: DevilTier
  danger: 1 | 2 | 3 | 4 | 5
  /** 捕食されるとニュース全体から消滅する語彙 */
  words: string[]
  /** 戦闘ステータス */
  maxHp: number
  atk: number
  armor: number // 0..0.65 ダメージ軽減率
  speed: number
  /** この悪魔が喰われていると装甲が消滅する */
  armorBrokenByDevilId?: string
  /** この悪魔が喰われていると攻撃力が半減する */
  powerCutByDevilId?: string
  skills: DevilSkill[]
  counters: DevilCounterInfo[]
  /** 描画スタイル */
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
  /** ニュースサイトに紛れ込む異変記事 */
  news: DevilNewsHook
}

export const DEVILS: DevilSpec[] = [
  // =========================================================
  // 大悪魔（ボス級）× 3
  // =========================================================
  {
    id: 'bomb',
    name: '爆弾の悪魔',
    concept: '爆弾',
    subtitle: '臨海工業地帯に現れた大災害級の概念体',
    tier: 'boss',
    danger: 5,
    words: ['爆弾', '爆発', '爆破', '起爆', '爆風', 'ボム'],
    maxHp: 260,
    atk: 26,
    armor: 0.48,
    speed: 1.0,
    armorBrokenByDevilId: 'steel',
    powerCutByDevilId: 'gunpowder',
    skills: [
      {
        id: 'bomb-powder-burst',
        name: '黒色火薬バースト',
        telegraphSec: 0.85,
        damage: 28,
        blockedByDevilId: 'gunpowder',
        blockedMessage: '概念欠損【火薬】→ 燃焼剤が存在せず不発！',
        visual: 'blast',
      },
      {
        id: 'bomb-fuse-nova',
        name: '導火線カウント・大爆破',
        telegraphSec: 1.05,
        damage: 44,
        blockedByDevilId: 'fuse',
        blockedMessage: '概念欠損【導火線】→ 起爆プロセスが消滅し大爆発が不発！',
        visual: 'blast',
      },
      {
        id: 'bomb-shockwave',
        name: '衝撃波スラム',
        telegraphSec: 0.75,
        damage: 18,
        visual: 'pulse',
      },
    ],
    counters: [
      {
        devilId: 'gunpowder',
        effectLabel: '攻撃力 -40% ＆「黒色火薬バースト」が不発に',
        clue: '現場に残った強い火薬臭と発火の痕跡',
      },
      {
        devilId: 'fuse',
        effectLabel: '必殺技「導火線カウント・大爆破」が不発＋大怯み',
        clue: '体表から伸びる無数の導火線が点火の鍵',
      },
      {
        devilId: 'steel',
        effectLabel: '硬質な鉄装甲（軽減 48%）が完全に消滅',
        clue: '分厚い鉄と鋼の殻が通常の刃を弾いている',
      },
    ],
    colorPrimary: '#ff4d2e',
    colorSecondary: '#ffb84d',
    silhouette: 'bomb',
    news: {
      title: '【緊急警戒】臨海第4埠頭に巨大な「爆弾の悪魔」確認、周辺立ち入り制限',
      summary: '分厚い鉄の殻に覆われ、全身から導火線と火薬の匂いを放つ特級個体が確認された。正面突破は極めて危険とみられる。',
      body: '14日未明、臨海工業地帯の旧倉庫付近で、黒光りする鉄の外殻を持つ巨大な「爆弾の悪魔」が確認されました。対策班の観測によると、個体は体内の火薬を圧縮して連続爆発を起こすほか、長い導火線に点火する大技を備えています。\n\n専門家は「正面から挑んでも鉄の装甲を貫きにくい。もし火薬・導火線・鉄といった構成要素の概念そのものが世界から失われていれば、爆発の仕組み自体が成り立たなくなる可能性がある」と指摘しています。最近の社会・科学ニュースにも関連する異変が報告されています。',
      category: 'top',
      source: 'DAILY PULSE 特別警戒班',
      minutesAgo: 9,
    },
  },
  {
    id: 'typhoon',
    name: '暴風の悪魔',
    concept: '台風・嵐',
    subtitle: '太平洋沿岸に居座る低気圧の化身',
    tier: 'boss',
    danger: 5,
    words: ['台風', '暴風', '嵐', '強風', '突風', '竜巻'],
    maxHp: 240,
    atk: 24,
    armor: 0.32,
    speed: 1.2,
    powerCutByDevilId: 'rain',
    skills: [
      {
        id: 'typhoon-squall',
        name: '豪雨スコール障壁',
        telegraphSec: 0.8,
        damage: 24,
        blockedByDevilId: 'rain',
        blockedMessage: '概念欠損【雨】→ 雲と豪雨が消滅し不発！',
        visual: 'storm',
      },
      {
        id: 'typhoon-lightning',
        name: 'スーパーセル落雷',
        telegraphSec: 0.9,
        damage: 38,
        blockedByDevilId: 'thunder',
        blockedMessage: '概念欠損【雷】→ 放電現象が存在せず不発！',
        visual: 'beam',
      },
      {
        id: 'typhoon-gale',
        name: 'かまいたち連撃',
        telegraphSec: 0.7,
        damage: 17,
        visual: 'slash',
      },
    ],
    counters: [
      {
        devilId: 'rain',
        effectLabel: '火力 -35% ＆「豪雨スコール障壁」が不発に',
        clue: '巨大な雨雲をまとって勢力を維持している',
      },
      {
        devilId: 'thunder',
        effectLabel: '必殺「スーパーセル落雷」が完全不発＋大怯み',
        clue: '渦の中心で激しい雷と電気が発生している',
      },
    ],
    colorPrimary: '#2cb5e8',
    colorSecondary: '#a6f0ff',
    silhouette: 'typhoon',
    news: {
      title: '【気象異変】沿岸部に停滞する「暴風の悪魔」、豪雨と落雷を伴い北上の恐れ',
      summary: '季節外れの巨大な渦が海上に居座り、雨雲と激しい雷鳴を引き連れている。気象当局は警戒を呼びかけている。',
      body: '気象観測網によると、沿岸の沖合で巨大な「暴風の悪魔」が勢力を拡大しています。渦の外縁には分厚い雨雲が巻き付き、中心付近からは毎秒のように激しい雷と電気が放たれています。\n\n観測官は「風単体では決定打になりにくいが、雨と雷を伴うことで破壊力が跳ね上がっている。先に雨雲と雷鳴の異変を抑え込めば、一気に弱体化できるはずだ」とコメントしています。',
      category: 'society',
      source: 'DAILY PULSE 気象・災害',
      minutesAgo: 26,
    },
  },
  {
    id: 'surveillance',
    name: '監視の悪魔',
    concept: '監視・報道',
    subtitle: '都市のあらゆる画面と網膜に潜む視線の集合体',
    tier: 'boss',
    danger: 5,
    words: ['監視', 'カメラ', '衛星', '報道', '追跡', '調査'],
    maxHp: 250,
    atk: 25,
    armor: 0.35,
    speed: 1.15,
    armorBrokenByDevilId: 'lens',
    skills: [
      {
        id: 'surv-lock',
        name: '全天球レンズ照準',
        telegraphSec: 0.75,
        damage: 30,
        blockedByDevilId: 'lens',
        blockedMessage: '概念欠損【レンズ】→ 焦点を結べず照準失敗！',
        visual: 'lock',
      },
      {
        id: 'surv-jam',
        name: '広域電波ジャミング砲',
        telegraphSec: 0.9,
        damage: 36,
        blockedByDevilId: 'signal',
        blockedMessage: '概念欠損【電波】→ 信号が途絶え攻撃が不発！',
        visual: 'beam',
      },
      {
        id: 'surv-gaze',
        name: '冷たい視線',
        telegraphSec: 0.72,
        damage: 16,
        visual: 'pulse',
      },
    ],
    counters: [
      {
        devilId: 'lens',
        effectLabel: '装甲消滅 ＆「全天球レンズ照準」が不発に',
        clue: '無数のガラスとレンズ越しに標的を捕捉している',
      },
      {
        devilId: 'signal',
        effectLabel: '必殺「広域電波ジャミング砲」が不発＋大怯み',
        clue: '都市の電波網と通信回線からエネルギーを吸い上げている',
      },
    ],
    colorPrimary: '#a855f7',
    colorSecondary: '#f472b6',
    silhouette: 'eye',
    news: {
      title: '【特集】街角のカメラが一斉に同じ方向を向く怪現象、「監視の悪魔」が関与か',
      summary: '防犯カメラやスマホ画面が勝手に起動し、通行人を追跡する事案が多発。レンズと電波網が媒介になっているという。',
      body: '都心部の複数の駅や交差点で、設置されたカメラやデジタルサイネージが同時に一点を凝視する現象が相次いでいます。情報保安の専門家は「監視の悪魔」が都市インフラに寄生していると分析。\n\n「奴はあらゆるガラス・レンズを通じて対象を見抜き、通信回線と電波で力を増幅している。もしレンズや電波という概念ごと断ち切れば、視界も通信も失うだろう」と語りました。',
      category: 'science',
      source: 'DAILY PULSE テック調査班',
      minutesAgo: 44,
    },
  },

  // =========================================================
  // 弱点関連の悪魔（ニュースから見つけて先に食べる！）× 7
  // =========================================================
  {
    id: 'gunpowder',
    name: '火薬の悪魔',
    concept: '火薬・炎',
    subtitle: '火花を散らし続ける黒色粒子の魔物',
    tier: 'counter',
    danger: 3,
    words: ['火薬', '弾薬', '発火', '火災', '火事', '炎', '火'],
    maxHp: 115,
    atk: 15,
    armor: 0.1,
    speed: 1.05,
    skills: [
      { id: 'gp-spark', name: '閃光発火', telegraphSec: 0.78, damage: 16, visual: 'blast' },
      { id: 'gp-ash', name: '黒煙ラッシュ', telegraphSec: 0.7, damage: 12, visual: 'pulse' },
    ],
    counters: [],
    colorPrimary: '#f97316',
    colorSecondary: '#fde047',
    silhouette: 'powder',
    news: {
      title: '旧花火工場跡で原因不明の自然発火が連続、周辺に「火薬の悪魔」目撃情報',
      summary: '火気のない倉庫から次々と炎が上がる現象が発生。臨海部の大型個体との関連も疑われている。',
      body: '郊外の旧花火製造所跡地で、火の気がないにもかかわらず黒い粉塵が自然発火する騒ぎが起きました。目撃した作業員によると、燃え盛る火柱の中に「火薬の悪魔」のような影が見えたといいます。\n\n現場は臨海部とも近く、爆弾の悪魔へエネルギーを供給している可能性が指摘されています。',
      category: 'society',
      source: 'DAILY PULSE 社会部',
      minutesAgo: 15,
    },
  },
  {
    id: 'fuse',
    name: '導火線の悪魔',
    concept: '導火線・線',
    subtitle: 'じりじりと燃え進む細長い蛇状の魔物',
    tier: 'counter',
    danger: 2,
    words: ['導火線', '導線', '電線', '配線', '線路', '紐', '線'],
    maxHp: 95,
    atk: 13,
    armor: 0.05,
    speed: 1.2,
    skills: [
      { id: 'fuse-whip', name: '赤熱コード鞭', telegraphSec: 0.72, damage: 14, visual: 'slash' },
      { id: 'fuse-tick', name: '点火カウント', telegraphSec: 0.85, damage: 17, visual: 'blast' },
    ],
    counters: [],
    colorPrimary: '#facc15',
    colorSecondary: '#fb7185',
    silhouette: 'fuse',
    news: {
      title: '地下共同溝でケーブルが生き物のように絡み合う異常、「導火線の悪魔」潜伏か',
      summary: '点検員が火花を散らしながら這い回る長い紐状の存在を目撃。通信線や線路にも影響が出始めている。',
      body: '市内の地下共同溝で行われた定期点検で、末端から火花を散らしながら這い回る「導火線の悪魔」が目撃されました。近づくとカウントダウンのような乾いた音が響くといいます。\n\n起爆の引き金となる概念を司るため、爆発系の悪魔と戦う前に駆除しておくと有利になる可能性があります。',
      category: 'anomaly',
      source: 'DAILY PULSE 異変デスク',
      minutesAgo: 21,
    },
  },
  {
    id: 'steel',
    name: '鋼鉄の悪魔',
    concept: '鉄・金属',
    subtitle: '錆びた鉄骨を纏う重装甲の魔物',
    tier: 'counter',
    danger: 3,
    words: ['鉄', '鋼', '金属', '鉄骨', '装甲', '鉄鋼', 'アルミ'],
    maxHp: 135,
    atk: 14,
    armor: 0.22,
    speed: 0.85,
    skills: [
      { id: 'steel-press', name: '鉄骨プレス', telegraphSec: 0.9, damage: 18, visual: 'pulse' },
      { id: 'steel-edge', name: '鋼刃スイング', telegraphSec: 0.78, damage: 14, visual: 'slash' },
    ],
    counters: [],
    colorPrimary: '#94a3b8',
    colorSecondary: '#e2e8f0',
    silhouette: 'steel',
    news: {
      title: '製鉄所のスクラップ置き場で金属塊が自律移動、「鋼鉄の悪魔」が出現',
      summary: '数十トンの鉄骨がひとりでに組み上がり、人型の塊となって移動したとの通報。建設業界にも波紋が広がる。',
      body: '湾岸部の製鉄所隣接ヤードで、解体予定だった鉄骨や鋼板が一箇所に吸い寄せられ、「鋼鉄の悪魔」を形成したとの通報がありました。\n\n強固な金属装甲の概念を司るため、硬い殻を持つ大悪魔に挑む前に喰らっておけば、相手の防御力を根こそぎ消せるかもしれません。',
      category: 'economy',
      source: 'DAILY PULSE 産業・経済',
      minutesAgo: 32,
    },
  },
  {
    id: 'rain',
    name: '雨雲の悪魔',
    concept: '雨・雲',
    subtitle: '局地豪雨を降らせ続ける灰色の不定形',
    tier: 'counter',
    danger: 2,
    words: ['雨', '豪雨', '大雨', '降水', '雨雲', '雲', '天気', '梅雨'],
    maxHp: 105,
    atk: 13,
    armor: 0.08,
    speed: 1.0,
    skills: [
      { id: 'rain-drop', name: '豪雨ドロップ', telegraphSec: 0.75, damage: 14, visual: 'storm' },
      { id: 'rain-mist', name: '濃霧の幕', telegraphSec: 0.8, damage: 12, visual: 'pulse' },
    ],
    counters: [],
    colorPrimary: '#38bdf8',
    colorSecondary: '#bae6fd',
    silhouette: 'rain',
    news: {
      title: '晴天の商店街だけ土砂降り、屋根の上で「雨雲の悪魔」が浮遊との目撃談',
      summary: '半径50メートルだけ激しい雨が降り続く怪現象。天気予報にも映らない小さな雲が留まっているという。',
      body: '青空が広がる商店街の一角だけで、朝から断続的に豪雨が降り続ける奇妙な現象が確認されました。住民は「アーケードの上に目玉のついた灰色の塊が浮かんでいた」と話しています。\n\n沖合の「暴風の悪魔」に水蒸気を送り込んでいる可能性があり、早めの討伐が求められます。',
      category: 'society',
      source: 'DAILY PULSE 地域ニュース',
      minutesAgo: 38,
    },
  },
  {
    id: 'thunder',
    name: '雷鳴の悪魔',
    concept: '雷・電気',
    subtitle: '送電線の上を跳ね回る青白い放電体',
    tier: 'counter',
    danger: 3,
    words: ['雷', '落雷', '稲妻', '電気', '電力', '停電', '電池', '充電'],
    maxHp: 120,
    atk: 17,
    armor: 0.08,
    speed: 1.25,
    skills: [
      { id: 'th-bolt', name: '高圧スパーク', telegraphSec: 0.68, damage: 17, visual: 'beam' },
      { id: 'th-arc', name: '放電チェーン', telegraphSec: 0.78, damage: 15, visual: 'slash' },
    ],
    counters: [],
    colorPrimary: '#eab308',
    colorSecondary: '#67e8f9',
    silhouette: 'thunder',
    news: {
      title: '変電所周辺で瞬間停電が相次ぐ、鉄塔を飛び回る「雷鳴の悪魔」を撮影',
      summary: '雲もないのに青白い稲妻が鉄塔間を往復。電力会社は設備トラブルではなく異変とみて警戒。',
      body: '郊外の変電所付近で、住民のスマートフォンに青白い電気をまとった「雷鳴の悪魔」が映り込みました。通過した地域では一時的な停電や家電の誤作動が発生しています。\n\n雷の概念を消せば、暴風の悪魔が放つ落雷も成立しなくなるはずです。',
      category: 'science',
      source: 'DAILY PULSE エネルギー班',
      minutesAgo: 51,
    },
  },
  {
    id: 'lens',
    name: '硝子レンズの悪魔',
    concept: '鏡・レンズ',
    subtitle: '光を屈折させ視線を増やす多面体の魔物',
    tier: 'counter',
    danger: 2,
    words: ['鏡', 'ガラス', '硝子', 'レンズ', '映像', '画面', '視界', '目'],
    maxHp: 100,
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
      title: '光学機器の展示会で鏡に「別の部屋」が映る怪異、「硝子レンズの悪魔」か',
      summary: '展示中の望遠鏡やレンズが一斉に光を屈折させ、来場者を眩惑。監視事案との関連も指摘される。',
      body: '都内の科学展示会場で、並んでいたレンズや鏡が異常な反射を起こす騒ぎがありました。警備員によると、展示ケースの奥に無数の凸レンズが重なった「硝子レンズの悪魔」が潜んでいたとのこと。\n\n「監視の悪魔」の目となる概念を司っているため、先に喰らう価値は大きそうです。',
      category: 'anomaly',
      source: 'DAILY PULSE 異変デスク',
      minutesAgo: 59,
    },
  },
  {
    id: 'signal',
    name: '電波の悪魔',
    concept: '電波・通信',
    subtitle: 'ノイズ波形が実体化した不可視の触手',
    tier: 'counter',
    danger: 3,
    words: ['電波', '通信', '回線', 'ネット', '信号', 'SNS', 'AI', 'データ'],
    maxHp: 118,
    atk: 16,
    armor: 0.1,
    speed: 1.18,
    skills: [
      { id: 'sig-wave', name: '高周波ノイズ波', telegraphSec: 0.74, damage: 16, visual: 'pulse' },
      { id: 'sig-ping', name: 'パケット貫通弾', telegraphSec: 0.7, damage: 14, visual: 'lock' },
    ],
    counters: [],
    colorPrimary: '#22d3ee',
    colorSecondary: '#818cf8',
    silhouette: 'signal',
    news: {
      title: '電波塔の周囲でスマホが一斉に謎の文字列を受信、「電波の悪魔」が帯域占拠',
      summary: '通信障害と同時に基地局アンテナへノイズの影がまとわりつく現象。AIやネット記事にも乱れが生じる恐れ。',
      body: '通信キャリア各社の基地局周辺で、一時的にネット回線が不安定になり、端末画面に意味不明な波形が表示される現象が報告されました。\n\n専門家は「電波の悪魔」の仕業と断定。喰らえば監視の悪魔の通信網を断ち切れる反面、現代ニュースから通信やAIという言葉が消えてしまうリスクもあります。',
      category: 'science',
      source: 'DAILY PULSE IT・通信',
      minutesAgo: 68,
    },
  },

  // =========================================================
  // 日常の小悪魔（現実のニュースに超頻出！不在時にも自律捕食される）× 8
  // =========================================================
  {
    id: 'coin',
    name: '貨幣の悪魔',
    concept: 'お金・経済',
    subtitle: '硬貨と紙幣の音が鳴り止まない小悪魔',
    tier: 'daily',
    danger: 2,
    words: ['円', 'ドル', 'お金', '資金', '価格', '物価', '値上げ', '株価', '経済', '市場', '予算', '税', '金'],
    maxHp: 85,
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
      title: '証券取引所前の路地で「硬貨の音が響く影」目撃、貨幣の悪魔が徘徊か',
      summary: '自動販売機の釣銭口から勝手に小銭が転がり出る怪現象。経済ニュースへの影響が懸念される。',
      body: '金融街の路地裏で、金属音を立てて浮遊する「貨幣の悪魔」が目撃されました。戦闘力は高くありませんが、もし捕食されれば世界中の経済ニュースから価格や通貨の概念がごっそり抜け落ちるとみられます。',
      category: 'economy',
      source: 'DAILY PULSE マーケット',
      minutesAgo: 74,
    },
  },
  {
    id: 'clock',
    name: '時間の悪魔',
    concept: '時間・時計',
    subtitle: '針が逆回転する懐中時計の小悪魔',
    tier: 'daily',
    danger: 2,
    words: ['時間', '時計', '今日', '明日', '昨日', '午前', '午後', '分', '秒', '年', '月', '日'],
    maxHp: 82,
    atk: 11,
    armor: 0.05,
    speed: 1.15,
    skills: [
      { id: 'clk-hand', name: '秒針スラッシュ', telegraphSec: 0.72, damage: 12, visual: 'slash' },
      { id: 'clk-chime', name: '時報ベル', telegraphSec: 0.85, damage: 14, visual: 'pulse' },
    ],
    counters: [],
    colorPrimary: '#6366f1',
    colorSecondary: '#c7d2fe',
    silhouette: 'clock',
    news: {
      title: '駅前時計台の針が一斉に停止、「時間の悪魔」が住み着いた可能性',
      summary: '周辺を通る人の腕時計やスマホの時刻表示が一瞬だけ空白になる現象が続発している。',
      body: '繁華街の時計台付近で、チクタクと不規則な音を響かせる「時間の悪魔」の存在が噂されています。この概念が消えると、ニュースの配信日時すら読めなくなると言われています。',
      category: 'anomaly',
      source: 'DAILY PULSE 異変デスク',
      minutesAgo: 88,
    },
  },
  {
    id: 'wheel',
    name: '車輪の悪魔',
    concept: '車・交通',
    subtitle: '高速回転しながら道路を駆ける小悪魔',
    tier: 'daily',
    danger: 1,
    words: ['自動車', '電車', '鉄道', '新幹線', '交通', '運転', '道路', '空港', 'バス', '車'],
    maxHp: 78,
    atk: 10,
    armor: 0.05,
    speed: 1.25,
    skills: [
      { id: 'wh-roll', name: '暴走ホイール', telegraphSec: 0.72, damage: 12, visual: 'slash' },
    ],
    counters: [],
    colorPrimary: '#ef4444',
    colorSecondary: '#fca5a5',
    silhouette: 'wheel',
    news: {
      title: '深夜の環状線にタイヤだけの影が疾走、「車輪の悪魔」目撃相次ぐ',
      summary: '無人の車輪が猛スピードで交差点を駆け抜けるドラレコ映像が話題に。',
      body: '幹線道路沿いで、車体のない車輪だけが火花を上げて走る怪現象が撮影されました。小型の「車輪の悪魔」とみられ、放置すると顎刃が勝手に捕食してしまう可能性があります。',
      category: 'society',
      source: 'DAILY PULSE 交通情報',
      minutesAgo: 103,
    },
  },
  {
    id: 'voice',
    name: '声の悪魔',
    concept: '声・発言',
    subtitle: '無数のささやきを反響させる小悪魔',
    tier: 'daily',
    danger: 1,
    words: ['発言', '会見', '発表', '説明', '言葉', 'コメント', '語る', '話す', '声'],
    maxHp: 75,
    atk: 10,
    armor: 0.04,
    speed: 1.05,
    skills: [
      { id: 'vc-echo', name: 'ハウリング波', telegraphSec: 0.76, damage: 11, visual: 'pulse' },
    ],
    counters: [],
    colorPrimary: '#ec4899',
    colorSecondary: '#fbcfe8',
    silhouette: 'voice',
    news: {
      title: '記者会見場のマイクから謎の反響音、「声の悪魔」が紛れ込んだか',
      summary: '登壇者が話していない言葉がスピーカーから小さく漏れるトラブルが複数会場で発生。',
      body: '会見場やスタジオの音響設備に、人の話し声を集めて食べる「声の悪魔」が潜んでいるとの噂が広まっています。捕食されると記事内の「発表」や「会見」の文字がごっそり抜け落ちます。',
      category: 'society',
      source: 'DAILY PULSE メディア班',
      minutesAgo: 117,
    },
  },
  {
    id: 'number',
    name: '数字の悪魔',
    concept: '数字・統計',
    subtitle: '羅列された数値を貪る小さな算術体',
    tier: 'daily',
    danger: 2,
    words: ['パーセント', '％', '%', '万人', '億円', '兆円', '万', '億', '人', '件', '回', '位', '割'],
    maxHp: 88,
    atk: 12,
    armor: 0.08,
    speed: 1.08,
    skills: [
      { id: 'num-zero', name: 'ゼロ除算ショック', telegraphSec: 0.78, damage: 13, visual: 'lock' },
    ],
    counters: [],
    colorPrimary: '#10b981',
    colorSecondary: '#a7f3d0',
    silhouette: 'number',
    news: {
      title: '統計資料のグラフから数値だけが消える現象、「数字の悪魔」の仕業か',
      summary: '研究所の公開レポートでパーセントや人数表記が一晩で空白になる珍事。',
      body: '公的機関が発表した統計シートから数字や単位だけが消え去る不具合が報告されました。関係者は「数字の悪魔」の関与を疑っています。',
      category: 'science',
      source: 'DAILY PULSE 科学部',
      minutesAgo: 131,
    },
  },
  {
    id: 'border',
    name: '国境の悪魔',
    concept: '国名・政府',
    subtitle: '地図の境界線から滲み出た紙片の魔物',
    tier: 'daily',
    danger: 2,
    words: ['日本', '東京', '米国', 'アメリカ', '中国', '欧州', '世界', '国内', '海外', '政府', '首相', '大統領', '市', '県'],
    maxHp: 90,
    atk: 12,
    armor: 0.1,
    speed: 0.96,
    skills: [
      { id: 'bd-wall', name: '境界スライス', telegraphSec: 0.8, damage: 13, visual: 'slash' },
    ],
    counters: [],
    colorPrimary: '#14b8a6',
    colorSecondary: '#99f6e4',
    silhouette: 'border',
    news: {
      title: '古地図の展示室で境界線が動く怪異、「国境の悪魔」が出没との情報',
      summary: '世界地図から国名や首都の名前が薄く消えかかる不可解な現象が確認された。',
      body: '国際会議場近くの資料館で、展示されていた地図の輪郭がひとりでに蠢く現象が報告されました。国名や政府といった言葉がニュースから消える前兆かもしれません。',
      category: 'world',
      source: 'DAILY PULSE 国際部',
      minutesAgo: 145,
    },
  },
  {
    id: 'ice',
    name: '氷の悪魔',
    concept: '氷・寒気',
    subtitle: '白い霜をまき散らす結晶の小悪魔',
    tier: 'daily',
    danger: 1,
    words: ['氷', '雪', '大雪', '寒波', '気温', '冷', '寒', '冬', '凍'],
    maxHp: 76,
    atk: 11,
    armor: 0.08,
    speed: 1.0,
    skills: [
      { id: 'ice-lance', name: 'つらら弾', telegraphSec: 0.75, damage: 12, visual: 'slash' },
    ],
    counters: [],
    colorPrimary: '#60a5fa',
    colorSecondary: '#e0f2fe',
    silhouette: 'ice',
    news: {
      title: '地下街の自動ドアが突然真っ白に凍結、「氷の悪魔」が通過か',
      summary: '暖房の効いた通路で一瞬だけ気温が氷点下に急落。小さな氷晶の影が目撃された。',
      body: '駅直結の地下通路で、ガラスや床が数メートルにわたって薄く凍結する現象が発生。居合わせた通行人が小さな「氷の悪魔」を見かけたといいます。',
      category: 'society',
      source: 'DAILY PULSE 街角トピック',
      minutesAgo: 162,
    },
  },
  {
    id: 'key',
    name: '鍵の悪魔',
    concept: '鍵・規制',
    subtitle: '古びた南京錠を鳴らす小悪魔',
    tier: 'daily',
    danger: 1,
    words: ['鍵', '扉', '封鎖', '閉鎖', '規制', '制限', '対策', '禁止', '安全'],
    maxHp: 80,
    atk: 11,
    armor: 0.12,
    speed: 0.95,
    skills: [
      { id: 'key-lock', name: '施錠クラッシュ', telegraphSec: 0.82, damage: 13, visual: 'lock' },
    ],
    counters: [],
    colorPrimary: '#a78bfa',
    colorSecondary: '#ddd6fe',
    silhouette: 'key',
    news: {
      title: 'コインロッカーが一斉に施錠・解錠を繰り返す怪現象、「鍵の悪魔」の悪戯か',
      summary: '駅構内で金属音が鳴り響き、複数の扉が開かなくなる一時的トラブルが発生。',
      body: 'ターミナル駅のロッカー付近で、鍵穴から黒い煙が立ち上る現象が確認されました。規制や安全といった言葉を司る「鍵の悪魔」の仕業とみられます。',
      category: 'anomaly',
      source: 'DAILY PULSE 異変デスク',
      minutesAgo: 180,
    },
  },
]

export const DEVIL_MAP: ReadonlyMap<string, DevilSpec> = new Map(DEVILS.map((d) => [d.id, d]))

export function getDevilById(id: string): DevilSpec | undefined {
  return DEVIL_MAP.get(id)
}
