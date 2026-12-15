# session-delete 插件安装说明

**作用**：给 DSH 侧边栏的会话右键菜单加一项「删除会话…」，永久删除已存储的会话日志（归档只是隐藏，这个是真删）。

**版本**：1.0.0　**包名**：`@local/session-delete`

---

## 前提条件

- 目标 DSH 版本需提供 `webServer`、`connection`、`sessionPersistence` 三个 Host 服务，以及客户端包：
  - `@deepseek-ai/dsh-client-ui-workspace`
  - `@deepseek-ai/dsh-client-ui-context-menu`
  - `@deepseek-ai/dsh-api-session-controller`
- 会话存储目录布局需为：`项目目录/{session*.jsonl, session.jsonl.zstd, session.lock}`
  （布局不符时插件会**拒绝删除**，不会误删）

---

## 安装方式 A：装 tarball（推荐）

1. 把 `local-session-delete-1.0.0.tgz` 拷到目标机器；
2. 在目标 DSH 里打开 **插件** 面板 → 安装 bundle；
3. 填入 tgz 的本地路径（或 `file:` 路径），确认安装；
4. 重启 DSH / 重载 Web 界面。

## 安装方式 B：直接拷目录

1. 把整个 `session-delete/` 文件夹（含 `index.js`、`client.js`、`cordis.patch.yml`、`locale/`、`icon.svg`、`package.json`、`docs/`）拷到目标机器；
2. 插件面板 → 安装 bundle → 选这个**文件夹**；
3. 重启。

## 安装方式 C：重新打包

```bash
cd <插件目录>
npm pack          # 生成 local-session-delete-1.0.0.tgz
```

---

## 使用

- 在侧边栏**右键任意会话** → **删除会话…** → 再确认一次 **永久删除**；
- **当前打开着的会话不能删**（会提示你切走），这是为了防止写文件时被删；
- 删除不可恢复，也不会进回收站。

## 不碰的东西

- 附件（图片/文件）是共享内容存储，不删；
- 搜索索引会在下次同步时自动清理；
- 已导出/上传的数据管不到。

## 注意

1. `name` 字段不要改（`@local/session-delete`），`cordis.patch.yml` 里引用的是它；
2. 跨 DSH 大版本安装后先测试：确认右键菜单出现、删一个无关紧要的会话；
3. `"private": true` 只阻止发布到 npm，不影响本地安装。

---

## 校验安装是否成功

重启后，在侧边栏右键任意会话，应能看到：

```
Pin / Rename / Archive / 删除会话…
```

其中「删除会话…」是红色/危险样式，位于原生命令之后——看到它即安装成功。
