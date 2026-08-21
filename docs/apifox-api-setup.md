# Focusly Apifox API 配置说明

本文档以当前 `src/services/api.js` 的实际调用方式为准，用于在 Apifox 中建立数据模型、响应模型、接口和 Mock 示例。前端统一期望响应结构为：

```json
{
  "code": 200,
  "msg": "操作成功",
  "data": {}
}
```

> 重要：`code` 必须是数字 `200`，不能是字符串 `"200"`。当前 Axios 响应拦截器使用严格判断 `body.code !== 200`，字符串会被当作业务失败。

## 1. 数据模型

### 1.1 TimerConfig

| 字段 | 类型 / 格式 | 必填 | 枚举 | 最小值 | 最大值 | 示例 | 说明 |
| --- | --- | --- | --- | ---: | ---: | --- | --- |
| `studyDuration` | integer | 是 | — | 1 | 180 | `25` | 专注时长，单位：分钟 |
| `restDuration` | integer | 是 | — | 1 | 60 | `5` | 休息时长，单位：分钟 |

示例：

```json
{
  "studyDuration": 25,
  "restDuration": 5
}
```

### 1.2 Task

| 字段 | 类型 / 格式 | 必填 | 枚举 | 最小值 | 最大值 | 示例 | 说明 |
| --- | --- | --- | --- | ---: | ---: | --- | --- |
| `id` | string | 是 | — | 长度 1 | — | `"1787280000000"` | 前端生成的时间戳字符串 |
| `content` | string | 是 | — | 长度 1 | 长度 100 | `"复习 Vue 组合式 API"` | 去除首尾空格后不能为空 |
| `description` | string | 是 | — | 长度 0 | 长度 300 | `"整理 composables 笔记"` | 业务上可选，但前端始终发送该字段，未填写时为 `""` |
| `status` | string | 是 | `"0"`、`"1"` | — | — | `"0"` | `"0"` 未完成，`"1"` 已完成；不能配置成数字 |
| `createTime` | string / date-time | 是 | — | — | — | `"2026-08-21T02:30:00.000Z"` | ISO 8601 时间 |

示例：

```json
{
  "id": "1787280000000",
  "content": "复习 Vue 组合式 API",
  "description": "整理 composables 笔记",
  "status": "0",
  "createTime": "2026-08-21T02:30:00.000Z"
}
```

### 1.3 ClockRecord

| 字段 | 类型 / 格式 | 必填 | 枚举 | 最小值 | 最大值 | 示例 | 说明 |
| --- | --- | --- | --- | ---: | ---: | --- | --- |
| `date` | string / date | 是 | — | — | — | `"2026-08-21"` | 本地日期，格式 `YYYY-MM-DD` |
| `studyTime` | integer | 是 | — | 0 | 未限定 | `50` | 当天打卡时累计专注分钟数；允许零分钟打卡 |
| `createTime` | string / date-time | 是 | — | — | — | `"2026-08-21T04:00:00.000Z"` | ISO 8601 时间 |

示例：

```json
{
  "date": "2026-08-21",
  "studyTime": 50,
  "createTime": "2026-08-21T04:00:00.000Z"
}
```

### 1.4 StatisticItem

| 字段 | 类型 / 格式 | 必填 | 枚举 | 最小值 | 最大值 | 示例 | 说明 |
| --- | --- | --- | --- | ---: | ---: | --- | --- |
| `date` | string / date | 是 | — | — | — | `"2026-08-21"` | 统计日期，格式 `YYYY-MM-DD` |
| `studyTime` | integer | 是 | — | 0 | 未限定 | `75` | 当日所有完成专注会话的分钟数之和 |

示例：

```json
{
  "date": "2026-08-21",
  "studyTime": 75
}
```

## 2. 统一响应模型

建议先建立以下通用字段，再分别设置 `data` 的类型。所有字段均为必填。

| 模型 | `code` | `msg` | `data` 类型 |
| --- | --- | --- | --- |
| `TimerConfigResponse` | number，成功枚举 `200` | string | `TimerConfig` |
| `TaskResponse` | number，成功枚举 `200` | string | `Task` |
| `TaskListResponse` | number，成功枚举 `200` | string | `Task[]` |
| `ClockResponse` | number，成功枚举 `200` | string | `ClockRecord` |
| `ClockListResponse` | number，成功枚举 `200` | string | `ClockRecord[]` |
| `StatisticListResponse` | number，成功枚举 `200` | string | `StatisticItem[]` |
| `EmptyResponse` | number，成功枚举 `200` | string | null |

