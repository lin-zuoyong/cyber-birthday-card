(function initApp(global) {
const { getCharacterSvg, audioEngine } = global.CyberCard;

/**
 * Happy Birthday · 远程生日会
 * 纯静态零后端架构：通过 URL Hash (#c=...) 无损编解码贺卡数据，天然实现创作者/收件人只读权限隔离
 */

const DEFAULT_CARD = {
  avatar: 'girl',
  to: '小圆',
  from: '小八',
  message:
    '祝你在成为一个井井有条的大人之前\n多拥有一些精神上的肆意妄为\n也祝你在不动声色的日子里\n多收获几次心灵上的同频共振\n祝你一年比一年通透、一年比一年自由\n也祝你 是你',
  date: formatChineseDate(new Date()),
};

const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const state = {
  card: { ...DEFAULT_CARD },
  isReadOnly: false,
  typingTimer: null,
  typingComplete: false,
  autoEnvelopeTimer: null,
  envelopeOpenTimer: null,
  toastTimer: null,
};

const dom = {
  ambientCanvas: document.getElementById('ambient-canvas'),
  confettiCanvas: document.getElementById('confetti-canvas'),

  viewEditor: document.getElementById('view-editor'),
  viewCover: document.getElementById('view-cover'),
  viewParty: document.getElementById('view-party'),

  form: document.getElementById('card-form'),
  inputTo: document.getElementById('input-to'),
  inputFrom: document.getElementById('input-from'),
  inputMessage: document.getElementById('input-message'),
  formError: document.getElementById('form-error'),
  btnEditorCopy: document.getElementById('btn-editor-copy'),

  coverSubtitle: document.getElementById('cover-subtitle'),
  btnOpenGift: document.getElementById('btn-open-gift'),

  btnToggleMusic: document.getElementById('btn-toggle-music'),
  musicLabel: document.getElementById('music-label'),
  btnReplayTop: document.getElementById('btn-replay-top'),

  characterSprite: document.getElementById('character-sprite'),
  smokeLayer: document.getElementById('smoke-layer'),
  btnBlow: document.getElementById('btn-blow'),

  envelopeStage: document.getElementById('envelope-stage'),
  btnOpenEnvelope: document.getElementById('btn-open-envelope'),
  envelopeFor: document.getElementById('envelope-for'),

  letterStage: document.getElementById('letter-stage'),
  letterPaper: document.getElementById('letter-paper'),
  letterSalutation: document.getElementById('letter-salutation'),
  letterBody: document.getElementById('letter-body'),
  letterWish: document.getElementById('letter-wish'),
  letterFooter: document.getElementById('letter-footer'),
  letterSign: document.getElementById('letter-sign'),
  letterDate: document.getElementById('letter-date'),

  endingCard: document.getElementById('ending-card'),
  btnReplayEnd: document.getElementById('btn-replay-end'),
  btnCopyLink: document.getElementById('btn-copy-link'),
  btnEditLetter: document.getElementById('btn-edit-letter'),
  copyFeedback: document.getElementById('copy-feedback'),

  toast: document.getElementById('toast'),
};

/* ==================== 日期与 URL 编解码 ==================== */

function formatChineseDate(date) {
  const y = date.getFullYear();
  const m = date.getMonth() + 1;
  const d = date.getDate();
  return `${y}年${m}月${d}日`;
}

function encodeCardPayload(card) {
  const payload = {
    a: card.avatar === 'boy' ? 'b' : 'g',
    t: card.to.trim(),
    f: card.from.trim(),
    m: card.message.trim(),
    d: card.date || formatChineseDate(new Date()),
  };
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function decodeCardPayload(encoded) {
  try {
    const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
    const binary = atob(normalized + pad);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    if (!parsed || typeof parsed !== 'object') return null;

    const to = typeof parsed.t === 'string' && parsed.t.trim() ? parsed.t.trim().slice(0, 24) : DEFAULT_CARD.to;
    const from = typeof parsed.f === 'string' && parsed.f.trim() ? parsed.f.trim().slice(0, 24) : DEFAULT_CARD.from;
    const message =
      typeof parsed.m === 'string' && parsed.m.trim()
        ? parsed.m.trim().slice(0, 420)
        : DEFAULT_CARD.message;
    const avatar = parsed.a === 'b' ? 'boy' : 'girl';
    const date = typeof parsed.d === 'string' && parsed.d.trim() ? parsed.d.trim().slice(0, 24) : formatChineseDate(new Date());

    return { avatar, to, from, message, date };
  } catch {
    return null;
  }
}

function readSharedCardFromUrl() {
  const hash = window.location.hash || '';
  const match = hash.match(/c=([A-Za-z0-9_-]+)/);
  if (match && match[1]) {
    return decodeCardPayload(match[1]);
  }
  const searchParams = new URLSearchParams(window.location.search);
  const queryEncoded = searchParams.get('c');
  if (queryEncoded) {
    return decodeCardPayload(queryEncoded);
  }
  return null;
}

function buildShareUrl(card) {
  const encoded = encodeCardPayload(card);
  const base = window.location.href.split('#')[0];
  return `${base}#c=${encoded}`;
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // 回退到旧接口
    }
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  document.body.removeChild(textarea);
  return ok;
}

function showToast(text) {
  dom.toast.textContent = text;
  dom.toast.hidden = false;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    dom.toast.hidden = true;
  }, 2600);
}

