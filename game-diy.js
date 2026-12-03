/* R∞MBTI 恶搞版 · DIY 大头贴编辑器
 * 功能：
 * - 结果页头像+名字解锁后，出现「DIY」按钮进入
 * - 给头像加装饰贴纸（拖拽/缩放/旋转）、画笔涂鸦
 * - 调色板：选中贴纸可改色（预设色板，免费预览，保存时结算购买）
 * - 保存合成图 → 覆盖进图鉴大图（结果页 + 图鉴显示 DIY 后的样子）
 *
 * 经济规则：
 * - 贴纸 = 一次性消耗（用了就消失，要重买）
 * - 画笔 = 永久（买一次所有头像可用），颜色即画笔，无调色盘
 * - 调色板 = 永久能力（按贴纸单独购买，买一次该贴纸永久可调色）
 */

// ============ DIY 状态 ============
const DIYState = {
  ch: null,               // 当前角色
  canvas: null,           // 主画布（合成用）
  ctx: null,
  avatarUrl: null,        // 头像 dataURL
  avatarImg: null,        // 已加载的头像 Image（缓存，同步重绘避免闪烁）
  stickers: [],           // 画布上的贴纸 [{ id, el, x, y, scale, rotate, hue }]
  selected: null,         // 当前选中的贴纸
  strokes: [],            // 画笔路径 [{ color, points: [{x,y}...] }]
  currentStroke: null,    // 正在画的路径
  brushColor: '#1a1a1a',  // 当前画笔颜色
  brushId: 'brush-black',
  mode: 'brush',          // brush | sticker
  drawing: false,
};

// ============ 持久化：玩家拥有的物品 ============
// ownedStickers: { 'sticker-01': 剩余数量, ... }   贴纸是消耗品，存数量
// ownedBrushes:  { 'brush-black': true, ... }       画笔永久
// ownedPalettes: { 'sticker-01': true, ... }        调色板永久（按贴纸）
// diyResults:    { '角色id': dataURL }              每个角色已保存的 DIY 合成图
const DIY_OWN_KEY = 'roobti_anime_diy_owned';
const DIY_RESULT_KEY = 'roobti_anime_diy_results';

let DiyOwned = {
  stickers: {},      // id -> 剩余数量
  brushes: { 'brush-black': true },  // 免费基础画笔默认拥有
  palettes: {},      // 贴纸id -> true
};

let DiyResults = {};  // 角色id -> dataURL

// 读取/合并 DIY 存档（健壮解析）
function loadDiyOwned(data) {
  const base = { stickers: {}, brushes: { 'brush-black': true }, palettes: {} };
  if (!data || typeof data !== 'object') return base;
  const out = Object.assign({}, base);
  if (data.stickers && typeof data.stickers === 'object') out.stickers = Object.assign({}, data.stickers);
  if (data.brushes && typeof data.brushes === 'object') out.brushes = Object.assign({}, data.brushes);
  if (data.palettes && typeof data.palettes === 'object') out.palettes = Object.assign({}, data.palettes);
  return out;
}

function persistDiyOwned() {
  PLATFORM.storageSet(DIY_OWN_KEY, DiyOwned);
}

function restoreDiyOwned() {
  return PLATFORM.storageGet(DIY_OWN_KEY, null).then((data) => {
    let cur = data;
    if (typeof cur === 'object' && cur && 'data' in cur) cur = cur.data;
    if (typeof cur === 'string') { try { cur = JSON.parse(cur); } catch (e) { cur = null; } }
    DiyOwned = loadDiyOwned(cur);
  });
}

function persistDiyResults() {
  PLATFORM.storageSet(DIY_RESULT_KEY, DiyResults);
}

function restoreDiyResults() {
  return PLATFORM.storageGet(DIY_RESULT_KEY, null).then((data) => {
    let cur = data;
    if (typeof cur === 'object' && cur && 'data' in cur) cur = cur.data;
    if (typeof cur === 'string') { try { cur = JSON.parse(cur); } catch (e) { cur = null; } }
    if (cur && typeof cur === 'object') DiyResults = cur;
    else DiyResults = {};
  });
}