列表响应的 `data` 必须直接是数组，不能包装成 `{ "list": [] }`、`{ "records": [] }` 或其他对象。

## 3. 接口总览

| # | 方法 | 路径 | Query 参数 | JSON Body | 成功响应模型 |
| ---: | --- | --- | --- | --- | --- |
| 1 | GET | `/timer/config` | 无 | 无 | `TimerConfigResponse` |
| 2 | PUT | `/timer/config` | 无 | `TimerConfig` | `TimerConfigResponse` |
| 3 | GET | `/task/list` | 无 | 无 | `TaskListResponse` |
| 4 | POST | `/task/add` | 无 | `Task` | `TaskResponse` |
| 5 | PUT | `/task/update` | 无 | `Task` | `TaskResponse` |
| 6 | DELETE | `/task/delete` | `id: string`，必填 | 无 | `EmptyResponse` |
| 7 | GET | `/clock/list` | 无 | 无 | `ClockListResponse` |
| 8 | POST | `/clock/add` | 无 | `ClockRecord` | `ClockResponse` |
| 9 | GET | `/stat/week` | 无 | 无 | `StatisticListResponse` |
| 10 | GET | `/stat/month` | 无 | 无 | `StatisticListResponse` |

> 特别检查：`DELETE /task/delete` 的 `id` 位于 Query，最终形式为 `/task/delete?id=1787280000000`。不要放在 JSON Body 或路径参数中。

对于 PUT/POST 接口，在 Apifox 的“请求体”中选择 `application/json`，引用对应模型。

## 4. 各接口成功响应示例

### 4.1 GET `/timer/config`

```json
{
  "code": 200,
  "msg": "操作成功",
  "data": {
    "studyDuration": 25,
    "restDuration": 5
  }
}
```

### 4.2 PUT `/timer/config`

请求 Body：

```json
{
  "studyDuration": 45,
  "restDuration": 10
}
```

成功响应：

```json
{
  "code": 200,
  "msg": "配置保存成功",
  "data": {
    "studyDuration": 45,
    "restDuration": 10
  }
}
```

### 4.3 GET `/task/list`

```json
{
  "code": 200,
  "msg": "操作成功",
  "data": [
    {
      "id": "1787280000000",
      "content": "复习 Vue 组合式 API",
      "description": "整理 composables 笔记",
      "status": "0",
      "createTime": "2026-08-21T02:30:00.000Z"
    },
    {
      "id": "1787283600000",
      "content": "完成英语阅读",
      "description": "精读一篇文章",
      "status": "1",
      "createTime": "2026-08-21T03:30:00.000Z"
    }
  ]
}
```

### 4.4 POST `/task/add`

请求 Body 与成功响应中的 `data` 均为完整 `Task`：

```json
{
  "code": 200,
  "msg": "任务新增成功",
  "data": {
    "id": "1787280000000",
    "content": "复习 Vue 组合式 API",
    "description": "整理 composables 笔记",
    "status": "0",
    "createTime": "2026-08-21T02:30:00.000Z"
  }
}
```

### 4.5 PUT `/task/update`

当前前端发送完整的更新后 `Task`，不是只发送发生变化的字段。

```json
{
  "code": 200,
  "msg": "任务更新成功",
  "data": {
    "id": "1787280000000",
    "content": "复习 Vue 响应式原理",
    "description": "补充 ref 与 reactive 对比",
    "status": "1",
    "createTime": "2026-08-21T02:30:00.000Z"
  }
}
```

### 4.6 DELETE `/task/delete?id=1787280000000`

```json
{
  "code": 200,
  "msg": "任务删除成功",
  "data": null
}
```

### 4.7 GET `/clock/list`

```json
{
  "code": 200,
  "msg": "操作成功",
  "data": [
    {
      "date": "2026-08-20",
      "studyTime": 25,
      "createTime": "2026-08-20T04:00:00.000Z"
    },
    {
      "date": "2026-08-21",
      "studyTime": 50,
      "createTime": "2026-08-21T04:00:00.000Z"
    }
  ]
}
```

### 4.8 POST `/clock/add`

请求 Body：

```json
{
  "date": "2026-08-21",
  "studyTime": 50,
  "createTime": "2026-08-21T04:00:00.000Z"
}
```

成功响应：