/* ==================== 视图切换与流程控制 ==================== */

function clearAllTimers() {
  clearInterval(state.typingTimer);
  clearTimeout(state.autoEnvelopeTimer);
  clearTimeout(state.envelopeOpenTimer);
  state.typingTimer = null;
  state.autoEnvelopeTimer = null;
  state.envelopeOpenTimer = null;
}

function showView(viewName) {
  dom.viewEditor.hidden = viewName !== 'editor';
  dom.viewCover.hidden = viewName !== 'cover';
  dom.viewParty.hidden = viewName !== 'party';
}

function syncEditorFromState() {
  const radio = dom.form.querySelector(`input[name="avatar"][value="${state.card.avatar}"]`);
  if (radio) radio.checked = true;
  dom.inputTo.value = state.card.to;
  dom.inputFrom.value = state.card.from;
  dom.inputMessage.value = state.card.message;
}

function readFormToCard() {
  const selected = dom.form.querySelector('input[name="avatar"]:checked');
  const avatar = selected ? selected.value : 'girl';
  const to = dom.inputTo.value.trim();
  const from = dom.inputFrom.value.trim();
  const message = dom.inputMessage.value.trim();

  dom.formError.hidden = true;
  dom.formError.textContent = '';

  if (!to) {
    showFormError('请填写 TA 的名字', dom.inputTo);
    return null;
  }
  if (!from) {
    showFormError('请填写你的名字', dom.inputFrom);
    return null;
  }
  if (!message) {
    showFormError('请写几句想对 TA 说的话', dom.inputMessage);
    return null;
  }

  return {
    avatar,
    to,
    from,
    message,
    date: formatChineseDate(new Date()),
  };
}

function showFormError(msg, focusTarget) {
  dom.formError.textContent = msg;
  dom.formError.hidden = false;
  if (focusTarget) {
    focusTarget.setAttribute('aria-invalid', 'true');
    focusTarget.focus();
  }
}

function enterCoverMode() {
  clearAllTimers();
  audioEngine.stopMelody();
  dom.coverSubtitle.textContent = '有人给你准备了一场生日会';
  showView('cover');
}

function startBirthdayParty() {
  clearAllTimers();
  showView('party');

  // 重置现场状态
  dom.viewParty.classList.remove('is-lit', 'is-blown', 'is-dimmed', 'is-envelope', 'is-letter');
  dom.characterSprite.innerHTML = getCharacterSvg(state.card.avatar);
  dom.characterSprite.classList.remove('candles-out');
  dom.smokeLayer.classList.remove('is-smoking');
  dom.btnBlow.disabled = false;

  dom.envelopeStage.hidden = true;
  dom.btnOpenEnvelope.classList.remove('is-opening');
  dom.btnOpenEnvelope.disabled = false;
  dom.envelopeFor.textContent = `FOR ${state.card.to}`;

  dom.letterStage.hidden = true;
  dom.letterBody.textContent = '';
  dom.letterWish.hidden = true;
  dom.letterFooter.hidden = true;
  dom.endingCard.hidden = true;
  dom.copyFeedback.textContent = '';

  // 创作者 vs 收件人只读权限控制
  dom.btnCopyLink.hidden = state.isReadOnly;
  dom.btnEditLetter.hidden = state.isReadOnly;

  // 启动八音盒旋律
  audioEngine.startMelody();
  updateMusicButton();

  // 触发黑屏缓缓点亮与像素小人入场
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      dom.viewParty.classList.add('is-lit');
    });
  });
}

