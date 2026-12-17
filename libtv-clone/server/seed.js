/* 服务端种子数据：社区作品与分类 */
const works = [
  {
    id: 'w01',
    title: '六耳灵猴',
    author: '阿祥的AI故事',
    likes: 8,
    tag: '动漫游戏',
    duration: '02:14',
    cover: 'https://libtv-res.liblib.art/upload-images/1d04b39841f74d17a3b703283543aa54/upload-1797241312839-dayumy44.png?x-oss-process=image/resize,w_900,m_lfit/format,webp',
    avatar: 'https://liblibai-online.liblib.cloud/img/1d04b39841f74d17a3b703283543aa54/1f7087aad7c671a77e6bfba65a5631ce420fd2b136d207301e08e03e74c78c25.png?x-oss-process=image/resize,w_60,m_lfit/format,webp'
  },
  {
    id: 'w02',
    title: '梁祝-十八里相送',
    author: '蛋泥耳鹿',
    likes: 5,
    tag: '专业影视',
    duration: '03:06',
    cover: 'https://libtv-res.liblib.art/upload-images/8a5345fd412642959d0633b008fc3b16/4497e7fcc184b718cc2f350268dde54ed704d3e9.jpg?x-oss-process=image/resize,w_900,m_lfit/format,webp',
    avatar: 'https://liblibai-online.liblib.cloud/img/8a5345fd412642959d0633b008fc3b16/18ca178ce44406645f176e2a8eeafa972efd671eda6729fa37107c8555548c1c.JPG?x-oss-process=image/resize,w_60,m_lfit/format,webp'
  },
  {
    id: 'w03',
    title: '水线之上',
    author: 'MetaAI',
    likes: 2,
    tag: '精选画布',
    duration: '01:38',
    cover: 'https://libtv-res.liblib.art/upload-images/a902f1ddffda4048a532308d2f6e1efe/89cfad1506a81b7d753fa3238f224a5837eda2eb.jpg?x-oss-process=image/resize,w_900,m_lfit/format,webp',
    avatar: 'https://liblibai-online.liblib.cloud/img/a902f1ddffda4048a532308d2f6e1efe/107c69f26f8398644c683981153dd8238a001765cb5c60863ee4816bad67c980.jpg?x-oss-process=image/resize,w_60,m_lfit/format,webp'
  },
  {
    id: 'w04',
    title: '失落世界',
    author: '小眠',
    likes: 4,
    tag: '精选画布',
    duration: '02:52',
    cover: 'https://libtv-res.liblib.art/upload-images/475e4cb91419402697c21ea4ecf173d3/upload-1796351377445-76hyagei.jpg?x-oss-process=image/resize,w_900,m_lfit/format,webp',
    avatar: 'https://thirdwx.qlogo.cn/mmopen/vi_32/tAzFQ7tpvibahAPFr8DJly7SdFicFjJDbgEgTwW1AB3PflxJww3LlMxgmJ5dFkT7oiasVDub5rsDugN6qniaHZ2arw/132'
  },
  {
    id: 'w05',
    title: '高级影调香水广告',
    author: '油条',
    likes: 3,
    tag: '商业广告',
    duration: '00:45',
    cover: 'https://libtv-res.liblib.art/upload-images/e14ed7c37a3741d88e05fc61a441e265/71d5012085dce62bcdb0fbf57a949e990712f00c.png?x-oss-process=image/resize,w_900,m_lfit/format,webp',
    avatar: 'https://thirdwx.qlogo.cn/mmopen/vi_32/Q0j4TwGTfTJuekIOk7sCOJy8ibjicz14Yia9XcMZYpv6rLItRr5ZKZu6SVJ0sg44Bg6WX1Oibv8EkH26fAfDggpM4w/132'
  },
  {
    id: 'w06',
    title: '九宫山：李自成之死',
    author: '者行孙AIGC',
    likes: 12,
    tag: '专业影视',
    duration: '04:21',
    cover: 'https://libtv-res.liblib.art/upload-images/81ab1376a763465f9834c715dbf068a7/e500632cb815c0920186154dd796f9d3372a1f30.png?x-oss-process=image/resize,w_900,m_lfit/format,webp',
    avatar: 'https://liblibai-online.liblib.cloud/img/81ab1376a763465f9834c715dbf068a7/dd8e7615c8f0cc6c5f92a5345f648a8cb603fc2747834f97e0c0b73031a0d62c.png?x-oss-process=image/resize,w_60,m_lfit/format,webp'
  },
  {
    id: 'w07',
    title: '原创MV《为什么总下雨》',
    author: 'SansEverthing',
    likes: 6,
    tag: '全网爆款',
    duration: '03:33',
    cover: 'https://libtv-res.liblib.art/upload-images/c05df640db594cc4872800d99ea6e00d/54e949809137eb0f77f7ffb1d5ad5049f66bf578.png?x-oss-process=image/resize,w_900,m_lfit/format,webp',
    avatar: 'https://liblibai-online.liblib.cloud/img/c05df640db594cc4872800d99ea6e00d/b55ec16f8cabc9fef7100f7791a2a4358ac4a1dc63a889d1f1674bfcfb842eb1.jpg?x-oss-process=image/resize,w_60,m_lfit/format,webp'
  },
  {
    id: 'w08',
    title: 'AIGC电影《髓海之上·笑面》EP03',
    author: '蒙太神奇',
    likes: 26,
    tag: '专业影视',
    duration: '06:12',
    cover: 'https://libtv-res.liblib.art/upload-images/e3babff6d1484ad1aa25b9bcd8e45640/efc394a0bce94c1cb9852b0b9d5914ecaad80660.png?x-oss-process=image/resize,w_900,m_lfit/format,webp',
    avatar: 'https://liblibai-online.liblib.cloud/img/e3babff6d1484ad1aa25b9bcd8e45640/31d1d69405192e6f99ab75a6c755c46aec22b1b6c403068bf413109e9dd3a961.jpg?x-oss-process=image/resize,w_60,m_lfit/format,webp'
  },
  {
    id: 'w09',
    title: '《圣歌：潮声彼岸》「足跡をたどって」（循迹）',
    author: '梅比乌斯',
    likes: 21,
    tag: '精选画布',
    duration: '05:02',
    cover: 'https://libtv-res.liblib.art/upload-images/47835e66ae17414da1a1341eee44dd32/287f9c95a605a646bc891b17b42b6e5929c12679.png?x-oss-process=image/resize,w_900,m_lfit/format,webp',
    avatar: 'https://libtv-res.liblib.art/upload-images/47835e66ae17414da1a1341eee44dd32/ff87c8f20d4e93223f1e270782acab45307a9393.png?x-oss-process=image/resize,w_60,m_lfit/format,webp'
  },
  {
    id: 'w10',
    title: '军装',
    author: '冷月沉',
    likes: 59,
    tag: '教学教程',
    duration: '01:12',
    cover: 'https://libtv-res.liblib.art/upload-images/0eb4f3f5c43a44119fae34d989fa938c/79d78e2c43a6fe8167bd743747dfe5df7036c36d.png?x-oss-process=image/resize,w_900,m_lfit/format,webp',
    avatar: 'https://liblibai-online.liblib.cloud/web/avatar/avatar3.png?x-oss-process=image/resize,w_60,m_lfit/format,webp'
  },
  {
    id: 'w11',
    title: '《多比啾咪》-半亩花田',
    author: '多比啾咪',
    likes: 35,
    tag: '教育生活',
    duration: '02:28',
    cover: 'https://libtv-res.liblib.art/upload-images/356eeb3409214965b944d8e6685d16bf/0d7640a255cdabaff44347d33116511856d81893.jpg?x-oss-process=image/resize,w_900,m_lfit/format,webp',
    avatar: 'https://liblibai-online.liblib.cloud/img/356eeb3409214965b944d8e6685d16bf/76e4be6c360e3f85ae9fed0a8af9704dab2bcc4cc34389da27943357f93dfa12.png?x-oss-process=image/resize,w_60,m_lfit/format,webp'
  },
  {
    id: 'w12',
    title: '香水',
    author: '青山客',
    likes: 7,
    tag: '商业广告',
    duration: '00:38',
    cover: 'https://libtv-res.liblib.art/upload-images/7cc89df56d0e484fa2d0a1eaf500155d/974ea7e681bd50748985e4705e4a807914ef88f9.jpg?x-oss-process=image/resize,w_900,m_lfit/format,webp',
    avatar: 'https://liblibai-online.liblib.cloud/img/7cc89df56d0e484fa2d0a1eaf500155d/71e2c45382b74670c079f5a21b5ddaabdaf8de71a45246b512c29973f25e8c68.png?x-oss-process=image/resize,w_60,m_lfit/format,webp'
  },
  {
    id: 'w13',
    title: '《道草》｜HappyWan 日剧赛道',
    author: '微信用户bcb577',
    likes: 758,
    tag: '全网爆款',
    duration: '08:44',
    cover: 'https://libtv-res.liblib.art/upload-images/b0830024184d4571b6c82f49eb67ac14/223c15c972d72a77330e1abc8d66c431dce3042e.jpg?x-oss-process=image/resize,w_900,m_lfit/format,webp',
    avatar: 'https://liblibai-online.liblib.cloud/web/8244a30ac2e94d9289e7216922b50a09/c2ef199f-c9b7-4f24-9d0f-cfb6169deb3d.jpg?x-oss-process=image/resize,w_60,m_lfit/format,webp'
  },
  {
    id: 'w14',
    title: '【收信篇】所有可能的雨——All Possible Rain',
    author: 'ZeteroGeneouZ',
    likes: 22,
    tag: '全网爆款',
    duration: '04:57',
    cover: 'https://libtv-res.liblib.art/upload-images/e32469f1cda3481581e3b1fef896d2a7/76ff5905febe65a2ebfc6facdc65223dd2190f98.png?x-oss-process=image/resize,w_900,m_lfit/format,webp',
    avatar: 'https://liblibai-online.liblib.cloud/img/e32469f1cda3481581e3b1fef896d2a7/63fb7366ba33b33c5829459411565e900b6a32d4cd880aa33cb22c0a41dc4972.png?x-oss-process=image/resize,w_60,m_lfit/format,webp'
  },
  {
    id: 'w15',
    title: '《那个夏天，还差半张》',
    author: '萌面虾仁',
    likes: 15,
    tag: '专业影视',
    duration: '03:19',
    cover: 'https://libtv-res.liblib.art/upload-images/da932a8a594b499786b0995444137343/upload-1797226376937-guuxwsud.png?x-oss-process=image/resize,w_900,m_lfit/format,webp',
    avatar: 'https://libtv-res.liblib.art/upload-images/da932a8a594b499786b0995444137343/e50819254c91f4c5b73c8ba25525d6f453ada0b4.jpg?x-oss-process=image/resize,w_60,m_lfit/format,webp'
  },
  {
    id: 'w16',
    title: '家居毛毯电商产品TVC广告',
    author: '绘梦',
    likes: 375,
    tag: '商业广告',
    duration: '00:52',
    cover: 'https://libtv-res.liblib.art/upload-images/289dfb82dbb444dab196cde0d1d39b7a/ceb47818e3c83dcbac424b9364f5b0686361b720.png?x-oss-process=image/resize,w_900,m_lfit/format,webp',
    avatar: 'https://liblibai-online.liblib.cloud/img/289dfb82dbb444dab196cde0d1d39b7a/7bc5497b4b40a5bf429ada8d35aaa9ac44a9908c0451d149e8e1515d5af6c978.jpg?x-oss-process=image/resize,w_60,m_lfit/format,webp'
  },
  {
    id: 'w17',
    title: '传说中的赤雪菇',
    author: '狗子狗子漩',
    likes: 13,
    tag: '动漫游戏',
    duration: '02:06',
    cover: 'https://libtv-res.liblib.art/upload-images/799a8b67eadf49a787b7cf6c422775a2/upload-1797299957173-3a7u9stv.jpg?x-oss-process=image/resize,w_900,m_lfit/format,webp',
    avatar: 'https://thirdqq.qlogo.cn/ek_qqapp/AQNFDR2NUSJZy663AveiakQrhpt3dGs5XyABNia9wGVPP0IyRYrbD4UD56ApeLJ7fTnqrV4RUJ/100'
  },
  {
    id: 'w18',
    title: '以GTA的风格打开生活中的看不惯',
    author: '瞎画师Carina',
    likes: 104,
    tag: '精选画布',
    duration: '01:47',
    cover: 'https://libtv-res.liblib.art/upload-images/5392c619b74e4010bf591ebff17478ab/5b1ecf2e52b5fb63f32d69101a4475383eeaefc0.png?x-oss-process=image/resize,w_900,m_lfit/format,webp',
    avatar: 'https://liblibai-online.liblib.cloud/img/5392c619b74e4010bf591ebff17478ab/8d331d5f716a823488007f53800ad5013ff993856a6bb68dbd66a49318baca62.png?x-oss-process=image/resize,w_60,m_lfit/format,webp'
  },
  {
    id: 'w19',
    title: '学会这3种镜头衔接，让AI视频丝滑如电影！',
    author: '黄一鸣AI',
    likes: 88,
    tag: '教育生活',
    duration: '05:31',
    cover: 'https://libtv-res.liblib.art/upload-images/617fd68c466f48e88c1db8e1ac6bc14b/37ad73fc4ea5ca7b1824d0156d21efc83c168135.png?x-oss-process=image/resize,w_900,m_lfit/format,webp',
    avatar: 'https://liblibai-online.liblib.cloud/img/617fd68c466f48e88c1db8e1ac6bc14b/e60ef6a72a77dcc0b98f11f55b746e06425b7397add421b25fed4c49f62d3643.png?x-oss-process=image/resize,w_60,m_lfit/format,webp'
  },
  {
    id: 'w20',
    title: '优雅的遗产',
    author: '像素暗室',
    likes: 46,
    tag: '专业影视',
    duration: '07:03',
    cover: 'https://libtv-res.liblib.art/upload-images/eb0f37aeb03e4d64a612810d46e9e06f/7617e2306281c2cece230eaa1a8977f032d7df4f.png?x-oss-process=image/resize,w_900,m_lfit/format,webp',
    avatar: 'https://liblibai-online.liblib.cloud/img/eb0f37aeb03e4d64a612810d46e9e06f/6ee0b17f084e4222f798b18b782970dfe3911db4ac98b805a3a1a4ab7942ca3e.png?x-oss-process=image/resize,w_60,m_lfit/format,webp'
  }
];
const categories = ['全部', '全网爆款', '可灵·疯狂动漫挑战赛', '精选画布', '商业广告', '教学教程', '专业影视', '动漫游戏', '教育生活', '海南电影节独家AI单元', '首届手机AI黑客松'];
module.exports = { works, categories };
