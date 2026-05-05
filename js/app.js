// 在在学习小程序 v2.0 - 主应用逻辑
// ========== 音效系统 ==========
const Sound = {
  ctx: null, enabled: true,
  init() {
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch(e) {}
  },
  _play(freq, dur, type = 'sine') {
    if (!this.enabled || !this.ctx) return;
    try {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(0.25, this.ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + dur);
      o.connect(g); g.connect(this.ctx.destination);
      o.start(); o.stop(this.ctx.currentTime + dur);
    } catch(e) {}
  },
  correct() { this._play(880, 0.15); setTimeout(() => this._play(1100, 0.2), 100); },
  wrong() { this._play(220, 0.3, 'square'); },
  complete() {
    this._play(660, 0.15); setTimeout(() => this._play(880, 0.15), 150);
    setTimeout(() => this._play(1100, 0.25), 300);
  },
  flip() { this._play(500, 0.08, 'triangle'); },
  tap() { this._play(660, 0.05); },
  unlock() { this._play(523, 0.1); setTimeout(() => this._play(659, 0.1), 80); setTimeout(() => this._play(784, 0.15), 160); }
};

// ========== 日期工具 ==========
const DateUtil = {
  today() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  },
  format() {
    const d = new Date();
    const week = ['星期日','星期一','星期二','星期三','星期四','星期五','星期六'];
    return `${d.getFullYear()}年${d.getMonth()+1}月${d.getDate()}日 ${week[d.getDay()]}`;
  },
  getStreak(checkins) {
    let s = 0;
    const t = new Date();
    for (let i = 0; i < 365; i++) {
      const d = new Date(t); d.setDate(d.getDate() - i);
      const k = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
      if (checkins[k]) s++; else break;
    }
    return s;
  },
  isToday(dateStr) {
    return dateStr === this.today();
  }
};

// ========== 状态管理 ==========
const Store = {
  state: {
    tab: 'home',
    // Study
    studySubject: null,
    studyLevel: null,
    studyMode: null, // null='worlds' | 'levels' | 'cards'
    cards: [],
    cardIndex: 0,
    cardFlipped: false,
    // Challenge
    chalSubject: 'chinese',
    chalMode: null, // null='levels' | 'quiz' | 'result' | 'practice'
    practiceSubject: null, // for 随机出题
    practiceTopic: null,
    isPractice: false, // true when in practice mode (no level save)
    questions: [],
    quizIndex: 0,
    quizScore: 0,
    quizTotal: 0,
    answered: false,
    lastResult: null, // { subject, level, score, total, stars }
    // Persisted
    levelProgress: {},
    checkins: {},
    scores: [],
    wrongQuestions: [],
    soundEnabled: true,
    totalStars: 0
  },

  load() {
    try {
      const saved = localStorage.getItem('zaizai_v2');
      if (saved) {
        const d = JSON.parse(saved);
        ['levelProgress','checkins','scores','wrongQuestions',
         'soundEnabled','totalStars'].forEach(k => {
          if (d[k] !== undefined) this.state[k] = d[k];
        });
      }
    } catch(e) {}
    Sound.enabled = this.state.soundEnabled;
  },

  save() {
    try {
      localStorage.setItem('zaizai_v2', JSON.stringify({
        levelProgress: this.state.levelProgress,
        checkins: this.state.checkins,
        scores: this.state.scores,
        wrongQuestions: this.state.wrongQuestions,
        soundEnabled: this.state.soundEnabled,
        totalStars: this.state.totalStars
      }));
    } catch(e) {}
  },

  // 获取关卡进度
  getLevelProg(subject, levelId) {
    return this.state.levelProgress[subject + '-' + levelId] || { stars: 0, completed: false };
  },

  // 关卡是否解锁：上一关通关 或 当前第一关
  isUnlocked(subject, levelIndex) {
    if (levelIndex === 0) return true;
    const topics = getSubjectTopics(subject);
    const prev = this.getLevelProg(subject, topics[levelIndex - 1].id);
    return prev.completed;
  },

  // 获取当前关卡索引（第一个未通关的）
  getCurrentLevelIndex(subject) {
    const topics = getSubjectTopics(subject);
    for (let i = 0; i < topics.length; i++) {
      const p = this.getLevelProg(subject, topics[i].id);
      if (!p.completed) return i;
    }
    return topics.length - 1;
  },

  // 签到
  toggleCheckin() {
    const t = DateUtil.today();
    if (this.state.checkins[t]) {
      delete this.state.checkins[t];
    } else {
      this.state.checkins[t] = true;
      // 签到奖励1颗星星
      this.state.totalStars = (this.state.totalStars || 0) + 1;
    }
    this.save();
  },

  getStats() {
    const scores = this.state.scores;
    const total = scores.reduce((s, x) => s + x.total, 0);
    const correct = scores.reduce((s, x) => s + x.score, 0);
    const accuracy = total > 0 ? Math.round(correct / total * 100) : 0;
    const avgPerSubject = {};
    ['chinese','math','english'].forEach(sub => {
      const ss = scores.filter(s => s.subject === sub);
      const st = ss.reduce((a, x) => a + x.total, 0);
      const sc = ss.reduce((a, x) => a + x.score, 0);
      avgPerSubject[sub] = st > 0 ? Math.round(sc / st * 100) : 0;
    });
    return { total, correct, accuracy, wrongCount: this.state.wrongQuestions.length, avgPerSubject };
  }
};

