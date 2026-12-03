/* R∞MBTI 恶搞版 · 主逻辑
 * 《测测你的人格像谁》
 * 流程：首页 → 16题（纯作答，不计分）→ 随机抽角色 → 拼名字 → 收录图鉴
 * 平台：小红书（发笔记/评论/赞赏/排行榜/云存储）
 */

// ============ 平台抽象层 ============
const PLATFORM = (function () {
  const hasXHS = (typeof XHS !== 'undefined' && XHS && typeof XHS.isInXhs === 'function');
  const impl = hasXHS ? XHS : null;

  function isInApp() {
    return hasXHS ? XHS.isInXhs() : false;
  }

  return {
    impl,
    isXHS: hasXHS,
    isInApp,
    submitScore: (s) => impl && impl.submitScore ? impl.submitScore(s) : Promise.resolve(null),
    getRankList: (p) => {
      if (hasXHS && XHS.getRankListWithBackoff) return XHS.getRankListWithBackoff(p);
      if (impl && impl.getRankList) return impl.getRankList(p);
      return Promise.resolve(null);
    },
    getMyRank: (p) => impl && impl.getMyRank ? impl.getMyRank(p) : Promise.resolve(null),
    share: (p) => impl && impl.share ? impl.share(p) : Promise.resolve(null),
    saveImageToPhotosAlbum: (d) => impl && impl.saveImageToPhotosAlbum ? impl.saveImageToPhotosAlbum(d) : Promise.resolve(null),
    vibrateShort: () => impl && impl.vibrateShort ? impl.vibrateShort() : Promise.resolve(null),
    vibrateLong: () => impl && impl.vibrateLong ? impl.vibrateLong() : Promise.resolve(null),
    storageGet: (k, d) => impl && impl.storageGet ? impl.storageGet(k, d) : Promise.resolve(d),
    storageSet: (k, v) => impl && impl.storageSet ? impl.storageSet(k, v) : Promise.resolve(false),
    // 发笔记（仅小红书；容器外 reject）
    postNote: (t, c, img) => (hasXHS && XHS.postNote ? XHS.postNote(t, c, img) : Promise.reject({ errCode: 'NO_CAP', errMsg: 'no postNote' })),
    // 发评论（仅小红书；容器外 reject）
    postComment: (c, img) => (hasXHS && XHS.postComment ? XHS.postComment(c, img) : Promise.reject({ errCode: 'NO_CAP', errMsg: 'no postComment' })),
    hasComment: () => (hasXHS && XHS.hasComment ? XHS.hasComment() : false),
    rewardAuthor: () => (hasXHS && XHS.rewardAuthor ? XHS.rewardAuthor() : Promise.reject({ errCode: 'NO_CAP', errMsg: 'no reward' })),
    hasReward: () => (hasXHS && XHS.hasReward ? XHS.hasReward() : false),
  };
})();

// ============ 全局状态 ============
const GameState = {
  currentQuestion: 0,
  currentChar: null,        // 当前随机抽到的角色对象
  guessed: false,           // 是否已拼对名字
  revealed: false,          // 是否已揭晓名字（拼对或点"不猜了"）
  spellSlots: [],           // 当前已填入的字
  collectedIds: new Set(),  // 已收录的角色 id 集合
  points: 0,                // 当前积分
  unlockTarget: null,       // 积分解锁弹窗的目标角色 id
  puzzleSolved: false,      // 当前角色拼图是否已完成
  spellSolved: false,       // 当前角色拼名是否已完成
  showDiy: false,           // 当前结果页是否显示 DIY 成品（DIY 保存后为 true，重新测试后还原）
  albumReturn: 'intro',     // 图鉴页入口来源（result / intro），返回时按此回跳
};

// ============ 积分 / 签到 / 分享经济配置 ============
const ECONOMY = {
  checkInRewards: [20, 20, 30, 30, 40, 50, 60],   // 签到 7 天奖励（循环）
  shareNoteReward: 20,       // 每次发笔记成功
  shareCommentReward: 20,    // 每次发评论成功
  shareDailyLimit: 3,        // 笔记/评论 各自每天最多领 3 次
  unlockCost: 30,            // 积分解锁单个图鉴结果
  puzzleReward: 10,          // 拼图成功奖励（看了原图减半）
  spellReward: 10,           // 拼名成功奖励
  reachResultReward: 10,     // 到达结果页奖励
  avatarUnlockCost: 60,      // 积分直接解锁头像
  rerollCost: 15,            // 重新随机一次
};

// 存储 key
const COLLECT_KEY = 'roobti_anime_collected';
const POINTS_KEY = 'roobti_anime_points';     // 积分 + 签到 + 分享计数（单一存档对象）

// ============ 工具函数 ============
function $(sel) { return document.querySelector(sel); }

function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const el = document.getElementById(id);
  el.classList.remove('hidden');
  el.classList.add('active');
  window.scrollTo(0, 0);
}
function showToast(text, duration = 1800) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.remove('hidden');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.add('hidden'), duration);
}

function vibrate(ms) {
  if (PLATFORM.isInApp()) {
    PLATFORM.vibrateShort();
    return;
  }
  try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {}
}

// ============ 音频解锁 ============
function initAudio() {
  document.addEventListener('touchstart', () => { try { GameAudio.unlock(); } catch (e) {} }, { once: true });
  document.addEventListener('click', () => { try { GameAudio.unlock(); } catch (e) {} }, { once: true });
}

// ============ 首页 ============
function initIntro() {
  $('#btn-start').addEventListener('click', () => {
    GameAudio.sfxButton();
    // 重置弹窗文案，显示办理入住弹窗
    $('#checkin-text').textContent = '系统提示：检测到当前访客未持有房卡。是否切换至内部评估通道?';
    $('#checkin-modal').classList.remove('hidden');
  });
  $('#btn-album-intro').addEventListener('click', () => openAlbum('intro'));
  // 网页版：排行榜依赖小红书云服务，隐藏入口
  const rankIntro = $('#btn-rank-intro');
  if (rankIntro) rankIntro.classList.add('hidden');
  $('#btn-rank-intro').addEventListener('click', () => openRankPage('intro'));

  // 网页版：赞赏为小红书特有，隐藏入口
  const rewardIntro = $('#btn-reward-intro');
  if (rewardIntro) rewardIntro.classList.add('hidden');

  // 办理入住弹窗：是 / 否
  $('#checkin-yes').addEventListener('click', () => {
    $('#checkin-modal').classList.add('hidden');
    proceedToGame();
  });
  $('#checkin-no').addEventListener('click', () => {
    $('#checkin-modal').classList.add('hidden');
    showToast('来都来了，走个流程吧。');
    setTimeout(proceedToGame, 900);
  });
}

// 进入游戏（办理入住确认后）
function proceedToGame() {
  GameAudio.unlock();
  GameAudio.sfxButton();
  GameAudio.startAmbient();
  startRikiIntro();
}