// 判断是否拥有某画笔
function hasBrush(id) { return !!DiyOwned.brushes[id]; }
// 判断是否拥有某贴纸调色板
function hasPalette(stickerId) { return !!DiyOwned.palettes[stickerId]; }
// 某贴纸剩余数量
function stickerCount(stickerId) { return DiyOwned.stickers[stickerId] || 0; }

// ============ 打开 DIY 页 ============
function openDIY(ch) {
  DIYState.ch = ch;
  DIYState.stickers = [];
  DIYState.selected = null;
  DIYState.strokes = [];
  DIYState.currentStroke = null;
  DIYState.avatarUrl = null;
  DIYState.avatarImg = null;
  DIYState.mode = 'brush';
  DIYState.brushColor = '#1a1a1a';
  DIYState.brushId = 'brush-black';

  showScreen('screen-diy');

  // 初始化画布
  setupDiyCanvas(ch);

  // 渲染贴纸栏、画笔栏
  renderDiyStickersBar();
  renderDiyBrushesBar();
  renderDiyPaletteBar();
  updateDiyToolbar();
}

// ============ 画布初始化 ============
function setupDiyCanvas(ch) {
  const wrap = $('#diy-canvas-wrap');
  const canvas = $('#diy-canvas');
  const size = Math.min(wrap.clientWidth, 300);
  canvas.width = size;
  canvas.height = size;
  canvas.style.width = size + 'px';
  canvas.style.height = size + 'px';
  DIYState.canvas = canvas;
  DIYState.ctx = canvas.getContext('2d');

  // 加载头像 dataURL 并绘制（同时缓存 Image 对象，避免拖动时反复异步重载导致闪烁）
  loadAvatarDataUrl(ch.id).then((url) => {
    DIYState.avatarUrl = url;
    const img = new Image();
    img.onload = () => {
      DIYState.avatarImg = img;   // 缓存已加载的头像 Image，供同步重绘
      redrawDiyCanvas();
    };
    img.src = url;
  }).catch(() => {
    // 头像加载失败，画一个占位
    const ctx = DIYState.ctx;
    ctx.fillStyle = '#e8dff5';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#5b3a8e';
    ctx.font = 'bold 60px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(Array.from(ch.name)[0], canvas.width / 2, canvas.height / 2);
  });

  bindDiyCanvasEvents();
}

// 重绘：先画头像，再画所有贴纸，再画涂鸦（全程同步，不异步加载，避免闪烁）
function redrawDiyCanvas() {
  const canvas = DIYState.canvas;
  if (!canvas) return;
  const ctx = DIYState.ctx;
  const size = canvas.width;
  ctx.clearRect(0, 0, size, size);

  // 1. 头像：优先用缓存的 Image 对象同步绘制
  if (DIYState.avatarImg) {
    const img = DIYState.avatarImg;
    const sw = img.naturalWidth || img.width;
    const sh = img.naturalHeight || img.height;
    const side = Math.min(sw, sh);
    ctx.drawImage(img, (sw - side) / 2, (sh - side) / 2, side, side, 0, 0, size, size);
  } else if (DIYState.avatarUrl) {
    // 头像 dataURL 已有但 Image 未就绪（极端情况），异步兜底一次
    const img = new Image();
    img.onload = () => {
      DIYState.avatarImg = img;
      redrawDiyCanvas();
    };
    img.src = DIYState.avatarUrl;
  }
  drawStickersAndStrokes(ctx, size);
}

