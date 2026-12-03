/* R∞MBTI 恶搞版 · 游戏数据文件
 * 《测测你的人格像谁》
 * 包含：16道题、100个动漫/游戏角色、拼字干扰字库
 * 说明：本版本不计算、不分型，答完题纯随机抽取一个角色，恶搞点在于"随机"本身。
 */

// 头像图片 URL（相对路径，仅作历史兼容，主流程已用 base64 内嵌）
function avatarUrl(id) {
  const n = (id != null && !isNaN(Number(id))) ? Number(id) : 0;
  return './avatars/avatar-' + n + '.jpg';
}

// 头像 dataURL 缓存：加载成功后转成 dataURL 存这里，之后所有地方（结果页清晰图、图鉴）直接取用。
const AVATAR_CACHE = {};

// 返回头像 dataURL（从 base64 内嵌数据直接读取，彻底摆脱相对路径依赖）。
// AVATARS_BASE64 在 avatars-data.js 里定义（100 张头像 base64 内嵌，data: URI 是官方明确支持的加载方式）。
// 返回 Promise<string dataURL>。
function loadAvatarDataUrl(id) {
  const n = (id != null && !isNaN(Number(id))) ? Number(id) : 0;
  // 命中缓存直接返回
  if (AVATAR_CACHE[n]) return Promise.resolve(AVATAR_CACHE[n]);
  if (typeof AVATARS_BASE64 !== 'undefined' && AVATARS_BASE64[n]) {
    const url = 'data:image/jpeg;base64,' + AVATARS_BASE64[n];
    AVATAR_CACHE[n] = url;
    return Promise.resolve(url);
  }
  return Promise.reject(new Error('avatar data missing: ' + n));
}

// 贴纸 dataURL 缓存：与头像同样的策略。
const STICKER_CACHE = {};

// 返回贴纸 dataURL（从 base64 内嵌数据直接读取，透明 PNG）。
// STICKERS_BASE64 在 stickers-data.js 里定义（70 张贴纸 base64 内嵌）。
// 返回 Promise<string dataURL>。
function loadStickerDataUrl(id) {
  if (STICKER_CACHE[id]) return Promise.resolve(STICKER_CACHE[id]);
  if (typeof STICKERS_BASE64 !== 'undefined' && STICKERS_BASE64[id]) {
    const url = 'data:image/png;base64,' + STICKERS_BASE64[id];
    STICKER_CACHE[id] = url;
    return Promise.resolve(url);
  }
  return Promise.reject(new Error('sticker data missing: ' + id));
}