// ============ RIKI 开场白（过渡页） ============
function startRikiIntro() {
  showScreen('screen-riki-intro');
  const text = [
    '你好。我是RIKI。',
    '',
    '如果你做过我之前写的其他测试，应该对我的流程不陌生。如果没有，那更好——保持未知的纯粹，测出来的数据才最干净。',
    '',
    '最近酒店里发生了一些人事变动，我急需对现有的人进行一次彻底的分类。',
    '',
    '一共16道题。',
    '不要试图迎合社会标准，也不要试图讨好我。',
    '毕竟，无论答案是什么，伪装都是没有意义的。'
  ];
  // 整页一次性显示，不再逐字打字机效果
  const el = $('#riki-typewriter');
  el.textContent = text.join('\n');
  el.classList.remove('typing');
  $('#btn-riki-ok').classList.remove('hidden');
}

// 打字机效果
function typewriter(el, text, onDone, speed = 35) {
  el.textContent = '';
  el.classList.add('typing');
  let i = 0;
  function step() {
    if (i <= text.length) {
      el.textContent = text.slice(0, i);
      i++;
      if (i % 3 === 0) GameAudio.sfxType();
      setTimeout(step, speed);
    } else {
      el.classList.remove('typing');
      if (onDone) onDone();
    }
  }
  step();
}

// ============ 答题流程 ============
function initQuiz() {
  $('#btn-riki-ok').addEventListener('click', () => {
    GameAudio.sfxButton();
    startQuiz();
  });
  $('#quiz-skip').addEventListener('click', (e) => {
    e.stopPropagation();
    nextQuestion();
  });
}

function startQuiz() {
  GameState.currentQuestion = 0;
  showScreen('screen-quiz');
  renderQuestion();
}

function renderQuestion() {
  const q = QUESTIONS[GameState.currentQuestion];
  $('#quiz-count').textContent = `${GameState.currentQuestion + 1} / 16`;
  $('#quiz-progress-fill').style.width = `${(GameState.currentQuestion / 16) * 100}%`;
  $('#quiz-title').textContent = q.title;

  const note = $('#quiz-note');
  if (q.note) { note.textContent = q.note; note.classList.remove('hidden'); }
  else { note.classList.add('hidden'); }

  const optContainer = $('#quiz-options');
  optContainer.innerHTML = '';
  const letters = ['A', 'B', 'C', 'D'];
  q.options.forEach((opt, idx) => {
    const div = document.createElement('div');
    div.className = 'quiz-option';
    div.innerHTML = `<span class="opt-letter">${letters[idx]}.</span>${opt.text}`;
    div.dataset.idx = idx;
    div.addEventListener('click', () => {
      GameAudio.sfxClick();
      nextQuestion();
    });
    optContainer.appendChild(div);
  });
}

function nextQuestion() {
  GameState.currentQuestion++;
  if (GameState.currentQuestion >= QUESTIONS.length) {
    finishQuiz();
  } else {
    renderQuestion();
  }
}

// ============ 随机抽角色 ============
function pickRandomCharacter() {
  // 完全随机抽一个（每次测试都可能重复）
  const idx = Math.floor(Math.random() * CHARACTERS.length);
  return CHARACTERS[idx];
}

function finishQuiz() {
  // 重置并抽角色
  resetAndRenderResult();
  showScreen('screen-result');
  // 到达结果页奖励 +10（答完 16 题才有）
  if (ECONOMY.reachResultReward > 0) {
    addCoins(ECONOMY.reachResultReward);
    showToast('完成测试 +' + ECONOMY.reachResultReward + ' 积分');
  }
}

// 重置当前角色状态并渲染结果页（finishQuiz / 重新随机 共用）
function resetAndRenderResult() {
  GameState.currentChar = pickRandomCharacter();
  GameState.guessed = false;
  GameState.revealed = false;
  GameState.spellSlots = [];
  GameState.puzzleSolved = false;
  GameState.spellSolved = false;
  GameState.showDiy = false;   // 重新测试：结果页/拼图页显示原图，不显示 DIY 成品
  renderResult();
  showScreen('screen-result');
}

// 重新随机：先弹确认弹窗，确认后再扣积分换新角色
function handleReroll() {
  const cost = ECONOMY.rerollCost || 15;
  $('#reroll-text').textContent = '重新随机会扣除 ' + cost + ' 积分，是否继续？';
  $('#reroll-modal').classList.remove('hidden');
}

function confirmReroll() {
  $('#reroll-modal').classList.add('hidden');
  const cost = ECONOMY.rerollCost || 15;
  if (GameState.points < cost) {
    showToast('积分不足，无法重新随机（需 ' + cost + ' 分）');
    return;
  }
  spendCoins(cost);
  resetAndRenderResult();
  showToast('已重新随机，消耗 ' + cost + ' 积分');
  vibrate(20);
}

function closeRerollModal() {
  $('#reroll-modal').classList.add('hidden');
}