// 画贴纸 + 涂鸦（在头像之上）
function drawStickersAndStrokes(ctx, size) {
  // 贴纸
  DIYState.stickers.forEach(s => {
    drawStickerOnCanvas(ctx, s, size);
  });
  // 涂鸦
  DIYState.strokes.forEach(stroke => {
    if (stroke.points.length < 1) return;
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = stroke.width || 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
    for (let i = 1; i < stroke.points.length; i++) {
      ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
    }
    ctx.stroke();
  });
  // 当前正在画的
  if (DIYState.currentStroke && DIYState.currentStroke.points.length > 0) {
    const s = DIYState.currentStroke;
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.width || 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(s.points[0].x, s.points[0].y);
    for (let i = 1; i < s.points.length; i++) ctx.lineTo(s.points[i].x, s.points[i].y);
    ctx.stroke();
  }
}

// 画单个贴纸到 canvas（含缩放/旋转/改色）
// 改色：只给贴纸的"不透明像素"染色，不污染透明背景。
// 实现：把贴纸画到离屏 canvas，用 source-in 只在贴纸形状内叠 tint 色，再画回主 canvas。
function drawStickerOnCanvas(ctx, s, size) {
  if (!s.img) return;
  const w = s.baseW * s.scale;
  const h = s.baseH * s.scale;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate((s.rotate || 0) * Math.PI / 180);

  if (s.changedColor) {
    // 用离屏 canvas 做改色合成，保证透明区域不受影响
    const src = s.img;
    const sw = src.naturalWidth || src.width;
    const sh = src.naturalHeight || src.height;
    const off = document.createElement('canvas');
    off.width = sw;
    off.height = sh;
    const octx = off.getContext('2d');
    octx.drawImage(src, 0, 0);
    // source-in：tint 色只画在贴纸已有的不透明像素上
    octx.globalCompositeOperation = 'source-in';
    octx.fillStyle = s.changedColor;
    octx.fillRect(0, 0, sw, sh);
    octx.globalCompositeOperation = 'source-over';
    // 半透明叠加原图，保留贴纸本身细节
    octx.globalCompositeOperation = 'source-atop';
    octx.globalAlpha = 0.4;
    octx.drawImage(src, 0, 0);
    octx.globalAlpha = 1;
    octx.globalCompositeOperation = 'source-over';
    ctx.drawImage(off, -w / 2, -h / 2, w, h);
  } else {
    ctx.drawImage(s.img, -w / 2, -h / 2, w, h);
  }
  ctx.restore();
}

// ============ 画布交互（贴纸拖拽 + 画笔涂鸦） ============
function bindDiyCanvasEvents() {
  const canvas = DIYState.canvas;

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const pos = canvasPoint(canvas, e);
    if (DIYState.mode === 'sticker') {
      // 判断是否点中某个贴纸
      const hit = hitTestSticker(pos);
      if (hit) {
        selectSticker(hit);
        startDragSticker(hit, pos);
      } else {
        selectSticker(null);
      }
    } else {
      // 画笔模式：开始涂鸦
      DIYState.drawing = true;
      DIYState.currentStroke = { color: DIYState.brushColor, width: brushWidth(), points: [pos] };
      redrawDiyCanvas();
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    const pos = canvasPoint(canvas, e);
    if (DIYState.mode === 'sticker' && DIYState.dragSticker) {
      moveDragSticker(pos);
    } else if (DIYState.drawing && DIYState.currentStroke) {
      DIYState.currentStroke.points.push(pos);
      redrawDiyCanvas();
    }
  });

  canvas.addEventListener('pointerup', (e) => {
    if (DIYState.mode === 'sticker' && DIYState.dragSticker) {
      endDragSticker();
    } else if (DIYState.drawing) {
      DIYState.drawing = false;
      if (DIYState.currentStroke && DIYState.currentStroke.points.length > 0) {
        DIYState.strokes.push(DIYState.currentStroke);
      }
      DIYState.currentStroke = null;
    }
  });
  canvas.addEventListener('pointercancel', () => {
    DIYState.drawing = false;
    DIYState.dragSticker = null;
  });
}

function canvasPoint(canvas, e) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  return {
    x: (e.clientX - rect.left) * scaleX,
    y: (e.clientY - rect.top) * scaleY,
  };
}