Store.load();

// ========== 应用 ==========
const App = {
  render() {
    const tabs = [
      { id: 'home', icon: '🏠', label: '首页' },
      { id: 'study', icon: '📖', label: '学堂' },
      { id: 'challenge', icon: '⚔️', label: '闯关' },
      { id: 'profile', icon: '👤', label: '我的' }
    ];
    document.getElementById('app').innerHTML = `
      <div class="app-container">
        <main class="main-content" id="main">
          ${Store.state.tab === 'home' ? Home.render() :
            Store.state.tab === 'study' ? Study.render() :
            Store.state.tab === 'challenge' ? Challenge.render() :
            Profile.render()}
        </main>
        <nav class="tab-bar">
          ${tabs.map(t => `
            <button class="tab-item ${Store.state.tab === t.id ? 'active' : ''}" onclick="App.switchTab('${t.id}')">
              <span class="tab-icon">${t.icon}</span>
              <span class="tab-label">${t.label}</span>
            </button>
          `).join('')}
        </nav>
      </div>
    `;
    this.afterRender();
  },

  switchTab(tab) {
    Sound.tap();
    Store.state.tab = tab;
    // Reset per-tab state on tab switch
    if (tab !== 'study') {
      Store.state.studySubject = null;
      Store.state.studyLevel = null;
      Store.state.studyMode = null;
      Store.state.cards = [];
      Store.state.cardFlipped = false;
    }
    if (tab !== 'challenge') {
      Store.state.chalMode = null;
      Store.state.questions = [];
      Store.state.answered = false;
    }
    App.render();
  },

  afterRender() {
    const fns = {
      home: () => Home.init && Home.init(),
      study: () => Study.init && Study.init(),
      challenge: () => Challenge.init && Challenge.init(),
      profile: () => Profile.init && Profile.init()
    };
    (fns[Store.state.tab] || (()=>{}))();
  }
};

// ========== 首页 ==========
const Home = {
  render() {
    const checkedIn = !!Store.state.checkins[DateUtil.today()];
    const streak = DateUtil.getStreak(Store.state.checkins);
    const stars = Store.state.totalStars || 0;
    const t = DateUtil.format();

    // 今日闯关建议：取当前科目未通关的第一个关卡
    const suggestions = [];
    ['chinese','math','english'].forEach(sub => {
      const topics = getSubjectTopics(sub);
      const idx = Store.getCurrentLevelIndex(sub);
      if (idx < topics.length) {
        const t = topics[idx];
        const p = Store.getLevelProg(sub, t.id);
        suggestions.push({ subject: sub, topic: t, index: idx, completed: p.completed, stars: p.stars });
      }
    });

    return `
      <div class="page">
        <!-- 问候语 -->
        <div class="home-greeting">
          <div class="home-greeting-left">
            <div class="home-greeting-title">早上好，在在！🌟</div>
            <div class="home-date">${t}</div>
          </div>
          <div class="home-avatar-wrap">
            <div class="home-avatar">👦</div>
            <div class="home-level">LV.3</div>
          </div>
        </div>
        <!-- 数据摘要 -->
        <div class="home-stats">
          <div class="home-stat">
            <span class="home-stat-icon">🔥</span>
            <span class="home-stat-num">${streak}</span>
            <span class="home-stat-label">连续天数</span>
          </div>
          <div class="home-stat">
            <span class="home-stat-icon">⭐</span>
            <span class="home-stat-num">${stars}</span>
            <span class="home-stat-label">总星星</span>
          </div>
          <div class="home-stat">
            <span class="home-stat-icon">📊</span>
            <span class="home-stat-num">${Store.getStats().accuracy}%</span>
            <span class="home-stat-label">正确率</span>
          </div>
        </div>
        <!-- 今日闯关 -->
        <div class="card" style="padding:14px;">
          <div class="card-title">🎯 今日闯关</div>
          ${suggestions.map(sug => {
            const s = SUBJECTS[sug.subject];
            const p = Store.getLevelProg(sug.subject, sug.topic.id);
            const done = p.completed;
            const isCurrent = !done;
            return `
              <div class="home-task ${done ? 'done' : ''} ${isCurrent ? 'current' : ''}"
                   onclick="${isCurrent ? `App.switchTab('study');Study.openWorld('${sug.subject}');` : ''}">
                <div class="home-task-left">
                  <div class="home-task-icon" style="background:${s.color}22;color:${s.color}">${s.icon}</div>
                  <div>
                    <div class="home-task-name">${getLevelLabel(sug.index)} ${sug.topic.name}</div>
                    <div style="font-size:11px;color:var(--gray);">${s.name} · ${done ? '已通关' : '进行中'}</div>
                  </div>
                </div>
                <div class="home-task-right">
                  ${done ? `<span style="color:var(--success);font-weight:600;">✓ ${getStarText(p.stars)}</span>`
                    : `<span class="home-task-btn">继续 →</span>`}
                </div>
              </div>
            `;
          }).join('')}
        </div>
        <!-- 打卡按钮 -->
        <div class="card" style="padding:14px;text-align:center;">
          <button class="home-checkin-btn ${checkedIn ? 'done' : ''}" onclick="Home.doCheckin()">
            ${checkedIn ? '✅ 今日已打卡' : '📅 今日打卡'}
          </button>
        </div>
        <!-- 快捷入口 -->
        <div class="home-quick">
          <button class="home-quick-btn" style="background:#007AFF;color:white;" onclick="App.switchTab('study')">📖 学堂</button>
          <button class="home-quick-btn" style="background:#5856D6;color:white;" onclick="App.switchTab('challenge')">⚔️ 闯关</button>
          <button class="home-quick-btn" style="background:#34C759;color:white;" onclick="Home.doCheckin()">📅 打卡</button>
        </div>
      </div>
    `;
  },
  doCheckin() {
    Sound.tap();
    Store.toggleCheckin();
    const main = document.getElementById('main');
    main.innerHTML = this.render();
  }
};