// ============ 题目数据 ============
// 只保留纯题目与选项文本，去掉所有谜题/彩蛋/隐藏选项/meta 节点字段。
const QUESTIONS = [
  {
    id: 1,
    title: '当你拖着行李箱走进一家装修考究但略显陌生的酒店大堂，等待办理入住时，你的状态通常是？',
    options: [
      { text: '找一个远离人群的角落沙发坐下，戴上耳机，沉浸在自己的手机世界里。' },
      { text: '主动和前台工作人员闲聊两句，顺便打听一下附近有没有好吃的餐厅。' },
      { text: '盯着墙上的装饰画或地毯花纹发呆，尽量减少与任何人的视线接触。' },
      { text: '观察大堂里其他的住客，通过他们的行李和穿搭在心里猜测他们的身份。' }
    ]
  },
  {
    id: 2,
    title: '假设酒店今晚在一楼宴会厅举办了一场"假面舞会"，并提供免费自助餐，你会？',
    note: '只是假设。我们酒店平时很安静，除非有人包场搞什么民俗交流会。',
    options: [
      { text: '主要是为了免费的食物去的，但如果有人主动搭话，也能愉快地聊上几句。' },
      { text: '戴上面具在角落里快速拿完吃的就回房间，绝不在宴会厅多待一秒。' },
      { text: '精心挑选一副面具去参加，借着面具的掩护认识几个有趣的新朋友。' },
      { text: '直接致电前台要求把餐点送到房间，哪怕需要额外支付服务费。' }
    ]
  },
  {
    id: 3,
    title: '在漫长的走廊里，你与住在隔壁房间的客人迎面相遇，对方似乎认出了你并准备开口，你的第一反应是？',
    options: [
      { text: '抢在对方前面露出微笑，热情地打招呼："这么巧，你也是刚回来吗？"' },
      { text: '迅速退回自己的房门前，在对方开口前刷卡进屋并反锁。' },
      { text: '礼貌地点头致意，停下脚步听听对方打算说什么。' },
      { text: '假装正在低头看手机回消息，加快脚步与对方擦肩而过。' }
    ]
  },
  {
    id: 4,
    title: '如果让你在这家酒店里度过一个完全自由、没有任何工作打扰的周末，哪种方式最能让你恢复精力？',
    options: [
      { text: '拉上遮光窗帘，点上香薰，在绝对安静的房间里独自看书或睡上一整天。' },
      { text: '约上三五好友在套房里通宵开派对，让房间里充满笑声和音乐。' },
      { text: '泡在浴缸里放空大脑，哪怕房间里只有水流声，也觉得无比充实安全。' },
      { text: '去酒店的露天泳池、酒吧或健身房转转，享受被鲜活人群包围的氛围。' }
    ]
  },
  {
    id: 5,
    title: '当你第一次推开客房的门，你的注意力最先被什么吸引？',
    options: [
      { text: '房间里弥漫着的一股极其微弱的、像是某种陈年旧事发酵后的奇特气味。' },
      { text: '房间里的硬件设施：床垫的软硬程度、空调的温度、浴室水压是否正常。' },
      { text: '窗户外面那片灰蒙蒙的风景，它让你莫名产生了一种"似曾相识"的宿命感。' },
      { text: '桌面上摆放的《入住须知》塑封卡片，以及逃生通道图的具体位置。' }
    ]
  },
  {
    id: 6,
    title: '你在走廊地毯上发现了一小块暗红色的污渍，旁边掉着半截断裂的铅笔。你会怎么想？',
    options: [
      { text: '这像是一个被匆忙中断的求救信号，留下它的人当时一定处于极度的恐慌中。' },
      { text: '可能是哪位粗心的住客打翻了红酒或番茄汁，保洁人员还没来得及清理。' },
      { text: '污渍的形状和铅笔指向的方位，似乎在隐喻这栋建筑某种不为人知的秘密。' },
      { text: '铅笔芯断了，污渍大概是红色的水彩颜料，也许这层楼住着一位画家。' }
    ]
  },
  {
    id: 7,
    title: '电梯在运行途中突然停在了没有标注数字的夹层，门缓缓打开，外面是一条灯光昏暗、看不见尽头的走廊。你的关注点是？',
    options: [
      { text: '电梯控制面板上的楼层显示是否故障，以及紧急呼叫按钮能不能正常使用。' },
      { text: '走廊深处似乎存在着某种无形的引力，正在无声地呼唤着你的名字。' },
      { text: '走廊墙壁的材质、地砖的磨损程度，以此判断这里是不是未完工的装修区。' },
      { text: '这个夹层在现实物理空间中根本不合理，它更像是连接另一个维度的通道。' }
    ]
  },
  {
    id: 8,
    title: '你发现床头柜上放着一本没有封面的旧日记，里面记载了前任住客在这里度过的七天，字迹越来越潦草。你的感受是？',
    options: [
      { text: '仔细核对日记里提到的日期、房间号和事件细节，看看有没有逻辑漏洞。' },
      { text: '透过那些混乱的文字，强烈地共情到了作者在精神崩溃边缘的绝望与执念。' },
      { text: '认为这只是酒店为了营造氛围而故意摆放的实体道具，顺手翻翻看里面有没有藏机关。' },
      { text: '意识到这本日记可能是一个循环的预言，而你正在不知不觉中复刻Ta的轨迹。' }
    ]
  },
  {
    id: 9,
    title: '深夜十一点，门外传来急促的拍门声，一个带着哭腔的声音哀求你开门，说走廊里有东西在追Ta。而《入住须知》第一条写着：午夜后绝不能给任何人开门。你会？',
    options: [
      { text: '听着门外绝望的哭声实在无法狠下心，哪怕违反规则也要把门打开一条缝拉Ta进来。' },
      { text: '严格遵守规则，绝不开门。规则的存在必然有其底线逻辑，违规的代价不可控。' },
      { text: '虽然不敢开门，但会隔着门板一直轻声安慰对方，陪Ta说话直到外面的动静消失。' },
      { text: '冷水洗脸保持冷静，并拨打前台电话让安保来处理。' }
    ]
  },
  {
    id: 10,
    title: '你在餐厅遇到了一位神情恍惚的服务生（她胸牌上写着"阿萤"），她机械地往你的杯子里倒水，热水已经溢出来烫伤了她的手，她却毫无知觉。你会？',
    options: [
      { text: '立刻伸手拿走水壶，冷静地检查她的伤口，并向餐厅主管反映员工状态异常。' },
      { text: '感到一阵强烈的心酸与悲悯，轻声呼唤她的名字，试图唤醒她麻木的意识。' },
      { text: '迅速退开避免被热水溅到，在心里客观评估她是不是患上了某种神经系统疾病。' },
      { text: '默默拿出纸巾帮她擦干手上的水渍，接过水壶说："没关系，我自己来就好。"' }
    ]
  },
  {
    id: 11,
    title: '一道老掉牙的题：牺牲特定的极少数人，以此换取数百万普通人的绝对安全。作为知情者，你的看法是？',
    options: [
      { text: '哪怕是为了拯救全世界，建立在无辜者痛苦与牺牲之上的和平也是令人作呕的。' },
      { text: '从功利主义和电车难题的角度来看，用极小的代价换取绝大多数人的生存，这是最优解。' },
      { text: '对那些被选中的祭品感到深深的负罪感，试图寻找一种能拯救所有人的第三条路。' },
      { text: '既然无法改变底层的运行规则，那么最理智的做法是确保自己不要成为那个"代价"。' }
    ]
  },
  {
    id: 12,
    title: '如果和你同行的伙伴受到了严重的认知污染，正逐渐失去理智变成伤害你的怪物，而你手里恰好有一把能彻底终结Ta痛苦的武器。你会？',
    options: [
      { text: '在Ta彻底失控前果断动手。这既是为了自保，也是对Ta作为人类尊严的最后成全。' },
      { text: '无论如何都下不去手，宁愿被Ta伤害，也要紧紧抱住Ta，呼唤Ta过去美好的记忆。' },
      { text: '迅速将其反锁在房间里隔离起来，理智分析目前仅存的线索，寻找逆转污染的方法。' },
      { text: '把武器丢掉，握住Ta的手说："如果变不回去了，那我就留下来陪你一起变疯。"' }
    ]
  },
  {
    id: 13,
    title: '你被困在了某个循环空间里，手头只有够吃三天的食物和一本残缺的规则手册。为了活下去，你的策略是？',
    note: '终于到最后四题了。打起精神来。',
    options: [
      { text: '将食物精确划分成九等份，制定严格的时间表，按部就班地对每一条规则进行试错排查。' },
      { text: '食物饿了就吃，规则看心情遵守，相信船到桥头自然直，靠临场发挥去撞破循环的漏洞。' },
      { text: '在墙壁上画满思维导图，设定明确的逃生倒计时，绝不允许自己的行动偏离计划半分。' },
      { text: '既然被困住了，不如先在房间里找点乐子，说不定在随便乱翻的时候就能触发隐藏机关。' }
    ]
  },
  {
    id: 14,
    title: '我站在你的房门外，手里拿着两样东西：左边是一张能让你立刻安全离开、但会抹除你关于这里所有记忆的退房卡；右边是一把通往未知与冒险的黄铜钥匙。倒数三秒，你选哪个？',
    options: [
      { text: '选退房卡。我的人生还有既定的轨道和计划要走，我不喜欢无法掌控的意外。' },
      { text: '选钥匙。平淡的生活太无聊了，未知的深渊听起来刺激多了，先拿到手再说！' },
      { text: '选钥匙。但我会先签一份权责清晰的契约，明确知道我要面对什么之后再接手。' },
      { text: '我可不可以两个都不选，先坐下来喝杯东西，慢慢聊聊你的故事？' }
    ]
  },
  {
    id: 15,
    title: '如果从明天开始，由你来制定这家酒店的《入住须知》，你希望这套规则体系是什么样的？',
    options: [
      { text: '严密、精准、环环相扣，像钟表齿轮一样规范每个人的行为，消除一切混乱的可能。' },
      { text: '留出足够多的空白与弹性，甚至故意写几条自相矛盾的规则，给聪明的住客留一点破局的惊喜。' },
      { text: '奖惩分明，只要严格遵守就能绝对安全，只要触犯底线就立刻执行清理，没有任何模糊地带。' },
      { text: '干脆废除所有成文的规则，让酒店变成一个完全自由的游乐场，遵循最原始的丛林法则。' }
    ]
  },
  {
    id: 16,
    title: '测试到此结束。在系统生成你的专属结果之前，你还有什么想做的吗？',
    options: [
      { text: '检查一遍之前的答题记录，确认没有选错。' },
      { text: '截图保存这个页面，准备一会儿发给朋友看看。' },
      { text: '直接点击提交，我已经迫不及待想看结果了。' },
      { text: '犹豫一下，觉得有些题目其实选另一个也挺符合自己的。' }
    ]
  }
];

