# 字偶距整理台 · Kerning Organizer

给字体设计师的字偶距整理页：把逐对录入的字偶距，整理成

- **左字分组**（每个左字只进一组，组数不超过给定上限）
- **每组对每个右字的默认值**
- **最少例外**（非固定字对中实际值 ≠ 组值的字对，数量取最少）
- **固定字对**（始终保留自身数值与固定标记，即使与组值相同）

技术栈：Vite + React + TypeScript，生产构建由 Nginx 托管，用 Docker Compose 启动。

## 快速开始（Docker Compose）

```bash
docker compose up --build
# 打开 http://localhost:8080
```

默认宿主机端口 8080，可用环境变量覆盖：

```bash
HOST_PORT=3000 docker compose up --build
```

停止：

```bash
docker compose down
```

## 本地开发

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # 类型检查 + 生产构建到 dist/
npm run preview    # 预览生产构建
npm test           # Vitest：算法单测 + 随机对拍 + UI 集成测试
```

## 使用流程

1. **录入**：左、右字各 1–10 个；逐对填整数（留空按 0）；勾选「固定」标记需要
   固定的字对；填写「左字分组数上限」。
2. **整理**：得到分组、成员、每组组值、例外表与固定表。例外数保证最少。
3. **改组值**：直接编辑组默认值，实际间距立即同步：例外与固定字对保留自己的
   数值，其余字对跟随组值。
4. **再次整理**：以当前实际间距重新求最少例外，固定标记照留；可另设分组上限。
5. **逐对查看**：在「样字逐对查看」中按左右筛选、上一对 / 下一对翻看，或按矩阵
   定位，查看每个字对的实际间距与归属（固定 / 例外 / 随组值）。

「载入示例」可快速体验完整流程。

## 算法说明

`src/lib/optimizer.ts`

- 将左字划分为不超过 `groupLimit` 个组（限制增长串枚举所有划分，规模上限 10 个
  左字，最坏 Bell(10) ≈ 11.6 万种划分）。
- 对任意一组、任一右字，组默认值取该列非固定值中的众数（票数相同取更接近 0、
  再取更小的整数），该列例外数 = 非固定成员数 − 众数票数。
- 总例外数按列可加，搜索时用「增加成员不会减少例外」剪枝；总例外相同时取组数更少的
  方案，保证结果确定。
- 固定字对不参与组值选择、不计入例外，但始终列入固定表并保留数值。

结果会在 UI 中逐对自检（`verifyResult` / `verifyFixedMarks`），整理后若不一致会
直接显示问题。

## 目录

```
src/
  App.tsx                页面状态与流程
  lib/optimizer.ts       分组 / 组值 / 最少例外的精确求解
  lib/project.ts         录入解析、组值编辑同步、结果核对
  components/            矩阵录入、分组表、例外表、样字预览
  *.test.tsx             算法单测、随机对拍、UI 集成测试
Dockerfile               两阶段构建（Node → Nginx）
docker-compose.yml       启动配置
docker/nginx.conf        SPA 托管配置
```