function brushWidth() { return 4; }

// 命中检测（贴纸，考虑缩放）
function hitTestSticker(pos) {
  // 从后往前（最上层优先）
  for (let i = DIYState.stickers.length - 1; i >= 0; i--) {
    const s = DIYState.stickers[i];
    const halfW = s.baseW * s.scale / 2;
    const halfH = s.baseH * s.scale / 2;
    if (pos.x >= s.x - halfW && pos.x <= s.x + halfW && pos.y >= s.y - halfH && pos.y <= s.y + halfH) {
      return s;
    }
  }
  return null;
}

function selectSticker(s) {
  DIYState.selected = s;
  if (s) {
    DIYState.mode = 'sticker';  // 选中贴纸即进入贴纸模式
  }
  // 高亮：重绘时画边框
  redrawDiyCanvas();
  if (s) {
    // 画选中框
    const ctx = DIYState.ctx;
    const halfW = s.baseW * s.scale / 2;
    const halfH = s.baseH * s.scale / 2;
    ctx.save();
    ctx.strokeStyle = '#c9a96e';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(s.x - halfW, s.y - halfH, halfW * 2, halfH * 2);
    ctx.restore();
    ctx.setLineDash([]);
  }
  // 选中贴纸时显示操作按钮
  const tools = $('#diy-tools');
  if (tools) tools.classList.toggle('hidden', !s);
  updateDiyToolbar();
  renderDiyPaletteBar();
}

function startDragSticker(s, pos) {
  DIYState.dragSticker = { sticker: s, offsetX: pos.x - s.x, offsetY: pos.y - s.y };
}

function moveDragSticker(pos) {
  const d = DIYState.dragSticker;
  if (!d) return;
  d.sticker.x = pos.x - d.offsetX;
  d.sticker.y = pos.y - d.offsetY;
  // 钳制在画布内
  const size = DIYState.canvas.width;
  d.sticker.x = Math.max(0, Math.min(size, d.sticker.x));
  d.sticker.y = Math.max(0, Math.min(size, d.sticker.y));
  selectSticker(d.sticker);
}

function endDragSticker() {
  DIYState.dragSticker = null;
}

// ============ 贴纸栏 ============
function renderDiyStickersBar() {
  const bar = $('#diy-stickers-bar');
  bar.innerHTML = '';
  STICKERS.forEach(s => {
    const owned = stickerCount(s.id) > 0;
    const item = document.createElement('div');
    item.className = 'diy-sticker-item' + (owned ? ' owned' : ' locked');
    // 先用占位，异步转 dataURL 填充，避免相对路径在浏览器/容器里加载失败
    const imgEl = document.createElement('img');
    imgEl.draggable = false;
    imgEl.alt = s.name;
    loadStickerDataUrl(s.id).then((dataUrl) => {
      imgEl.src = dataUrl;
    }).catch(() => {
      // 加载失败兜底：显示名字首字
      imgEl.style.display = 'none';
      item.textContent = Array.from(s.name)[0];
    });
    item.appendChild(imgEl);
    if (!owned) {
      const lock = document.createElement('span');
      lock.className = 'diy-lock';
      lock.textContent = s.price + '分';
      item.appendChild(lock);
    }
    item.addEventListener('click', () => {
      GameAudio.sfxClick();
      onPickSticker(s);
    });
    bar.appendChild(item);
  });
  updateDiyArrows('sticker');
}

// ============ 贴纸/画笔栏左右翻页箭头 ============
function diyScrollBar(kind, dir) {
  const bar = kind === 'sticker' ? $('#diy-stickers-bar') : $('#diy-brushes-bar');
  const amount = 160;
  bar.scrollBy({ left: dir * amount, behavior: 'smooth' });
  setTimeout(() => updateDiyArrows(kind), 300);
}