// ============ 100 个角色名单 ============
// id: 角色编号（对应 avatars/avatar-{id}.jpg 头像）
// name: 拼字游戏要拼出的中文名
const CHARACTERS = [
  // 【恶搞之家】
  { id: 1, name: '牛来' },
  { id: 2, name: '皮特' },
  { id: 3, name: '路易斯' },
  { id: 4, name: '梅格' },
  { id: 5, name: '克里斯' },
  { id: 6, name: '斯特威' },
  { id: 7, name: '布莱恩' },
  { id: 8, name: '奎格迈尔' },
  // 【武林外传】
  { id: 9, name: '佟湘玉' },
  { id: 10, name: '白展堂' },
  { id: 11, name: '郭芙蓉' },
  { id: 12, name: '吕秀才' },
  { id: 13, name: '李大嘴' },
  { id: 14, name: '莫小贝' },
  { id: 15, name: '邢育森' },
  { id: 16, name: '燕小六' },
  // 【蜡笔小新】
  { id: 17, name: '新之助' },
  { id: 18, name: '美伢' },
  { id: 19, name: '广志' },
  { id: 20, name: '小白' },
  { id: 21, name: '小葵' },
  { id: 22, name: '风间' },
  { id: 23, name: '妮妮' },
  { id: 24, name: '正男' },
  { id: 25, name: '阿呆' },
  // 【海绵宝宝】
  { id: 26, name: '海绵宝宝' },
  { id: 27, name: '派大星' },
  { id: 28, name: '章鱼哥' },
  { id: 29, name: '珊迪' },
  { id: 30, name: '蟹老板' },
  { id: 31, name: '痞老板' },
  // 【哆啦A梦】
  { id: 32, name: '哆啦A梦' },
  { id: 33, name: '大雄' },
  { id: 34, name: '静香' },
  { id: 35, name: '胖虎' },
  { id: 36, name: '小夫' },
  // 【熊出没】
  { id: 37, name: '光头强' },
  { id: 38, name: '熊大' },
  { id: 39, name: '熊二' },
  // 【喜羊羊与灰太狼】
  { id: 40, name: '灰太狼' },
  { id: 41, name: '红太狼' },
  { id: 42, name: '喜羊羊' },
  { id: 43, name: '美羊羊' },
  { id: 44, name: '懒羊羊' },
  { id: 45, name: '沸羊羊' },
  { id: 46, name: '潇洒哥' },
  // 【大耳朵图图】
  { id: 47, name: '图图' },
  { id: 48, name: '牛爷爷' },
  { id: 49, name: '壮壮妈' },
  // 【小猪佩奇】
  { id: 50, name: '佩奇' },
  { id: 51, name: '乔治' },
  // 【地狱少女】
  { id: 52, name: '阎魔爱' },
  { id: 53, name: '骨女' },
  { id: 54, name: '一目连' },
  { id: 55, name: '轮入道' },
  { id: 56, name: '菊理' },
  // 【银魂】
  { id: 57, name: '坂田银时' },
  { id: 58, name: '神乐' },
  { id: 59, name: '志村新八' },
  { id: 60, name: '冲田总悟' },
  { id: 61, name: '土方十四郎' },
  { id: 62, name: '近藤勋' },
  { id: 63, name: '登势婆婆' },
  { id: 64, name: '凯瑟琳' },
  { id: 65, name: '长谷川泰三' },
  { id: 66, name: '屁怒吕' },
  { id: 67, name: '德川茂茂' },
  { id: 68, name: '桂小太郎' },
  { id: 69, name: 'HATA皇子' },
  // 【猪猪侠】
  { id: 70, name: '猪猪侠' },
  { id: 71, name: '超人强' },
  { id: 72, name: '菲菲公主' },
  { id: 73, name: '小呆呆' },
  // 【哈利波特】
  { id: 74, name: '哈利' },
  { id: 75, name: '罗恩' },
  { id: 76, name: '赫敏' },
  { id: 77, name: '德拉科' },
  { id: 78, name: '斯内普' },
  { id: 79, name: '多比' },
  { id: 80, name: '伏地魔' },
  // 【黑猫警长】
  { id: 81, name: '黑猫警长' },
  { id: 82, name: '一只耳' },
  // 【葫芦兄弟】
  { id: 83, name: '蛇精' },
  { id: 84, name: '蝎子精' },
  // 【银魂·哈利波特】
  { id: 85, name: '伊丽莎白' },
  { id: 86, name: '定春' },
  { id: 87, name: '邓布利多' },
  { id: 88, name: '桃金娘' },
  // 【玩具总动员】
  { id: 89, name: '胡迪' },
  { id: 90, name: '巴斯光年' },
  // 【植物大战僵尸】
  { id: 91, name: '向日葵' },
  { id: 92, name: '豌豆射手' },
  { id: 93, name: '铁桶僵尸' },
  { id: 94, name: '樱桃炸弹' },
  { id: 95, name: '窝瓜' },
  { id: 96, name: '路障僵尸' },
  { id: 97, name: '伽刚特尔' },
  { id: 98, name: '僵王博士' },
  // 【猫和老鼠】
  { id: 99, name: '汤姆' },
  { id: 100, name: '杰瑞' }
];