// ========== 学堂 ==========
const Study = {
  render() {
    if (Store.state.studyMode === 'cards') return this.renderCards();
    if (Store.state.studySubject && Store.state.studyMode === 'levels') return this.renderLevels();
    return this.renderWorlds();
  },

  // 状态1：三科世界入口
  renderWorlds() {
    return `
      <div class="page">
        <h2 style="font-size:20px;font-weight:700;margin-bottom:4px;">📖 学堂</h2>
        <p style="color:var(--gray);font-size:14px;margin-bottom:14px;">选择学科，开始学习</p>
        <div class="study-worlds">
          ${Object.entries(SUBJECTS).map(([key, s]) => {
            const prog = getSubjectProgress(Store.state.levelProgress, key);
            const topics = getSubjectTopics(key);
            return `
              <div class="study-world-card" onclick="Study.openWorld('${key}')"
                   style="background:linear-gradient(135deg, ${s.color}22, ${s.color}11);">
                <div class="study-world-icon" style="background:${s.color}33;">${s.icon}</div>
                <div class="study-world-name" style="color:${s.color}">${s.name}世界</div>
                <div class="study-world-progress">
                  <div class="study-world-bar"><div class="study-world-fill" style="width:${topics.length > 0 ? (prog.completed/topics.length*100) : 0}%;background:${s.color}"></div></div>
                  <span style="font-size:13px;font-weight:600;color:${s.color};">${prog.completed}/${topics.length}关</span>
                </div>
                <div style="font-size:12px;color:var(--gray);margin-top:4px;">
                  ⭐ ${prog.totalStars} | Lv.${Math.min(prog.completed + 1, topics.length)}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  },

  // 状态2：关卡列表
  renderLevels() {
    const sub = Store.state.studySubject;
    const s = SUBJECTS[sub];
    const topics = getSubjectTopics(sub);
    return `
      <div class="page">
        <div class="back-row">
          <button class="back-btn" onclick="Study.backWorlds()">← 返回</button>
          <span style="font-size:18px;font-weight:600;">${s.icon} ${s.name}世界</span>
        </div>
        <div class="level-list">
          ${topics.map((t, i) => {
            const p = Store.getLevelProg(sub, t.id);
            const unlocked = Store.isUnlocked(sub, i);
            const current = unlocked && !p.completed;
            const firstUnlocked = unlocked && topics.every((_, j) => j < i ? Store.getLevelProg(sub, topics[j].id).completed : true);
            return `
              <div class="level-item ${p.completed ? 'done' : ''} ${current ? 'current' : ''} ${!unlocked ? 'locked' : ''}"
                   onclick="${unlocked ? `Study.startLevel('${t.id}')` : ''}">
                <div class="level-badge ${p.completed ? 'done' : ''} ${current ? 'current' : ''}">
                  ${!unlocked ? '🔒' : p.completed ? '✅' : getLevelLabel(i)}
                </div>
                <div class="level-info">
                  <div class="level-name">${p.completed ? '' : ''}${getLevelLabel(i)} ${t.name}</div>
                  <div class="level-desc">${t.desc}</div>
                </div>
                <div class="level-stars">${p.completed ? getStarText(p.stars) : current ? '🌟 进行中' : ''}</div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  },

  // 状态3：学习卡片
  renderCards() {
    const cards = Store.state.cards;
    const idx = Store.state.cardIndex;
    const card = cards[idx];
    const flipped = Store.state.cardFlipped;
    if (!card) return `<div class="page"><p style="text-align:center;color:var(--gray);padding:40px 0;">暂无学习内容</p></div>`;

    return `
      <div class="page">
        <div class="back-row">
          <button class="back-btn" onclick="Study.backLevels()">← 返回</button>
          <span style="font-size:14px;color:var(--gray);">学习卡片 ${idx+1}/${cards.length}</span>
        </div>
        <div class="card-area" style="margin-top:8px;">
          <div class="flip-card" onclick="Study.flipCard()">
            <div class="${flipped ? 'back-text' : 'front-text'}">${flipped ? card.back : card.front}</div>
          </div>
          <div class="flip-hint">👆 点击翻转</div>
        </div>
        <div class="card-nav">
          <button class="card-nav-btn" onclick="Study.prevCard()" ${idx === 0 ? 'disabled' : ''}>← 上一张</button>
          ${idx >= cards.length - 1
            ? `<button class="card-nav-btn go-challenge" onclick="Study.goChallenge()">去闯关 →</button>`
            : `<button class="card-nav-btn" onclick="Study.nextCard()">下一张 →</button>`
          }
        </div>
      </div>
    `;
  },

  // Actions
  openWorld(subject) {
    Sound.tap();
    Store.state.studySubject = subject;
    Store.state.studyMode = 'levels';
    Store.state.studyLevel = null;
    App.render();
  },

  backWorlds() {
    Store.state.studySubject = null;
    Store.state.studyMode = null;
    Store.state.studyLevel = null;
    App.render();
  },

  startLevel(levelId) {
    Sound.tap();
    Store.state.studyLevel = levelId;
    Store.state.studyMode = 'cards';
    Store.state.cardIndex = 0;
    Store.state.cardFlipped = false;
    const cards = getTopicCards(Store.state.studySubject, levelId);
    Store.state.cards = cards.length > 0 ? cards : [{ front: '📚 学习内容准备中', back: '请先选择其他关卡' }];
    App.render();
  },

  backLevels() {
    Store.state.studyMode = 'levels';
    Store.state.studyLevel = null;
    Store.state.cardIndex = 0;
    Store.state.cardFlipped = false;
    App.render();
  },

  flipCard() {
    Sound.flip();
    Store.state.cardFlipped = !Store.state.cardFlipped;
    const main = document.getElementById('main');
    main.innerHTML = this.renderCards();
  },

  nextCard() {
    Sound.tap();
    if (Store.state.cardIndex < Store.state.cards.length - 1) {
      Store.state.cardIndex++;
      Store.state.cardFlipped = false;
      document.getElementById('main').innerHTML = this.renderCards();
    }
  },

  prevCard() {
    if (Store.state.cardIndex > 0) {
      Sound.tap();
      Store.state.cardIndex--;
      Store.state.cardFlipped = false;
      document.getElementById('main').innerHTML = this.renderCards();
    }
  },

  goChallenge() {
    Sound.tap();
    // Switch to challenge tab with this level's quiz
    Store.state.tab = 'challenge';
    Store.state.chalSubject = Store.state.studySubject;
    Store.state.chalMode = null;
    const level = Store.state.studyLevel;
    App.render();
    Challenge.startQuiz(level);
  }
};

