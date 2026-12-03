/* R∞MBTI 恶搞版 · 拼图解谜模块
 * 6×6 = 36 片方形拼图
 * - 碎片固定方向（不做旋转）
 * - 画布无格子限制，自由放置
 * - 放对位置（坐标容差内）自动吸附固定
 * - 拼图页含「关闭」「说明」按钮
 * - 原图预览：20 分/次，每角色限 2 次，看了原图拼图奖励减半
 */

// ============ 拼图配置 ============
const PUZZLE = {
  grid: 6,                    // 6×6
  slotSize: 56,               // 画布上每片的目标显示尺寸（px），会在 openPuzzle 里按屏幕宽度动态计算
  snapDist: 22,               // 吸附容差（像素，判断放对）
  previewCost: 20,            // 原图预览积分
  previewLimit: 2,            // 每角色原图预览次数
};

// 根据可用宽度计算每片碎片的目标尺寸，保证画布（6×slotSize）不超出画布容器
function calcSlotSize() {
  const board = $('#puzzle-board');
  // 优先用画布父容器（#screen-puzzle）的实际内容宽度
  const parent = board && board.parentElement;
  let availW = 0;
  if (parent) {
    availW = parent.clientWidth;
  }
  if (!availW || availW <= 0) {
    // 兜底：用视口宽度
    availW = Math.min(window.innerWidth, 620) - 44;
  }
  const size = Math.floor(availW / PUZZLE.grid);
  // 下限保护，避免太小
  return Math.max(40, Math.min(size, 56));
}

// 应用画布尺寸：宽高 = grid × slotSize，严丝合缝容纳 6×6 片
function applyBoardSize() {
  const board = $('#puzzle-board');
  if (!board) return;
  const g = PUZZLE.grid;
  const s = PUZZLE.slotSize;
  const total = g * s;
  board.style.width = total + 'px';
  board.style.height = total + 'px';
}

// ============ 拼图状态 ============
const PuzzleState = {
  ch: null,                   // 当前角色
  pieces: [],                 // 碎片数据 { index, img, rotate, x, y, placed, correctRot }
  boardEl: null,              // 画布元素
  drag: null,                 // 当前拖拽中的碎片
  placedCount: 0,             // 已放置正确的碎片数
  previewUsed: 0,             // 已预览次数
  solved: false,              // 是否已拼完
  hasRewarded: false,         // 拼图奖励是否已发放（每角色首次）
};

// ============ 生成拼图碎片 ============
// 把角色头像切成 grid×grid 块，返回 Promise（等图片加载）。
// 统一走 loadAvatarDataUrl（与图鉴同一套、已被验证在容器里可用的路径），拿到 dataURL 后再切片，
// 彻底避免直接对相对路径原始 img 做 canvas 操作（可能被容器污染 → toDataURL 抛异常 → 碎片全空）。
function generatePuzzlePieces(ch) {
  return loadAvatarDataUrl(ch.id).then((dataUrl) => {
    // 缓存已由 loadAvatarDataUrl 完成；这里只需用 dataURL 加载图片再切片
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        try {
          const g = PUZZLE.grid;
          const srcW = img.naturalWidth || img.width;
          const srcH = img.naturalHeight || img.height;
          // 以头像短边为基准，裁成正方形
          const side = Math.min(srcW, srcH);
          const sx = (srcW - side) / 2;
          const sy = (srcH - side) / 2;
          const pieceSrc = side / g;

          const pieces = [];
          for (let r = 0; r < g; r++) {
            for (let c = 0; c < g; c++) {
              // 切出每块到独立 canvas（含透明背景）
              const pc = document.createElement('canvas');
              pc.width = 100;
              pc.height = 100;
              const pctx = pc.getContext('2d');
              pctx.drawImage(img, sx + c * pieceSrc, sy + r * pieceSrc, pieceSrc, pieceSrc, 0, 0, 100, 100);
              pieces.push({
                index: r * g + c,      // 0..35
                row: r,
                col: c,
                img: pc.toDataURL('image/png'),
                rotate: 0,             // 固定方向，始终为 0
                x: 0, y: 0,            // 画布内坐标（吸附后）
                placed: false,
              });
            }
          }
          resolve(pieces);
        } catch (e) {
          reject(new Error('头像数据读取失败'));
        }
      };
      img.onerror = () => reject(new Error('头像加载失败'));
      img.src = dataUrl;  // dataURL 加载，不会污染 canvas
    });
  });
}