// ============ 拼字干扰字库 ============
// 干扰字优先来自下方「主题句子」——这些句子与酒店/人格测试/动漫梗相关，
// 让字库里除角色名外的其他字能凑成有意义的短句，而非零散乱码。
// 句子字源不够时，从 FALLBACK_CHARS 常用字池补齐。
const DISTRACTOR_SENTENCES = [
  '欢迎光临本店客人',
  '请问您要办理入住吗',
  '酒店今天满房了哦',
  '您的房卡请收好',
  '深夜走廊有点吓人',
  '床垫软硬刚好合适',
  '早餐是自助的别客气',
  '退房时间中午十二点',
  '认真你就输了呀',
  '测了个寂寞别当真',
  '我是谁我在哪干什么',
  '结果纯属随机别问',
  '这题没有标准答案',
  '你的灵魂正在开小差',
  '别问结果问就是离谱',
  '测完发现原来是我自己',
  '人格这东西说来话长',
  '真相只有一个哦',
  '代表月亮消灭你',
  '我要成为海贼王呀',
  '隐藏实力装普通人',
  '主角光环全靠运气',
  '摆烂才是人生真谛',
  '打工是不可能打工的',
  '卷又卷不动躺又躺不平',
  '早八晚八的打工人生',
  '我太难了真的太难了',
  '社恐晚期没救了',
  '钱包空空如也',
  '今天也是元气满满',
  '阁下何不同风起',
  '扶摇直上九万里',
  '这瓜保熟吗',
  '你们这样礼貌吗',
  '格局打开人生开挂',
  '细思极恐不敢多想',
  '突然就不想努力了',
  '躺平也是一种态度',
  '内卷不如内耗',
  '早起的鸟儿被虫吃',
];

