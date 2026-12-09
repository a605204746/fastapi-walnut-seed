# React 迁移验收记录

2026-11-19 · Vue 基线 `96f77f6` · React 19 / antd 6。本文为当前状态，05/06 中带日期的阶段记录保留作历史参考。

## 覆盖范围

按现有 Vue 的可达功能和已确认的 D1/D4 范围，前端迁移实施覆盖 **100%**，后端菜单 fixture 的 **14/14 component** 经过真实路由解析单测，无 404 替代页。没有按 Vue 源文件行数或依赖数量计算进度。

| 功能面 | 本次补齐 |
| --- | --- |
| 角色 | CRUD、导出、状态、用户分配、菜单/按钮权限、父子关联与独立勾选、数据范围和部门选择；提交只补祖先、不授权兄弟节点 |
| 公告 | CRUD、字典、Tiptap HTML 读写、历史 HTML 回显、图片上传、源代码、全屏、未保存关闭确认 |
| 仪表盘与通用页 | analytics、workspace、about、500、offline、coming-soon、社交登录回调 |
| 隐藏业务路由 | 用户分配角色、角色分配用户、字典数据详情；保留后端 component 路径兼容 |
| 共享控件 | ApiSelect/TreeSelect/Cascader、IconPicker、文件/图片上传、JSON 预览、ECharts、头像裁剪与 400×400 PNG 上传 |
| 外壳 | 七种布局、深浅/半暗主题、横向混合导航、菜单标记、面包屑、移动抽屉、最大化恢复、内容水印、响应式尺寸 |
| 交互 | Activity 有界页签缓存、刷新当前页、固定/拖拽/上下文菜单、全局搜索与快捷键、锁屏、通知已读/清空、SSE、租户切换、时区、更新提示 |
| 偏好与表格 | 滚动顶栏、按钮效果、偏好开关接通、列显隐、表格最大化、查询折叠/恢复、行高/列宽/分页及工具栏间距 |
| 工程 | pnpm check、ESLint、CI、生产配置注入、命名空间隔离、AES 持久化、Docker React 镜像与 Compose overlay |

D1 已排除的无调用 Vue 原语不逐文件复制；D4 只保留 Tiptap，`RichTextarea` 映射到同一编辑器。两套前端目录并存，默认部署选择保持显式。

## 实测验证

本机 Windows、Node 24、pnpm 11、Chromium；API 由确定性 fixture 拦截。

- `pnpm check`：lint、全部 workspace 类型检查、36 个单测文件 / 424 个用例、生产构建通过。
- `playwright test specs/migration.spec.ts specs/layout.spec.ts specs/session.spec.ts --workers=2`：13/13 通过。包含 17 个页面入口、角色菜单祖先与数据范围请求体、公告 HTML 编辑/回显、页签缓存/刷新、搜索、七布局重载、深浅/半暗、最大化恢复、会话失效弹窗、锁屏与 390px 移动抽屉。
- `PRODUCTION_BASE=... REACT_BASE=... playwright test specs/production.spec.ts specs/migration.spec.ts --workers=1`：6/6 通过，17 个页面入口也已在生产包逐一验收。实际生产包登录、localStorage 密文、刷新恢复、富文本/图表延迟加载和页面无运行时错误。
- `capture:golden`、`capture:react`、`compare`：5 个双端样式目标通过；参数页、整页外壳门限已收紧为原计划目标。

| 对比目标 | 差异像素占比 | 门限 |
| --- | ---: | ---: |
| 参数表格卡片 1024×600 | 1.174% | 1.5% |
| 浅色外壳 1280×720 | 1.347% | 2% |
| 深色外壳 1280×720 | 1.654% | 2% |
| 浅色登录 | 0.021% | 0.3% |
| 深色登录 | 0.021% | 0.3% |

截图在同机同浏览器重新生成 Vue golden：两端统一登录后等待落到参数页，冻结动画并隐藏临时 toast/通知/进度覆盖层，避免把瞬时状态当作页面样式。未隐藏业务内容、菜单、表格或字段。差异仍包含 antd Table 与 vxe-table 的字形/边框等细节，不声称逐像素完全一致。

生产分包不递归捕获共享依赖，业务路由交给自动分包，严格执行模块初始化顺序。实测登录页不会请求 charts、rich-editor、avatar-cropper；编辑器和图表分别在打开公告编辑与仪表盘时加载。

## 复现

```sh
cd walnut-frontend-react
pnpm install --frozen-lockfile
pnpm check
pnpm --filter @walnut-seed/e2e-visual install:browsers
pnpm dev
# 另一个终端：
pnpm --filter @walnut-seed/e2e-visual exec playwright test specs/migration.spec.ts specs/layout.spec.ts specs/session.spec.ts --workers=2
```

双端像素对比另外启动 `pnpm --dir ../walnut-frontend --filter @walnut-seed/web-admin dev`（8010），React 为 8020，然后依次执行 `pnpm --filter @walnut-seed/e2e-visual capture:golden`、`capture:react`、`compare`。先生成本机 golden，以免跨 OS 字体渲染造成误差。

