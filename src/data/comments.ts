import type { NewsArticle } from '../data/fallbackNews'

export interface ArticleComment {
  id: string
  author: string
  timeLabel: string
  likes: number
  text: string
}

const DEVIL_ARTICLE_COMMENTS: Record<string, ArticleComment[]> = {
  'devil-news-bomb': [
    {
      id: 'c-bomb-1',
      author: '湾岸夜勤ドライバー',
      timeLabel: '6分前',
      likes: 42,
      text: 'さっき第4埠頭の横を通ったけど、火の気がないのに火薬の匂いと熱い爆風が押し寄せて怖かった。鉄の破片まで飛んでいたぞ。',
    },
    {
      id: 'c-bomb-2',
      author: '防災マニア',
      timeLabel: '4分前',
      likes: 19,
      text: '老朽化した倉庫のガス漏れにしては不自然すぎる。導火線みたいな燃え殻が残ってるのが余計に不気味だ。',
    },
    {
      id: 'c-bomb-3',
      author: '匿名市民',
      timeLabel: '2分前',
      likes: 8,
      text: 'ただの爆弾か爆発物の不法投棄じゃないの？ でも警察がやけにピリピリして周囲を封鎖してるんだよな。',
    },
  ],
  'devil-news-typhoon': [
    {
      id: 'c-typ-1',
      author: '港町在住',
      timeLabel: '18分前',
      likes: 37,
      text: 'さっきから同じ海の上だけ台風みたいに真っ黒な雲がぐるぐる回ってる。普通の嵐ならもう東に抜けてる時間なのに。',
    },
    {
      id: 'c-typ-2',
      author: '気象ウォッチャー',
      timeLabel: '12分前',
      likes: 21,
      text: '雨と雷の量が異常すぎる。誰かが低気圧をその場に縛り付けているような不自然さがある。',
    },
    {
      id: 'c-typ-3',
      author: '漁協関係者',
      timeLabel: '7分前',
      likes: 11,
      text: '防波堤を越える波と突風が止まらない。早く抜けてくれないと船を出せない。',
    },
  ],
  'devil-news-surveillance': [
    {
      id: 'c-surv-1',
      author: '新宿乗り換え民',
      timeLabel: '28分前',
      likes: 64,
      text: '今朝改札を出たら天井のカメラが全部こっちを向いて動いてた。スマホの画面まで一瞬勝手に点いて鳥肌が立った。',
    },
    {
      id: 'c-surv-2',
      author: 'セキュリティ技術者',
      timeLabel: '19分前',
      likes: 29,
      text: '配線を抜いてもレンズの駆動音が止まらないって、もうソフトウェアのバグじゃ説明つかないよね。',
    },
    {
      id: 'c-surv-3',
      author: '都市伝説好き',
      timeLabel: '10分前',
      likes: 15,
      text: '最近どこへ行っても視線を感じると思ってた。監視網そのものが化け物になったとか？',
    },
  ],
  'devil-news-gunpowder': [
    {
      id: 'c-gp-1',
      author: '近所の散歩人',
      timeLabel: '11分前',
      likes: 22,
      text: '先週からあそこの窓の奥で炎がチラチラ見えてた。火薬の匂いが風に乗ってここまで漂ってくる。',
    },
    {
      id: 'c-gp-2',
      author: '通りすがり',
      timeLabel: '5分前',
      likes: 9,
      text: '昔の花火工場なら残留物が自然発火することもありそうだけど、毎日同じ時刻に燃えるのは変だよな。',
    },
  ],
  'devil-news-fuse': [
    {
      id: 'c-fuse-1',
      author: 'インフラ点検OB',
      timeLabel: '14分前',
      likes: 31,
      text: '配線が勝手に這い回るなんて見たことも聞いたこともない。チリチリ燃える音が聞こえたってのがやばい。',
    },
    {
      id: 'c-fuse-2',
      author: '深夜のネット民',
      timeLabel: '6分前',
      likes: 14,
      text: 'どうせフェイク動画でしょ…と思ったけど、共同溝の立入禁止が出てるなら本物かも。',
    },
  ],
  'devil-news-steel': [
    {
      id: 'c-st-1',
      author: '湾岸クレーン乗り',
      timeLabel: '21分前',
      likes: 27,
      text: '数十トンの鉄骨が一晩で直立してたとか冗談だろ。鉄の塊が自分で歩いて積み上がったとしか思えない。',
    },
    {
      id: 'c-st-2',
      author: '建築志望',
      timeLabel: '13分前',
      likes: 10,
      text: '金属探知機も狂ったって聞いた。強い磁気異常でも起きてるのかな。',
    },
  ],
  'devil-news-rain': [
    {
      id: 'c-rain-1',
      author: '商店街のパン屋',
      timeLabel: '25分前',
      likes: 34,
      text: '店の前だけ朝から土砂降りで一歩外に出たら快晴なの、本当に意味が分からない。上にある雨雲こっち見てない？',
    },
    {
      id: 'c-rain-2',
      author: '天気好き',
      timeLabel: '14分前',
      likes: 12,
      text: '局地的な豪雨にしても半径50メートル限定は異常気象の域を超えてる。',
    },
  ],
  'devil-news-thunder': [
    {
      id: 'c-th-1',
      author: '郊外住民',
      timeLabel: '33分前',
      likes: 26,
      text: '雲一つないのに変電所の鉄塔からバチバチ青い稲妻が飛んでた。スマホの充電が一瞬で0％になった。',
    },
    {
      id: 'c-th-2',
      author: '電気工事士',
      timeLabel: '20分前',
      likes: 17,
      text: 'あの波形は自然の雷じゃない。電気そのものが鉄塔を住処にしてるみたいだ。',
    },
  ],
  'devil-news-lens': [
    {
      id: 'c-lens-1',
      author: '展示会スタッフ',
      timeLabel: '38分前',
      likes: 29,
      text: 'ガラスケースの鏡に映る自分の目が一つ増えて見えた気がして早退した。レンズの多面体みたいな影があった。',
    },
    {
      id: 'c-lens-2',
      author: 'カメラ趣味',
      timeLabel: '24分前',
      likes: 11,
      text: 'ただの多重反射なら角度を変えれば消えるはずなのに、どこから見ても同じ廊下が映るのは怖い。',
    },
  ],
  'devil-news-signal': [
    {
      id: 'c-sig-1',
      author: '電波塔の近く',
      timeLabel: '41分前',
      likes: 33,
      text: '圏外なのにスマホの通知が鳴り止まなくてバッテリーが熱い。意味不明な電波の波形が送られてくる。',
    },
    {
      id: 'c-sig-2',
      author: '無線オタク',
      timeLabel: '27分前',
      likes: 16,
      text: '全キャリアの回線が同時に同じ帯域で潰されるのは異常事態だよ。',
    },
  ],
  'devil-news-socks': [
    {
      id: 'c-socks-1',
      author: '一人暮らし学生',
      timeLabel: '14分前',
      likes: 38,
      text: 'うわ、俺も先週あそこのコインランドリーで右足の靴下だけ消えた！ 絶対に乾燥機の奥に何か棲んでる。',
    },
    {
      id: 'c-socks-2',
      author: '洗濯係',
      timeLabel: '7分前',
      likes: 15,
      text: '靴下が片方なくなるのなんてあるあるでしょ…と思ってたけど、全員右足だけ消えるのはちょっと怖い。',
    },
  ],
  'devil-news-umbrella': [
    {
      id: 'c-umb-1',
      author: '朝ラン市民',
      timeLabel: '19分前',
      likes: 44,
      text: '早朝に公園を走ったら、ビニール傘が50本きれいに丸く立ってて本当にビビった。あれ人間の仕業じゃないよ。',
    },
    {
      id: 'c-umb-2',
      author: 'コンビニ常連',
      timeLabel: '9分前',
      likes: 13,
      text: '俺の透明傘もそこに混ざってそう。取りに行こうかな……。',
    },
  ],
  'devil-news-stairs': [
    {
      id: 'c-st-new-1',
      author: '地元高校生',
      timeLabel: '22分前',
      likes: 51,
      text: '部活帰りに友達と数えたら本当に25段あったのに、翌朝は24段だった。夕方の歩道橋だけ段が増える。',
    },
    {
      id: 'c-st-new-2',
      author: '建築士',
      timeLabel: '11分前',
      likes: 18,
      text: '物理的に階段が増えるわけがないけど、同じ段で全員が踏み外すなら何かしら怪異めいた現象かもな。',
    },
  ],
  'devil-news-elevator': [
    {
      id: 'c-el-1',
      author: 'ビル清掃員',
      timeLabel: '30分前',
      likes: 47,
      text: '誰もいない4階で扉が開いた瞬間、冷たい風と一緒に重量計の数字がポンと跳ね上がるんだよな……。',
    },
    {
      id: 'c-el-2',
      author: '残業会社員',
      timeLabel: '16分前',
      likes: 22,
      text: '昨日そのビルで階段使って降りたわ。エレベーターだけは勘弁してほしい。',
    },
  ],
  'devil-news-shadow': [
    {
      id: 'c-sh-1',
      author: '犬の散歩中',
      timeLabel: '40分前',
      likes: 35,
      text: '動画見て半信半疑で行ったけど、立ち止まったのに自分の影だけ一歩前へ歩いてマジで走って逃げた。',
    },
    {
      id: 'c-sh-2',
      author: '写真部',
      timeLabel: '25分前',
      likes: 14,
      text: 'LED街灯のちらつきとスマホのシャッター速度じゃ説明できない動き方してるんだよなあ。',
    },
  ],
}