// 备用常用字池（句子字源不足时补齐，保证字库总数 100）
const FALLBACK_CHARS = '的一是了我不人在他有这上们来到时大地为子中你说生国年着就那和要她出也得里后自以会家可下而过天去能对小多然于心学么之都好看起发当没成只如事把还用第样道想作种开美总从无情己面最女但现前些所同日手又行意动方期它头经长儿回位分爱老因很给名法间斯知世什两次使身者被高已亲其进此话常与活正感见明问力理尔点文几定本公特做外孩相西果走将月十实向声车全信重三机工物气每并别真打太新比才便夫再书部水像眼等体却加电主界门利海受听表德少克代员许先口由死安写性马光白或住难望教命花结乐色更拉东神记处让母父应直字场平报友关放至张认接告入笑内英军候民岁往何度山觉路带万男边风解叫任金快原吃妈变通师立象数四失满战远格士音轻目条呢病始达深完今提求清王化空业思切怎非找片罗钱吗语元喜曾离飞科言干流欢约各即指合反题必该论交终林请医晚制球决传画保读运及则房早院量苦火布品近坐产答星精视五连司巴奇管类未朋且婚台夜青北队久乎越观落尽形影红爸百令周吧识步希亚术留市半热送兴造谈容极随演收首根讲整式取照办强石古华拿计您装似足双妻尼转诉米称丽客南领节衣站黑刻统断福城故历惊脸选包紧争另建维绝树系伤示愿持千史谁准联妇纪基买志静阿诗独复痛消社算义竟确酒需单治卡幸兰念举仅钟怕共毛句息功官待究跟穿室易游程号居考突皮哪费倒价图具刚脑永歌响商礼细专黄块脚味灵改据般破引食仍存众注笔甚某沉血备习校默务土微娘须试怀料调广苏显赛查密议底列富梦错座参八除跑亮假印设线温虽掉京初养香停际致阳纸李纳验助激够严证帝饭忘趣支春集丈木研班普导顿睡展跳获艺六波察群皇段急庭创区奥器谢弟店否害草排背止组州朝封睛板角况曲馆育忙质河续哥呼若推境遇雨标姐充围案伦护冷警贝著雪索剧啊船兰烟斗束针急摇暗婚铁鼓陆思耐魂练投航铃喊荣营判波玻盘签观轨幕宝述提胜洋诗贫燃触碎混键盟烧悉齐蒸铺微察虑幕悟';