生产验收先运行 `pnpm --filter @walnut-seed/web-react exec vite preview --host 127.0.0.1 --port 18020`，再给 production.spec 设置 `PRODUCTION_BASE`。PowerShell 用 `$env:PRODUCTION_BASE='http://127.0.0.1:18020'`。

## 部署

生产静态文件位于 `walnut-frontend-react/apps/web-react/dist`，代理沿用 `docker/config/nginx.conf`，API 前缀为 `/prod-api`，上传为 `/upload`。配置来自 `.env.production` 和构建生成的 `_app-config-*.js`；持久化命名空间包含环境与应用名，生产 store 使用 SecureLS AES。

可选 React 镜像（Compose 2.24.4+，overlay 相对第一份 compose 的 docker 目录解析）：

```sh
docker compose -f docker/docker-compose.go.demo.yml -f docker/docker-compose.react.yml up -d --build
```

## 验证边界

本机没有 Docker，未执行镜像构建或容器后端联调。新增 CI 会在 GitHub 上执行 Linux 工程/浏览器/生产预览验收和 Windows 同机 Vue/React 像素对比；远端 CI 状态以 PR 检查结果为准。

注册、找回密码和二维码在 Vue 中属于示例流程，React 明确展示示例提示；短信与社交登录保留真实 API 契约，能否登录取决于所选后端实现及第三方配置。生产数据、真实 OSS、SSE、租户切换和第三方 OAuth 需在目标部署环境进行联调；本次没有把 fixture 通过等同于三后端全栈验收通过。

## 2026-12-09 复核与缺口补齐（Go 后端实测 + 源码审计）

复核环境：本机 Windows，Go 后端 8011（真实登录 admin/admin123）、React 8020 与 Vue 8010 并行；审计面为页面 / 组件 / 适配器 / 偏好 / 文案。结论：无缺页与核心功能缺口；发现 3 处 e2e 断言漂移与 4 处未声明差异，均已修复。

### e2e 断言漂移修复（双端文案一致，spec 过期）

| 用例 | 旧断言 | 当前实际（Vue/React 一致） |
| --- | --- | --- |
| migration › global search | textbox「搜索菜单」 | placeholder「搜索导航菜单」 |
| session › expired credentials | dialog「登录已过期」 | 标题「重新登录」（authentication.loginAgainTitle） |
| session › lock screen | label「锁屏密码」/「解锁密码」、dialog「屏幕已锁定」 | label/aria「密码」；锁屏遮罩与设置弹窗同名「锁定屏幕」，spec 改用 `div.fixed[role="dialog"]` 定位遮罩，避免关闭过渡期 strict 冲突 |

### 未声明缺口补齐（React 对齐 Vue 基线）

| 缺口 | Vue 基线证据 | React 补齐 |
| --- | --- | --- |
| 表格列宽拖拽 | `adapter/vxe-table.ts` `columnConfig.resizable: true` | `adapter/grid.tsx` 表头拖拽把手（默认透明、hover 可见、最小 50px）；拖拽后宽度视为固定宽参与整数分配；按列 `resizable: false` 生效；新增 e2e 拖拽用例 |
| 菜单图标字段 | `views/system/menu/data.tsx` Input + addonBefore 实时预览 + iconify 外链 + help | `menu/data.tsx` 由 IconPicker 弹窗改回同形态（renderComponentContent）；IconPicker 组件保留为备用控件 |
| 窄屏表格策略 | vxe 按容器压缩、无下限 | 移除 `grid.tsx` 的 `Math.max(760, …)` 下限与 `grid.css` 640 媒体查询内 `min-width: 760px` |
| 窄屏面包屑 | `effects/layouts` header.vue 外层 `hidden lg:block` | BasicLayout 面包屑外层加同断点（<1024px 隐藏） |

### 回归（本机实测）

- 像素门禁 5/5：config 1.174% / login-light·dark 0.021% / shell 1.347% / shell-dark 1.655%，**与改动前数值完全一致**（把手默认透明，不影响静止截图）
- 交互等价 **14/14**（原 13 + 新增列宽拖拽 1）
- `pnpm check`：lint / typecheck / 36 文件 425 单测 / 生产构建全过

### 剩余已知差异（保留，见上文与 docs 06）

像素残差 1.2–1.7%（antd Table 与 vxe-table 字形/边框、面包屑分隔符、菜单图标字形、页签栏右侧图标组、分页图标）；D1/D4 声明排除；注册/找回密码/扫码示例流程提示。

### 全局刷新反馈与菜单图标离线化（同日第二轮，用户报障复现后修复）

现象（实测复现）：全局刷新时 Vue 有「nprogress 顶条 + 加载菜单中 toast + 内容区遮罩」三段反馈链且菜单图标即渲染；React 首载三者全无（RouteFeedback 跳过首挂），图标运行时按需拉取 api.iconify.design（实测 10 请求）异步闪入。