// ============ 结果页 ============
function renderResult() {
  const ch = GameState.currentChar;
  // 头像
  const avatarEl = $('#char-avatar');
  avatarEl.innerHTML = '';
  avatarEl.style.backgroundImage = '';
  avatarEl.style.filter = 'none';
  avatarEl.classList.remove('avatar-blurred');
  avatarEl.classList.remove('puzzle-hint');
  // 统一走 loadAvatarDataUrl（与图鉴同一套、已被验证在容器里可用的加载路径）：
  // 拿到 dataURL 后，用它生成马赛克 + 缓存原图 dataURL，彻底避免对相对路径原始 img 做 canvas 操作。
  avatarEl.textContent = '加载中…';

  // 若当前角色刚 DIY 保存过（showDiy=true），结果页直接显示 DIY 成品（无马赛克）
  if (GameState.showDiy && DiyResults[ch.id]) {
    const diy = DiyResults[ch.id];
    avatarEl.style.backgroundImage = `url(${diy})`;
    avatarEl.style.backgroundSize = 'cover';
    avatarEl.style.backgroundPosition = 'center';
    avatarEl.textContent = '';
    avatarEl.classList.remove('avatar-blurred');
    avatarEl.classList.remove('puzzle-hint');
    initSpellArea(ch);
    $('#spell-success').classList.add('hidden');
    updateDiyEntry();
    updateCollectProgress();
    // 网页版：发评论为小红书特有，隐藏
    const commentBtn = $('#btn-share-comment');
    if (commentBtn) commentBtn.classList.add('hidden');
    // 网页版：赞赏为小红书特有，隐藏
    const rewardResult2 = $('#btn-reward-result');
    if (rewardResult2) rewardResult2.classList.add('hidden');
    showPuzzleGuideOnce();
    return;
  }

  loadAvatarDataUrl(ch.id).then((fullUrl) => {
    // 缓存原图 dataURL，供 revealAvatar 直接取用
    AVATAR_CACHE[ch.id] = fullUrl;
    avatarEl.dataset.fullImg = fullUrl;
    // 用 dataURL 生成马赛克（dataURL 不会污染 canvas）
    makeMosaicFromDataUrl(fullUrl, 12).then((mosaic) => {
      avatarEl.style.backgroundImage = `url(${mosaic})`;
      avatarEl.style.backgroundSize = 'cover';
      avatarEl.style.backgroundPosition = 'center';
      avatarEl.textContent = '';
      avatarEl.classList.add('avatar-blurred');
      avatarEl.classList.add('puzzle-hint');
    }).catch(() => {
      // 马赛克生成失败：降级直接用原图 dataURL 显示
      avatarEl.style.backgroundImage = `url(${fullUrl})`;
      avatarEl.style.backgroundSize = 'cover';
      avatarEl.style.backgroundPosition = 'center';
      avatarEl.textContent = '';
      avatarEl.classList.add('avatar-blurred');
      avatarEl.classList.add('puzzle-hint');
    });
  }).catch(() => {
    avatarEl.style.backgroundImage = '';
    avatarEl.textContent = Array.from(ch.name)[0];
  });

  // 拼字区（横线填空 + 100 字字库）
  initSpellArea(ch);

  // 成功提示隐藏
  $('#spell-success').classList.add('hidden');

  // DIY 入口默认隐藏（头像+名字解锁后才显示）
  updateDiyEntry();

  // 收集进度
  updateCollectProgress();

  // 分享按钮状态（网页版：发评论隐藏）
  const commentBtn = $('#btn-share-comment');
  if (commentBtn) commentBtn.classList.add('hidden');
  // 网页版：赞赏按钮隐藏
  const rewardResult = $('#btn-reward-result');
  if (rewardResult) rewardResult.classList.add('hidden');

  // 首次进入结果页，弹引导气泡
  showPuzzleGuideOnce();
}

// 把已加载的 img 转成 dataURL（裁剪为正方形，缩小到 256 控制体积）
function imgToDataUrl(img) {
  const sw = img.naturalWidth || img.width;
  const sh = img.naturalHeight || img.height;
  const side = Math.min(sw, sh);
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, (sw - side) / 2, (sh - side) / 2, side, side, 0, 0, 256, 256);
  return c.toDataURL('image/jpeg', 0.85);
}

// 生成厚马赛克图：把原图缩到 block 像素级再放大，返回 dataURL。
// 入参 img 可以是已加载的 HTMLImageElement，也可以是 dataURL 字符串（内部再加载，dataURL 不会污染 canvas）。
function makeMosaic(img, blocks) {
  const c = document.createElement('canvas');
  c.width = blocks;
  c.height = blocks;
  const ctx = c.getContext('2d');
  // 裁成正方形再缩到 blocks×blocks
  const sw = img.naturalWidth || img.width;
  const sh = img.naturalHeight || img.height;
  const side = Math.min(sw, sh);
  const sx = (sw - side) / 2;
  const sy = (sh - side) / 2;
  ctx.drawImage(img, sx, sy, side, side, 0, 0, blocks, blocks);
  // 关闭平滑，放大后呈现硬边马赛克块
  const big = document.createElement('canvas');
  big.width = 180;
  big.height = 180;
  const bctx = big.getContext('2d');
  bctx.imageSmoothingEnabled = false;
  bctx.drawImage(c, 0, 0, 180, 180);
  return big.toDataURL('image/png');
}

// 基于 dataURL 生成马赛克（内部用 new Image 加载 dataURL，规避原始相对路径图片被污染的问题）
function makeMosaicFromDataUrl(dataUrl, blocks) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try { resolve(makeMosaic(img, blocks)); }
      catch (e) { reject(e); }
    };
    img.onerror = () => reject(new Error('mosaic load fail'));
    img.src = dataUrl;
  });
}