// 生成某个角色的字库：正确字（按名字顺序）+ 干扰字，总数 = 100。
// 干扰字优先从主题句子（保持连续性）抽取，避开名字本身包含的字；不足用备用字池补齐。
function buildCharPool(charName) {
  const nameChars = Array.from(charName);
  const nameSet = new Set(nameChars);

  // 优先字源：主题句子拼接成的有序字符序列（保留句子连续性）
  const sentenceChars = Array.from(DISTRACTOR_SENTENCES.join(''));
  // 备用字源：常用字池
  const fallbackChars = Array.from(FALLBACK_CHARS);

  // 可复现伪随机种子（基于角色名字符码，保证同一角色每次字库一致）
  let seed = 0;
  nameChars.forEach(c => { seed = (seed * 31 + c.charCodeAt(0)) % 1000003; });

  const distractors = [];
  const used = new Set();
  const targetCount = Math.max(100 - nameChars.length, 0);

  // 1. 从句子字源顺序抽取（伪随机起点 + 环形扫描，保持句子内部连续）
  let start = seed % sentenceChars.length;
  for (let i = 0; i < sentenceChars.length && distractors.length < targetCount; i++) {
    const ch = sentenceChars[(start + i) % sentenceChars.length];
    if (ch && ch !== ' ' && !nameSet.has(ch) && !used.has(ch)) {
      used.add(ch);
      distractors.push(ch);
    }
  }

  // 2. 句子字源不足时，从备用字池补齐
  let guard = 0;
  while (distractors.length < targetCount && guard < 20000) {
    guard++;
    seed = (seed * 31 + 7) % 1000003;
    const ch = fallbackChars[seed % fallbackChars.length];
    if (ch && !nameSet.has(ch) && !used.has(ch)) {
      used.add(ch);
      distractors.push(ch);
    }
  }

  return { correct: nameChars, distractors };
}

