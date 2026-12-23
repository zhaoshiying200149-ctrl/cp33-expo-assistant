# 逛本地图 · CP33 逛展助手

从 CPP 心愿单生成逛展路线。可以按摊位合并展品、标记必买、安排休息时间，并在打卡后重新排序。当前版本无需登录，清单和进度保存在当前设备上。换浏览器或清除网站数据前，请先导出备份。

## 本地运行

使用 Node.js 22 或更高版本和 npm，已在 Node.js 24 上验证。首次安装依赖需要联网。

```sh
npm ci
npm run build
npm start
```

在浏览器打开 [本地逛本地图](http://127.0.0.1:57960/)。按 Ctrl+C 停止预览。构建只会写入本地目录，不会发布到腾讯云或小红书。

## 源码

| 目录或文件 | 内容 |
| --- | --- |
| [work/cp33-release/src](work/cp33-release/src) | 网页、路线规划、时间安排、导入、地图导出和离线缓存 |
| [work/cp33-release/assets](work/cp33-release/assets) | 图标、本地 PDF 和 OCR 组件、字库、第三方许可 |
| [work/cpp-helper](work/cpp-helper) | Chrome 和 Edge 的 CPP 心愿单导入扩展，可作为解压缩扩展加载 |
| [work/xhs](work/xhs) | 小红书普通版，和网页共享核心代码 |
| [work/xhs-review](work/xhs-review) | 小红书送审版，移除展品库，加入隐私说明和记录清除入口 |
| [work/xlsx-companion](work/xlsx-companion) | 离线 Excel 导入助手，可将清单整理为可粘贴文本 |
| [work/local3.cjs](work/local3.cjs) | 生成单文件离线版 |
| [work/train-smart-rank.cjs](work/train-smart-rank.cjs) | 使用模拟路线训练本地排序模型 |
| [work/tests](work/tests) | 路线、过馆时间、地图标注、进度等自动测试 |

## 发布文件

`npm run build` 生成下列文件。网页静态目录是 `work/cp33-release/dist/`，内含由扩展源码生成的 `cp33-helper.zip`。

| 文件 | 用途 |
| --- | --- |
| `outputs/CP33-CloudBase.zip` | 网页静态托管 |
| `outputs/CP33-XHS.zip` | 小红书普通版 |
| `outputs/CP33-XHS-Review.zip` | 小红书送审版 |
| `outputs/CP33-今日行程本地版.html` | 本机离线使用 |
| `outputs/CP33-Excel导入助手.html` | 在本地解析 Excel 心愿单 |

扩展默认跳转到原 CloudBase 网页。若需改变扩展跳转目标，在构建前将环境变量 `CP33_PUBLIC_URL` 设为以斜杠结尾的 HTTPS 网址。发布网页时只使用静态目录或对应压缩包。

## 验证和维护

- `npm test` 运行单元测试和两版小红书的本地存储测试。
- `npm run test:browser` 在构建后运行，需要已安装 Chrome。使用合成的 Excel 文件验证导入、合并、打卡和进度恢复。
- `npm run icons` 重新生成项目图标。第三方组件的说明随 [静态资源](work/cp33-release/assets/vendor/NOTICE.txt) 一起保存。
- `npm run train` 重新生成排序模型。日常构建直接使用仓库内的模型文件。

仓库只收录应用源码、运行资源、构建和测试工具。个人心愿单、备份、浏览器配置、登录凭证和本地生成的发布包均不随仓库分发。
