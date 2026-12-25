# 逛本地图留言服务

这里保存腾讯云 035 使用的云函数入口和服务端源码。体验地图和测试留言功能可直接在仓库根目录执行 `npm run build:web`、`npm start`，本机服务使用独立的 SQLite 数据库。

## 云函数文件

- `index.js` 将云函数事件转换为 HTTP 请求，处理入口为 `index.main`。`server.cjs` 负责来源检查、限流和调用云服务。
- 函数目录需带有 `community/` 子目录，包含仓库同名目录中的 `cloud-pg.cjs`、`cloud-media.cjs`、`board-keys.js` 和 `photo-thumbnail.cjs`。使用这里的依赖锁文件安装运行依赖。
- 在仓库根目录调用 `require('./community/cloud-pg.cjs').boardLimits()`，将返回的 Map 以键值对数组写入函数目录的 `limits.json`。地图更新时同时更新这个文件。
- `config.json` 在部署时单独提供。`env` 是云环境 ID，`site` 是获准使用留言板的 HTTPS 源站（不含末尾斜杠），`mount` 为 `/cp33-board`，`adminDigest` 为管理员密码的 SHA-256 十六进制摘要。云服务访问凭据由运行环境提供。请勿提交配置、凭据、用户资料或图片。

## 数据与测试

[SQL 模板](../cloud-pg-schema.sql)用于隔离测试，使用 `cp33_board_preview` 命名空间。生产入口调用 `cp33_board_live_api`，图片使用私有存储桶 `cp33-board-live`。独立部署需在自己的环境中配置对应的数据库、受限的服务身份和私有存储。运行测试无需连接线上服务。

在单独目录安装 `@electric-sql/pglite` 后，将 `NODE_PATH` 指向该目录的 `node_modules`，在仓库根目录执行 `node --test community/cloud-pg-test.cjs work/tests/community-cloud-media-test.cjs`，可验证本机数据库和模拟图片存储。