// ============ DIY 装饰 / 画笔 / 调色板数据 ============
// 贴纸素材已压缩到 stickers/sticker-01.png ~ sticker-70.png（透明 PNG，最长边 256px）
// 定价策略：贴纸 = 一次性消耗（便宜）；画笔 = 永久（贵）；调色板 = 永久能力（按贴纸单独买）

const STICKERS = [
  { id: 'sticker-01', name: '大笑脸', price: 5 },
  { id: 'sticker-02', name: '焦糖苹果', price: 8 },
  { id: 'sticker-03', name: '绽放玫瑰', price: 8 },
  { id: 'sticker-04', name: '侧脸线条', price: 5 },
  { id: 'sticker-05', name: '干芦苇', price: 6 },
  { id: 'sticker-06', name: '爱心眼', price: 6 },
  { id: 'sticker-07', name: '常青花环', price: 8 },
  { id: 'sticker-08', name: '太阳笑脸', price: 6 },
  { id: 'sticker-09', name: '重叠爱心', price: 6 },
  { id: 'sticker-10', name: '热气球', price: 8 },
  { id: 'sticker-11', name: '粉玫瑰', price: 8 },
  { id: 'sticker-12', name: '柔光星星', price: 6 },
  { id: 'sticker-13', name: '摇尾小狗', price: 8 },
  { id: 'sticker-14', name: '四角闪光', price: 5 },
  { id: 'sticker-15', name: '行星环', price: 8 },
  { id: 'sticker-16', name: '结冰树枝', price: 8 },
  { id: 'sticker-17', name: '圣诞袜', price: 8 },
  { id: 'sticker-18', name: '流星拖尾', price: 8 },
  { id: 'sticker-19', name: '橙色浆果枝', price: 8 },
  { id: 'sticker-20', name: '山峦层叠', price: 8 },
  { id: 'sticker-21', name: '柔和彩虹', price: 8 },
  { id: 'sticker-22', name: '礼物盒蝴蝶结', price: 8 },
  { id: 'sticker-23', name: '蜂鸟花旁', price: 10 },
  { id: 'sticker-24', name: '飞行员墨镜', price: 10 },
  { id: 'sticker-25', name: '贝雷帽', price: 10 },
  { id: 'sticker-26', name: '软呢帽', price: 10 },
  { id: 'sticker-27', name: '花朵胸针', price: 8 },
  { id: 'sticker-28', name: '渔夫帽', price: 10 },
  { id: 'sticker-29', name: '兔耳花帽', price: 12 },
  { id: 'sticker-30', name: '樱花枝', price: 12 },
  { id: 'sticker-31', name: '经典墨镜', price: 10 },
  { id: 'sticker-32', name: '领结蝴蝶结', price: 8 },
  { id: 'sticker-33', name: '领结蝴蝶结2', price: 8 },
  { id: 'sticker-34', name: '缠绕玫瑰', price: 12 },
  { id: 'sticker-35', name: '垂丝蜘蛛', price: 12 },
  { id: 'sticker-36', name: '狗骨头', price: 8 },
  { id: 'sticker-37', name: '哥特烛台', price: 12 },
  { id: 'sticker-38', name: '八字胡', price: 8 },
  { id: 'sticker-39', name: '发光灯泡', price: 8 },
  { id: 'sticker-40', name: '坐姿小猫', price: 10 },
  { id: 'sticker-41', name: '波浪幽灵', price: 10 },
  { id: 'sticker-42', name: '热狗', price: 8 },
  { id: 'sticker-43', name: '蝴蝶', price: 8 },
  { id: 'sticker-44', name: '黄色星星', price: 6 },
  { id: 'sticker-45', name: '闪光星星', price: 6 },
  { id: 'sticker-46', name: '彩虹', price: 8 },
  { id: 'sticker-47', name: '白云', price: 6 },
  { id: 'sticker-48', name: '月牙', price: 6 },
  { id: 'sticker-49', name: '闪电', price: 6 },
  { id: 'sticker-50', name: '小太阳', price: 6 },
  { id: 'sticker-51', name: '紫色爱心', price: 6 },
  { id: 'sticker-52', name: '火苗', price: 6 },
  { id: 'sticker-53', name: '樱花', price: 6 },
  { id: 'sticker-54', name: '郁金香', price: 6 },
  { id: 'sticker-55', name: '向日葵', price: 6 },
  { id: 'sticker-56', name: '四叶草', price: 6 },
  { id: 'sticker-57', name: '红蝴蝶结', price: 6 },
  { id: 'sticker-58', name: '金色皇冠', price: 10 },
  { id: 'sticker-59', name: '小蜜蜂', price: 8 },
  { id: 'sticker-60', name: '大笑猫咪', price: 8 },
  { id: 'sticker-61', name: '吐舌小狗', price: 8 },
  { id: 'sticker-62', name: '白兔笑脸', price: 8 },
  { id: 'sticker-63', name: '微笑小熊', price: 8 },
  { id: 'sticker-64', name: '绿叶嫩芽', price: 6 },
  { id: 'sticker-65', name: '猫头鹰花冠', price: 12 },
  { id: 'sticker-66', name: '爪印', price: 6 },
  { id: 'sticker-67', name: '骷髅玫瑰', price: 12 },
  { id: 'sticker-68', name: '糖骷髅脸', price: 12 },
  { id: 'sticker-69', name: '猫眼墨镜', price: 10 },
  { id: 'sticker-70', name: '女巫帽', price: 10 },
];

