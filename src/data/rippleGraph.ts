import type { NewsCategory } from './devils'
import type { NewsArticle } from './fallbackNews'

export type UiRippleEffect =
  | 'monochrome-paper'
  | 'hide-numbers'
  | 'shuffle-time'
  | 'drop-economy-tab'
  | 'drop-world-tab'
  | 'mute-quotes'

export type BattleRippleEffect =
  | 'weaken-steel-blade'
  | 'hide-hp-nums'
  | 'monochrome-arena'
  | 'unstable-clock'

export interface RewriteRule {
  from: string
  to: string
}

export interface WorldHeadlineTemplate {
  id: string
  title: string
  summary: string
  body: string
  category: NewsCategory
  source: string
}

export interface RippleRule {
  key: string
  conceptLabel: string
  cascadeWords: string[]
  rewrites: RewriteRule[]
  fearDeltas: Record<string, number>
  uiEffects: UiRippleEffect[]
  battleEffects: BattleRippleEffect[]
  worldHeadline?: WorldHeadlineTemplate
}

export const UI_EFFECT_LABELS: Record<UiRippleEffect, string> = {
  'monochrome-paper': '紙面全体が「印刷新聞モード」へ退化（更新→号外配達）',
  'hide-numbers': '紙面の統計・語彙欠損％・バトルHP数値が消失',
  'shuffle-time': '記事の時系列順序が崩壊し、カウントダウンが判別不能に',
  'drop-economy-tab': '「経済」カテゴリが紙面上で欠損状態に',
  'drop-world-tab': '「国際」カテゴリが紙面上で欠損状態に',
  'mute-quotes': '記事・コメント欄の発言カギカッコ内が無言化',
}

export const BATTLE_EFFECT_LABELS: Record<BattleRippleEffect, string> = {
  'weaken-steel-blade': '【鉄】消失の副作用：ギアソー通常切断 -20%（弱点語は貫通）',
  'hide-hp-nums': '【数字】消失の副作用：敵味方のHP・FEAR・ダメージ数値が「???」化',
  'monochrome-arena': '【鏡・レンズ】消失の副作用：戦場がモノクロ視界化',
  'unstable-clock': '【時間】消失の副作用：流れる言葉の速度テンポが不規則に揺らぐ',
}