// ========== 闯关 ==========
const Challenge = {
  render() {
    if (Store.state.chalMode === 'result') return this.renderResult();
    if (Store.state.chalMode === 'quiz') return this.renderQuiz();
    if (Store.state.chalMode === 'practice') return this.renderPractice();
    return this.renderLevels();
  },

  // Segmented Control + 关卡列表 + 随机出题入口
  renderLevels() {
    const subjects = ['chinese','math','english'];
    const active = Store.state.chalSubject;
    return `
      <div class="page">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
          <h2 style="font-size:20px;font-weight:700;">⚔️ 闯关</h2>
          <span style="font-size:14px;color:var(--gray);">⭐ ${Store.state.totalStars || 0}</span>
        </div>
        <!-- 随机出题入口 -->
        <div class="practice-entry" onclick="Challenge.openPractice()">
          <div class="practice-entry-icon">📝</div>
          <div class="practice-entry-info">
            <div class="practice-entry-title">随机出题</div>
            <div class="practice-entry-desc">三科随机选题，自由练习</div>
          </div>
          <span class="practice-entry-arrow">→</span>
        </div>
        <div class="segmented">
          ${subjects.map(sub => `
            <button class="seg-item ${sub === active ? 'active' : ''}"
                    style="${sub === active ? `background:${SUBJECTS[sub].color};color:white;` : ''}"
                    onclick="Challenge.switchSubject('${sub}')">${SUBJECTS[sub].icon} ${SUBJECTS[sub].name}</button>
          `).join('')}
        </div>
        <div class="level-list" style="margin-top:12px;">
          ${getSubjectTopics(active).map((t, i) => {
            const p = Store.getLevelProg(active, t.id);
            const unlocked = Store.isUnlocked(active, i);
            const current = unlocked && !p.completed;
            return `
              <div class="level-item ${p.completed ? 'done' : ''} ${current ? 'current' : ''} ${!unlocked ? 'locked' : ''}"
                   onclick="${unlocked ? `Challenge.startQuiz('${t.id}')` : ''}">
                <div class="level-badge ${p.completed ? 'done' : ''} ${current ? 'current' : ''}">
                  ${!unlocked ? '🔒' : p.completed ? '✅' : getLevelLabel(i)}
                </div>
                <div class="level-info">
                  <div class="level-name">${getLevelLabel(i)} ${t.name}</div>
                  <div class="level-desc">${p.completed ? '已通关' : unlocked ? '6张卡片 + 8道题 · 约15分钟' : '完成上一关解锁'}</div>
                </div>
                <div class="level-stars">${p.completed ? getStarText(p.stars) : current ? '🌟' : ''}</div>
              </div>
            `;
          }).join('')}
        </div>
        <div class="challenge-footer">
          <span>🔥 ${DateUtil.getStreak(Store.state.checkins)}天</span>
          <span>📊 ${Store.getStats().accuracy}%</span>
          <span>⭐ ${Store.state.totalStars || 0}</span>
        </div>
      </div>
    `;
  },

  renderQuiz() {
    const qs = Store.state.questions;
    const idx = Store.state.quizIndex;
    const q = qs[idx];
    const answered = Store.state.answered;
    if (!q) return '';

    return `
      <div class="page">
        <div class="back-row">
          <button class="back-btn" onclick="Challenge.quitQuiz()">← 退出闯关</button>
          <span style="font-size:14px;color:var(--gray);">第${idx+1}/${qs.length}题</span>
        </div>
        <div class="quiz-progress"><div class="quiz-progress-fill" style="width:${((idx+1)/qs.length)*100}%"></div></div>
        <div class="question-card">
          <div class="question-text">${q.q}</div>
          ${q.type === 'fill' ? `
            <div style="margin:12px 0;">
              <input type="text" class="fill-input" placeholder="输入答案..."
                style="width:100%;padding:14px 16px;border:2px solid ${answered ? (q.selected === true ? 'var(--success)' : 'var(--error)') : '#E5E5EA'};border-radius:10px;font-size:16px;font-family:inherit;outline:none;box-sizing:border-box;"
                ${answered ? 'disabled' : ''} ${answered ? '' : 'autofocus'}/>
            </div>
            ${!answered ? `<button class="fill-submit-btn" onclick="Challenge.submitFill()" style="width:100%;padding:12px;background:var(--primary);color:white;border:none;border-radius:10px;font-size:15px;font-weight:600;cursor:pointer;font-family:inherit;">确认答案</button>` : ''}
          ` : `
            ${q.opts.map((opt, i) => {
              const letter = 'ABCD'[i];
              let cls = 'option-btn';
              if (answered) {
                if (i === q.ans) cls += ' correct';
                else if (i === q.selected) cls += ' wrong';
              }
              return `<button class="${cls}" onclick="Challenge.answer(${i})" ${answered ? 'disabled' : ''}>
                <span class="option-label">${letter}</span>
                <span class="option-text">${opt}</span>
              </button>`;
            }).join('')}
          `}
          ${answered ? `
            <div class="feedback-bar ${q.type === 'fill' ? (q.selected === true ? 'correct' : 'wrong') : (q.selected === q.ans ? 'correct' : 'wrong')}">
              <div class="feedback-text">${q.type === 'fill' ? (q.selected === true ? '✅ 答对了！' : '❌ 答错了') : (q.selected === q.ans ? '✅ 答对了！' : '❌ 答错了')}</div>
              ${q.type === 'fill' ? (!q.selected ? `<div class="feedback-detail">正确答案：${q.ans}</div>` : '') : (q.selected !== q.ans ? `<div class="feedback-detail">正确答案：${q.opts[q.ans]}</div>` : '')}
            </div>
            <button class="next-btn" onclick="Challenge.next()">
              ${idx >= qs.length - 1 ? '📊 查看成绩' : '下一题 →'}
            </button>
          ` : ''}
        </div>
      </div>
    `;
  },

  renderResult() {
    const r = Store.state.lastResult;
    if (!r) return '';
    const isPractice = Store.state.isPractice;
    const s = SUBJECTS[r.subject];
    const topic = getSubjectTopics(r.subject).find(t => t.id === r.level);
    const passed = r.stars >= 1;
    const unlockedNext = passed && r.levelIndex >= 0 && r.levelIndex < getSubjectTopics(r.subject).length - 1;
    const nextLevel = unlockedNext ? getLevelLabel(r.levelIndex + 1) : '';

    if (!isPractice) {
      setTimeout(() => {
        if (passed) Sound.complete(); else Sound.wrong();
        if (passed && r.stars === 3) Sound.unlock();
      }, 100);
    } else {
      setTimeout(() => Sound.complete(), 100);
    }

    const msg = isPractice
      ? (r.score === r.total ? '全部答对了！太棒了！🎉' :
         r.score >= r.total * 0.8 ? '正确率很高！继续加油！💪' :
         '多加练习就能进步！📚')
      : (r.stars === 3 ? '⭐⭐⭐ 完美通关！在在太厉害了！🎉' :
         r.stars === 2 ? '⭐⭐ 非常棒！继续加油！💪' :
         r.stars === 1 ? '⭐ 过关了！再练练争取三星！' :
         '💪 差一点点，再看一遍学习卡片再试试！');

    return `
      <div class="result-page page">
        <div class="result-icon">${isPractice ? '📝' : (r.stars === 3 ? '🎉' : r.stars >= 1 ? '👍' : '💪')}</div>
        <div class="result-title" style="color:${isPractice ? 'var(--primary)' : (passed ? 'var(--success)' : 'var(--error)')}">
          ${isPractice ? '练习完成！' : (passed ? '闯关成功！' : '继续加油！')}
        </div>
        <div style="font-size:15px;color:var(--gray);margin-bottom:8px;">
          ${s.icon} ${s.name} ${isPractice ? '· 随机练习' : ('· ' + getLevelLabel(r.levelIndex) + ' ' + (topic?.name || ''))}
        </div>
        <div class="result-score">${r.score} / ${r.total}</div>
        <div class="result-percent">${Math.round(r.score/r.total*100)}%</div>
        ${!isPractice ? `<div class="result-stars">${getStarText(r.stars)}</div>` : ''}
        <div class="result-msg">${msg}</div>
        ${unlockedNext ? `<div style="font-size:13px;color:var(--success);margin-bottom:12px;">🔓 ${nextLevel} 已解锁！</div>` : ''}
        ${r.stars === 0 && !isPractice ? '<div style="font-size:13px;color:var(--gray);margin-bottom:12px;">对5题以上才能通关哦</div>' : ''}
        <div class="result-actions">
          <button class="result-btn primary" onclick="Challenge.retry()">🔄 再做一次</button>
          <button class="result-btn secondary" onclick="${isPractice ? 'Challenge.backPractice()' : 'Challenge.backToList()'}">← 返回</button>
        </div>
      </div>
    `;
  },

  // Actions
  switchSubject(subject) {
    Sound.tap();
    Store.state.chalSubject = subject;
    App.render();
  },

  startQuiz(levelId) {
    Sound.tap();
    const sub = Store.state.chalSubject;
    let qs = getQuestions(sub, levelId, 8);
    if (qs.length === 0) {
      qs = getAllQuestions(sub).slice(0, 8);
    }
    if (qs.length === 0) {
      alert('暂无题目');
      return;
    }
    Store.state.questions = qs.map(q => { shuffleOptions(q); return { ...q, selected: null }; });
    Store.state.quizIndex = 0;
    Store.state.quizScore = 0;
    Store.state.quizTotal = 0;
    Store.state.answered = false;
    Store.state.chalMode = 'quiz';
    Store.state.studyLevel = levelId;
    App.render();
  },

  answer(index) {
    if (Store.state.answered) return;
    const q = Store.state.questions[Store.state.quizIndex];
    q.selected = index;
    Store.state.answered = true;
    Store.state.quizTotal++;
    if (index === q.ans) {
      Store.state.quizScore++;
      Sound.correct();
    } else {
      Sound.wrong();
      const sub = Store.state.chalSubject;
      Store.state.wrongQuestions.push({
        q: q.q, userAnswer: q.opts[index], correctAnswer: q.opts[q.ans],
        subject: sub, level: Store.state.studyLevel, date: DateUtil.today()
      });
      Store.save();
    }
    document.getElementById('main').innerHTML = this.renderQuiz();
  },

  submitFill() {
    if (Store.state.answered) return;
    const input = document.querySelector('.fill-input');
    if (!input || !input.value.trim()) return;
    const q = Store.state.questions[Store.state.quizIndex];
    const userAnswer = input.value.trim();
    const isCorrect = userAnswer === q.ans;
    q.selected = isCorrect;
    Store.state.answered = true;
    Store.state.quizTotal++;
    if (isCorrect) {
      Store.state.quizScore++;
      Sound.correct();
    } else {
      Sound.wrong();
      const sub = Store.state.chalSubject;
      Store.state.wrongQuestions.push({
        q: q.q, userAnswer, correctAnswer: q.ans,
        subject: sub, level: Store.state.studyLevel, date: DateUtil.today()
      });
      Store.save();
    }
    document.getElementById('main').innerHTML = this.renderQuiz();
  },

  next() {
    const next = Store.state.quizIndex + 1;
    if (next >= Store.state.questions.length) {
      const sub = Store.state.chalSubject;
      const level = Store.state.studyLevel;
      const score = Store.state.quizScore;
      const total = Store.state.quizTotal;
      const stars = getLevelStars(score, total);
      const topics = getSubjectTopics(sub);
      const levelIndex = topics.findIndex(t => t.id === level);

      // 随机出题模式：不保存关卡进度
      if (Store.state.isPractice) {
        Store.state.scores.push({ subject: sub, topic: 'practice', score, total, date: DateUtil.today() });
        Store.save();
        Store.state.lastResult = { subject: sub, level: 'practice', score, total, stars: 0, levelIndex: -1 };
        Store.state.chalMode = 'result';
        document.getElementById('main').innerHTML = this.renderResult();
        return;
      }

      // 闯关模式：保存关卡进度
      if (stars >= 1) {
        const key = sub + '-' + level;
        const existing = Store.state.levelProgress[key];
        if (!existing || stars > existing.stars) {
          Store.state.levelProgress[key] = { stars, completed: true };
          Store.state.totalStars = (Store.state.totalStars || 0) + stars;
        }
      }

      Store.state.scores.push({ subject: sub, topic: level, score, total, date: DateUtil.today() });
      Store.save();
      Store.state.lastResult = { subject: sub, level, score, total, stars, levelIndex };
      Store.state.chalMode = 'result';
      document.getElementById('main').innerHTML = this.renderResult();
    } else {
      Store.state.quizIndex = next;
      Store.state.answered = false;
      document.getElementById('main').innerHTML = this.renderQuiz();
    }
  },

  retry() {
    Store.state.chalMode = null;
    if (Store.state.isPractice) {
      App.render();
      this.startPractice(Store.state.practiceTopic);
    } else {
      const level = Store.state.lastResult?.level || Store.state.studyLevel;
      App.render();
      this.startQuiz(level);
    }
  },

  backToList() {
    Store.state.chalMode = null;
    Store.state.isPractice = false;
    Store.state.questions = [];
    Store.state.answered = false;
    App.render();
  },

  quitQuiz() {
    Store.state.chalMode = null;
    Store.state.isPractice = false;
    Store.state.questions = [];
    Store.state.answered = false;
    App.render();
  },

  // ===== 随机出题 =====
  openPractice() {
    Sound.tap();
    Store.state.chalMode = 'practice';
    Store.state.isPractice = true;
    Store.state.practiceSubject = null;
    Store.state.practiceTopic = null;
    App.render();
  },

  renderPractice() {
    return `
      <div class="page">
        <div class="back-row">
          <button class="back-btn" onclick="Challenge.backPracticeToLevels()">← 返回闯关</button>
        </div>
        <h2 style="font-size:20px;font-weight:700;margin-bottom:4px;">📝 随机出题</h2>
        <p style="color:var(--gray);font-size:14px;margin-bottom:14px;">选择科目开始练习</p>
        <div class="subject-grid">
          ${Object.entries(SUBJECTS).map(([key, s]) => `
            <button class="subject-card" onclick="Challenge.startPractice('${key}')">
              <div class="subject-icon" style="background:${s.color}22;font-size:32px;">${s.icon}</div>
              <div class="subject-info">
                <div class="subject-name" style="color:${s.color}">${s.name}</div>
                <div class="subject-desc">${getTotalQuestions(key)} 道题</div>
              </div>
            </button>
          `).join('')}
        </div>
        <button class="card-action-btn" style="margin-top:12px;background:linear-gradient(135deg,#FF6B6B,#A66CFF);"
                onclick="Challenge.startPracticeAll()">
          🔀 三科混合出题
        </button>
      </div>
    `;
  },

  startPractice(subject) {
    Sound.tap();
    Store.state.chalSubject = subject;
    Store.state.isPractice = true;
    Store.state.practiceSubject = subject;
    Store.state.practiceTopic = null;

    let qs = getQuestions(subject, null, 10);
    if (qs.length === 0) {
      qs = getAllQuestions(subject).slice(0, 10);
    }
    if (qs.length === 0) { alert('暂无题目'); return; }

    Store.state.questions = qs.map(q => { shuffleOptions(q); return { ...q, selected: null }; });
    Store.state.quizIndex = 0;
    Store.state.quizScore = 0;
    Store.state.quizTotal = 0;
    Store.state.answered = false;
    Store.state.studyLevel = 'practice';
    Store.state.chalMode = 'quiz';
    App.render();
  },

  startPracticeAll() {
    Sound.tap();
    Store.state.isPractice = true;
    Store.state.practiceSubject = 'all';
    Store.state.practiceTopic = null;

    let allQs = [];
    ['chinese','math','english'].forEach(sub => {
      allQs = allQs.concat(getAllQuestions(sub));
    });
    const shuffled = [...allQs].sort(() => Math.random() - 0.5);
    const qs = shuffled.slice(0, 10);
    if (qs.length === 0) { alert('暂无题目'); return; }

    Store.state.questions = qs.map(q => { shuffleOptions(q); return { ...q, selected: null }; });
    Store.state.quizIndex = 0;
    Store.state.quizScore = 0;
    Store.state.quizTotal = 0;
    Store.state.answered = false;
    Store.state.chalSubject = 'chinese';
    Store.state.studyLevel = 'practice';
    Store.state.chalMode = 'quiz';
    App.render();
  },

  backPractice() {
    Store.state.chalMode = 'practice';
    Store.state.questions = [];
    Store.state.answered = false;
    App.render();
  },

  backPracticeToLevels() {
    Store.state.chalMode = null;
    Store.state.isPractice = false;
    Store.state.questions = [];
    Store.state.answered = false;
    App.render();
  }
};