// 画笔：永久，买一次所有头像都能用。颜色即画笔本身，无调色盘。
const BRUSHES = [
  { id: 'brush-black', name: '基础黑笔', color: '#1a1a1a', price: 0, free: true },   // 免费送
  { id: 'brush-white', name: '白色画笔', color: '#ffffff', price: 60 },
  { id: 'brush-red', name: '红色画笔', color: '#e74c3c', price: 60 },
  { id: 'brush-orange', name: '橙色画笔', color: '#f39c12', price: 60 },
  { id: 'brush-gold', name: '金色画笔', color: '#f5c542', price: 100 },
  { id: 'brush-green', name: '绿色画笔', color: '#2ecc71', price: 60 },
  { id: 'brush-cyan', name: '青色画笔', color: '#1abc9c', price: 60 },
  { id: 'brush-blue', name: '蓝色画笔', color: '#3498db', price: 60 },
  { id: 'brush-purple', name: '紫色画笔', color: '#9b59b6', price: 60 },
  { id: 'brush-pink', name: '粉色画笔', color: '#e84393', price: 60 },
  { id: 'brush-fluorescent', name: '荧光绿笔', color: '#39ff14', price: 100 },
  { id: 'brush-brown', name: '棕色画笔', color: '#8b5a2b', price: 60 },
];

// 调色板预设色（8-12 个）：用于给贴纸改色预览。买一次该贴纸永久可调色。
const PALETTE_COLORS = [
  '#5b3a8e', '#e74c3c', '#f39c12', '#f1c40f',
  '#2ecc71', '#1abc9c', '#3498db', '#9b59b6',
  '#e84393', '#ffffff', '#f5b7b1', '#fadbd8',
];

// 调色板价格：每个贴纸单独购买，永久能力
const PALETTE_PRICE = 30;

// 贴纸 URL（相对路径，统一带 ./ 前缀）
function stickerUrl(id) {
  return './stickers/' + id + '.png';
}