// ============ 拼字游戏 ============
function initSpellArea(ch) {
  const pool = buildCharPool(ch.name);
  const correctChars = pool.correct;          // 正确名字的字符数组（有序）
  const allChars = correctChars.concat(pool.distractors);  // 总数 100

  // 打乱字库顺序
  const shuffled = shuffle(allChars);

  GameState.spellSlots = [];
  GameState._correctChars = correctChars;

  // 渲染字库按钮（100 个字）
  const charsEl = $('#spell-chars');
  charsEl.innerHTML = '';
  shuffled.forEach((char, idx) => {
    const btn = document.createElement('button');
    btn.className = 'spell-char';
    btn.textContent = char;
    btn.dataset.char = char;
    btn.dataset.idx = idx;
    btn.addEventListener('click', () => addChar(char, btn));
    charsEl.appendChild(btn);
  });

  // 渲染名字横线（空横线）
  renderSpellLine();

  $('#spell-area').classList.remove('hidden');
  $('#spell-question').classList.remove('hidden');
  $('#spell-tip').classList.remove('hidden');
  $('#spell-chars').classList.remove('hidden');
  $('#spell-actions').classList.remove('hidden');
  $('#spell-success').classList.add('hidden');
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// 追加一个字到横线上（自由填入，不设固定长度上限，但最多 12 字防误点）
function addChar(char, btn) {
  if (GameState.spellSlots.length >= 12) return;
  GameState.spellSlots.push(char);
  btn.disabled = true;
  btn.classList.add('used');
  renderSpellLine();
  GameAudio.sfxClick();
  checkSpell();
}

// 点击横线上某个字：移除它
function removeCharAt(index) {
  if (index >= GameState.spellSlots.length) return;
  const removed = GameState.spellSlots.splice(index, 1)[0];
  // 恢复对应字库按钮（找第一个同字符且 disabled 的）
  const btns = document.querySelectorAll('.spell-char');
  let restored = false;
  btns.forEach(btn => {
    if (!restored && btn.dataset.char === removed && btn.disabled) {
      btn.disabled = false;
      btn.classList.remove('used');
      restored = true;
    }
  });
  renderSpellLine();
  GameAudio.sfxClick();
}

// 渲染横线上的已填字（每个字一个可点击的块，未填时显示空横线）
function renderSpellLine() {
  const lineEl = $('#spell-line');
  lineEl.innerHTML = '';
  if (GameState.spellSlots.length === 0) {
    // 空横线
    const empty = document.createElement('div');
    empty.className = 'spell-line-empty';
    lineEl.appendChild(empty);
    return;
  }
  GameState.spellSlots.forEach((char, i) => {
    const chip = document.createElement('span');
    chip.className = 'spell-line-char';
    chip.textContent = char;
    chip.addEventListener('click', () => removeCharAt(i));
    lineEl.appendChild(chip);
  });
}

function clearSpell() {
  GameState.spellSlots = [];
  document.querySelectorAll('.spell-char').forEach(btn => {
    btn.disabled = false;
    btn.classList.remove('used');
  });
  renderSpellLine();
}

// 只有填入的内容恰好等于正确名字时，才有反应
function checkSpell() {
  const correctChars = GameState._correctChars;
  const guess = GameState.spellSlots.join('');
  const answer = correctChars.join('');
  if (guess === answer) {
    onSpellSuccess();
  }
  // 拼错 / 长度不对：无反应，可继续
}

function onSpellSuccess() {
  const ch = GameState.currentChar;
  GameState.guessed = true;
  GameState.revealed = true;
  GameState.spellSolved = true;
  // 隐藏字库和按钮，保留横线区用于显示名字
  $('#spell-question').classList.add('hidden');
  $('#spell-tip').classList.add('hidden');
  $('#spell-chars').classList.add('hidden');
  $('#spell-actions').classList.add('hidden');
  $('#spell-success').classList.remove('hidden');
  // 把名字显示到头像下方（拼对后显示真实名字）
  showCharName(ch.name);
  GameAudio.sfxButton();
  vibrate(30);
  // 拼名成功奖励（每角色首次）
  grantSpellReward(ch);
  // 收录判定：拼图 + 拼名都完成才收录图鉴
  tryCollectCharacter(ch);
  // 更新成功提示文案（拼名完成但未拼图时，不能显示"已收录"）
  updateSpellSuccessText();
}

// 根据收录状态更新拼名成功提示文案
function updateSpellSuccessText() {
  const el = $('#spell-success-text');
  if (!el) return;
  const ch = GameState.currentChar;
  if (GameState.collectedIds.has(ch.id)) {
    el.textContent = '✓ 成功收录进图鉴！';
  } else {
    el.textContent = '✓ 名字拼对了！还差拼出 TA 的样貌即可收录图鉴';
  }
}

// 统一收录判定：拼图成功 + 拼名成功 两条都完成，才收录进图鉴
function tryCollectCharacter(ch) {
  if (GameState.collectedIds.has(ch.id)) return; // 已收录，不重复
  if (GameState.puzzleSolved && GameState.spellSolved) {
    collectCharacter(ch);
  } else if (GameState.spellSolved && !GameState.puzzleSolved) {
    // 拼名完成但拼图未完成：提示还差拼图
    showToast('还差一步：拼出 TA 的样貌才能收录图鉴');
  } else if (GameState.puzzleSolved && !GameState.spellSolved) {
    // 拼图完成但拼名未完成：提示还差拼名
    showToast('还差一步：拼出 TA 的名字才能收录图鉴');
  }
}

// 拼对后：在头像下方显示名字
function showCharName(name) {
  const lineEl = $('#spell-line');
  lineEl.innerHTML = '';
  const nameEl = document.createElement('div');
  nameEl.className = 'spell-line-revealed';
  nameEl.textContent = name;
  lineEl.appendChild(nameEl);
}

// ============ 图鉴收录 ============
function collectCharacter(ch) {
  if (GameState.collectedIds.has(ch.id)) return;
  GameState.collectedIds.add(ch.id);
  persistCollected();
  // 更新进度
  updateCollectProgress();
  // 提交排行榜分数（收集数量）
  submitCollectionScore();
  // 图鉴阶梯奖励
  grantMilestoneReward();
  showToast('已收录「' + ch.name + '」进图鉴');
  updateDiyEntry();
}

// DIY 入口：头像 + 名字都解锁后显示
function updateDiyEntry() {
  const entry = $('#diy-entry');
  if (!entry) return;
  if (GameState.puzzleSolved && GameState.spellSolved) {
    entry.classList.remove('hidden');
  } else {
    entry.classList.add('hidden');
  }
}

// ============ 图鉴阶梯奖励 ============
const MILESTONES = [
  { count: 5, reward: 30 },
  { count: 10, reward: 50 },
  { count: 20, reward: 100 },
  { count: 30, reward: 150 },
  { count: 50, reward: 300 },
  { count: 80, reward: 500 },
  { count: 100, reward: 1000 },
];
const MILESTONE_KEY = 'roobti_anime_milestones'; // 已领取的档位（数组）

function grantMilestoneReward() {
  const n = GameState.collectedIds.size;
  PLATFORM.storageGet(MILESTONE_KEY, []).then((data) => {
    let claimed = Array.isArray(data) ? data : [];
    if (typeof data === 'string') { try { claimed = JSON.parse(data) || []; } catch (e) { claimed = []; } }
    MILESTONES.forEach((m) => {
      if (n >= m.count && !claimed.includes(m.count)) {
        claimed.push(m.count);
        addCoins(m.reward);
        showToast(`图鉴收集 ${m.count} 个！奖励 +${m.reward} 积分`);
      }
    });
    PLATFORM.storageSet(MILESTONE_KEY, claimed);
  });
}

// ============ 拼名成功奖励（每角色首次） ============
function grantSpellReward(ch) {
  const key = `roobti_anime_spell_rewarded_${ch.id}`;
  PLATFORM.storageGet(key, false).then((rewarded) => {
    if (rewarded) return;
    addCoins(ECONOMY.spellReward || 10);
    PLATFORM.storageSet(key, true);
    showToast('拼名成功 +' + (ECONOMY.spellReward || 10) + ' 积分');
  });
}

// ============ 首次引导气泡 ============
function showPuzzleGuideOnce() {
  const key = 'roobti_anime_puzzle_guide_shown';
  try {
    if (localStorage.getItem(key)) return;
  } catch (e) {}
  // 显示引导气泡（复用 toast 或独立元素，这里用 toast）
  setTimeout(() => {
    showToast('点击头像拼出TA的样貌！', 2500);
    try { localStorage.setItem(key, '1'); } catch (e) {}
  }, 800);
}

function updateCollectProgress() {
  const n = GameState.collectedIds.size;
  $('#collect-progress').textContent = `已收集 ${n} / 100`;
  $('#album-count').textContent = n;
}

function persistCollected() {
  const arr = Array.from(GameState.collectedIds);
  PLATFORM.storageSet(COLLECT_KEY, arr);
}

// 健壮解析：兼容数组 / 字符串数组 / 嵌套 data 结构
function parseCollected(data) {
  if (data == null) return [];
  let cur = data;
  // 剥 data 包裹（平台可能返回 {data:[...]}）
  if (typeof cur === 'object' && !Array.isArray(cur) && 'data' in cur) {
    cur = cur.data;
  }
  if (typeof cur === 'string') {
    try { cur = JSON.parse(cur); } catch (e) { return []; }
  }
  if (!Array.isArray(cur)) return [];
  return cur.map(Number).filter((n) => Number.isInteger(n) && n > 0);
}

function restoreCollected() {
  return PLATFORM.storageGet(COLLECT_KEY, []).then((data) => {
    const ids = parseCollected(data);
    if (ids.length > 0) {
      GameState.collectedIds = new Set(ids);
    }
    updateCollectProgress();
    return ids.length;
  });
}

// ============ 排行榜（按收集数量）============
function submitCollectionScore() {
  const n = GameState.collectedIds.size;
  PLATFORM.submitScore(n).then(() => {});
}

function openRankPage(from) {
  showScreen('screen-rank');
  // 显示 tab
  $('#rank-tabs').classList.remove('hidden');
  loadRank('all');
}

function loadRank(period) {
  // 高亮 tab
  document.querySelectorAll('.rank-tab').forEach(t => {
    t.classList.toggle('active', t.dataset.period === period);
  });
  const listEl = $('#rank-list');
  listEl.innerHTML = '<div class="rank-loading">加载中…</div>';
  PLATFORM.getRankList(period).then((list) => {
    renderRankList(list, period);
  });
}

function renderRankList(list, period) {
  const listEl = $('#rank-list');
  const mybarEl = $('#rank-mybar');
  if (!list || !Array.isArray(list) || list.length === 0) {
    listEl.innerHTML = '<div class="rank-empty">还没有人上榜，快来当第一个吧</div>';
    mybarEl.innerHTML = '';
    return;
  }
  const items = list.map((item, i) => {
    const rank = item.rank != null ? item.rank : (i + 1);
    const score = item.score != null ? item.score : 0;
    const nickname = item.nickname || ('匿名玩家' + rank);
    const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : (rank + '.');
    return `<div class="rank-item ${rank <= 3 ? 'top3' : ''}">
      <span class="rank-num">${medal}</span>
      <span class="rank-name">${escapeHtml(nickname)}</span>
      <span class="rank-score">${score} 个</span>
    </div>`;
  }).join('');
  listEl.innerHTML = items;

  // 我的排名
  PLATFORM.getMyRank(period).then((my) => {
    renderMyRank(my, period);
  });
}

function renderMyRank(my, period) {
  const mybarEl = $('#rank-mybar');
  if (!my) { mybarEl.innerHTML = ''; return; }
  const st = String(my.status || '').toUpperCase();
  let text;
  if (st === 'EXACT') {
    text = `我的排名：第 ${my.rank} 名 · ${my.score} 个`;
  } else if (st === 'OVER_LIMIT') {
    text = '我的排名：500+';
  } else {
    text = '我还没上榜';
  }
  mybarEl.innerHTML = `<div class="rank-mybar-inner">${text}</div>`;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

// ============ 图鉴页 ============
function openAlbum(from) {
  // 记录图鉴入口来源，返回时按来源回跳（结果页 ↔ 首页）
  GameState.albumReturn = from || 'intro';
  showScreen('screen-album');
  // 确保数据已恢复再渲染（避免竞态导致图鉴误显示为空）
  if (GameState._collectedRestored) {
    renderAlbum();
  } else {
    restoreCollected().then(() => {
      GameState._collectedRestored = true;
      renderAlbum();
    });
  }
}

function renderAlbum() {
  const grid = $('#album-grid');
  grid.innerHTML = '';
  CHARACTERS.forEach(ch => {
    const collected = GameState.collectedIds.has(ch.id);
    const cell = document.createElement('div');
    cell.className = 'album-cell' + (collected ? ' collected' : ' lockable');

    // 头像块
    const avatar = document.createElement('div');
    avatar.className = 'album-cell-avatar';
    if (collected) {
      // 优先显示玩家 DIY 后的成品（图鉴列表小图持久展示 DIY 成品）
      if (DiyResults[ch.id]) {
        avatar.style.backgroundImage = `url(${DiyResults[ch.id]})`;
        avatar.style.backgroundSize = 'cover';
        avatar.style.backgroundPosition = 'center';
        avatar.textContent = '';
      } else if (AVATAR_CACHE[ch.id]) {
        avatar.style.backgroundImage = `url(${AVATAR_CACHE[ch.id]})`;
        avatar.style.backgroundSize = 'cover';
        avatar.style.backgroundPosition = 'center';
        avatar.textContent = '';
      } else {
        loadAvatarDataUrl(ch.id).then((url) => {
          avatar.style.backgroundImage = `url(${url})`;
          avatar.style.backgroundSize = 'cover';
          avatar.style.backgroundPosition = 'center';
          avatar.textContent = '';
        }).catch(() => {
          avatar.textContent = Array.from(ch.name)[0];
        });
      }
    } else {
      avatar.textContent = '?';
    }

    // 名字标签：已收录显示角色名，未收录显示问号
    const label = document.createElement('div');
    label.className = 'album-cell-label';
    label.textContent = collected ? ch.name : '?';

    // 未解锁：点击弹出解锁弹窗；已收录：点击显示大图
    if (!collected) {
      cell.addEventListener('click', () => openUnlockModal(ch));
    } else {
      cell.addEventListener('click', () => openAlbumDetail(ch));
    }

    cell.appendChild(avatar);
    cell.appendChild(label);
    grid.appendChild(cell);
  });
  updateCollectProgress();
}

// ============ 图鉴大图弹窗（点击已收录角色） ============
function openAlbumDetail(ch) {
  const modal = $('#album-detail-modal');
  const imgEl = $('#album-detail-img');
  const nameEl = $('#album-detail-name');
  nameEl.textContent = ch.name;
  // 记录当前查看的图片 dataURL（供"保存到相册"使用）
  let currentUrl = null;
  const showUrl = (url) => {
    currentUrl = url;
    imgEl.style.backgroundImage = `url(${url})`;
    imgEl.style.backgroundSize = 'cover';
    imgEl.style.backgroundPosition = 'center';
    imgEl.textContent = '';
  };
  // 优先显示玩家 DIY 后的成品；其次显示原图
  if (DiyResults[ch.id]) {
    showUrl(DiyResults[ch.id]);
  } else if (AVATAR_CACHE[ch.id]) {
    showUrl(AVATAR_CACHE[ch.id]);
  } else {
    imgEl.textContent = '加载中…';
    loadAvatarDataUrl(ch.id).then((url) => {
      showUrl(url);
    }).catch(() => {
      imgEl.style.backgroundImage = '';
      imgEl.textContent = Array.from(ch.name)[0];
    });
  }
  modal.classList.remove('hidden');

  // 保存到相册按钮：绑定当前角色，保存"当前查看的图"（DIY 成品优先，否则原图）
  const saveBtn = $('#btn-album-detail-save');
  if (saveBtn) {
    saveBtn.onclick = () => {
      GameAudio.sfxButton();
      saveAlbumImage(ch, currentUrl);
    };
  }
}

// 保存图鉴大图到相册（DIY 成品或原图 dataURL）
function saveAlbumImage(ch, currentUrl) {
  // 拿到要保存的 dataURL：优先用已显示的当前图；否则回退加载原图
  const doSave = (url) => {
    if (!url) { showToast('图片还未准备好，请稍后再试'); return; }
    PLATFORM.saveImageToPhotosAlbum(url).then(() => {
      showToast('已保存到相册');
      vibrate(20);
    }).catch(() => {
      showToast('保存失败，请检查相册权限后重试');
    });
  };
  if (currentUrl) {
    doSave(currentUrl);
  } else {
    // 异步加载中或失败时，回退到原图 dataURL
    loadAvatarDataUrl(ch.id).then(doSave).catch(() => showToast('图片加载失败，无法保存'));
  }
}

function closeAlbumDetail() {
  $('#album-detail-modal').classList.add('hidden');
}

// ============ 积分解锁图鉴弹窗 ============
// 点击未解锁格子 → 弹窗：顶部头像 + 下方拼字 → 拼对扣积分收录
function openUnlockModal(ch) {
  GameState.unlockTarget = ch;
  // 填头像
  const avatarEl = $('#unlock-avatar');
  avatarEl.innerHTML = '';
  avatarEl.style.backgroundImage = '';
  // 统一走 dataURL 加载，避免相对路径在容器里失败
  avatarEl.textContent = '加载中…';
  loadAvatarDataUrl(ch.id).then((url) => {
    avatarEl.style.backgroundImage = `url(${url})`;
    avatarEl.style.backgroundSize = 'cover';
    avatarEl.style.backgroundPosition = 'center';
    avatarEl.textContent = '';
  }).catch(() => { avatarEl.textContent = Array.from(ch.name)[0]; });

  // 积分提示
  $('#unlock-cost').textContent = ECONOMY.unlockCost;
  $('#unlock-have').textContent = GameState.points;

  // 初始化拼字（复用 buildCharPool）
  GameState.spellSlots = [];
  const pool = buildCharPool(ch.name);
  const correctChars = pool.correct;
  const allChars = shuffle(correctChars.concat(pool.distractors));
  GameState._correctChars = correctChars;
  GameState._unlockMode = true;

  const charsEl = $('#unlock-chars');
  charsEl.innerHTML = '';
  allChars.forEach((char) => {
    const btn = document.createElement('button');
    btn.className = 'spell-char';
    btn.textContent = char;
    btn.dataset.char = char;
    btn.addEventListener('click', () => unlockAddChar(char, btn));
    charsEl.appendChild(btn);
  });
  renderUnlockLine();

  $('#unlock-line').classList.remove('hidden');
  $('#unlock-success').classList.add('hidden');
  $('#unlock-modal').classList.remove('hidden');
}

function unlockAddChar(char, btn) {
  if (GameState.spellSlots.length >= 12) return;
  GameState.spellSlots.push(char);
  btn.disabled = true;
  btn.classList.add('used');
  renderUnlockLine();
  GameAudio.sfxClick();
  checkUnlockSpell();
}

function renderUnlockLine() {
  const lineEl = $('#unlock-line');
  lineEl.innerHTML = '';
  if (GameState.spellSlots.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'spell-line-empty';
    lineEl.appendChild(empty);
    return;
  }
  GameState.spellSlots.forEach((char, i) => {
    const chip = document.createElement('span');
    chip.className = 'spell-line-char';
    chip.textContent = char;
    chip.addEventListener('click', () => unlockRemoveChar(i));
    lineEl.appendChild(chip);
  });
}

function unlockRemoveChar(index) {
  const removed = GameState.spellSlots.splice(index, 1)[0];
  const btns = document.querySelectorAll('#unlock-chars .spell-char');
  let restored = false;
  btns.forEach(btn => {
    if (!restored && btn.dataset.char === removed && btn.disabled) {
      btn.disabled = false;
      btn.classList.remove('used');
      restored = true;
    }
  });
  renderUnlockLine();
  GameAudio.sfxClick();
}

function clearUnlockSpell() {
  GameState.spellSlots = [];
  document.querySelectorAll('#unlock-chars .spell-char').forEach(btn => {
    btn.disabled = false;
    btn.classList.remove('used');
  });
  renderUnlockLine();
}

function checkUnlockSpell() {
  const correctChars = GameState._correctChars;
  const guess = GameState.spellSlots.join('');
  const answer = correctChars.join('');
  if (guess === answer) {
    onUnlockSpellSuccess();
  }
}

function onUnlockSpellSuccess() {
  const ch = GameState.unlockTarget;
  if (!ch) return;
  // 扣积分
  if (GameState.points < ECONOMY.unlockCost) {
    showToast('积分不足，无法解锁');
    return;
  }
  PointsData.coins -= ECONOMY.unlockCost;
  GameState.points = PointsData.coins;
  persistPoints();
  renderPointsUI();

  // 收录
  if (!GameState.collectedIds.has(ch.id)) {
    GameState.collectedIds.add(ch.id);
    persistCollected();
    submitCollectionScore();
  }
  updateCollectProgress();

  // 展示成功
  $('#unlock-chars').innerHTML = '';
  $('#unlock-success').classList.remove('hidden');
  const nameEl = $('#unlock-success-name');
  if (nameEl) nameEl.textContent = ch.name;
  GameAudio.sfxButton();
  vibrate(30);

  // 更新图鉴
  renderAlbum();
}

function closeUnlockModal() {
  $('#unlock-modal').classList.add('hidden');
  GameState._unlockMode = false;
  GameState.unlockTarget = null;
  GameState.spellSlots = [];
}

// ============ 赞赏（网页版无此能力，按钮已隐藏，函数保留空实现防引用报错）============
function handleReward() {
  showToast('当前环境暂不支持赞赏');
}

// ============ 积分说明 ============
function openPointsHelp() {
  const el = $('#points-help-text');
  if (el) {
    el.innerHTML = [
      '<b>【积分来源】</b>',
      '· 签到：7 天循环，20/20/30/30/40/50/60 分',
      '· 答完 16 题到达结果页：+10 分',
      '· 拼图成功：+10 分（看原图则 +5）',
      '· 拼名成功：+10 分',
      '· 图鉴收集阶梯：5/10/20/30/50/80/100 个分别奖励 30/50/100/150/300/500/1000 分',
      '<b>【积分消耗】</b>',
      '· 积分解锁图鉴：30 分',
      '· 原图预览：20 分/次（每角色 2 次）',
      '· 积分解锁头像：60 分',
      '· 重新随机一次：15 分',
      '· 购买贴纸：5-12 分（一次性消耗）',
      '· 购买画笔：60-120 分（永久）',
      '· 购买调色板：30 分（按贴纸永久）',
    ].join('<br>');
  }
  $('#points-help-modal').classList.remove('hidden');
}

function closePointsHelp() {
  $('#points-help-modal').classList.add('hidden');
}

// ============ 跳转真实人格测试（付费版引流，网页直接跳 URL）============
const REAL_TEST_URL = 'https://miyeji.cn/games/r-mbti-ce-ce-ni-de-jiu-dian-ren-ge';

function goRealTest() {
  GameAudio.sfxButton();
  // 网页环境：直接在新窗口打开付费版真实测试网址
  try {
    window.open(REAL_TEST_URL, '_blank');
  } catch (e) {
    window.location.href = REAL_TEST_URL;
  }
}

// ============ 积分 / 签到 / 分享奖励系统 ============

// 北京时间日期对象
function bjDate() {
  const t = Date.now() + 8 * 3600 * 1000;
  const d = new Date(t);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
}
function dateKey(offsetDays) {
  const b = bjDate();
  const base = Date.UTC(b.y, b.m - 1, b.d) + (offsetDays || 0) * 86400000;
  const dd = new Date(base);
  const p = (n) => (n < 10 ? '0' + n : '' + n);
  return dd.getUTCFullYear() + '-' + p(dd.getUTCMonth() + 1) + '-' + p(dd.getUTCDate());
}
function todayKey() { return dateKey(0); }
function yesterdayKey() { return dateKey(-1); }

// 默认积分存档
function defaultPointsData() {
  return {
    coins: 0,
    checkIn: { lastDate: '', streak: 0 },
    share: { date: '', noteCount: 0, commentCount: 0 },
  };
}

// 读取/合并积分存档（幂等）
function loadPointsData(data) {
  const base = defaultPointsData();
  if (!data || typeof data !== 'object') return base;
  const out = Object.assign({}, base, data);
  out.checkIn = Object.assign({}, base.checkIn, data.checkIn || {});
  out.share = Object.assign({}, base.share, data.share || {});
  out.coins = (typeof out.coins === 'number' && isFinite(out.coins)) ? out.coins : 0;
  return out;
}

let PointsData = defaultPointsData();

function persistPoints() {
  PLATFORM.storageSet(POINTS_KEY, PointsData);
}

function restorePoints() {
  return PLATFORM.storageGet(POINTS_KEY, null).then((data) => {
    PointsData = loadPointsData(data);
    GameState.points = PointsData.coins;
    renderPointsUI();
  });
}

function addCoins(n) {
  if (!n || n <= 0) return;
  PointsData.coins += n;
  GameState.points = PointsData.coins;
  persistPoints();
  renderPointsUI();
}

// 扣积分（返回是否成功）
function spendCoins(n) {
  if (!n || n <= 0) return true;
  if (PointsData.coins < n) return false;  // 积分不足
  PointsData.coins -= n;
  GameState.points = PointsData.coins;
  persistPoints();
  renderPointsUI();
  return true;
}

function renderPointsUI() {
  const el = $('#points-value');
  if (el) el.textContent = GameState.points;
  const ap = $('#album-points');
  if (ap) ap.textContent = GameState.points;
  // 签到按钮状态
  renderCheckInState();
}

// ---------- 签到 ----------
function canCheckIn() {
  return PointsData.checkIn.lastDate !== todayKey();
}
function checkInTodayIndex() {
  const c = PointsData.checkIn;
  if (c.lastDate === todayKey()) return c.streak;      // 已签
  if (c.lastDate === yesterdayKey()) return c.streak >= 7 ? 1 : c.streak + 1;
  return 1;
}
function doCheckIn() {
  if (!canCheckIn()) { showToast('今天已经签过啦'); return; }
  const c = PointsData.checkIn;
  let next;
  if (c.lastDate === yesterdayKey()) next = c.streak >= 7 ? 1 : c.streak + 1;
  else next = 1;
  const gain = ECONOMY.checkInRewards[next - 1] || 0;
  c.lastDate = todayKey();
  c.streak = next;
  addCoins(gain);
  showToast('签到成功 +' + gain + ' 积分');
  vibrate(20);
  renderCheckInState();
}
function renderCheckInState() {
  const btn = $('#btn-checkin');
  if (!btn) return;
  const rewards = ECONOMY.checkInRewards;
  const idx = checkInTodayIndex();
  const signedToday = !canCheckIn();
  btn.textContent = signedToday ? '今日已签到' : ('签到 +' + rewards[idx - 1]);
  btn.disabled = signedToday;
  btn.classList.toggle('btn-ghost', signedToday);
  btn.classList.toggle('btn-primary', !signedToday);
}

// ---------- 分享奖励 ----------
function shareRewardLeft(type) {
  const s = PointsData.share;
  if (s.date !== todayKey()) {
    s.date = todayKey();
    s.noteCount = 0;
    s.commentCount = 0;
  }
  const used = type === 'note' ? s.noteCount : s.commentCount;
  return Math.max(0, ECONOMY.shareDailyLimit - used);
}
function grantShareReward(type) {
  if (shareRewardLeft(type) <= 0) return 0;
  const s = PointsData.share;
  if (s.date !== todayKey()) { s.date = todayKey(); s.noteCount = 0; s.commentCount = 0; }
  const gain = type === 'note' ? ECONOMY.shareNoteReward : ECONOMY.shareCommentReward;
  if (type === 'note') s.noteCount += 1; else s.commentCount += 1;
  addCoins(gain);
  return gain;
}

// ============ 战报图生成 + 分享 ============
// 生成战报 canvas，返回 Promise<dataURL>（等头像加载完成后再导出）
function generateShareImage() {
  const ch = GameState.currentChar;
  const guessed = GameState.guessed;      // 是否拼对
  const revealed = GameState.revealed;    // 是否已揭晓名字

  const W = 600;
  const H = 900;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  return new Promise((resolve) => {
    // 背景（浅紫）
    ctx.fillStyle = '#f5f2f8';
    ctx.fillRect(0, 0, W, H);

    // 顶部 R∞M 标志
    ctx.fillStyle = '#5b3a8e';
    ctx.font = 'bold 40px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('R∞M', W / 2, 90);

    // 副标题
    ctx.fillStyle = '#6b5a8a';
    ctx.font = '22px sans-serif';
    ctx.fillText('测测你的人格像谁', W / 2, 140);

    // 头像区（圆角矩形）
    const avatarX = 150, avatarY = 180, avatarSize = 300;
    ctx.fillStyle = '#e8dff5';
    roundRect(ctx, avatarX, avatarY, avatarSize, avatarSize, 20);
    ctx.fill();

    function drawNameAndFooter() {
      // 名字 / 问号
      ctx.fillStyle = '#1a1a1a';
      ctx.font = 'bold 48px sans-serif';
      if (guessed || revealed) {
        ctx.fillText(ch.name, W / 2, avatarY + avatarSize + 80);
      } else {
        ctx.fillText('？', W / 2, avatarY + avatarSize + 80);
      }

      // 底部 slogan
      ctx.fillStyle = '#6b5a8a';
      ctx.font = '24px sans-serif';
      ctx.fillText('来猜猜，你的神秘人格是谁？', W / 2, avatarY + avatarSize + 140);

      ctx.fillStyle = '#c9a96e';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText('来 R∞MBTI 测测你的人格像谁', W / 2, H - 80);
    }

    // 尝试绘制头像（用 dataURL，避免相对路径在容器里加载失败）
    const drawAvatar = (src) => {
      const avatarImg = new Image();
      avatarImg.onload = () => {
        ctx.save();
        roundRect(ctx, avatarX, avatarY, avatarSize, avatarSize, 20);
        ctx.clip();
        ctx.drawImage(avatarImg, avatarX, avatarY, avatarSize, avatarSize);
        ctx.restore();
        drawNameAndFooter();
        resolve(canvas.toDataURL('image/png'));
      };
      avatarImg.onerror = () => {
        // 占位：首字
        ctx.fillStyle = '#5b3a8e';
        ctx.font = 'bold 120px sans-serif';
        ctx.fillText(Array.from(ch.name)[0], W / 2, avatarY + avatarSize / 2 + 40);
        drawNameAndFooter();
        resolve(canvas.toDataURL('image/png'));
      };
      avatarImg.src = src;
    };
    // 优先用缓存 dataURL，没有则异步加载
    // 若当前角色已 DIY 保存（showDiy），战报头像用 DIY 成品
    if (GameState.showDiy && DiyResults[ch.id]) {
      drawAvatar(DiyResults[ch.id]);
    } else if (AVATAR_CACHE[ch.id]) {
      drawAvatar(AVATAR_CACHE[ch.id]);
    } else {
      loadAvatarDataUrl(ch.id).then(drawAvatar).catch(() => drawAvatar(''));
    }
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

// 分享文案（网页版不再发笔记/评论，此函数已无调用方，保留供将来扩展）
function buildShareCopy() {
  const ch = GameState.currentChar;
  const guessed = GameState.guessed;
  const revealed = GameState.revealed;
  if (guessed || revealed) {
    return {
      noteTitle: `我的人格居然是「${ch.name}」`,
      noteContent: `测了 16 道题，结果我的人格像「${ch.name}」？！\n\n这个测试是随机的，我拼了半天名字才猜出来。来测测你的人格像谁，看看你是不是也抽到个离谱角色。\n\n#R∞MBTI #测测你的人格像谁`,
      comment: `我的人格居然是「${ch.name}」，你敢来测测你像谁吗？`,
    };
  } else {
    return {
      noteTitle: '测完我只看到一个神秘头像…',
      noteContent: '测了 16 道题，结果给我一个神秘头像，名字居然是问号，要我一个字一个字拼出来。\n\n我还没拼出来，你先来试试，看你能不能猜出这是谁。\n\n#R∞MBTI #测测你的人格像谁',
      comment: '测完只看到一个神秘头像，你猜得出这是哪个角色吗？',
    };
  }
}

async function handleShareNote() {
  GameAudio.sfxButton();
  // 网页版：生成战报图并下载到本地（原"发笔记到小红书"改为"下载战报图"）
  const img = await generateShareImage();
  PLATFORM.saveImageToPhotosAlbum(img).then(() => {
    showToast('战报图已生成并下载');
  }).catch(() => {
    showToast('下载失败，请稍后再试');
  });
}

// ============ 初始化 ============
function init() {
  initAudio();
  initIntro();
  initQuiz();
  initPuzzle();
  initDIY();

  // 结果页按钮
  $('#btn-spell-clear').addEventListener('click', () => { clearSpell(); GameAudio.sfxClick(); });
  $('#btn-share-note').addEventListener('click', handleShareNote);
  $('#btn-album-result').addEventListener('click', () => openAlbum('result'));
  $('#btn-retest').addEventListener('click', () => { GameAudio.sfxButton(); startQuiz(); });
  $('#btn-home').addEventListener('click', () => { GameAudio.sfxButton(); showScreen('screen-intro'); });
  $('#btn-real-test').addEventListener('click', goRealTest);

  // 重新随机一次（先弹确认框）
  $('#btn-reroll').addEventListener('click', () => { GameAudio.sfxButton(); handleReroll(); });
  $('#reroll-yes').addEventListener('click', () => { GameAudio.sfxButton(); confirmReroll(); });
  $('#reroll-no').addEventListener('click', () => { GameAudio.sfxClick(); closeRerollModal(); });
  $('#reroll-modal').addEventListener('click', (e) => {
    if (e.target === $('#reroll-modal')) closeRerollModal();
  });

  // 积分说明（首页 + 结果页共用弹窗）
  $('#btn-points-help-intro').addEventListener('click', () => { GameAudio.sfxButton(); openPointsHelp(); });
  $('#btn-points-help-close').addEventListener('click', closePointsHelp);
  $('#points-help-modal').addEventListener('click', (e) => {
    if (e.target === $('#points-help-modal')) closePointsHelp();
  });

  // 签到按钮（首页）
  const checkinBtn = $('#btn-checkin');
  if (checkinBtn) checkinBtn.addEventListener('click', () => { doCheckIn(); GameAudio.sfxButton(); });

  // 图鉴页
  $('#btn-album-back').addEventListener('click', () => {
    // 从结果页进入则返回结果页，否则返回首页
    if (GameState.albumReturn === 'result' && GameState.currentChar) {
      showScreen('screen-result');
    } else {
      showScreen('screen-intro');
    }
  });

  // 图鉴大图弹窗（点击已收录角色）
  $('#btn-album-detail-close').addEventListener('click', closeAlbumDetail);
  $('#album-detail-modal').addEventListener('click', (e) => {
    if (e.target === $('#album-detail-modal')) closeAlbumDetail();
  });

  // 积分解锁弹窗
  const unlockModal = $('#unlock-modal');
  if (unlockModal) {
    $('#unlock-clear').addEventListener('click', () => { clearUnlockSpell(); GameAudio.sfxClick(); });
    $('#unlock-close').addEventListener('click', closeUnlockModal);
    unlockModal.addEventListener('click', (e) => { if (e.target === unlockModal) closeUnlockModal(); });
  }

  // 排行榜页
  $('#btn-rank-back').addEventListener('click', () => showScreen('screen-intro'));
  document.querySelectorAll('.rank-tab').forEach(t => {
    t.addEventListener('click', () => loadRank(t.dataset.period));
  });

  // 恢复图鉴数据 + 积分数据（异步，恢复后刷新 UI）
  restoreCollected().then(() => {
    GameState._collectedRestored = true;
    // 图鉴数据恢复后，若图鉴页已打开则重渲染
    if ($('#screen-album').classList.contains('active')) renderAlbum();
  });
  restorePoints();
}

// 启动
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
}