| 修复 | 位置 | 说明 |
| --- | --- | --- |
| 菜单图标离线化 | `src/core/icons/offline-icons.ts`（移植 Vue 生成产物，49 图标）+ `main.tsx` bootstrap 引入 | `@iconify/react` addIcon 预注册；刷新后种子菜单图标零网络请求 |
| 菜单兜底图标 | `adapter/menu.tsx`、`router/routes/modules/dashboard.ts` | `<WalnutIcon fallback />` 对齐 Vue menu-ui 的 `<VbenIcon fallback />`；删除 dashboard 自创 `lucide:layout-dashboard`（Vue 该路由无图标走兜底） |
| 首载反馈链 | `layouts/widgets/route-feedback.tsx` | 首载（含刷新）显示进度条+内容遮罩；loaded 路径不重复显示（Vue loadedPaths 语义）；遮罩最小显示 500ms（Vue minShowTime）；修复 StrictMode 双跑 effect 误清计时器导致遮罩常驻 |
| 首载菜单 toast | `services/message.ts` | getMessageApi 未初始化回退 antd 静态方法（首载菜单 fetch 早于 `<AntdApp>` 挂载），对齐 Vue window.message bootstrap 即可用 |
| 门禁同步 | `capture.spec.ts` FREEZE_CSS 增加 `.walnut-content-loading`；migration 新增首载反馈三段断言用例 | 瞬时遮罩不参与像素比对 |

回归：像素门禁 5/5（config 1.174% / login 0.021% / shell 1.357% / shell-dark 1.660%）；交互 **15/15**；`pnpm check` 全过。

剩余对齐项：DB「测试菜单」图标 `lucide:users` 不在 Vue 离线集内，双端均运行时按需拉取（各 1 请求），行为一致。

### 树表展开样式与当前行对齐（同日第三轮，用户反馈菜单管理）

现象：React 树表用 antd 默认方形 +/− 展开图标、15px 缩进、无当前行高亮；Vue vxe 为三角 caret、16px 缩进、`rowConfig.isCurrent` 当前行（字典类型页另加 scss 加粗）。

| 修复 | 位置 |
| --- | --- |
| 三角 caret 展开图标（展开旋转 90°、叶子空占位）+ indentSize 16 | `adapter/grid.tsx` expandable.expandIcon / indentSize |
| `rowConfig.isCurrent` 当前行背景高亮 | `adapter/grid.tsx` + `grid.css` `.walnut-row-current` |
| 字典类型页当前行加粗（镜像 Vue scss） | `grid.css` `#system-dict-type-index` 规则；grid 根节点渲染 `gridOptions.id` |
| 菜单 / 字典类型页启用 isCurrent | `views/system/menu/index.tsx`、`views/system/dict/type/index.tsx` |
| e2e 新增树展开/当前行用例；菜单 fixture 补子级行 | `migration.spec.ts`、`full-api.ts` |

回归：交互 **16/16**；像素门禁 5/5 数值不变；`pnpm check` 全过。

### 横向导航子菜单弹窗文案塌陷修复（同日第四轮，用户反馈切布局后子菜单纯图标）

现象：横向导航（header-nav）hover 顶层菜单时，子菜单弹窗只剩图标、文案消失。
根因：子项 label 内层 `truncate`（overflow:hidden 的 flex 子项）在弹窗宽度受触发项约束时被压缩到 0 宽；且递归未把 horizontal 标志传给子级，子项走了侧栏的 flex+truncate 分支。
修复：`adapter/menu.tsx` 递归透传 horizontal；横向模式子项 label 改 `inline-flex + whitespace-nowrap`（内容自适应、不收缩），侧栏内联保持 truncate 省略不变。
回归：新增「横向导航子菜单弹窗图标+文案齐全」用例；交互 17/17、像素门禁 5/5 不变、`pnpm check` 全过。

### widget 开关与快捷键联动修复（同日第五轮，用户反馈关闭全局搜索未生效）

现象：偏好设置关闭「启用全局搜索」后顶栏按钮消失，但 Ctrl+K 仍能打开搜索弹窗——"没有真正关闭"。
根因：Vue 的搜索/锁屏快捷键监听器位于各自 widget 组件内部，widget 关闭即组件卸载、快捷键失效；React 将监听器挂在常挂载的 `header-tools.tsx`，keydown 只判断 `shortcutKeys.*`，漏判 `widget.*`（锁屏 Alt+L 同类问题）。
修复：`header-tools.tsx` 的 Ctrl+K / Alt+L 条件与 `search()` / `lock()` 入口补 `widget.globalSearch` / `widget.lockScreen` 门禁，effect deps 同步；语义对齐 Vue「widget 卸载即失效」。
回归：新增「关闭全局搜索/锁屏 widget 后快捷键失效、重新启用恢复」用例；交互 **19/19**。
