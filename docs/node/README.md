# Node 后端

`walnut-backend-node` 是 WalnutSeed 的**第四份同契约实现**（Fastify + Drizzle + MySQL），与 Python / Java / Go 共享同一套接口形状与权限命名，代码、数据库、迁移脚本和运行时配置相互独立。

> **当前状态：路由骨架与契约外形已全量对齐，业务语义尚未兑现。** 本文是存档快照的现状记录，不是交付说明。已验证的部分与已知缺口分开列在下方，接手前先读「已知缺口」。

## 技术栈

| 领域 | 选型 |
|---|---|
| Web 框架 | Fastify 5 |
| ORM | Drizzle ORM 0.44 + mysql2 |
| 校验 | zod 4 |
| 缓存 / 会话 | ioredis |
| 认证 | jsonwebtoken + `@node-rs/bcrypt` |
| 验证码 | `@napi-rs/canvas` |
| 运行时 | tsx（直接跑 TS，无编译产物） |
| 测试 | vitest 3 |

## 快速开始

```bash
cd walnut-backend-node
pnpm install
pnpm dev              # tsx watch src/main.ts run --env dev，监听 8011
pnpm check            # typecheck → vitest
pnpm migrate          # 建表（migrations/0001_init_schema.up.sql）
pnpm seed             # 灌初始数据（migrations/mysql_data.sql）
```

CLI 子命令：`run | migrate | migrate:down | seed`（见 `src/main.ts`）。

端口 **8011** 与 Python/Go 的契约端口一致，前端零改动即可切换。数据库 `walnut_seed_node`，连中间件编排（`docker/docker-compose.middleware.yml`）的宿主机映射 MySQL 3307 / Redis 6380，Redis 键前缀 `walnut-seed-node`。`DATABASE_AUTO_MIGRATE=False`，建表走显式 `pnpm migrate`。

## 目录

```
walnut-backend-node/
  src/
    api/v1/
      module_common/     # health、file（上传/下载）
      module_web/        # auth（登录/验证码/会话）
      module_system/     # user(含 profile)、role、menu、dept、post、
                         # dict、config、notice、client、social、log
      module_resource/   # sse
      router.ts          # 单一组合根，挂载顺序对齐 Python app/api/v1/router.py
    core/                # database、redis、jwt、auth、encrypt、security、
                         # i18n、snowflake、migrate、middlewares、route-matcher、
                         # contract-json、exceptions、logger
    config/setting.ts    # zod 定义 + 默认值 + env/.env.{name} 加载
    common/              # response 信封、常量、枚举
    i18n/                # messages_zh_CN / messages_en_US
    utils/excel.ts       # 导出工具（当前为 CSV，见缺口 1）
  test/
    contract/routes-inventory.test.ts   # 路由清单门禁
    core/contract-json.test.ts          # 信封序列化
    core/cryptointerop.test.ts          # 加解密互操作
  migrations/            # 0001_init_schema up/down + mysql_data.sql
  env/.env.dev           # 本地开发默认值（与 Go/Python 同一套开发密钥）
```

每个业务模块为 `controller.ts`（路由 + 请求处理）/ `service.ts`（业务）/ `model.ts`（Drizzle 表定义）三件套。

## 契约对齐现状（已验证）

- **路由覆盖 125/125，缺失 0，零发明路由**。门禁与 Go 的 `routes_inventory_test.go` 同口径，直接读 `walnut-backend-go/api/golden/routes.txt`，把 Fastify 的 `:name` 归一化成 golden 的 `{name}` 后逐条比对。
- `/docs`、`/docs/oauth2-redirect`、`/redoc`、`/openapi.json` 四端点就位，`/openapi.json` 回放 Go 的 `api/golden/contract.json`（单一事实源，不自己生成）。
- `pnpm check` 绿：typecheck + **3 个测试文件 / 19 个用例**。

### 借用现成契约安全网

Node 侧没有独立的 diff 脚本，而是复用 Python↔Go 的那一套：

```bash
cd scripts/contract
python _node_diff_runner.py diff_system
python _node_diff_runner.py diff_p0_fixes
```

[`_node_diff_runner.py`](../../scripts/contract/_node_diff_runner.py) 是临时诊断 runner，把 diff 脚本里 go 侧的 Redis 前缀改指 `walnut-seed-node`，从而用同一批脚本打 Node，不修改共享脚本本身。**这是临时手段，不是正式接入**——正式化需要给 diff 脚本加第三个 target。

## 已知缺口

按严重度排序。前两项是前端能直接踩到的契约语义缺口。

### 1. Excel 导出实际返回 CSV

`src/utils/excel.ts` 的 `exportExcel()` 直接转调 `exportCsv()`，返回 CSV 内容并把文件名后缀写成 `.csv`。所有 export 端点（user / post / role / dept / dict / config / notice / client / log）因此与 Go/Python 的真 xlsx 不一致——前端下载到的不是 Excel 文件。需引入 `exceljs` 或同类库生成真 xlsx。

### 2. 六处「假成功」桩

这些端点返回 200 与成功语义，但没有真正执行业务：

| 端点 | 位置 | 当前行为 |
|---|---|---|
| `POST /system/user/importData` | `module_system/user/controller.ts:252` | 不解析上传文件，直接回「导入成功（简化实现）」 |
| `POST /system/user/profile/avatar` | `module_system/user/profile-controller.ts:118` | 不落盘，硬编码返回 `/avatar.png` |
| `GET /system/post/deptTree` | `module_system/post/controller.ts:108` | 返回 `[]` |
| 监控解锁用户 | `module_system/log/service.ts:226` | 直接 `return true`，不清 Redis 锁定记录 |
| 参数配置缓存刷新 | `module_system/config/service.ts:206` | TODO 未实现 |
| 字典缓存刷新 | `module_system/dict/controller.ts:118` | TODO 未实现 |

### 3. 业务语义测试几乎空白

19 个用例只覆盖路由清单、信封序列化与加解密互操作，**没有业务流测试**（对比 Go 侧 450 个测试函数）。路由覆盖那条断言目前还是软的（`test/contract/routes-inventory.test.ts:77` 恒真），注释里写明 P3 交付时才翻成硬门禁。

### 4. WebSocket 未实现

golden 的 125 条只含 `/resource/sse` 与 `/resource/sse/close`，不含 WS，所以清单门禁看不出这个缺口。`src/config/setting.ts` 的白名单里已预留 `/resource/websocket`，但没有对应路由与依赖。

### 5. 未接入交付链

没有 `docker/` 编排条目、没有 Dockerfile、没有 CI workflow。本地 `pnpm check` 是当前唯一的自动化验证。

## 入库约定

- `env/.env.dev` 随仓库提交（与 Go/Python 同一套开发密钥，非生产敏感信息）；`env/.env.prod` 已在根 `.gitignore` 中禁止提交。
- `data/`（运行期上传产物）不入库。
- 依赖走 `pnpm-lock.yaml` 锁版本，`node_modules` 不入库。