// ========== 我的 ==========
const Profile = {
  render() {
    const stats = Store.getStats();
    const wrong = Store.state.wrongQuestions;
    const soundOn = Store.state.soundEnabled;
    const checkedIn = !!Store.state.checkins[DateUtil.today()];
    const streak = DateUtil.getStreak(Store.state.checkins);

    return `
      <div class="page">
        <div class="profile-header" id="profile-avatar-area">
          <div class="profile-avatar">👦</div>
          <div class="profile-name">在在</div>
          <div class="profile-grade">三年级 · Lv.3</div>
          <div class="profile-xp-bar">
            <div class="profile-xp-fill" style="width:65%"></div>
            <span>650/1000</span>
          </div>
        </div>

        <!-- 本周打卡 -->
        <div class="week-card">
          ${['一','二','三','四','五','六','日'].map((d, i) => {
            const t = new Date();
            const dt = new Date(t); dt.setDate(t.getDate() - t.getDay() + i + (t.getDay() === 0 ? -6 : 1));
            const k = `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`;
            const c = !!Store.state.checkins[k];
            const isT = DateUtil.isToday(k);
            return `<div class="week-day ${c ? 'done' : ''} ${isT ? 'today' : ''}">${c ? '✅' : isT ? '今' : '○'}<span style="font-size:10px;">${d}</span></div>`;
          }).join('')}
        </div>

        <div class="stats-grid">
          <div class="stat-card"><div class="stat-value">${stats.accuracy}%</div><div class="stat-label">总正确率</div></div>
          <div class="stat-card"><div class="stat-value">${stats.total}</div><div class="stat-label">总答题数</div></div>
          <div class="stat-card"><div class="stat-value">${Store.state.totalStars || 0}</div><div class="stat-label">获得星星</div></div>
          <div class="stat-card"><div class="stat-value" style="color:${stats.wrongCount>0?'var(--error)':'var(--primary)'}">${stats.wrongCount}</div><div class="stat-label">错题数</div></div>
        </div>

        <div class="section-card">
          <div class="section-title">📊 各科正确率</div>
          ${['chinese','math','english'].map(sub => {
            const s = SUBJECTS[sub];
            const pct = stats.avgPerSubject[sub];
            return `<div class="subject-row">
              <span class="subject-row-icon">${s.icon}</span>
              <div class="subject-row-bar"><div class="subject-row-fill" style="width:${pct}%;background:${s.color}"></div></div>
              <span class="subject-row-score" style="color:${s.color}">${pct}%</span>
            </div>`;
          }).join('')}
        </div>

        <div class="section-card">
          <div class="section-title">🔊 设置</div>
          <div class="setting-row">
            <span class="setting-label">🔊 音效</span>
            <button class="toggle ${soundOn ? 'on' : 'off'}" onclick="Profile.toggleSound()"><div class="toggle-knob"></div></button>
          </div>
          ${!Store.state.isPractice ? '<div class="setting-row" style="border-bottom:none;"><span class="setting-label">🔄 关卡进度</span><button class="result-btn secondary" style="padding:6px 14px;font-size:13px;width:auto;" onclick="Profile.confirmReset()">重置关卡</button></div>' : ''}
        </div>

        <div class="section-card">
          <div class="section-title">📕 错题本 (${wrong.length})</div>
          ${wrong.length === 0
            ? '<div class="empty-state">暂无错题，继续保持！🎉</div>'
            : wrong.slice().reverse().slice(0, 30).map(w => `
              <div class="wrong-item">
                <div class="wrong-q">${w.q}</div>
                <div class="wrong-ans">❌ ${w.userAnswer}</div>
                <div class="wrong-correction">✅ ${w.correctAnswer}</div>
              </div>`).join('')
          }
          ${wrong.length > 0 ? `<button class="result-btn secondary" style="margin-top:10px;" onclick="Profile.clearWrong()">🗑️ 清空错题本</button>` : ''}
        </div>

        <div class="app-footer">在在学习小程序 · v2.0</div>
      </div>
    `;
  },

  toggleSound() {
    Store.state.soundEnabled = !Store.state.soundEnabled;
    Sound.enabled = Store.state.soundEnabled;
    Store.save();
    if (Sound.enabled) Sound.tap();
    App.render();
  },

  clearWrong() {
    if (confirm('确定清空吗？')) {
      Store.state.wrongQuestions = [];
      Store.save();
      App.render();
    }
  },

  confirmReset() {
    if (confirm('确定要重置所有关卡进度吗？\n（星星、分数、打卡记录都会被清空，音效和错题本保留）')) {
      Store.state.levelProgress = {};
      Store.state.scores = [];
      Store.state.totalStars = 0;
      Store.state.checkins = {};
      Store.save();
      App.render();
    }
  }
};

// ========== 启动 ==========
document.addEventListener('DOMContentLoaded', () => {
  Sound.init();
  // iOS/Android 需要用户交互才能激活音频
  const resumeAudio = () => {
    if (Sound.ctx && Sound.ctx.state === 'suspended') {
      Sound.ctx.resume();
    }
    document.removeEventListener('touchstart', resumeAudio);
    document.removeEventListener('click', resumeAudio);
  };
  document.addEventListener('touchstart', resumeAudio);
  document.addEventListener('click', resumeAudio);
  App.render();
});