function updateDiyArrows(kind) {
  const bar = kind === 'sticker' ? $('#diy-stickers-bar') : $('#diy-brushes-bar');
  const leftBtn = kind === 'sticker' ? $('#btn-sticker-left') : $('#btn-brush-left');
  const rightBtn = kind === 'sticker' ? $('#btn-sticker-right') : $('#btn-brush-right');
  if (!bar || !leftBtn || !rightBtn) return;
  // 图片异步加载后可能撑开宽度，延迟一帧再判断
  requestAnimationFrame(() => {
    const overflow = bar.scrollWidth > bar.clientWidth + 1;
    if (!overflow) {
      leftBtn.classList.add('hidden');
      rightBtn.classList.add('hidden');
      return;
    }
    leftBtn.classList.toggle('hidden', bar.scrollLeft <= 0);
    rightBtn.classList.toggle('hidden', bar.scrollLeft + bar.clientWidth >= bar.scrollWidth - 1);
  });
}

// 点击贴纸：已拥有则添加到画布，未拥有则弹购买
function onPickSticker(s) {
  if (stickerCount(s.id) > 0) {
    // 消耗一个，添加到画布
    DiyOwned.stickers[s.id] -= 1;
    if (DiyOwned.stickers[s.id] <= 0) delete DiyOwned.stickers[s.id];
    persistDiyOwned();
    addStickerToCanvas(s);
    renderDiyStickersBar();
  } else {
    // 未拥有：弹购买
    openShopItem('sticker', s);
  }
}

// 加载贴纸为 dataURL（统一走 game-data.js 里的 loadStickerDataUrl，带缓存，避免相对路径失败）

// 添加贴纸到画布中心
function addStickerToCanvas(s) {
  const canvas = DIYState.canvas;
  // 用 dataURL 加载贴纸，避免相对路径 img 污染 canvas
  loadStickerDataUrl(s.id).then((dataUrl) => {
    const img = new Image();
    img.onload = () => {
      const size = canvas.width;
      // 基础尺寸：贴纸占画布约 30%
      const baseSize = size * 0.3;
      const sw = img.naturalWidth || img.width;
      const sh = img.naturalHeight || img.height;
      const ratio = sw / sh;
      let baseW, baseH;
      if (ratio >= 1) { baseW = baseSize; baseH = baseSize / ratio; }
      else { baseH = baseSize; baseW = baseSize * ratio; }
      const sticker = {
        id: s.id,
        img,
        baseW, baseH,
        x: size / 2,
        y: size / 2,
        scale: 1,
        rotate: 0,
        hue: 0,
      };
      DIYState.stickers.push(sticker);
      selectSticker(sticker);
      showToast('贴纸已添加，可拖动调整位置');
    };
    img.onerror = () => showToast('贴纸加载失败');
    img.src = dataUrl;
  }).catch(() => showToast('贴纸加载失败'));
}

// ============ 画笔栏 ============
function renderDiyBrushesBar() {
  const bar = $('#diy-brushes-bar');
  bar.innerHTML = '';
  BRUSHES.forEach(b => {
    const owned = hasBrush(b.id);
    const item = document.createElement('div');
    item.className = 'diy-brush-item' + (owned ? ' owned' : ' locked') + (DIYState.brushId === b.id && owned ? ' active' : '');
    // 画笔颜色圆点
    const dot = document.createElement('div');
    dot.className = 'diy-brush-dot';
    dot.style.background = b.color;
    const label = document.createElement('div');
    label.className = 'diy-brush-label';
    label.textContent = b.name + (owned ? '' : ' ' + b.price + '分');
    item.appendChild(dot);
    item.appendChild(label);
    item.addEventListener('click', () => {
      GameAudio.sfxClick();
      onPickBrush(b);
    });
    bar.appendChild(item);
  });
  updateDiyArrows('brush');
}

function onPickBrush(b) {
  if (hasBrush(b.id)) {
    DIYState.mode = 'brush';
    DIYState.brushId = b.id;
    DIYState.brushColor = b.color;
    selectSticker(null);
    updateDiyToolbar();
    renderDiyBrushesBar();
  } else {
    openShopItem('brush', b);
  }
}

