<div align="center">
  <img src="docs/assets/mark.svg" width="72" alt="">
  <h1>同济空教室 | Tongji Room</h1>
  <p>先查教室有没有课，再看同学刚刚反馈的空位情况。</p>
  <p>
    <a href="https://room.hachile.org/"><img alt="GitHub Pages" src="https://img.shields.io/badge/Pages-room.hachile.org-2167eb"></a>
    <img alt="Node.js 24+" src="https://img.shields.io/badge/Node.js-24%2B-41834b">
    <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-485b77"></a>
  </p>
  <p>
    <a href="https://room.hachile.org/">简体中文</a> |
    <a href="https://room.hachile.org/fz/">繁體中文</a> |
    <a href="https://room.hachile.org/en/">English</a> |
    <a href="https://room.hachile.org/ja/">日本語</a> |
    <a href="https://room.hachile.org/ko/">한국어</a> |
    <a href="https://room.hachile.org/de/">Deutsch</a> |
    <a href="https://room.hachile.org/fr/">Français</a> |
    <a href="https://room.hachile.org/it/">Italiano</a>
  </p>
</div>

![校园水彩插图](docs/assets/campus.webp)

[使用方法](#使用方法) / [数据范围](#数据范围) / [本地开发](#本地开发) / [反馈接口](#反馈接口) / [部署与维护](#部署与维护)

## 使用方法

1. 选择四平路或嘉定校区、楼宇、日期和自习时段，点击「查询教室」。时间按上海时区计算。
2. 选择「未见排课」或「现场有座」，也可以直接搜索教室号。卡片中的 11 个格子对应当天的 11 节课，点开详情可以查看起止时间。
3. 点书签收藏常用空间。到达现场后可反馈座位情况，或从安静程度、插座便利和舒适程度三方面打分。切换语言时会保留已应用的查询条件。
4. 可在页首使用 [UniGun](https://unigun.hachile.org/) 登录，跨设备查看[我的收藏](https://room.hachile.org/?tab=saved)。登录后只同步收藏的空间编号。选择“导入本机收藏”可将访客收藏合并到账号，退出本站后仍可查看原来的本机收藏。

## 数据范围

本站由学生独立开发，涵盖 216 间教室和 5 处图书馆空间。「未见排课」只表示在当前快照中没有找到重叠课程。临时借用、考试、调课和现场开门情况仍需通过同济大学移动门户或现场公告核实。

| 信息 | 依据 | 限制 |
| --- | --- | --- |
| 教室位置 | [校方考场名录](https://yz.tongji.edu.cn/__local/F/59/B9/D643AD69D58A9D243910243CF9D_F20BB7EE_17DAC.pdf?e=.pdf)和公开课表 | 名录中的 196 间教室加上课表中的 20 间博楼教室 |
| 课程时段 | [公开课程检索](https://tongji.xialing.icu/Search)和[校历](https://xxgk.tongji.edu.cn/index.php?classid=3077&newsid=21359&t=show) | 2026 年 12 月 12 日快照，从 4,514 条课程记录整理出 190 间教室的占用时段。只有 2026 年 9 月 14 日至 2027 年 1 月 3 日的教学周信息 |
| 开放时间 | [教室使用规定](https://see.tongji.edu.cn/__local/2/CE/12/2D69DD8A72621CD4B5B46C849AD_57DCB5A6_279D5A.pdf#page=72)、[图书馆](https://www.lib.tongji.edu.cn/index.php?classid=12028)及[研修座位规则](https://www.lib.tongji.edu.cn/index.php?classid=11979&newsid=35165&t=show) | 图书馆仅显示常规开放时段。研修座位需按月预约，节假日以校方通知为准 |
| 现场反馈 | 访客主动提交 | 仅显示最近 30 分钟内的最新一条，独立于查询日期 |

课表按周次、星期和节次判断，起止边界按左闭右开处理，连堂课中间的短休息计入占用。缺少教室数据、超出教学周或假期没有可用课表时显示「课表待核实」。课表快照不包含师生姓名、学号或课程名称。

## 本地开发

需要 Node.js 24 或更高版本和 npm。在项目根目录运行以下命令。

```sh
npm ci
npm run build
npm test
npm run db:local
npm run dev
```

打开 [本地页面](http://127.0.0.1:18987/)。Wrangler 同时提供静态页面和本地 API，写入本地 D1 模拟库。仅启动静态文件服务器时可查课表，但无法读写现场反馈和评分。

要联调 UniGun，在本地启动 [UniGun Portal](https://github.com/GPDdev/unigun.hachile.org) 的服务（`http://localhost:18787`），另行运行 `python -m http.server 18796 --directory docs`，访问 [收藏页](http://localhost:18796/?tab=saved)。常规预览端口仍可使用访客收藏。

| 文件 | 用途 |
| --- | --- |
| `tools/page.html`、`tools/build.mjs`、`docs/lang/` | 页面模板、语言检查和八种语言的静态入口生成 |
| `docs/rooms.js`、`docs/timetable.json`、`docs/schedule.js` | 空间名录、排课快照和时段计算 |
| `docs/app.js`、`docs/feedback.js`、`docs/style.css` | 查询、收藏、评价、布局和浏览器存储 |
| `worker/index.js`、`worker/migrations/` | API 和 D1 表结构 |
| `tests/` | 使用 Node.js 测试运行器和内存 SQLite 验证课表及 API 行为 |

## 反馈接口

生产地址为 `https://room-api.hachile.org`。所有写请求使用 JSON，来自 `https://room.hachile.org`，每分钟每个来源 IP 限制 24 次写入。

| 请求 | 参数或返回值 |
| --- | --- |
| `GET /api/rooms` | 按空间 ID 返回最近状态、时间、评分人数和均分 |
| `POST /api/report` | `roomId`、`token`、`status`，状态可为 `many`、`few`、`full`、`class`、`closed` |
| `POST /api/review` | `roomId`、`token` 和 1 至 5 的整数 `quiet`、`power`、`comfort` |
| `DELETE /api/report`、`DELETE /api/review` | 使用同一空间的 `roomId` 和 `token` 撤回对应记录 |

浏览器为每个空间生成独立的随机凭证，在本地保存访客收藏、评分和凭证。本站的 D1 只存凭证摘要及反馈数据。现场反馈、评分和凭证均不随 UniGun 账号同步。重复评分会更新原记录，评分保留到撤回为止。清除浏览器数据或更换设备会失去原凭证。过期现场反馈由查询即时排除，Worker 每小时清理一次。

## 部署与维护

- GitHub Pages 从 `main` 分支的 `/docs` 发布，域名由 `docs/CNAME` 指定。修改模板或翻译后需运行 `npm run build`，连同生成的 HTML 一起提交。
- Worker 使用 `wrangler.jsonc` 中的自定义域名、写入限流和 D1 绑定。自行部署时先换成自己的域名、D1 库和允许来源，同步调整前端 API 地址、规范链接和 CNAME。确认目标后运行 `npx wrangler d1 migrations apply tongji-room --remote` 和 `npm run deploy`。
- 更新课表时使用 Python 3.10+，安装 Playwright 和 Chromium 或 Edge，再运行 `python tools/timetable.py`。脚本从公开页面分页读取数据。新学期需先核对学期、校历、节次、调休和教室映射，再检查生成文件及测试用例。
- 欢迎提交翻译、名录或排课纠错。请附公开依据、日期及复现步骤，提交前运行构建和测试，不要附上个人凭证或师生信息。

## 许可证

项目代码采用 [MIT 许可证](LICENSE)。校方资料和外部课程信息的权利归各自权利人所有。校园插图为生成式示意图。
