# Focusly 番茄时钟

Focusly 是一个面向学习场景的轻量番茄时钟。它把专注计时、学习任务、每日打卡和周期统计放在同一页面中，并通过“远端 API 优先、LocalStorage 兜底”的方式支持离线使用和网络恢复同步。

## 技术栈

- Vue 3 Composition API
- Vite 5
- Axios
- ECharts 5（模块化按需注册）
- LocalStorage
- Apifox Mock API

运行环境要求 Node.js 18 或更高版本。

## 安装和运行

```bash
npm install
npm run dev
```

Vite 启动后，按终端输出的本地地址访问应用。环境变量变更后需要重启开发服务器。

## 目录结构

```text
Focusly番茄时钟/
├─ docs/
│  └─ apifox-api-setup.md       # Apifox 模型、接口与 Mock 配置说明
├─ src/
│  ├─ components/
│  │  ├─ CheckinPanel.vue       # 每日打卡展示与交互
│  │  ├─ StatisticsPanel.vue    # 统计范围、图表类型与指标
│  │  ├─ StatsChart.vue         # ECharts 渲染和生命周期
│  │  └─ TaskList.vue           # 任务表单和任务列表
│  ├─ composables/
│  │  ├─ useCheckin.js          # 打卡状态和连续天数
│  │  ├─ useStats.js            # 统计页面状态
│  │  ├─ useTasks.js            # 任务状态和操作
│  │  └─ useTimer.js            # 绝对截止时间计时器
│  ├─ services/
│  │  ├─ api.js                 # Axios、缓存镜像、fallback 与 pending 重放
│  │  ├─ stats.js               # sessions/远端统计归一化
│  │  └─ storage.js             # LocalStorage 安全读写和队列压缩
│  ├─ styles/main.css           # 全局主题和响应式布局
│  ├─ utils/date.js             # 本地日期计算
│  ├─ App.vue                   # 页面编排和跨模块状态
│  └─ main.js                   # 应用入口
├─ .env.example
├─ index.html
├─ vite.config.js
└─ package.json
```

## Apifox 与环境变量

复制 `.env.example` 为 `.env`，再填写实际环境：

```dotenv
VITE_API_BASE_URL=https://你的-Apifox-Mock-基础地址/api
VITE_API_TIMEOUT=10000
VITE_API_STATIC_MOCK=false
```

| 变量 | 说明 |
| --- | --- |
| `VITE_API_BASE_URL` | API 基础地址；留空时完全使用本地模式 |
| `VITE_API_TIMEOUT` | Axios 超时毫秒数，默认 10000 |
| `VITE_API_STATIC_MOCK` | 普通静态 Mock 设为 `true`，防止固定 GET 快照覆盖本地 CRUD |

接口调用路径已经包含 `/timer`、`/task` 等业务部分。基础地址和 Apifox 接口路径拼接后应只出现一次 `/api`，不要形成 `/api/api`。

完整模型、请求示例和 Network 验证步骤见 [Apifox API 配置说明](docs/apifox-api-setup.md)。

## LocalStorage 数据项

所有键统一使用 `focusly:` 前缀。

| Key | 数据类型 | 用途 |
| --- | --- | --- |
| `focusly:config` | object | 专注和休息分钟数 |
| `focusly:tasks` | array | 学习任务列表 |
| `focusly:clocks` | array | 每日打卡记录 |
| `focusly:sessions` | array | 每次完整专注产生的原始记录 |
| `focusly:pending` | array | 尚未获得远端成功确认的写操作，最多 100 条 |

存储服务会在 JSON 损坏、浏览器禁止存储或写入配额不足时返回安全结果，避免存储异常直接导致页面崩溃。pending 会在网络恢复时按顺序重放，并对同一实体的连续操作进行安全压缩。

## 数据与离线策略

- GET 默认请求远端，网络失败或响应结构错误时读取本地快照。
- 写操作远端成功后同步镜像到 LocalStorage。
- 网络失败的写操作先更新本地界面和镜像，再加入 pending。
- 页面启动且在线时会主动重放已有 pending；存在未同步操作时，不允许旧 GET 覆盖较新的本地数据。
- 当前周期存在本地 sessions 时，统计以 sessions 为事实源，避免远端旧统计覆盖刚完成的专注。

## 构建与预览

```bash
npm run build
npm run preview
```

生产文件输出到 `dist/`。Vite 配置会把应用入口、Vue、Axios、ECharts 和 zrender 分包，降低单文件体积并提高长期缓存命中率。

## 响应式布局

- 大于 850px：桌面双栏布局。
- 641～850px：收紧卡片间距和双栏比例，适配平板。
- 640px 及以下：主要区域改为单列，并保证主要触摸控件至少约 44px 高。
- 支持 `prefers-reduced-motion`，减少不必要的动画和位移反馈。

## 已知限制

- 普通 Apifox 静态 Mock 不会真正持久化 POST、PUT、DELETE；业务验收时应启用 `VITE_API_STATIC_MOCK=true`，或使用动态 Mock/真实后端。
- sessions 当前只保存在本地，没有独立的远端同步接口，因此跨设备统计不能自动合并。
- pending 采用至少一次投递语义。若请求已在服务端成功但响应丢失，重放可能再次发送；真实后端应通过操作 ID、任务 ID和“用户 + 日期”唯一约束实现幂等。
- Web Locks 只能减少同源标签页同时打卡的竞争，不代替服务端的同日唯一约束。
- 正在运行的计时器状态不会跨页面刷新恢复；刷新后从当前模式的完整时长重新开始。
- ECharts 和 zrender 虽已按需引入并独立分包，但统计图位于首页，因此仍属于首屏依赖。