// ============ 调色板栏 ============
function renderDiyPaletteBar() {
  const bar = $('#diy-palette-bar');
  if (!DIYState.selected) {
    bar.classList.add('hidden');
    return;
  }
  bar.classList.remove('hidden');
  const colorsEl = $('#diy-palette-colors');
  colorsEl.innerHTML = '';
  const s = DIYState.selected;
  PALETTE_COLORS.forEach(c => {
    const swatch = document.createElement('div');
    swatch.className = 'diy-palette-swatch';
    swatch.style.background = c;
    swatch.addEventListener('click', () => {
      GameAudio.sfxClick();
      // 免费预览改色：用 hue-rotate 近似，或者直接用颜色覆盖
      applyPalettePreview(s, c);
    });
    colorsEl.appendChild(swatch);
  });
}

// 调色板改色预览：叠加 tint 色（免费预览，保存时才结算购买）
function applyPalettePreview(s, color) {
  s.colorChanged = true;
  s.changedColor = color;
  selectSticker(s);  // 重绘，实时显示改色效果
  showToast('预览改色（保存时需购买调色板）');
}

// ============ 工具栏更新 ============
function updateDiyToolbar() {
  const modeBtn = $('#diy-mode-hint');
  if (modeBtn) modeBtn.textContent = DIYState.mode === 'brush' ? '当前：画笔' : '当前：贴纸';
}

// ============ 商城（购买贴纸/画笔/调色板） ============
let ShopItem = null; // { type, item }

function openShopItem(type, item) {
  ShopItem = { type, item };
  const modal = $('#shop-modal');
  const title = $('#shop-title');
  const icon = $('#shop-icon');
  const desc = $('#shop-desc');
  const price = $('#shop-price');

  if (type === 'sticker') {
    title.textContent = '购买贴纸';
    icon.style.backgroundImage = 'none';
    icon.textContent = '加载中…';
    // 用 dataURL 加载，避免相对路径失败
    loadStickerDataUrl(item.id).then((dataUrl) => {
      icon.style.backgroundImage = `url(${dataUrl})`;
      icon.style.backgroundSize = 'contain';
      icon.style.backgroundRepeat = 'no-repeat';
      icon.style.backgroundPosition = 'center';
      icon.textContent = '';
    }).catch(() => {
      icon.textContent = '🖼️';
    });
    desc.textContent = '';
    desc.style.display = 'none';
    price.textContent = item.price;
  } else if (type === 'brush') {
    title.textContent = '购买画笔';
    icon.style.backgroundImage = 'none';
    icon.textContent = '';
    // 画笔弹窗显示颜色圆点
    const dot = document.createElement('div');
    dot.className = 'diy-brush-dot';
    dot.style.width = '48px';
    dot.style.height = '48px';
    dot.style.borderRadius = '50%';
    dot.style.background = item.color;
    dot.style.margin = 'auto';
    icon.appendChild(dot);
    desc.textContent = '';
    desc.style.display = 'none';
    price.textContent = item.price;
  }
  $('#shop-have').textContent = GameState.points;
  modal.classList.remove('hidden');
}

function closeShopModal() {
  $('#shop-modal').classList.add('hidden');
  ShopItem = null;
}

function confirmShopBuy() {
  if (!ShopItem) return;
  const { type, item } = ShopItem;
  const cost = item.price;
  if (GameState.points < cost) {
    showToast('积分不足');
    return;
  }
  // 扣积分
  if (!spendCoins(cost)) {
    showToast('积分不足');
    return;
  }
  if (type === 'sticker') {
    DiyOwned.stickers[item.id] = (DiyOwned.stickers[item.id] || 0) + 1;
    persistDiyOwned();
    renderDiyStickersBar();
    showToast('已购买贴纸：' + item.name);
    // 直接添加到画布
    addStickerToCanvas(item);
  } else if (type === 'brush') {
    DiyOwned.brushes[item.id] = true;
    persistDiyOwned();
    renderDiyBrushesBar();
    showToast('已购买画笔：' + item.name);
  }
  closeShopModal();
}

