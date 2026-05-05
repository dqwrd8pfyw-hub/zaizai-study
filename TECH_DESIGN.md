# 技术详细设计 — 在在学习小程序改造

> 基于已批准的方案，以下是每个文件的具体数据结构和函数签名

---

## 一、data.js 改造

### 1.1 新增：外研版英语6单元数据

```javascript
// 新增数据结构
const ENGLISH_UNITS = {
  unit1: {
    name: 'Unit 1 Animal friends',
    words: [
      { en: 'animal', zh: '动物', sentence: 'This is a book about animals.' },
      { en: 'panda', zh: '熊猫', sentence: 'Are they pandas?' },
      // ... 每个单元 8-12 个词
    ],
    sentences: [
      { en: 'What are they?', zh: '它们是什么？' },
      { en: 'They are tigers.', zh: '它们是老虎。' },
      // ... 每个单元 4-6 个句子
    ],
    grammar: { rule: '...', example: '...' } // 每个单元 1 个语法点
  },
  unit2: { ... },
  // ... 6 个单元
};
```

### 1.2 新增函数：getRandomEnglishSession()

```javascript
// 从 6 个单元随机抽取内容
// 返回：{ cards: [...], totalCards: number }
// - 5 张单词卡（从不同单元随机抽 5 个词）
// - 3 张句型卡（从不同单元随机抽 3 个句子）
// - 1 张语法卡（随机抽 1 个语法点）
// - 共 9 张卡片，每次排列顺序随机
function getRandomEnglishSession()
```

### 1.3 新增函数：getInteractiveCards(subject, topic)

```javascript
// 返回该科目+主题的互动卡片数组
// 每张卡片结构：
// {
//   type: 'flip' | 'think' | 'quiz' | 'speak',
//   front: '显示内容',
//   back: '点击后显示内容',
//   extra: '额外说明'
// }

// 语文 chars → 10-12 张字词翻转卡
// 语文 poetry → 6-8 张古诗填空卡
// 语文 reading → 4-5 张阅读技巧+练习卡
// 数学 calc → 6-8 张口算/技巧卡
// 数学 app → 6-8 张应用题思路卡
// 英语 → 走 getRandomEnglishSession()，不走此函数
function getInteractiveCards(subject, topic)
```

### 1.4 改造：getRandomQuestions()

```javascript
// 改造前：getRandomQuestions(subject, topic, count = 5)
// 改造后：getRandomQuestions(subject, topic, count = 10)
// - 不传 topic 时：从所有主题平均抽取 10 题
//   - 语文 5 主题 × 2 题 = 10 题
//   - 数学 5 主题 × 2 题 = 10 题
//   - 英语 4 主题 × 2~3 题 = 10 题
// - 传 topic 时：从该主题抽 10 题（不足则全部）
```

### 1.5 不变的部分
- SUBJECTS ✓
- TOPICS ✓（保留，供语文/数学学习选择用）
- 所有现有题库（chineseQuestions, mathQuestions, englishQuestions）✓
- DAILY_PLANS ✓
- getTodayPlan() ✓
- PRAISE / ENCOURAGE ✓

---

## 二、app.js 改造

### 2.1 新增模块：Sound

```javascript
const Sound = {
  ctx: null,
  init(),          // 创建 AudioContext
  play(type),      // type: 'correct'|'wrong'|'complete'|'click'|'flip'
  speak(text, lang) // TTS 朗读，lang: 'en'|'zh'
}
```

### 2.2 新增：Store 新增字段

```javascript
currentLearningCards: [],   // 当前学习的卡片数组
currentCardIndex: 0,        // 当前卡片索引
learningMode: false,        // 是否处于学习模式（学→练流程用）
```

### 2.3 改造：navigate()

```javascript
// 学习模式下如果切到非练习页，重置学习状态
if (Store.state.learningMode && page !== 'practice' && page !== 'study') {
  // 不重置，保持状态
}
```

### 2.4 改造：Dashboard.render() 今日计划

```javascript
// 改造前：显示任务列表+勾选框
// 改造后：显示任务卡片，点击直接进入"学习→练习"流程
// 每科显示：
//   [科目图标] [科目名]
//   [进度: 未开始/学习中/已完成]
//   [📖 开始学习] 按钮 → 进入study并自动打开该科互动学习
```