const WORLD_RIPPLE_COMMENTS: ArticleComment[] = [
  {
    id: 'c-rip-1',
    author: '通りすがりの市民',
    timeLabel: '3分前',
    likes: 41,
    text: '言われてみれば昔からこれが普通だったような気もするし、何か大切なものを忘れているような気もして頭が痛い。',
  },
  {
    id: 'c-rip-2',
    author: '深夜の読者',
    timeLabel: '1分前',
    likes: 18,
    text: '昨日のニュースと今日の常識が噛み合っていないのに、誰も不思議がらないのが一番怖い。',
  },
]

const CATEGORY_COMMENT_POOLS: Record<string, ArticleComment[]> = {
  economy: [
    {
      id: 'c-eco-1',
      author: '個人投資家',
      timeLabel: '12分前',
      likes: 31,
      text: '物価と円相場の振れ幅が大きすぎて、来月の予算計画がまったく立てられない。市場の説明をもっと丁寧にしてほしい。',
    },
    {
      id: 'c-eco-2',
      author: '中小企業勤務',
      timeLabel: '8分前',
      likes: 24,
      text: '値上げばかり続いて給料が追いつかない。政府の会見も毎回同じ言葉ばかりで実感が湧かないよ。',
    },
    {
      id: 'c-eco-3',
      author: '通りすがり',
      timeLabel: '4分前',
      likes: 9,
      text: '株価より日々の生活費と電気代がどうなるかが一番気になる。',
    },
  ],
  society: [
    {
      id: 'c-soc-1',
      author: '通勤利用者',
      timeLabel: '16分前',
      likes: 28,
      text: '鉄道や道路の安全対策は大事だけど、天候や気温の急変が増えているので早めの発表をお願いしたい。',
    },
    {
      id: 'c-soc-2',
      author: '地元住民',
      timeLabel: '9分前',
      likes: 15,
      text: '最近のニュースは突発的な火災や停電が多くて、家でも非常用の水や電池を見直すことにした。',
    },
    {
      id: 'c-soc-3',
      author: '防災担当',
      timeLabel: '3分前',
      likes: 7,
      text: '現場の安全確認をしている作業員の方々には本当に頭が下がる。',
    },
  ],
  science: [
    {
      id: 'c-sci-1',
      author: 'エンジニア',
      timeLabel: '22分前',
      likes: 39,
      text: 'AIと通信データの連携は災害時の切り札になると思う。回線が途切れても映像や音声が届く仕組みは心強い。',
    },
    {
      id: 'c-sci-2',
      author: '科学ファン',
      timeLabel: '11分前',
      likes: 17,
      text: 'レンズや衛星の性能がここまで上がっているとは驚いた。一般公開されるデータも見てみたい。',
    },
  ],
  world: [
    {
      id: 'c-wld-1',
      author: '国際情勢ウォッチャー',
      timeLabel: '27分前',
      likes: 23,
      text: '米国と欧州と日本で温度差はあるけど、AIや監視カメラの安全ルール作りは避けて通れない課題だね。',
    },
    {
      id: 'c-wld-2',
      author: '海外在住者',
      timeLabel: '15分前',
      likes: 12,
      text: '国境を越えてデータがやり取りされる時代だから、一国だけの規制では限界がある。',
    },
  ],
  occult: [
    {
      id: 'c-occ-1',
      author: '月刊ムー愛読者',
      timeLabel: '19分前',
      likes: 45,
      text: '満月や古代遺跡の話はロマンがあって面白い！ 専門家の科学的な説明があっても「もしかしたら本当に…」って思っちゃう。',
    },
    {
      id: 'c-occ-2',
      author: '懐疑派の読者',
      timeLabel: '12分前',
      likes: 26,
      text: 'どうせカメラのレンズの反射や錯覚、地下水の音でしょ。最近こういうオカルトや怪異系の記事が増えすぎじゃない？',
    },
    {
      id: 'c-occ-3',
      author: '夜更かし民',
      timeLabel: '5分前',
      likes: 14,
      text: 'でもこういう話題の中に本当にヤバい現象が紛れてたら怖いよな……。',
    },
  ],
  top: [
    {
      id: 'c-top-1',
      author: 'ニュース好き',
      timeLabel: '10分前',
      likes: 20,
      text: '今日のトップ記事はどれも社会への影響が大きそうだ。続報も追いかけていきたい。',
    },
    {
      id: 'c-top-2',
      author: '会社員',
      timeLabel: '5分前',
      likes: 11,
      text: '朝と夜で状況がころころ変わるから、こまめに紙面を確認するようにしてる。',
    },
  ],
}

export function getCommentsForArticle(article: NewsArticle): ArticleComment[] {
  if (article.devilId && DEVIL_ARTICLE_COMMENTS[article.id]) {
    return DEVIL_ARTICLE_COMMENTS[article.id]
  }
  if (article.kind === 'world_ripple') {
    return WORLD_RIPPLE_COMMENTS
  }
  const pool = CATEGORY_COMMENT_POOLS[article.category] ?? CATEGORY_COMMENT_POOLS.top
  return pool
}