// ============ 保存 DIY ============
function saveDiy() {
  const ch = DIYState.ch;
  if (!ch) return;
  // 结算：检查是否有贴纸"改了色但没买调色板"
  const changedStickers = DIYState.stickers.filter(s => s.colorChanged && !hasPalette(s.id));
  if (changedStickers.length > 0) {
    // 弹窗确认是否购买调色板
    openPaletteSettleModal(changedStickers, ch);
  } else {
    doSaveDiy(ch);
  }
}

function openPaletteSettleModal(changedStickers, ch) {
  // 计算总价（按不同贴纸数 * PALETTE_PRICE）
  const uniqueStickerIds = [...new Set(changedStickers.map(s => s.id))];
  const totalCost = uniqueStickerIds.length * PALETTE_PRICE;
  $('#palette-settle-cost').textContent = totalCost;
  $('#palette-settle-count').textContent = uniqueStickerIds.length;
  DIYState._pendingPaletteStickers = uniqueStickerIds;
  DIYState._pendingCh = ch;
  $('#palette-settle-modal').classList.remove('hidden');
}

function closePaletteSettle() {
  $('#palette-settle-modal').classList.add('hidden');
  DIYState._pendingPaletteStickers = null;
}

function confirmPaletteSettle() {
  const ids = DIYState._pendingPaletteStickers || [];
  const ch = DIYState._pendingCh;
  const totalCost = ids.length * PALETTE_PRICE;
  if (GameState.points >= totalCost) {
    spendCoins(totalCost);
    ids.forEach(id => { DiyOwned.palettes[id] = true; });
    persistDiyOwned();
    showToast('已购买调色板，改色永久生效');
  } else {
    showToast('积分不足，改色将还原为原色');
    // 积分不足：还原原色
    DIYState.stickers.forEach(s => { if (s.colorChanged) { s.hue = 0; s.changedColor = null; s.colorChanged = false; } });
  }
  closePaletteSettle();
  doSaveDiy(ch);
}

function cancelPaletteSettle() {
  // 选择不购买：还原原色保存
  DIYState.stickers.forEach(s => { if (s.colorChanged) { s.hue = 0; s.changedColor = null; s.colorChanged = false; } });
  const ch = DIYState._pendingCh;
  closePaletteSettle();
  doSaveDiy(ch);
}

// 实际保存：canvas 合成头像 + 贴纸 + 涂鸦 → dataURL
function doSaveDiy(ch) {
  const canvas = DIYState.canvas;
  // 确保贴纸的改色已应用到最终绘制
  // 重新画一遍（包含改色）
  const ctx = canvas.getContext('2d');
  const size = canvas.width;

  const finish = () => {
    // 清空重绘
    ctx.clearRect(0, 0, size, size);
    // 头像
    if (DIYState.avatarUrl) {
      const avImg = new Image();
      avImg.onload = () => {
        const sw = avImg.naturalWidth || avImg.width;
        const sh = avImg.naturalHeight || avImg.height;
        const side = Math.min(sw, sh);
        ctx.drawImage(avImg, (sw - side) / 2, (sh - side) / 2, side, side, 0, 0, size, size);
        finalizeDraw();
      };
      avImg.src = DIYState.avatarUrl;
    } else {
      finalizeDraw();
    }
  };

  const finalizeDraw = () => {
    // 贴纸（复用 drawStickerOnCanvas，含改色）
    DIYState.stickers.forEach(s => {
      drawStickerOnCanvas(ctx, s, size);
    });
    // 涂鸦
    DIYState.strokes.forEach(stroke => {
      if (stroke.points.length < 1) return;
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.width || 4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
      for (let i = 1; i < stroke.points.length; i++) ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
      ctx.stroke();
    });

    // 导出 dataURL
    const dataUrl = canvas.toDataURL('image/png');
    // 存入 DIY 结果
    DiyResults[ch.id] = dataUrl;
    persistDiyResults();

    showToast('DIY 已保存，图鉴里将显示你的作品');
    // 标记当前结果页显示 DIY 成品
    GameState.showDiy = true;
    // 返回结果页并刷新头像为 DIY 成品
    showScreen('screen-result');
    renderResult();
  };

  finish();
}