export const RIPPLE_RULES: RippleRule[] = [
  // =========================================================
  // 大悪魔（3種）
  // =========================================================
  {
    key: 'bomb',
    conceptLabel: '爆弾',
    cascadeWords: ['不発弾', '地雷', 'ミサイル', '砲弾', '炸薬', '衝撃波', '爆薬'],
    rewrites: [
      { from: '爆薬', to: '用途不明の黒い塊' },
      { from: '衝撃波', to: '不自然な空気の揺れ' },
    ],
    fearDeltas: {
      戦争: -15,
      テロ: -16,
      火薬: -12,
      闇: 10,
    },
    uiEffects: [],
    battleEffects: [],
    worldHeadline: {
      id: 'ripple-news-bomb',
      title: '【世界改変号外】歴史上の紛争記録から「爆撃」の記述が消滅、専門家が困惑',
      summary: '博物館の資料や過去の報道アーカイブで、特定の破壊手段に関する項目が白紙化あるいは意味の通らない記述へ書き換わっている。',
      body: '各国の歴史アーカイブや公的記録の中で、「火薬を詰めて破裂させる兵器」という概念そのものが抜け落ちたような奇妙な改変が報告された。\n\n資料館の職員は「昨日まで展示していた兵器模型の解説文が、ただ『鉄の容器』としか読めなくなっている。そもそもなぜそんな重い金属の塊を作ったのか、誰も思い出せない」と話している。',
      category: 'world',
      source: 'DAILY PULSE 号外班',
    },
  },
  {
    key: 'typhoon',
    conceptLabel: '台風・嵐',
    cascadeWords: ['低気圧', '高波', '防波堤', '警報', '避難', '気象庁', '気象台'],
    rewrites: [
      { from: '低気圧', to: '動かない空気の輪' },
      { from: '防災', to: '空への祈り' },
    ],
    fearDeltas: {
      地震: 10,
      火災: 10,
    },
    uiEffects: [],
    battleEffects: [],
    worldHeadline: {
      id: 'ripple-news-typhoon',
      title: '【世界改変号外】太平洋の気象図から「渦」の記号が消滅、穏やかな海面のみ続く',
      summary: '気象レーダーに巨大な積乱雲の渦が映らなくなった一方、漁師たちの間では「なぜ海岸にこんな高い壁を作ったのか」という疑問が広がる。',
      body: '気象台の観測画面から、季節ごとに接近していた巨大な渦の記録が消え去った。空には時折雲が浮かぶものの、街を襲うような激しい風の記憶は薄れつつある。\n\n沿岸部の住民からは「港に並んでいる巨大なコンクリートの壁が、一体何を防ぐためのものだったのか思い出せない」という戸惑いの声が上がっている。',
      category: 'society',
      source: 'DAILY PULSE 号外班',
    },
  },
  {
    key: 'surveillance',
    conceptLabel: '監視・報道',
    cascadeWords: ['防犯カメラ', '顔認証', '観測網', 'センサー', '追跡システム', '記録'],
    rewrites: [
      { from: '防犯カメラ', to: '壁に付いた無意味な箱' },
      { from: '観測網', to: '誰の目でもない装置群' },
    ],
    fearDeltas: {
      闇: 16,
      怪異: 14,
      幽霊: 12,
    },
    uiEffects: [],
    battleEffects: [],
    worldHeadline: {
      id: 'ripple-news-surveillance',
      title: '【世界改変号外】街中の天井に並ぶ「謎の小箱」が話題、誰に見られている感覚も消える',
      summary: '駅の構内や交差点に設置された黒い機器の用途が忘れ去られ、同時に深夜の路地裏では不可解な気配が増えたとの声も。',
      body: '都心の駅や商店街の天井に取り付けられている無数の小箱について、「あれは何の飾りなのか」と首をかしげる通勤客が急増している。\n\n街から視線と記録の概念が薄れたことで安心感を覚える市民がいる一方、オカルト愛好家の間では「誰も見張らなくなった暗闇で、別の何かが動きやすくなったのではないか」と囁かれている。',
      category: 'occult',
      source: 'DAILY PULSE 号外班',
    },
  },

  // =========================================================
  // 弱点関連の悪魔（7種）
  // =========================================================
  {
    key: 'gunpowder',
    conceptLabel: '火薬・炎',
    cascadeWords: ['花火', '消防', '消防庁', '暖房', '調理', '煙', '焦げ', '焼く', '可燃物', '硝煙', '火柱'],
    rewrites: [
      { from: '消防庁', to: '水を運ぶ庁' },
      { from: '消防', to: '水まき隊' },
      { from: '暖房', to: '用途不明の送風機' },
      { from: '花火', to: '夜空の絵の具' },
    ],
    fearDeltas: {
      爆弾: -18,
      氷: 14,
      寒波: 14,
      闇: 12,
    },
    uiEffects: [],
    battleEffects: [],
    worldHeadline: {
      id: 'ripple-news-gunpowder',
      title: '【世界改変号外】冷たい食事が当たり前に？ 飲食店から「加熱調理」の記憶が消失',
      summary: 'キッチンのコンロや赤い緊急車両の用途を思い出せない人が続出。夜間の街はこれまでになく冷え込んでいる。',
      body: '都内の飲食店街で、調理器具を前に立ち尽くす料理人が相次いでいる。「食材を温めていたはずの方法がどうしても思い出せない」「冷たいまま食べるのが昔から普通だった気がする」と語る店員も少なくない。\n\n街を走る赤い大型車両についても「大量の水を運ぶ車」としてしか認識されず、冬場の寒さに対する人々の恐怖が高まりつつある。',
      category: 'society',
      source: 'DAILY PULSE 号外班',
    },
  },
  {
    key: 'fuse',
    conceptLabel: '導火線・線',
    cascadeWords: ['ケーブル', 'ロープ', '糸', '綱', '輪郭線', '境界線'],
    rewrites: [
      { from: 'ケーブル', to: 'つなぎ目のない隙間' },
      { from: 'ロープ', to: 'ほどけた繊維の束' },
    ],
    fearDeltas: {
      爆弾: -14,
      孤立: 12,
    },
    uiEffects: [],
    battleEffects: [],
  },
  {
    key: 'steel',
    conceptLabel: '鉄・金属',
    cascadeWords: ['シャッター', '鉄塔', 'クレーン', '釘', '工具', '鋼材', '鉄骨', '金属パネル', '鉄パイプ'],
    rewrites: [
      { from: '鉄骨', to: '脆い石組み' },
      { from: 'シャッター', to: '薄い木の板' },
      { from: '鉄塔', to: 'そびえる木柱' },
    ],
    fearDeltas: {
      爆弾: -16,
      地震: 16,
    },
    uiEffects: [],
    battleEffects: ['weaken-steel-blade'],
    worldHeadline: {
      id: 'ripple-news-steel',
      title: '【世界改変号外】高層ビルや橋が次々と石造りへ？ 街から硬質な輝きが消滅',
      summary: '商店街の入り口には木の板戸が並び、建設現場の巨大な重機は目的を失って静止している。',
      body: '都心のオフィス街を見上げた通行人から「建物の骨組みが昔から石と木材だったように思える」との声が増えている。強度を失った構造物への不安から、地震への警戒感がこれまで以上に高まっている。\n\nまた、概念伐採者「顎刃」が振るう回転歯刃も硬度を失い、戦闘では生身の「噛みつき」による突破が重要になりつつある。',
      category: 'economy',
      source: 'DAILY PULSE 号外班',
    },
  },
  {
    key: 'rain',
    conceptLabel: '雨・雲',
    cascadeWords: ['傘', '水蒸気', '洪水', '貯水池', 'ダム', '虹', 'しずく', '梅雨'],
    rewrites: [
      { from: '傘を差す', to: '謎の布棒を掲げる' },
      { from: '傘', to: '用途不明の布棒' },
    ],
    fearDeltas: {
      台風: -18,
      暴風: -18,
      火薬: 15,
      火災: 16,
      炎: 14,
      火: 14,
    },
    uiEffects: [],
    battleEffects: [],
    worldHeadline: {
      id: 'ripple-news-rain',
      title: '【世界改変号外】店頭に並ぶ「用途不明の布棒」　空から水が降る記憶が消滅',
      summary: '百貨店やコンビニの入り口に置かれた細長い道具について、客も店員も「なぜこれを売っているのか分からない」と首をひねる。',
      body: '駅構内の売店や商業施設の入り口に並んでいる折りたたみ式の布と骨組みの道具が、SNSで「謎の古代遺物みたいだ」と話題になっている。\n\n一方で空が乾ききったことで街全体の乾燥が進み、各地で火災や発火現象への恐怖度が急激に上昇している。',
      category: 'society',
      source: 'DAILY PULSE 号外班',
    },
  },
  {
    key: 'thunder',
    conceptLabel: '雷・電気',
    cascadeWords: ['スマホ', 'スマートフォン', 'パソコン', 'エレベーター', '信号機', '家電', 'バッテリー', '照明', '発電所', '送電網', '電子'],
    rewrites: [
      { from: 'スマートフォン', to: '用途不明の黒いガラス板' },
      { from: 'スマホ', to: '黒いガラス板' },
      { from: '発電所', to: '巨大な無音の箱' },
      { from: '信号機', to: '色のつかない鉄柱' },
    ],
    fearDeltas: {
      闇: 24,
      幽霊: 16,
      怪異: 14,
      台風: -15,
      監視: -15,
    },
    uiEffects: ['monochrome-paper'],
    battleEffects: [],
    worldHeadline: {
      id: 'ripple-news-thunder',
      title: '【世界改変号外】街中の「黒いガラス板」がただの文鎮に、夜の暗闇への恐怖が急増',
      summary: '手元の端末も街灯も光を失い、人々は印刷された紙の新聞だけを頼りに情報を追い始めている。',
      body: '都市部で人々がポケットに入れて持ち歩いていた光沢のある長方形の板が、一斉に「何も映らないただの黒いガラス板」として認識されるようになった。\n\n街灯やネオンが消えた夜の街は底知れない暗闇に包まれ、各地の怪異・心霊に関する恐怖度（FEAR）が跳ね上がっている。情報発信も印刷新聞のようなモノクロ紙面へと退化した。',
      category: 'science',
      source: 'DAILY PULSE 号外班',
    },
  },
  {
    key: 'lens',
    conceptLabel: '鏡・レンズ',
    cascadeWords: ['望遠鏡', 'メガネ', '眼鏡', 'モニター', '写真', '撮影', '双眼鏡'],
    rewrites: [
      { from: '望遠鏡', to: '暗い金属の筒' },
      { from: '防犯カメラ', to: '壁の黒い小箱' },
    ],
    fearDeltas: {
      監視: -18,
      闇: 14,
      幽霊: 12,
    },
    uiEffects: ['monochrome-paper'],
    battleEffects: ['monochrome-arena'],
  },
  {
    key: 'signal',
    conceptLabel: '電波・通信',
    cascadeWords: ['Wi-Fi', '基地局', '通知', 'オンライン', 'サイト', '動画', '圏外', 'SNS'],
    rewrites: [
      { from: 'SNS', to: '街角の張り紙' },
      { from: 'オンライン', to: '紙面の向こう' },
    ],
    fearDeltas: {
      監視: -16,
      孤立: 18,
      闇: 12,
    },
    uiEffects: ['monochrome-paper'],
    battleEffects: [],
    worldHeadline: {
      id: 'ripple-news-signal',
      title: '【世界改変号外】遠方の出来事を知る手段が「張り紙と伝書鳩」のみに、情報の孤立進む',
      summary: '見えない波で文字や映像を飛ばす発想そのものが失われ、各地のニュースは人手を介した紙の束で運ばれている。',
      body: 'ビルの屋上に立つ無数のアンテナを見ても、技術者ですら「鳥の止まり木にしては高すぎる」としか説明できなくなった。\n\n離れた町同士がリアルタイムに連絡を取り合う手段が消滅したことで、社会全体で「孤立」や「暗闇」に対する不安が強まっている。',
      category: 'science',
      source: 'DAILY PULSE 号外班',
    },
  },

  // =========================================================
  // 日常の小悪魔（8種）
  // =========================================================
  {
    key: 'coin',
    conceptLabel: 'お金・経済',
    cascadeWords: ['銀行', '証券', '投資', '給料', '賃金', '自販機', '釣銭', '小銭', '為替', 'ホテル'],
    rewrites: [
      { from: '金融市場', to: '物々交換の広場' },
      { from: '株式市場', to: '謎の交換所' },
      { from: '証券取引所', to: '紙片の集積場' },
    ],
    fearDeltas: {
      税金: -12,
      物価: -12,
    },
    uiEffects: ['drop-economy-tab'],
    battleEffects: [],
    worldHeadline: {
      id: 'ripple-news-coin',
      title: '【世界改変号外】財布の中の「模様入りの紙切れ」に困惑、街の取引が物々交換へ',
      summary: '経済ニュースの欄が意味をなさなくなり、商店街では野菜と日用品を直接交換する光景が広がっている。',
      body: '市民のポケットや財布に入っていた金属片や印刷された紙片について、「きれいなしおりだが何に使うのか分からない」という声が相次いでいる。\n\n経済カテゴリそのものがニュース紙面から欠落し、市場の話題はもっぱら物々交換のレートへと移りつつある。',
      category: 'economy',
      source: 'DAILY PULSE 号外班',
    },
  },
  {
    key: 'clock',
    conceptLabel: '時間・時計',
    cascadeWords: ['腕時計', '時計台', 'カレンダー', '締切', 'ダイヤ', 'スケジュール', '時刻'],
    rewrites: [
      { from: '腕時計', to: '針のない丸い飾り' },
      { from: '時計台', to: '白い円盤の塔' },
    ],
    fearDeltas: {
      締切: -20,
      試験: -10,
    },
    uiEffects: ['shuffle-time'],
    battleEffects: ['unstable-clock'],
    worldHeadline: {
      id: 'ripple-news-clock',
      title: '【世界改変号外】「待ち合わせ」という習慣が消滅、記事の順序も前後し始める',
      summary: '駅前の白い円盤の塔を見上げても誰も意味を思い出せず、ニュースのタイムラインすら過去と現在が混ざり合っている。',
      body: '通勤や通学で「何時に集合する」という概念が社会から抜け落ち、人々はただ思い思いのタイミングで家を出るようになった。\n\nニュースサイト上の時系列も保たれなくなり、古い記事と新しい記事が入り乱れて表示される現象が続いている。',
      category: 'occult',
      source: 'DAILY PULSE 号外班',
    },
  },
  {
    key: 'wheel',
    conceptLabel: '車・交通',
    cascadeWords: ['タイヤ', 'ドライブレコーダー', 'ドラレコ', '交差点', '駅', 'ホーム', '除雪車', '渋滞'],
    rewrites: [
      { from: '高速道路', to: '誰も歩かない広い舗装路' },
      { from: '新幹線', to: '長い金属の通路' },
    ],
    fearDeltas: {
      事故: -14,
      孤立: 14,
    },
    uiEffects: [],
    battleEffects: [],
    worldHeadline: {
      id: 'ripple-news-wheel',
      title: '【世界改変号外】日本中の道路が「巨大な徒歩専用広場」に、丸く回る道具が消滅',
      summary: 'アスファルトの広い道を見て「散歩するには広すぎる」と不思議がる市民が増え、遠方への移動が困難になっている。',
      body: '都市と都市を結んでいた細長い舗装路から回転する乗り物が消え、人々は徒歩で移動するようになった。\n\n事故は激減したものの、物流や医療の連携が途絶え、地方の「孤立」への恐怖がじわじわと広がっている。',
      category: 'society',
      source: 'DAILY PULSE 号外班',
    },
  },
  {
    key: 'voice',
    conceptLabel: '声・発言',
    cascadeWords: ['通話', 'ラジオ', '音楽', 'マイク', 'スピーカー', '演説', '歓声', 'ささやき'],
    rewrites: [
      { from: '記者会見', to: '無言の登壇' },
      { from: '会見', to: '無言の集まり' },
      { from: 'スピーカー', to: '音の鳴らない箱' },
    ],
    fearDeltas: {
      孤独: 18,
      怪異: 12,
    },
    uiEffects: ['mute-quotes'],
    battleEffects: [],
    worldHeadline: {
      id: 'ripple-news-voice',
      title: '【世界改変号外】無言の登壇が続く永田町、ニュースの「　」内もすべて沈黙へ',
      summary: '人々は身振り手振りと紙片のやり取りだけで意思を伝え合い、記事や読者コメント欄からも発話の中身が消えている。',
      body: '国会や記者会場の壇上に並んだ出席者たちが、誰ひとり喉を震わせることなく静かに紙を掲げて見つめ合う光景が報じられた。\n\nニュース記事の引用カギカッコの中身はすべて「（無言）」となり、街には不思議な静寂が満ちている。',
      category: 'society',
      source: 'DAILY PULSE 号外班',
    },
  },
  {
    key: 'number',
    conceptLabel: '数字・統計',
    cascadeWords: ['統計', 'グラフ', '平均', '倍率', '順位', '計算', 'キロ', 'メートル', 'ミリ'],
    rewrites: [
      { from: 'パーセント', to: 'どれくらいか' },
    ],
    fearDeltas: {},
    uiEffects: ['hide-numbers'],
    battleEffects: ['hide-hp-nums'],
    worldHeadline: {
      id: 'ripple-news-number',
      title: '【世界改変号外】値札も距離も「たくさん」「少し」の感覚表記に、HPすら読めない',
      summary: '紙面上の割合表示や図鑑の件数まで黒く塗りつぶされ、戦場でも感覚だけを頼りに刃を振るうしかない。',
      body: '学校の黒板や商店の値札からあらゆる計量単位と数値が抜け落ち、人々は「とても多い」「ほんのわずか」といった曖昧な感覚で暮らし始めた。\n\nニュースサイトの語彙欠損メーターやバトル画面の体力表示も数値を失い、バーの長さと手触りだけが頼りとなっている。',
      category: 'science',
      source: 'DAILY PULSE 号外班',
    },
  },
  {
    key: 'border',
    conceptLabel: '国名・政府',
    cascadeWords: ['自治体', '地図', '国際', '輸出', '輸入', '観光', '訪日', '代表団'],
    rewrites: [
      { from: '日本政府', to: 'どこかの集まり' },
      { from: '国際会議', to: '遠い人々の寄り合い' },
    ],
    fearDeltas: {
      戦争: -20,
    },
    uiEffects: ['drop-world-tab'],
    battleEffects: [],
  },
  {
    key: 'ice',
    conceptLabel: '氷・寒気',
    cascadeWords: ['霜', '氷点下', '氷床', '除雪', '冬用', '冷蔵庫'],
    rewrites: [
      { from: '冷蔵庫', to: 'ただの白い戸棚' },
    ],
    fearDeltas: {
      火薬: 10,
      炎: 10,
    },
    uiEffects: [],
    battleEffects: [],
  },
  {
    key: 'key',
    conceptLabel: '鍵・規制',
    cascadeWords: ['施錠', '解錠', 'コインロッカー', '警備', '防犯', '立ち入り', '保護'],
    rewrites: [],
    fearDeltas: {
      監視: 14,
      怪異: 12,
      幽霊: 10,
    },
    uiEffects: [],
    battleEffects: [],
  },

  // =========================================================
  // 雑魚悪魔（16種）の波及ルール
  // =========================================================
  {
    key: 'socks',
    conceptLabel: '靴下',
    cascadeWords: ['コインランドリー', '乾燥機', '足元', 'スニーカー', '素足'],
    rewrites: [
      { from: '靴下', to: '用途不明の小さな布袋' },
      { from: 'コインランドリー', to: '衣類を回す部屋' },
    ],
    fearDeltas: {},
    uiEffects: [],
    battleEffects: [],
  },
  {
    key: 'umbrella',
    conceptLabel: '傘',
    cascadeWords: ['傘立て', 'レインコート', '梅雨', '折りたたみ'],
    rewrites: [
      { from: 'ビニール傘', to: '透明な布棒' },
      { from: '傘立て', to: '棒を挿す謎の籠' },
    ],
    fearDeltas: { 雨: 8, 豪雨: 8 },
    uiEffects: [],
    battleEffects: [],
  },
  {
    key: 'stairs',
    conceptLabel: '階段',
    cascadeWords: ['手すり', '歩道橋', '踊り場', '段数', '転倒'],
    rewrites: [
      { from: '歩道橋', to: '宙に浮くコンクリート道' },
      { from: '階段', to: 'ギザギザの坂' },
    ],
    fearDeltas: { 高所: 10, エレベーター: 12 },
    uiEffects: [],
    battleEffects: [],
  },
  {
    key: 'alarm',
    conceptLabel: '目覚まし',
    cascadeWords: ['スヌーズ', '寝坊', '置き時計', '起床', '早朝'],
    rewrites: [
      { from: '目覚まし時計', to: '静かな枕元の飾り' },
    ],
    fearDeltas: { 締切: 10 },
    uiEffects: [],
    battleEffects: [],
  },
  {
    key: 'elevator',
    conceptLabel: 'エレベーター',
    cascadeWords: ['昇降機', 'フロア', 'テナント', '重量センサー'],
    rewrites: [
      { from: 'エレベーター', to: '上下に動く密室箱' },
    ],
    fearDeltas: { 階段: 10, 高所: 8 },
    uiEffects: [],
    battleEffects: [],
  },
  {
    key: 'mosquito',
    conceptLabel: '蚊',
    cascadeWords: ['殺虫剤', '虫除け', '羽音', 'かゆみ'],
    rewrites: [
      { from: '殺虫剤', to: '謎のスプレー缶' },
    ],
    fearDeltas: {},
    uiEffects: [],
    battleEffects: [],
  },
  {
    key: 'lostitem',
    conceptLabel: '忘れ物',
    cascadeWords: ['遺失物', '落とし物', '定期入れ', '名札'],
    rewrites: [
      { from: '遺失物センター', to: '持ち主のない品物の博物館' },
    ],
    fearDeltas: { 孤独: 8 },
    uiEffects: [],
    battleEffects: [],
  },
  {
    key: 'receipt',
    conceptLabel: 'レシート',
    cascadeWords: ['セルフレジ', 'レジ', 'ロール紙', '会計'],
    rewrites: [
      { from: 'レシート', to: '白い細長い紙切れ' },
    ],
    fearDeltas: {},
    uiEffects: [],
    battleEffects: [],
  },
  {
    key: 'trafficlight',
    conceptLabel: '信号',
    cascadeWords: ['横断歩道', '交差点', '交通管制', '点滅'],
    rewrites: [
      { from: '信号機', to: '三つの丸いガラス箱' },
      { from: '横断歩道', to: '白い縞模様の道' },
    ],
    fearDeltas: { 事故: 12, 渋滞: 10 },
    uiEffects: [],
    battleEffects: [],
  },
  {
    key: 'stamp',
    conceptLabel: 'ハンコ',
    cascadeWords: ['朱肉', '押印', '印鑑', '印章店', '決裁'],
    rewrites: [
      { from: '朱肉', to: '赤いスポンジ皿' },
    ],
    fearDeltas: {},
    uiEffects: [],
    battleEffects: [],
  },
  {
    key: 'cavity',
    conceptLabel: '虫歯',
    cascadeWords: ['歯科', '歯科医院', 'レントゲン', '奥歯', '歯医者'],
    rewrites: [
      { from: '歯科クリニック', to: '口の中を覗く白い部屋' },
    ],
    fearDeltas: {},
    uiEffects: [],
    battleEffects: [],
  },
  {
    key: 'trafficjam',
    conceptLabel: '渋滞',
    cascadeWords: ['ブレーキ', '車列', '国道', '高速道路'],
    rewrites: [
      { from: 'ノロノロ運転', to: '静かな行進' },
    ],
    fearDeltas: { 事故: -6 },
    uiEffects: [],
    battleEffects: [],
  },
  {
    key: 'crowdedtrain',
    conceptLabel: '満員電車',
    cascadeWords: ['つり革', '通勤路線', '終電', '改札', '乗客'],
    rewrites: [
      { from: 'つり革', to: '天井から垂れる白い輪' },
    ],
    fearDeltas: {},
    uiEffects: [],
    battleEffects: [],
  },
  {
    key: 'notification',
    conceptLabel: '通知',
    cascadeWords: ['未読', 'バッジ', '着信', 'ホーム画面'],
    rewrites: [
      { from: '通知バッジ', to: '意味のない赤い点' },
    ],
    fearDeltas: { 締切: -8 },
    uiEffects: [],
    battleEffects: [],
  },
  {
    key: 'shadow',
    conceptLabel: '影',
    cascadeWords: ['街灯', '日陰', 'シルエット', '人影'],
    rewrites: [
      { from: '自分の影', to: '足元の空白' },
    ],
    fearDeltas: { 闇: 14, 幽霊: 12 },
    uiEffects: [],
    battleEffects: [],
  },
  {
    key: 'deadline',
    conceptLabel: '締切',
    cascadeWords: ['納期', 'カレンダー', '予定', '赤丸', '編集部'],
    rewrites: [
      { from: 'カレンダー', to: '数字の並んだ飾り紙' },
    ],
    fearDeltas: { 時間: -8 },
    uiEffects: [],
    battleEffects: [],
  },
]

