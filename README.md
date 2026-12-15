# dsh-session-delete

在 **DeepSeek Harness (DSH)** / **DSHM（鸿蒙客户端）** 的会话列表里，右键**永久删除**一个已存储的会话。

> 归档（Archive）只是把会话藏起来，日志还在磁盘上。这个插件补的是"真删"。

## 功能

- 侧边栏任意会话的右键菜单 / `…` 菜单里新增 **删除会话…**（危险样式，排在 Pin / Rename / Archive 之后）
- 点击后只"暂存"，弹出确认 **永久删除** / **Delete permanently** 才真正执行
- 删除前做安全检查：
  - 会话必须已落盘、且**当前未打开**（正在使用的会话会被拒绝，避免把写入中的文件删掉）
  - 存储目录必须符合会话后端布局（项目目录/{`session*.jsonl`、`session.jsonl.zstd`、`session.lock`}），否则中止
  - 从工作区、归档集、置顶集里同步移除该会话
  - 删除该会话的**所有格式代际**
- 删除后列表自动从 Host 刷新

## 不碰什么

- **当前打开中的会话**（会提示你切走）
- **附件**（共享的内容寻址存储，可能被其他会话引用）
- 搜索索引（下次同步自动清理）
- 已导出/上传的数据

**删除不可逆，没有回收站或撤销。**

## 安装

### DSH 桌面版

1. 下载本仓库（或 `git clone`）
2. DSH → **插件** → 添加/安装 bundle → 选择本地目录，或使用仓库地址
3. 重启 / 重载 Web 界面

### DSHM（鸿蒙客户端）

DSHM → **插件** → 右上角 **+** → 填入本仓库的 GitHub 地址：

```
https://github.com/SGalAn0139/dsh-session-delete
```

或把仓库文件夹拷到设备后填本地目录路径。安装后重载。

### 打包（可选）

```bash
npm pack   # 生成 local-session-delete-1.0.0.tgz
```

## 要求

- 目标 DSH 需提供 `webServer`、`sessionPersistence` 两个 Host 服务
- 客户端包：`@deepseek-ai/dsh-client-ui-workspace`、`@deepseek-ai/dsh-client-ui-context-menu`、`@deepseek-ai/dsh-api-session-controller`
- 浏览器侧按钮调用 Host 路由 `/api/session-delete/delete`（`auth: 'required'`，由 webServer 默认的认证准入保护）

## 结构

| 文件 | 作用 |
|---|---|
| `index.js` | Host 半：`/api/session-delete/delete` 路由与删文件逻辑 |
| `client.js` | Web 半：侧边栏菜单项 + 确认弹窗 |
| `cordis.patch.yml` | Bundle 注册（`@local/session-delete`） |
| `locale/*.json` | 中英文文案 |
| `docs/DETAIL.md` | 行为细节 |
| `docs/INSTALL.md` | 安装说明 |

## 安全提示

插件在宿主机上以你的权限运行，能**永久删除数据**。请只从可信来源安装，并先在一条无关紧要的会话上验证。