function handleBlowCandles() {
  if (dom.btnBlow.disabled) return;
  dom.btnBlow.disabled = true;

  audioEngine.playBlowEffect();
  dom.characterSprite.classList.add('candles-out');
  dom.smokeLayer.classList.add('is-smoking');
  dom.viewParty.classList.add('is-blown');

  // 轻烟飘散后升起信封
  state.autoEnvelopeTimer = setTimeout(() => {
    dom.viewParty.classList.add('is-dimmed', 'is-envelope');
    dom.envelopeStage.hidden = false;
    dom.btnOpenEnvelope.focus();

    // 停顿 1.5 秒后自动拆封（也可手动提前点击拆开）
    state.envelopeOpenTimer = setTimeout(() => {
      openEnvelopeAndShowLetter();
    }, 1500);
  }, REDUCED_MOTION ? 320 : 950);
}

function openEnvelopeAndShowLetter() {
  if (dom.btnOpenEnvelope.disabled) return;
  dom.btnOpenEnvelope.disabled = true;
  clearTimeout(state.envelopeOpenTimer);

  dom.btnOpenEnvelope.classList.add('is-opening');
  audioEngine.playEnvelopeSparkle();

  setTimeout(() => {
    dom.envelopeStage.hidden = true;
    dom.viewParty.classList.remove('is-envelope');
    dom.viewParty.classList.add('is-letter');
    showLetterWithTypewriter();
    if (!REDUCED_MOTION) {
      launchConfettiBurst();
    }
  }, REDUCED_MOTION ? 150 : 460);
}

function showLetterWithTypewriter() {
  dom.letterSalutation.textContent = `亲爱的 ${state.card.to}：`;
  dom.letterSign.textContent = `—— ${state.card.from}`;
  dom.letterDate.textContent = state.card.date;
  dom.letterBody.textContent = '';
  dom.letterWish.hidden = true;
  dom.letterFooter.hidden = true;
  dom.endingCard.hidden = true;

  dom.letterStage.hidden = false;
  dom.letterPaper.focus();

  const fullText = state.card.message;
  state.typingComplete = false;

  if (REDUCED_MOTION) {
    finishTypingImmediately();
    return;
  }

  let index = 0;
  clearInterval(state.typingTimer);
  state.typingTimer = setInterval(() => {
    index += 1;
    dom.letterBody.textContent = fullText.slice(0, index);
    if (index >= fullText.length) {
      finishTypingImmediately();
    }
  }, 56);
}

function finishTypingImmediately() {
  if (state.typingComplete) return;
  state.typingComplete = true;
  clearInterval(state.typingTimer);
  state.typingTimer = null;

  dom.letterBody.textContent = state.card.message;
  dom.letterWish.hidden = false;
  dom.letterFooter.hidden = false;
  dom.endingCard.hidden = false;
}

function updateMusicButton() {
  const on = audioEngine.isSoundOn();
  dom.btnToggleMusic.setAttribute('aria-pressed', String(on));
  dom.musicLabel.textContent = on ? '音乐' : '静音';
}

/* ==================== 全局暖金粒子 & 多巴胺像素彩带 ==================== */