### 2.5 改造：Study 模块

```javascript
// 移除老版的 renderContent()（静态文字展示）
// 改为:

render() {
  if (学习模式 && 有卡片) return renderCardView()
  if (已选择科目 && 当前科目是英语) {
    // 英语：不显示主题选择，直接随机出卡片
    return renderCardView()
  }
  if (已选择科目 && 当前科目不是英语) {
    // 语文/数学：显示该科目的主题列表
    return renderTopics()
  }
  // 未选科目：显示三科选择
  return renderSubjectSelect()
}

renderCardView() {
  // 显示当前卡片（互动模式）
  // ┌─────────────────────┐
  // │ 卡片序号 3/10        │
  // ├─────────────────────┤
  // │                     │
  // │    (卡片内容)        │
  // │    front 面内容      │
  // │                     │
  // ├─────────────────────┤
  // │ [🔊 朗读] [翻转]    │
  // │ [←上一张] [下一张→]  │
  // └─────────────────────┘
  // 底部："学完了，开始做题→" 按钮
}

// 卡片交互逻辑
flipCard()      // 翻转卡片（front→back 或 back→front）
nextCard()      // 下一张
prevCard()      // 上一张
goToPractice()  // 学完→进入练习
```

### 2.6 改造：Practice 模块

```javascript
selectSubject(subject) {
  // 改造前：存 subject，显示 topic 选择
  // 改造后：直接开始 10 题混排
  Store.resetPractice()
  Store.state.currentSubject = subject
  startPractice(null)  // 不传 topic，触发全随机
}

startPractice(topic) {
  // 改造前：getRandomQuestions(sub, tp, 10)
  // 改造后：getRandomQuestions(sub, null, 10) → 全随机混排
  // 加入音效：开始练习时 silent
}

submitAnswer(index) {
  // 改造后：正确/错误时调用 Sound.play('correct'/'wrong')
}

submitFill() {
  // 改造后：正确/错误时调用 Sound.play('correct'/'wrong')
}

nextQuestion() {
  // 改造后：结束时 Sound.play('complete')
}

// 移除：renderTopicSelect() 不再需要
// 改造后选科直接开始，不显示"综合练习"按钮
```

### 2.7 新增：学→练 流程串联

```javascript
// Dashboard 中点击"开始学习"→ Study.goSubject(subject)
// Study 中完成学习→ Study.goToPractice() → 自动跳转 Practice
// 学习完成后，Practice 结果页显示"返回首页"→ 首页自动打勾该科

// Store 新增状态追踪：
Study.goToPractice() {
  Store.state.learningMode = true  // 标记在学习流程中
  Store.state.currentSubject = subject
  Store.state.practiceFromStudy = true  // 标记是从学习来的
  navigate('practice')
  // 自动开始混排练习
}
```

---

## 三、style.css 新增样式

```css
/* 学习卡片样式 */
.learn-card { ... }              /* 卡片容器 */
.learn-card-front { ... }       /* 正面 */
.learn-card-back { ... }        /* 背面（翻转后） */
.learn-card.flipped .learn-card-front { display: none }
.learn-card.flipped .learn-card-back { display: block }

/* 卡片过渡动画 */
.learn-card { transition: transform 0.3s ease; }

/* 语音按钮 */
.speak-btn { ... }               /* 🔊 按钮 */

/* 学→练流程按钮 */
.flow-btn { ... }                /* "学完了，开始做题" 大按钮 */
```

---

## 四、改造顺序

```
Step 1: data.js — 添加 ENGLISH_UNITS, getRandomEnglishSession(), getInteractiveCards(), 改造 getRandomQuestions()
Step 2: style.css — 添加卡片样式
Step 3: app.js — 添加 Sound 模块 → 改造 Study 模块 → 改造 Practice 模块 → 改造 Dashboard → 串联学→练流程
Step 4: 浏览器打开测试
```

---

## 五、不变的部分

- 打卡模块（Checkin）— 只加音效
- 个人页（Profile）— 完全不变
- 路由（navigate）— 逻辑不变，只在内部加状态判断
- Tab Bar — 不变
- Header — 不变