// ============ 打乱碎片 ============
function shufflePuzzlePieces(pieces) {
  // 只打乱位置，不旋转（碎片保持原始方向）
  const arr = pieces.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ============ 打开拼图页 ============
async function openPuzzle(ch) {
  PuzzleState.ch = ch;
  PuzzleState.placedCount = 0;
  PuzzleState.solved = false;
  PuzzleState.hasRewarded = false;
  PuzzleState.previewUsed = loadPreviewUsed(ch.id);

  // 先显示拼图页（让容器可见，才能读到准确宽度）
  showScreen('screen-puzzle');

  // 再动态计算碎片尺寸 + 画布尺寸（保证画布严丝合缝容纳 6×6）
  PUZZLE.slotSize = calcSlotSize();
  applyBoardSize();

  // 提示加载中
  const boardEl = $('#puzzle-board');
  boardEl.innerHTML = '<div class="puzzle-loading">拼图生成中…</div>';

  try {
    const pieces = await generatePuzzlePieces(ch);
    PuzzleState.pieces = shufflePuzzlePieces(pieces);
    PuzzleState.boardEl = boardEl;

    // 渲染碎片托盘
    renderPuzzleTray(PuzzleState.pieces);

    // 清空画布（保留已吸附碎片）
    boardEl.innerHTML = '';
    PuzzleState.pieces.forEach(p => { p.x = 0; p.y = 0; p.placed = false; p.rotate = 0; });

    // 更新原图预览按钮状态
    renderPreviewState();
    // 进度
    updatePuzzleProgress();
  } catch (e) {
    boardEl.innerHTML = '<div class="puzzle-loading">头像加载失败，请返回重试</div>';
  }
}

// ============ 渲染碎片托盘（底部可左右滑动） ============
function renderPuzzleTray(pieces) {
  const tray = $('#puzzle-tray');
  tray.innerHTML = '';
  pieces.forEach((p, idx) => {
    const chip = createPieceChip(p);
    chip.dataset.inTray = '1';
    tray.appendChild(chip);
  });
  updateTrayArrows();
}

// 创建一个可拖拽的碎片元素（托盘和画布共用）
function createPieceChip(p) {
  const chip = document.createElement('div');
  chip.className = 'puzzle-piece';
  chip.dataset.index = p.index;
  chip.innerHTML = `<img src="${p.img}" draggable="false">`;
  // 固定方向，不做旋转
  chip.style.transform = 'rotate(0deg)';
  // 碎片尺寸跟随 slotSize（与画布吸附坐标一致）
  chip.style.width = PUZZLE.slotSize + 'px';
  chip.style.height = PUZZLE.slotSize + 'px';

  // 单指拖拽（触摸 / 鼠标）
  chip.addEventListener('pointerdown', (e) => {
    if (p.placed) return;
    e.preventDefault();
    startDrag(chip, p, e);
  });

  return chip;
}

// ============ 拖拽逻辑 ============
// 碎片可来自「托盘」或「画布上未吸附」；拖到画布内则留驻画布，放错可继续拖。
function startDrag(chipEl, piece, e) {
  if (piece.placed) return; // 已吸附的不能再动

  const board = PuzzleState.boardEl;
  const boardRect = board.getBoundingClientRect();

  // 创建拖拽中的浮动碎片（跟随手指）
  const dragEl = document.createElement('div');
  dragEl.className = 'puzzle-piece puzzle-piece-dragging';
  dragEl.style.width = PUZZLE.slotSize + 'px';
  dragEl.style.height = PUZZLE.slotSize + 'px';
  dragEl.style.transform = 'rotate(0deg)';
  dragEl.innerHTML = `<img src="${piece.img}" draggable="false">`;
  dragEl.style.position = 'fixed';
  dragEl.style.zIndex = '1000';
  dragEl.style.pointerEvents = 'none';
  dragEl.style.left = (e.clientX - PUZZLE.slotSize / 2) + 'px';
  dragEl.style.top = (e.clientY - PUZZLE.slotSize / 2) + 'px';
  document.body.appendChild(dragEl);

  // 原碎片变淡
  chipEl.style.opacity = '0.3';

  const state = { piece, chipEl, dragEl, boardRect, board };

  function onMove(ev) {
    ev.preventDefault();
    dragEl.style.left = (ev.clientX - PUZZLE.slotSize / 2) + 'px';
    dragEl.style.top = (ev.clientY - PUZZLE.slotSize / 2) + 'px';
  }

  function onUp(ev) {
    document.removeEventListener('pointermove', onMove);
    document.removeEventListener('pointerup', onUp);
    document.removeEventListener('pointercancel', onUp);

    const cx = ev.clientX;
    const cy = ev.clientY;

    // 判断是否落在画布内
    if (cx >= boardRect.left && cx <= boardRect.right && cy >= boardRect.top && cy <= boardRect.bottom) {
      // 计算相对画布的坐标（中心点）
      const relX = cx - boardRect.left - PUZZLE.slotSize / 2;
      const relY = cy - boardRect.top - PUZZLE.slotSize / 2;
      tryPlacePiece(state, relX, relY);
    } else {
      // 拖到画布外：取消本次拖动
      // 若碎片原本在画布上（未吸附），恢复显示；若在托盘，恢复托盘显示
      dragEl.remove();
      restoreChip(chipEl, piece);
    }
  }

  document.addEventListener('pointermove', onMove);
  document.addEventListener('pointerup', onUp);
  document.addEventListener('pointercancel', onUp);
}

// 恢复碎片的原显示（托盘碎片保持，画布碎片恢复原位）
function restoreChip(chipEl, piece) {
  if (piece.placed) { chipEl.style.opacity = '1'; return; }
  // 未吸附：若碎片在画布上，chipEl 本身还在画布，恢复透明度即可
  chipEl.style.opacity = '1';
}

// ============ 尝试放置碎片 ============
function tryPlacePiece(state, relX, relY) {
  const { piece, chipEl, dragEl, board } = state;
  const g = PUZZLE.grid;

  // 目标位置（碎片在画布内的正确位置）
  const targetX = piece.col * PUZZLE.slotSize;
  const targetY = piece.row * PUZZLE.slotSize;

  // 位置容差（碎片固定方向，无需判断角度）
  const distX = Math.abs(relX - targetX);
  const distY = Math.abs(relY - targetY);
  const posOk = distX <= PUZZLE.snapDist && distY <= PUZZLE.snapDist;

  if (posOk) {
    // 放置正确：吸附
    piece.placed = true;
    piece.x = targetX;
    piece.y = targetY;
    piece.rotate = 0;

    dragEl.remove();
    if (chipEl.dataset && chipEl.dataset.inTray === '1') {
      // 来自托盘：移除托盘碎片
      chipEl.remove();
      updateTrayArrows();
    } else {
      // 来自画布：移除画布上的旧碎片
      chipEl.remove();
    }

    // 在画布上绘制该碎片（绝对定位，吸附）
    renderPlacedPiece(piece);
    PuzzleState.placedCount++;
    GameAudio.sfxButton();
    vibrate(20);

    updatePuzzleProgress();

    // 判断是否拼完
    if (PuzzleState.placedCount === PuzzleState.pieces.length) {
      onPuzzleSolved();
    }
  } else {
    // 放错：碎片留驻画布，位置即拖放位置（可继续拖动）
    dragEl.remove();
    placeOnBoardFree(chipEl, piece, relX, relY);
    vibrate(10);
  }
}

// 放错时：把碎片放到画布上自由位置（不吸附），保留在画布上可继续拖
function placeOnBoardFree(chipEl, piece, relX, relY) {
  const board = PuzzleState.boardEl;
  // 若碎片来自托盘，从托盘移除并加入画布
  if (chipEl.dataset && chipEl.dataset.inTray === '1') {
    chipEl.dataset.inTray = '0';
    board.appendChild(chipEl);
    updateTrayArrows();
  }
  // 定位到拖放位置（钳制在画布范围内）
  const boardW = board.clientWidth;
  const boardH = board.clientHeight;
  const sz = PUZZLE.slotSize;
  const x = Math.max(0, Math.min(relX, boardW - sz));
  const y = Math.max(0, Math.min(relY, boardH - sz));
  chipEl.classList.add('puzzle-piece-free');
  chipEl.style.position = 'absolute';
  chipEl.style.left = x + 'px';
  chipEl.style.top = y + 'px';
  chipEl.style.opacity = '1';
  piece.x = x;
  piece.y = y;
}

// ============ 在画布上渲染已吸附的碎片 ============
function renderPlacedPiece(piece) {
  const board = PuzzleState.boardEl;
  const el = document.createElement('div');
  el.className = 'puzzle-placed';
  el.style.width = PUZZLE.slotSize + 'px';
  el.style.height = PUZZLE.slotSize + 'px';
  el.style.left = piece.x + 'px';
  el.style.top = piece.y + 'px';
  el.innerHTML = `<img src="${piece.img}" draggable="false">`;
  board.appendChild(el);
}

// ============ 托盘左右翻页箭头 ============
function trayScroll(dir) {
  const tray = $('#puzzle-tray');
  const amount = 160; // 每次滚动像素
  tray.scrollBy({ left: dir * amount, behavior: 'smooth' });
  // 滚动结束后更新箭头状态
  setTimeout(updateTrayArrows, 300);
}
function updateTrayArrows() {
  const tray = $('#puzzle-tray');
  const leftBtn = $('#btn-tray-left');
  const rightBtn = $('#btn-tray-right');
  if (!tray || !leftBtn || !rightBtn) return;
  // 只在溢出时才显示箭头
  const overflow = tray.scrollWidth > tray.clientWidth + 1;
  if (!overflow) {
    leftBtn.classList.add('hidden');
    rightBtn.classList.add('hidden');
    return;
  }
  leftBtn.classList.toggle('hidden', tray.scrollLeft <= 0);
  rightBtn.classList.toggle('hidden', tray.scrollLeft + tray.clientWidth >= tray.scrollWidth - 1);
}

// ============ 更新进度 ============
function updatePuzzleProgress() {
  const total = PUZZLE.grid * PUZZLE.grid;
  const el = $('#puzzle-progress');
  if (el) el.textContent = `${PuzzleState.placedCount} / ${total}`;
}

// ============ 拼图完成 ============
function onPuzzleSolved() {
  PuzzleState.solved = true;
  const ch = PuzzleState.ch;

  // 发放拼图积分（每角色首次；看了原图减半）
  if (!PuzzleState.hasRewarded) {
    PuzzleState.hasRewarded = true;
    let gain = ECONOMY.puzzleReward || 10;
    if (PuzzleState.previewUsed > 0) {
      gain = Math.ceil(gain / 2); // 看了原图减半
    }
    grantPuzzleReward(ch, gain);
  }

  // 显示完成提示
  showToast('拼图完成！' + ch.name + ' 现身了');
  vibrate(30);

  // 延迟后自动返回结果页
  setTimeout(() => {
    closePuzzle(true);
  }, 1200);
}

// ============ 拼图积分发放（每角色首次） ============
function grantPuzzleReward(ch, gain) {
  const key = `roobti_anime_puzzle_rewarded_${ch.id}`;
  // 检查是否已发过
  PLATFORM.storageGet(key, false).then((rewarded) => {
    if (rewarded) return; // 已发过
    addCoins(gain);
    PLATFORM.storageSet(key, true);
    showToast('拼图成功 +' + gain + ' 积分');
  });
}

// ============ 原图预览 ============
function loadPreviewUsed(charId) {
  // 从存储读取该角色已预览次数（按天/永久？先按永久累计，但限制2次）
  const key = `roobti_anime_preview_${charId}`;
  let used = 0;
  try {
    used = parseInt(localStorage.getItem(key) || '0', 10) || 0;
  } catch (e) {}
  return used;
}

function renderPreviewState() {
  const btn = $('#btn-puzzle-preview');
  if (!btn) return;
  const left = Math.max(0, PUZZLE.previewLimit - PuzzleState.previewUsed);
  if (left <= 0) {
    btn.disabled = true;
    btn.textContent = '原图预览次数已用完';
  } else {
    btn.disabled = false;
    btn.textContent = `看原图提示 (${PUZZLE.previewCost}分 · 剩${left}次)`;
  }
}

function doPuzzlePreview() {
  if (PuzzleState.previewUsed >= PUZZLE.previewLimit) {
    showToast('原图预览次数已用完');
    return;
  }
  if (GameState.points < PUZZLE.previewCost) {
    showToast('积分不足，无法预览原图');
    return;
  }
  // 扣积分
  spendCoins(PUZZLE.previewCost);
  PuzzleState.previewUsed++;
  const key = `roobti_anime_preview_${PuzzleState.ch.id}`;
  try { localStorage.setItem(key, String(PuzzleState.previewUsed)); } catch (e) {}

  // 显示原图（弹出一个小窗展示完整头像）
  showPreviewModal(PuzzleState.ch);
  renderPreviewState();
}

function showPreviewModal(ch) {
  const modal = $('#puzzle-preview-modal');
  const imgEl = $('#puzzle-preview-img');
  // 统一走 loadAvatarDataUrl（base64 内嵌），确保一定加载成功
  if (AVATAR_CACHE[ch.id]) {
    imgEl.style.backgroundImage = `url(${AVATAR_CACHE[ch.id]})`;
    applyPreviewStyle();
  } else {
    loadAvatarDataUrl(ch.id).then((url) => {
      imgEl.style.backgroundImage = `url(${url})`;
      applyPreviewStyle();
    }).catch(() => {
      imgEl.textContent = Array.from(ch.name)[0];
    });
  }
  function applyPreviewStyle() {
    imgEl.style.backgroundSize = 'cover';
    imgEl.style.backgroundPosition = 'center';
  }
  modal.classList.remove('hidden');
}

function closePreviewModal() {
  $('#puzzle-preview-modal').classList.add('hidden');
}

// ============ 关闭拼图页 ============
function closePuzzle(solved) {
  showScreen('screen-result');
  // 若拼图完成，刷新结果页头像为清晰版
  if (solved) {
    GameState.puzzleSolved = true;
    revealAvatar();
    // 收录判定：拼图 + 拼名都完成才收录图鉴
    tryCollectCharacter(GameState.currentChar);
    // 若拼名已完成，同步更新成功文案为"已收录"
    if (typeof updateSpellSuccessText === 'function') {
      updateSpellSuccessText();
    }
  }
}

// 拼图完成后，结果页头像变清晰（移除模糊/马赛克）
function revealAvatar() {
  const ch = GameState.currentChar;
  const avatarEl = $('#char-avatar');
  // 优先：当前角色已 DIY 且处于 showDiy 状态 → 显示 DIY 成品
  if (GameState.showDiy && DiyResults[ch.id]) {
    avatarEl.style.backgroundImage = `url(${DiyResults[ch.id]})`;
    avatarEl.style.backgroundSize = 'cover';
    avatarEl.style.backgroundPosition = 'center';
    avatarEl.style.filter = 'none';
    avatarEl.textContent = '';
    avatarEl.classList.remove('avatar-blurred');
    avatarEl.classList.remove('puzzle-hint');
    return;
  }
  // 否则用缓存的原图 dataURL
  const cached = AVATAR_CACHE[ch.id];
  const full = cached || avatarEl.dataset.fullImg || avatarUrl(ch.id);
  avatarEl.style.backgroundImage = `url(${full})`;
  avatarEl.style.backgroundSize = 'cover';
  avatarEl.style.backgroundPosition = 'center';
  avatarEl.style.filter = 'none';
  avatarEl.textContent = '';
  avatarEl.classList.remove('avatar-blurred');
  avatarEl.classList.remove('puzzle-hint');
}

// ============ 结果页头像点击 → 弹窗选择拼图或积分解锁 ============
function openAvatarActionModal(ch) {
  $('#avatar-action-modal').classList.remove('hidden');
}

function closeAvatarActionModal() {
  $('#avatar-action-modal').classList.add('hidden');
}

// ============ 初始化拼图模块（在 init 里调用） ============
function initPuzzle() {
  // 拼图页按钮
  $('#btn-puzzle-close').addEventListener('click', () => closePuzzle(false));
  $('#btn-puzzle-help').addEventListener('click', () => {
    $('#puzzle-help-modal').classList.remove('hidden');
  });
  $('#btn-puzzle-help-close').addEventListener('click', () => {
    $('#puzzle-help-modal').classList.add('hidden');
  });
  $('#btn-puzzle-preview').addEventListener('click', doPuzzlePreview);

  // 托盘翻页箭头
  $('#btn-tray-left').addEventListener('click', () => trayScroll(-1));
  $('#btn-tray-right').addEventListener('click', () => trayScroll(1));

  // 原图预览弹窗
  $('#btn-preview-close').addEventListener('click', closePreviewModal);
  $('#puzzle-preview-modal').addEventListener('click', (e) => {
    if (e.target === $('#puzzle-preview-modal')) closePreviewModal();
  });

  // 结果页头像 → 弹窗（仅未解锁头像时弹出；已解锁则点击无反应）
  $('#char-avatar').addEventListener('click', () => {
    if (GameState.puzzleSolved) return; // 头像已解锁，不再弹拼图弹窗
    openAvatarActionModal(GameState.currentChar);
  });

  // 头像操作弹窗按钮
  $('#btn-avatar-puzzle').addEventListener('click', () => {
    closeAvatarActionModal();
    openPuzzle(GameState.currentChar);
  });
  $('#btn-avatar-unlock').addEventListener('click', () => {
    closeAvatarActionModal();
    unlockAvatarByPoints(GameState.currentChar);
  });
  $('#btn-avatar-action-close').addEventListener('click', closeAvatarActionModal);
  $('#avatar-action-modal').addEventListener('click', (e) => {
    if (e.target === $('#avatar-action-modal')) closeAvatarActionModal();
  });
}

// 积分解锁头像（直接收录，一步到位：头像+名字都解锁）
function unlockAvatarByPoints(ch) {
  const cost = ECONOMY.avatarUnlockCost || 60;
  if (GameState.points < cost) {
    showToast('积分不足，无法直接解锁头像');
    return;
  }
  spendCoins(cost);
  GameState.puzzleSolved = true;
  GameState.spellSolved = true;
  revealAvatar();
  // 名字也一并显示
  if (!GameState.guessed) {
    showCharName(ch.name);
    GameState.guessed = true;
    GameState.revealed = true;
    $('#spell-question').classList.add('hidden');
    $('#spell-tip').classList.add('hidden');
    $('#spell-chars').classList.add('hidden');
    $('#spell-actions').classList.add('hidden');
    $('#spell-success').classList.remove('hidden');
  }
  tryCollectCharacter(ch);
  if (typeof updateSpellSuccessText === 'function') {
    updateSpellSuccessText();
  }
  showToast('已用 ' + cost + ' 积分直接解锁并收录');
}