// 工具：hex 转 rgba
function hexToRgba(hex, alpha) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

// ============ 清空 DIY ============
function clearDiy() {
  DIYState.stickers = [];
  DIYState.strokes = [];
  DIYState.currentStroke = null;
  DIYState.selected = null;
  redrawDiyCanvas();
  updateDiyToolbar();
  renderDiyPaletteBar();
  showToast('已清空');
}

// ============ 缩放/旋转（通过按钮，移动端更可靠） ============
function scaleSelectedSticker(factor) {
  const s = DIYState.selected;
  if (!s) return;
  s.scale = Math.max(0.2, Math.min(3, s.scale * factor));
  selectSticker(s);
}

function rotateSelectedSticker(deg) {
  const s = DIYState.selected;
  if (!s) return;
  s.rotate = (s.rotate + deg) % 360;
  selectSticker(s);
}

function deleteSelectedSticker() {
  const s = DIYState.selected;
  if (!s) return;
  const idx = DIYState.stickers.indexOf(s);
  if (idx >= 0) DIYState.stickers.splice(idx, 1);
  DIYState.selected = null;
  redrawDiyCanvas();
  updateDiyToolbar();
  renderDiyPaletteBar();
}

// ============ 初始化 DIY 模块 ============
function initDIY() {
  $('#btn-diy').addEventListener('click', () => {
    GameAudio.sfxButton();
    openDIY(GameState.currentChar);
  });
  $('#btn-diy-close').addEventListener('click', () => {
    GameAudio.sfxButton();
    showScreen('screen-result');
  });
  $('#btn-diy-clear').addEventListener('click', () => { GameAudio.sfxClick(); clearDiy(); });
  $('#btn-diy-save').addEventListener('click', () => { GameAudio.sfxButton(); saveDiy(); });

  // 缩放旋转按钮
  $('#btn-diy-scale-up').addEventListener('click', () => scaleSelectedSticker(1.2));
  $('#btn-diy-scale-down').addEventListener('click', () => scaleSelectedSticker(1 / 1.2));
  $('#btn-diy-rotate').addEventListener('click', () => rotateSelectedSticker(15));
  $('#btn-diy-delete').addEventListener('click', () => deleteSelectedSticker());

  // 贴纸/画笔栏左右翻页箭头
  $('#btn-sticker-left').addEventListener('click', () => diyScrollBar('sticker', -1));
  $('#btn-sticker-right').addEventListener('click', () => diyScrollBar('sticker', 1));
  $('#btn-brush-left').addEventListener('click', () => diyScrollBar('brush', -1));
  $('#btn-brush-right').addEventListener('click', () => diyScrollBar('brush', 1));

  // 手动滑动时实时更新箭头显隐
  ['sticker', 'brush'].forEach(kind => {
    const bar = kind === 'sticker' ? $('#diy-stickers-bar') : $('#diy-brushes-bar');
    if (bar) bar.addEventListener('scroll', () => updateDiyArrows(kind));
  });

  // 商城
  $('#shop-close').addEventListener('click', closeShopModal);
  $('#shop-buy').addEventListener('click', confirmShopBuy);
  $('#shop-modal').addEventListener('click', (e) => { if (e.target === $('#shop-modal')) closeShopModal(); });

  // 调色板结算
  $('#palette-settle-yes').addEventListener('click', confirmPaletteSettle);
  $('#palette-settle-no').addEventListener('click', cancelPaletteSettle);

  // 恢复 DIY 存档
  restoreDiyOwned();
  restoreDiyResults();
}