function initAmbientFireflies() {
  const canvas = dom.ambientCanvas;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let width = 0;
  let height = 0;
  const particles = [];

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  resize();
  window.addEventListener('resize', resize);

  const count = REDUCED_MOTION ? 14 : 32;
  for (let i = 0; i < count; i += 1) {
    particles.push({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 1.2 + Math.random() * 2.2,
      vy: -0.12 - Math.random() * 0.25,
      vx: (Math.random() - 0.5) * 0.16,
      phase: Math.random() * Math.PI * 2,
    });
  }

  function render() {
    ctx.clearRect(0, 0, width, height);
    for (const p of particles) {
      if (!REDUCED_MOTION) {
        p.x += p.vx;
        p.y += p.vy;
        p.phase += 0.02;
        if (p.y < -8) {
          p.y = height + 8;
          p.x = Math.random() * width;
        }
        if (p.x < -8) p.x = width + 8;
        if (p.x > width + 8) p.x = -8;
      }

      const alpha = 0.25 + (Math.sin(p.phase) * 0.5 + 0.5) * 0.55;
      ctx.fillStyle = `rgba(255, 212, 130, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (!REDUCED_MOTION) {
      requestAnimationFrame(render);
    }
  }

  render();
}

function launchConfettiBurst() {
  const canvas = dom.confettiCanvas;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const colors = ['#ff3e8a', '#ffd63b', '#38bdf8', '#5eead4', '#a855f7', '#fb923c', '#ffffff'];
  const pieces = [];
  const originX = width * 0.5;
  const originY = height * 0.34;

  for (let i = 0; i < 90; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 2.6 + Math.random() * 8.4;
    pieces.push({
      x: originX,
      y: originY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 4.2,
      size: 6 + Math.floor(Math.random() * 6),
      color: colors[i % colors.length],
      rotation: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.24,
      life: 1,
    });
  }

  let frames = 0;
  function step() {
    frames += 1;
    ctx.clearRect(0, 0, width, height);
    let alive = 0;

    for (const p of pieces) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.16;
      p.vx *= 0.99;
      p.rotation += p.vRot;
      if (frames > 70) {
        p.life -= 0.02;
      }
      if (p.life > 0 && p.y < height + 24) {
        alive += 1;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.72);
        ctx.restore();
      }
    }

    if (alive > 0 && frames < 180) {
      requestAnimationFrame(step);
    } else {
      ctx.clearRect(0, 0, width, height);
    }
  }

  requestAnimationFrame(step);
}

/* ==================== 事件绑定与初始化 ==================== */

function initAvatarPreviews() {
  document.querySelectorAll('[data-sprite-preview]').forEach((el) => {
    const type = el.getAttribute('data-sprite-preview');
    el.innerHTML = getCharacterSvg(type);
  });
}

function bindEvents() {
  // 输入变更时清理错误提示
  [dom.inputTo, dom.inputFrom, dom.inputMessage].forEach((input) => {
    input.addEventListener('input', () => {
      input.removeAttribute('aria-invalid');
      dom.formError.hidden = true;
    });
  });

  // 创作者提交表单 → 进入远程生日会
  dom.form.addEventListener('submit', (e) => {
    e.preventDefault();
    const card = readFormToCard();
    if (!card) return;
    state.card = card;
    startBirthdayParty();
  });

  // 创作者直接复制只读祝福链接
  dom.btnEditorCopy.addEventListener('click', async () => {
    const card = readFormToCard();
    if (!card) return;
    state.card = card;
    const url = buildShareUrl(card);
    const copied = await copyTextToClipboard(url);
    showToast(copied ? '只读祝福链接已复制，快发给 TA 吧' : '复制失败，请手动复制地址栏链接');
  });

  // 收件人点击打开生日礼物
  dom.btnOpenGift.addEventListener('click', () => {
    startBirthdayParty();
  });

  // 顶部音乐与重来按钮
  dom.btnToggleMusic.addEventListener('click', () => {
    audioEngine.toggleMute();
    updateMusicButton();
  });

  dom.btnReplayTop.addEventListener('click', () => {
    startBirthdayParty();
  });

  // 吹灭蜡烛
  dom.btnBlow.addEventListener('click', handleBlowCandles);

  // 点击信封提前拆开
  dom.btnOpenEnvelope.addEventListener('click', openEnvelopeAndShowLetter);

  // 点击信纸可立即展开全文
  dom.letterPaper.addEventListener('click', () => {
    if (!state.typingComplete) {
      finishTypingImmediately();
    }
  });

  // 尾页操作按钮
  dom.btnReplayEnd.addEventListener('click', () => {
    startBirthdayParty();
  });

  dom.btnCopyLink.addEventListener('click', async () => {
    const url = buildShareUrl(state.card);
    const copied = await copyTextToClipboard(url);
    dom.copyFeedback.textContent = copied
      ? '链接已复制，发给那个远方的朋友吧'
      : '复制失败，请手动复制链接';
    showToast(copied ? '祝福链接已复制' : '复制失败');
  });

  dom.btnEditLetter.addEventListener('click', () => {
    if (state.isReadOnly) return;
    clearAllTimers();
    audioEngine.stopMelody();
    syncEditorFromState();
    showView('editor');
    dom.inputTo.focus();
  });
}

function bootstrap() {
  initAvatarPreviews();
  initAmbientFireflies();
  bindEvents();

  const sharedCard = readSharedCardFromUrl();
  if (sharedCard) {
    state.card = sharedCard;
    state.isReadOnly = true;
    enterCoverMode();
  } else {
    state.isReadOnly = false;
    syncEditorFromState();
    showView('editor');
  }
}

bootstrap();
})(window);
