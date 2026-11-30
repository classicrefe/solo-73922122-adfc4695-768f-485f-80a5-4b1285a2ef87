/**
 * 浏览器端到端核对：整理 → 改组值（预览 / 确认 / 恢复）→ 再次整理。
 *
 * 用法（先启动页面，如 docker compose up 或 npm run preview）：
 *   BASE_URL=http://localhost:8080 node e2e/flow.mjs
 *
 * 依赖 Playwright 与 Chromium：
 *   npm install && npx playwright install chromium
 */
import { chromium } from 'playwright';

const baseUrl = process.env.BASE_URL ?? 'http://localhost:8080';

function check(condition, message) {
  if (!condition) {
    throw new Error(`核对失败：${message}`);
  }
  console.log(`✓ ${message}`);
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const consoleErrors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text());
});
page.on('pageerror', (error) => consoleErrors.push(String(error)));

try {
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  check(await page.getByRole('heading', { name: '字偶距整理台' }).isVisible(), '页面加载');

  await page.getByRole('button', { name: '载入示例' }).click();
  await page.getByRole('button', { name: '整理字偶距' }).click();

  const okStatus = page.locator('.alert.ok');
  await okStatus.waitFor();
  check((await okStatus.textContent()).includes('例外 1 个'), '整理后逐对核对通过，例外 1 个');

  const tables = page.locator('section[aria-labelledby="exceptions-heading"] table');
  const exceptionText = await tables.nth(0).textContent();
  const fixedText = await tables.nth(1).textContent();
  check(exceptionText.includes('A×y') && exceptionText.includes('-45'), '例外表列出 A × y = -45');
  check(fixedText.includes('V×,') && fixedText.includes('-80'), '固定表列出 V × , = -80');
  check(fixedText.includes('同组值，仍保留'), '固定值与组值相同仍保留');

  const matrixRow = async (glyph) => {
    const rows = page.locator('table.actual-matrix tbody tr');
    const count = await rows.count();
    for (let i = 0; i < count; i += 1) {
      const row = rows.nth(i);
      if ((await row.locator('th').textContent()).trim() === glyph) {
        return (await row.locator('td').allTextContents()).map((text) => text.replace(/\s+/g, ''));
      }
    }
    throw new Error(`矩阵中找不到左字 ${glyph}`);
  };

  // —— 回归场景：第 1 组 y 组值从 -40 逐字改成 -450，中途经过 -45（等于例外值）——
  const yInput = page.getByLabel('第 1 组 × y 组默认值');
  await yInput.click();
  await yInput.press('ControlOrMeta+a');
  await yInput.pressSequentially('-450');

  // 预览中：只有编辑开始时随组值的字对跟着变；例外 A×y 保持 -45；录入矩阵未回写。
  check(
    (await page.locator('.alert.info').first().textContent()).includes('正在预览组值改动'),
    '编辑中显示预览提示',
  );
  check((await matrixRow('À'))[2] === '-450组值', '预览中 À × y 随组值预览为 -450');
  check((await matrixRow('A'))[2] === '-45例外', '预览中例外 A × y 保持自己的 -45（回归点）');
  check(
    (await page.getByLabel('字偶距 À × y').inputValue()) === '-40',
    '预览期间录入矩阵不回写（À × y 仍为 -40）',
  );

  await yInput.press('Enter'); // 整格合法 → 确认 -450
  await okStatus.waitFor();
  check((await matrixRow('À'))[2] === '-450组值', '确认后 À × y = -450（随组值）');
  check((await matrixRow('Á'))[2] === '-450组值', '确认后 Á × y = -450（随组值）');
  check((await matrixRow('A'))[2] === '-45例外', '确认后例外 A × y 仍为 -45（回归点）');
  check(
    (await page.getByLabel('字偶距 À × y').inputValue()) === '-450',
    '确认后录入矩阵回写 À × y = -450',
  );
  check(
    (await page.getByLabel('字偶距 A × y').inputValue()) === '-45',
    '确认后录入矩阵中 A × y 仍为 -45',
  );
  check(
    (await tables.nth(0).textContent()).includes('A×y'),
    '确认后例外表仍列出 A × y',
  );

  // —— 非法输入：Enter 后恢复编辑前的组值与间距 ——
  await yInput.click();
  await yInput.press('ControlOrMeta+a');
  await yInput.pressSequentially('-4x'); // 「-4」预览生效，「x」使整格非法
  check((await matrixRow('À'))[2] === '-4组值', '非法输入前的合法前缀 -4 曾预览');
  await yInput.press('Enter');
  await okStatus.waitFor();
  check((await yInput.inputValue()) === '-450', '非法输入确认后组值恢复为 -450');
  check((await matrixRow('À'))[2] === '-450组值', '非法输入后 À × y 恢复为 -450');
  check((await matrixRow('A'))[2] === '-45例外', '非法输入后例外 A × y 仍为 -45');

  // —— 编辑中直接点「再次整理」：先按规则确认，再用已确认的实际间距整理 ——
  await yInput.click();
  await yInput.press('ControlOrMeta+a');
  await yInput.pressSequentially('-40');
  await page.getByRole('button', { name: '再次整理' }).click();
  const notice = page.locator('.alert.info').last();
  await notice.waitFor();
  check((await notice.textContent()).includes('已再次整理'), '编辑中点再次整理：先确认再整理');
  check((await page.locator('.alert.ok').textContent()).includes('核对通过'), '再次整理后核对通过');
  check((await matrixRow('À'))[2] === '-40组值', '再次整理后 À × y = -40');
  check((await matrixRow('A'))[2] === '-45例外', '再次整理后例外 A × y 仍为 -45');
  check((await matrixRow('V'))[3] === '-80固定', '再次整理后固定 V × , 保持 -80');

  // —— 编辑中整格非法时点「再次整理」：先恢复确认值，再整理 ——
  await yInput.click();
  await yInput.press('ControlOrMeta+a');
  await yInput.pressSequentially('-7x'); // 「-7」预览生效，「x」使整格非法
  check((await matrixRow('À'))[2] === '-7组值', '再次整理前合法前缀 -7 曾预览');
  await page.getByRole('button', { name: '再次整理' }).click();
  await page.locator('.alert.ok').waitFor();
  check((await matrixRow('À'))[2] === '-40组值', '非法编辑被放弃：按确认的 -40 整理');
  check((await matrixRow('A'))[2] === '-45例外', '非法编辑后例外 A × y 仍为 -45');

  // —— 常规改组值：第 1 组 × c 从 -20 改为 -35 ——
  const groupInput = page.getByLabel('第 1 组 × c 组默认值');
  await groupInput.click();
  await groupInput.fill('-35');
  await groupInput.press('Enter');

  const aRow = await matrixRow('A');
  check(aRow[0] === '-35组值', '改组值后 A × c 随组值变为 -35');
  check(aRow[2] === '-45例外', '例外 A × y 保持自己的 -45');
  const vRow = await matrixRow('V');
  check(vRow[3] === '-80固定', '固定 V × , 保持 -80 与固定标记');
  check((await page.getByLabel('字偶距 A × c').inputValue()) === '-35', '录入矩阵同步为 -35');

  await page.getByRole('button', { name: '再次整理' }).click();
  const reorganizeNotice = page.locator('.alert.info').last();
  await reorganizeNotice.waitFor();
  check((await reorganizeNotice.textContent()).includes('已再次整理'), '再次整理完成并给出提示');
  check((await page.locator('.alert.ok').textContent()).includes('核对通过'), '再次整理后核对通过');

  const vRowAfter = await matrixRow('V');
  check(vRowAfter[3] === '-80固定', '再次整理后固定值仍为 -80');
  const fixedAfter = await tables.nth(1).textContent();
  check(fixedAfter.includes('V×,') && fixedAfter.includes('-80'), '再次整理后固定表仍含 V × ,');

  const inspector = page.locator('section[aria-labelledby="inspect-heading"]');
  check((await inspector.locator('.stepper-count').textContent()).trim() === '1 / 16', '样字查看共 16 对');
  await page.getByLabel('下一对').click();
  check((await inspector.locator('.stepper-count').textContent()).trim() === '2 / 16', '可逐对翻看');

  check(consoleErrors.length === 0, '无控制台错误');
  console.log('\n端到端核对全部通过。');
} finally {
  await browser.close();
}
