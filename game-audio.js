/* R∞MBTI 音效与背景音乐模块
 * 基于 Web Audio API 程序化合成，无需外部音频文件（适配小红书小工具沙箱）
 * 全部低音量、克制，营造"微恐"氛围而非惊吓
 */

const GameAudio = (function () {
  let ctx = null;
  let masterGain = null;
  let bgGain = null;          // 背景音乐音量节点
  let muted = false;
  let started = false;        // 是否已被用户手势解锁

  // 初始化（必须在用户手势后调用）
  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      masterGain = ctx.createGain();
      masterGain.gain.value = 0.85;
      masterGain.connect(ctx.destination);
      bgGain = ctx.createGain();
      bgGain.gain.value = 0.0;
      bgGain.connect(masterGain);
      return true;
    } catch (e) {
      return false;
    }
  }

  function resume() {
    if (ctx && ctx.state === 'suspended') ctx.resume();
  }

  // 首次用户手势时解锁音频
  function unlock() {
    if (!ensure()) return;
    started = true;
    resume();
  }

  function setMuted(m) {
    muted = m;
    if (masterGain) {
      masterGain.gain.setTargetAtTime(m ? 0 : 0.85, ctx.currentTime, 0.1);
    }
  }
  function isMuted() { return muted; }

  // ---------- 底层合成原语 ----------
  // 播放一个振荡器音（单音/扫频）
  function tone(freq, { type = 'sine', dur = 0.2, vol = 0.08, sweepTo = null, attack = 0.01, release = 0.1, delay = 0 } = {}) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (sweepTo) osc.frequency.exponentialRampToValueAtTime(sweepTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + release);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(t0);
    osc.stop(t0 + dur + release + 0.05);
  }

  // 播放一段噪声（用于惊悚短促）
  function noise(dur = 0.15, vol = 0.05, delay = 0) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1200;
    src.connect(filter); filter.connect(g); g.connect(masterGain);
    src.start(t0);
  }

  // ---------- 具体音效 ----------

  // 点击选项：轻柔木鱼般"滴"
  function sfxClick() {
    tone(660, { type: 'sine', dur: 0.08, vol: 0.05, sweepTo: 520 });
  }

  // 通用按钮：略清脆
  function sfxButton() {
    tone(520, { type: 'triangle', dur: 0.1, vol: 0.06, sweepTo: 620 });
  }

  // 打字机：极轻短促的"嗒"
  function sfxType() {
    if (!ctx || muted) return;
    // 用短噪声模拟机械感，音量极低
    noise(0.02, 0.02);
  }

  // 解谜成功：低沉嗡鸣 + 上扬泛音（诡异而非欢快）
  function sfxPuzzleSolve() {
    tone(98, { type: 'sine', dur: 0.7, vol: 0.09, sweepTo: 140 });
    tone(392, { type: 'sine', dur: 0.5, vol: 0.03, delay: 0.1, sweepTo: 523 });
    tone(196, { type: 'triangle', dur: 0.4, vol: 0.04, delay: 0.15 });
  }

  // 破壁/黑屏：低频冲击 + 毛刺
  function sfxGlitch() {
    noise(0.3, 0.07);
    tone(55, { type: 'sawtooth', dur: 0.5, vol: 0.06, sweepTo: 40 });
    tone(110, { type: 'square', dur: 0.2, vol: 0.03, delay: 0.05 });
  }

  // 彩蛋/破壁强冲击（RIKI 彩蛋、满分演出）
  function sfxReveal() {
    tone(65, { type: 'sine', dur: 1.2, vol: 0.1, sweepTo: 90 });
    tone(130, { type: 'sawtooth', dur: 0.9, vol: 0.04, delay: 0.2 });
    tone(659, { type: 'sine', dur: 0.6, vol: 0.025, delay: 0.4, sweepTo: 880 });
  }

  // 错误/验证失败：短促低沉"咔"
  function sfxError() {
    tone(180, { type: 'square', dur: 0.12, vol: 0.05, sweepTo: 140 });
  }

  // ============================================================
  // ---------- 背景音乐：真正的循环 BGM ----------
  // 风格：复古优雅 + 微恐（A 小调，4/4，约 60 BPM）
  // 声部：低音走位 + 分解和弦琶音 + 主旋律（八音盒感）+ 轻节奏"滴答"
  // 使用 look-ahead 调度器精确排音符，而非 setInterval 乱播
  // ============================================================

  // 音符频率表（科学音高记号 -> Hz）
  const NOTE = {};
  (function () {
    const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    for (let oct = 1; oct <= 6; oct++) {
      names.forEach((n, idx) => {
        const midi = (oct + 1) * 12 + idx;   // A4 = 69 -> 440
        NOTE[n + oct] = 440 * Math.pow(2, (midi - 69) / 12);
      });
    }
  })();

  const BPM = 60;
  const BEAT = 60 / BPM;               // 一拍秒数（1 秒）
  const BAR = BEAT * 4;                // 一小节 4 拍

  // 和弦进行（8 小节一循环），每项 { root: 低音, chord: [和弦音], 小调色彩 }
  const PROGRESSION = [
    { bass: 'A2',  chord: ['A3', 'C4', 'E4'],        },  // Am
    { bass: 'F2',  chord: ['F3', 'A3', 'C4'],        },  // F
    { bass: 'C3',  chord: ['C3', 'E3', 'G3'],        },  // C
    { bass: 'G2',  chord: ['G3', 'B3', 'D4'],        },  // G
    { bass: 'A2',  chord: ['A3', 'C4', 'E4'],        },  // Am
    { bass: 'F2',  chord: ['F3', 'A3', 'C4'],        },  // F
    { bass: 'E2',  chord: ['E3', 'G#3', 'B3'],       },  // E（大七，带来一丝不祥的"亮"）
    { bass: 'E2',  chord: ['E3', 'G#3', 'B3', 'D4'], },  // E7（半终止，悬而未决）
  ];

  // 主旋律（每小节 8 个八分音符位，null 为休止），音高来自 NOTE
  // 克制、略悬疑的八音盒式旋律线
  const MELODY = [
    ['E5', null, 'C5', null, 'A4', null, 'E5', null],   // Am
    ['F5', null, 'A5', null, 'C5', null, 'A4', null],   // F
    ['G5', null, 'E5', null, 'C5', null, 'E5', null],   // C
    ['B4', null, 'D5', null, 'G4', null, 'B4', null],   // G
    ['E5', null, 'C5', null, 'A4', 'C5', 'E5', null],   // Am
    ['F5', null, 'A5', null, 'C5', null, 'A4', null],   // F
    ['G#4', null, 'B4', null, 'E5', null, 'D5', null],  // E
    ['E5', null, 'D5', null, 'B4', null, 'G#4', null],  // E7（收束回落）
  ];

  let schedTimer = null;   // look-ahead 定时器
  let nextNoteTime = 0;    // 下一个要调度的时间点（ctx 时间轴）
  let step = 0;            // 当前走到第几个八分音符位（0..63，共 8 小节 * 8 位）

  // 播放单个音符（接 bgGain，用于音乐声部）
  function bgNote(freq, when, dur, vol, type = 'sine') {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    // 包络：快速起音 -> 指数衰减（模拟钢琴/八音盒）
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    osc.connect(g);
    g.connect(bgGain);
    osc.start(when);
    osc.stop(when + dur + 0.05);
  }

  // 按当前 step 调度一个八分音符位的所有声部
  function scheduleStep(s, when) {
    const barIdx = Math.floor(s / 8) % PROGRESSION.length;
    const posInBar = s % 8;                 // 0..7 八分音符位置
    const prog = PROGRESSION[barIdx];

    // 1) 低音：每小节开头奏根音（长音，延到整小节）
    if (posInBar === 0) {
      bgNote(NOTE[prog.bass], when, BAR * 0.9, 0.22, 'triangle');
    }

    // 2) 分解和弦琶音：每个八分音符位奏一个和弦音（轮流）
    const arp = prog.chord[posInBar % prog.chord.length];
    bgNote(NOTE[arp], when, BEAT * 0.55, 0.10, 'triangle');

    // 3) 主旋律：八音盒式（高音、带轻微衰减）
    const mel = MELODY[barIdx][posInBar];
    if (mel) {
      bgNote(NOTE[mel], when, BEAT * 0.9, 0.13, 'sine');
      // 轻颤音泛音，让旋律更"八音盒"
      bgNote(NOTE[mel] * 2, when, BEAT * 0.5, 0.025, 'sine');
    }

    // 4) 轻节奏"滴答"：每拍（偶数八分位）一声极轻的高频 tick，像钟摆/心跳
    if (posInBar % 2 === 0) {
      bgNote(880, when, 0.03, 0.015, 'square');
    }
  }

  // look-ahead 调度器主循环
  function scheduler() {
    if (!ctx) return;
    const ahead = 0.15;   // 提前调度 150ms
    while (nextNoteTime < ctx.currentTime + ahead) {
      scheduleStep(step, nextNoteTime);
      step = (step + 1) % (PROGRESSION.length * 8);
      nextNoteTime += BEAT / 2;   // 每个八分音符位前进半拍
    }
  }

  function startAmbient() {
    if (!ctx || muted) return;
    stopAmbient();

    // 从当前时刻开始调度
    nextNoteTime = ctx.currentTime + 0.1;
    step = 0;

    // 淡入背景音量
    bgGain.gain.cancelScheduledValues(ctx.currentTime);
    bgGain.gain.setTargetAtTime(1.0, ctx.currentTime, 1.5);

    // 立即排第一拍，然后每 100ms 检查一次
    scheduler();
    schedTimer = setInterval(scheduler, 100);
  }

  function stopAmbient() {
    if (schedTimer) { clearInterval(schedTimer); schedTimer = null; }
    if (bgGain && ctx) {
      bgGain.gain.cancelScheduledValues(ctx.currentTime);
      bgGain.gain.setTargetAtTime(0.0, ctx.currentTime, 0.4);
    }
  }

  // 淡出背景音乐（切到里世界/黑屏等恐怖节点时降低）
  function duckAmbient(level = 0.2) {
    if (bgGain && ctx) {
      bgGain.gain.cancelScheduledValues(ctx.currentTime);
      bgGain.gain.setTargetAtTime(level, ctx.currentTime, 0.6);
    }
  }
  function restoreAmbient() {
    if (bgGain && ctx) {
      bgGain.gain.cancelScheduledValues(ctx.currentTime);
      bgGain.gain.setTargetAtTime(1.0, ctx.currentTime, 1.2);
    }
  }

  return {
    unlock, resume, setMuted, isMuted,
    sfxClick, sfxButton, sfxType, sfxPuzzleSolve, sfxGlitch, sfxReveal, sfxError,
    startAmbient, stopAmbient, duckAmbient, restoreAmbient
  };
})();