```json
{
  "code": 200,
  "msg": "打卡成功",
  "data": {
    "date": "2026-08-21",
    "studyTime": 50,
    "createTime": "2026-08-21T04:00:00.000Z"
  }
}
```

### 4.9 GET `/stat/week`

周统计必须返回 7 条连续本地日期，包含当天，按从旧到新排序；没有记录的日期仍返回 `studyTime: 0`。

```json
{
  "code": 200,
  "msg": "操作成功",
  "data": [
    { "date": "2026-08-15", "studyTime": 25 },
    { "date": "2026-08-16", "studyTime": 0 },
    { "date": "2026-08-17", "studyTime": 50 },
    { "date": "2026-08-18", "studyTime": 25 },
    { "date": "2026-08-19", "studyTime": 75 },
    { "date": "2026-08-20", "studyTime": 0 },
    { "date": "2026-08-21", "studyTime": 40 }
  ]
}
```

### 4.10 GET `/stat/month`

以下示例对应 2026-08-21：从 2026-07-23 到 2026-08-21，共 30 条连续日期。

```json
{
  "code": 200,
  "msg": "操作成功",
  "data": [
    { "date": "2026-07-23", "studyTime": 0 },
    { "date": "2026-07-24", "studyTime": 25 },
    { "date": "2026-07-25", "studyTime": 0 },
    { "date": "2026-07-26", "studyTime": 50 },
    { "date": "2026-07-27", "studyTime": 0 },
    { "date": "2026-07-28", "studyTime": 25 },
    { "date": "2026-07-29", "studyTime": 0 },
    { "date": "2026-07-30", "studyTime": 75 },
    { "date": "2026-07-31", "studyTime": 0 },
    { "date": "2026-08-01", "studyTime": 25 },
    { "date": "2026-08-02", "studyTime": 0 },
    { "date": "2026-08-03", "studyTime": 50 },
    { "date": "2026-08-04", "studyTime": 25 },
    { "date": "2026-08-05", "studyTime": 0 },
    { "date": "2026-08-06", "studyTime": 100 },
    { "date": "2026-08-07", "studyTime": 25 },
    { "date": "2026-08-08", "studyTime": 0 },
    { "date": "2026-08-09", "studyTime": 50 },
    { "date": "2026-08-10", "studyTime": 25 },
    { "date": "2026-08-11", "studyTime": 0 },
    { "date": "2026-08-12", "studyTime": 75 },
    { "date": "2026-08-13", "studyTime": 25 },
    { "date": "2026-08-14", "studyTime": 0 },
    { "date": "2026-08-15", "studyTime": 25 },
    { "date": "2026-08-16", "studyTime": 0 },
    { "date": "2026-08-17", "studyTime": 50 },
    { "date": "2026-08-18", "studyTime": 25 },
    { "date": "2026-08-19", "studyTime": 75 },
    { "date": "2026-08-20", "studyTime": 0 },
    { "date": "2026-08-21", "studyTime": 40 }
  ]
}
```

## 5. 月统计 30 条数据的生成规则

以用户设备的本地“今天”为 `D`：

1. 日期范围固定为 `D - 29` 至 `D`，首尾均包含，共 30 个自然日。
2. 使用本地日历加减日期，自动跨月、跨年；不要用固定毫秒数模拟自然日。
3. 按 `date` 对完成的专注会话进行分组，将同一天的分钟数求和为 `studyTime`。
4. 没有会话的日期补 `{ "date": "YYYY-MM-DD", "studyTime": 0 }`。
5. 返回值必须恰好是 30 个 `StatisticItem`，按日期从旧到新排序。

普通静态 Mock 可直接使用上面的 30 条示例。若要每天自动移动日期窗口，需要动态 Mock 脚本或真实后端；静态示例不会随日期自动变化。

## 6. `.env` 配置

在项目根目录创建本地 `.env`（不要把真实环境地址或密钥提交到仓库），格式如下：

```dotenv
VITE_API_BASE_URL=https://mock.apifox.example/m1/PROJECT_ID-DEFAULT/api
VITE_API_TIMEOUT=10000
```