const RIPPLE_RULE_MAP: ReadonlyMap<string, RippleRule> = new Map(
  RIPPLE_RULES.map((r) => [r.key, r]),
)

export function getRippleRule(key: string): RippleRule | undefined {
  return RIPPLE_RULE_MAP.get(key)
}

export interface ActiveRippleState {
  cascadeWords: Map<string, { concept: string; key: string }> // lowerWord -> { concept, key }
  rewrites: Map<string, { to: string; concept: string; key: string }> // from -> rule
  uiEffects: Set<UiRippleEffect>
  battleEffects: Set<BattleRippleEffect>
  fearDeltas: Map<string, { delta: number; reasons: string[] }>
  worldHeadlines: Array<{ key: string; template: WorldHeadlineTemplate }>
}

export function collectActiveRippleState(
  eatenDevilIds: ReadonlySet<string>,
  _customWords: ReadonlySet<string> = new Set(),
  dynamicCascades: Readonly<Record<string, string[]>> = {},
): ActiveRippleState {
  const cascadeWords = new Map<string, { concept: string; key: string }>()
  const rewrites = new Map<string, { to: string; concept: string; key: string }>()
  const uiEffects = new Set<UiRippleEffect>()
  const battleEffects = new Set<BattleRippleEffect>()
  const fearDeltas = new Map<string, { delta: number; reasons: string[] }>()
  const worldHeadlines: Array<{ key: string; template: WorldHeadlineTemplate }> = []

  for (const id of eatenDevilIds) {
    const rule = RIPPLE_RULE_MAP.get(id)
    if (!rule) continue

    for (const cw of rule.cascadeWords) {
      if (cw) cascadeWords.set(cw.toLowerCase(), { concept: rule.conceptLabel, key: rule.key })
    }
    for (const rw of rule.rewrites) {
      if (rw.from && rw.to && !rewrites.has(rw.from)) {
        rewrites.set(rw.from, { to: rw.to, concept: rule.conceptLabel, key: rule.key })
      }
    }
    for (const ue of rule.uiEffects) uiEffects.add(ue)
    for (const be of rule.battleEffects) battleEffects.add(be)
    for (const [targetWord, delta] of Object.entries(rule.fearDeltas)) {
      const prev = fearDeltas.get(targetWord) ?? { delta: 0, reasons: [] }
      prev.delta += delta
      const sign = delta > 0 ? `+${delta}` : String(delta)
      prev.reasons.push(`「${rule.conceptLabel}」消失(${sign})`)
      fearDeltas.set(targetWord, prev)
    }
    if (rule.worldHeadline) {
      worldHeadlines.push({ key: rule.key, template: rule.worldHeadline })
    }
  }

  for (const [customWord, relList] of Object.entries(dynamicCascades)) {
    if (!Array.isArray(relList)) continue
    for (const rel of relList) {
      if (typeof rel === 'string' && rel.trim().length >= 2) {
        const lower = rel.trim().toLowerCase()
        if (!cascadeWords.has(lower)) {
          cascadeWords.set(lower, { concept: customWord, key: `custom:${customWord}` })
        }
      }
    }
  }

  return {
    cascadeWords,
    rewrites,
    uiEffects,
    battleEffects,
    fearDeltas,
    worldHeadlines,
  }
}

/**
 * 捕食直後にバトルリザルトへ表示する「波及レポート（連鎖ツリー）」の行リストを生成する。
 */
export function buildRippleSummaryLines(
  eatenKey: string,
  conceptLabel: string,
  articles: readonly NewsArticle[],
  dynamicWords: readonly string[] = [],
): string[] {
  const lines: string[] = []
  const rule = RIPPLE_RULE_MAP.get(eatenKey)

  const cascadeTargets = rule ? [...rule.cascadeWords] : [...dynamicWords]
  if (cascadeTargets.length > 0) {
    let cascadeHits = 0
    for (const art of articles) {
      const text = `${art.title}\n${art.summary}\n${art.body}`
      for (const w of cascadeTargets) {
        if (w && text.includes(w)) cascadeHits += 1
      }
    }
    const sample = cascadeTargets.slice(0, 4).join('・')
    lines.push(`├─ 連鎖消失：${sample} など（${cascadeHits} 件の記事に波及）`)
  }

  if (rule && rule.rewrites.length > 0) {
    let rewriteHits = 0
    for (const art of articles) {
      const text = `${art.title}\n${art.summary}\n${art.body}`
      for (const rw of rule.rewrites) {
        if (text.includes(rw.from)) rewriteHits += 1
      }
    }
    const first = rule.rewrites[0]
    lines.push(`├─ 辻褄合わせ改変：「${first.from}」→「${first.to}」（計 ${rewriteHits} 記事）`)
  }

  if (rule && rule.uiEffects.length > 0) {
    lines.push(`├─ 紙面・UI侵食：${UI_EFFECT_LABELS[rule.uiEffects[0]]}`)
  }

  if (rule && rule.battleEffects.length > 0) {
    lines.push(`├─ 戦闘への副作用：${BATTLE_EFFECT_LABELS[rule.battleEffects[0]]}`)
  }

  if (rule && Object.keys(rule.fearDeltas).length > 0) {
    const entries = Object.entries(rule.fearDeltas)
      .slice(0, 3)
      .map(([k, v]) => `「${k}」${v > 0 ? `+${v}` : v}`)
    lines.push(`├─ 恐怖度(FEAR)変動：${entries.join(' ／ ')}`)
  }

  if (rule?.worldHeadline) {
    lines.push(`└─ 世界改変号外を配信：「${rule.worldHeadline.title.replace('【世界改変号外】', '')}」`)
  } else if (lines.length > 0) {
    lines.push(`└─ 「${conceptLabel}」の欠落が世界の文脈を静かに歪め始めた`)
  }

  return lines
}