- 将示例地址替换为 Apifox 为当前项目/环境提供的实际 Mock 基础地址。
- `VITE_API_TIMEOUT` 单位为毫秒，必须是大于 0 的数字；未配置或无效时，当前代码使用 `10000`。
- 修改 `.env` 后必须重启 Vite 开发服务器。
- 当前 `api.js` 的接口路径是 `/timer/config`、`/task/list` 等，不含 `/api`。如果 Apifox 中定义的完整接口是 `/api/timer/config`，则基础地址应恰好以一个 `/api` 结尾。
- 不要把基础地址写成 `.../api/api`。也不要在 Apifox 基础地址已包含 `/api` 时，再把接口路径配置为 `/api/timer/config`，否则最终请求可能形成 `/api/api/timer/config`。
- 最可靠的判断方式是看 Network 中最终 URL：它应形如 `https://.../api/task/list`，其中 `/api` 只出现一次。
- 若 `VITE_API_BASE_URL` 留空，当前实现会进入本地回退模式，不发起远端请求。

## 7. 普通 Apifox Mock 的 CRUD 限制

普通 Apifox 静态 Mock 主要用于验证接口路径、参数结构和响应契约，**不会因为一次 POST、PUT 或 DELETE 自动改写后续 GET 的静态示例数据**。因此：

- `POST /task/add` 返回成功，不代表下一次 `GET /task/list` 会自动多出该任务。
- `PUT /task/update` 或 `DELETE /task/delete` 返回成功，也不代表静态任务列表会被修改。
- 前端会在写成功后镜像更新 LocalStorage，但后续成功获取的静态 GET 快照仍可能用固定数据覆盖本地快照。
- 需要真实持久化 CRUD 时，应使用 Apifox 支持的动态 Mock 脚本/数据存储能力（如果当前版本和方案支持），或连接真实后端数据库。
- 仅做前端离线业务验收时，可留空 `VITE_API_BASE_URL`，让当前 LocalStorage 回退逻辑承担持久化；仅做契约联调时，则可启用静态 Mock。

## 8. 浏览器 Network 面板验证

1. 填写 `.env`，重启 `npm run dev`，打开浏览器开发者工具的 **Network** 面板。
2. 勾选 **Preserve log**，筛选 **Fetch/XHR**，再执行页面上的加载、新增、编辑、删除、打卡和保存配置操作。
3. 检查最终请求 URL，确认 `/api` 没有重复；例如任务列表应是 `.../api/task/list`，而不是 `.../api/api/task/list`。
4. 检查方法和参数位置：
   - 删除任务应为 `DELETE .../task/delete?id=xxx`，在 **Query String Parameters** 中看到 `id`，且没有 Request Payload。
   - PUT/POST 应在 **Request Payload** 中看到 JSON Body，并带 `Content-Type: application/json`。
   - GET 接口不应发送 JSON Body。
5. 检查 Response：`code` 在 JSON 预览中必须是数字 `200`；`msg` 为字符串；`data` 与对应响应模型一致。
6. 特别检查三类列表：`/task/list`、`/clock/list`、`/stat/week`、`/stat/month` 的 `data` 都应显示为 `[...]` 数组。
7. 检查统计数量与排序：周统计恰好 7 条，月统计恰好 30 条；日期连续、从旧到新，空白日期的分钟数为 0。
8. 在 Network 的节流选项中切换为 **Offline** 或制造超时，确认页面进入本地回退且不会直接显示异常对象；恢复 **Online** 后观察待同步写操作是否按加入顺序重放。
9. 对静态 Mock 做一次新增后重新请求 `/task/list`。若列表仍是固定示例，这是普通静态 Mock 的预期行为，不应误判为前端新增失败。

## 9. 配置完成后的核对清单

- [ ] 10 个接口的方法和路径与接口总览完全一致。
- [ ] DELETE 的 `id` 配置在 Query，类型为 string，必填。
- [ ] 所有 JSON Body 都引用正确的数据模型。
- [ ] 成功响应的 `code` 是 number 类型的 `200`，不是字符串。
- [ ] `TaskListResponse.data` 是 `Task[]`。
- [ ] `ClockListResponse.data` 是 `ClockRecord[]`。
- [ ] `StatisticListResponse.data` 是 `StatisticItem[]`。
- [ ] 周统计返回 7 条连续日期，并为无记录日期补 0。
- [ ] 月统计返回 30 条连续日期，并为无记录日期补 0。
- [ ] `.env` 中的基础地址与接口路径拼接后只出现一次 `/api`。
- [ ] 已理解普通静态 Mock 不会自动持久化 CRUD。
- [ ] 已在 Network 面板核对最终 URL、Query、Payload 和响应结构。
