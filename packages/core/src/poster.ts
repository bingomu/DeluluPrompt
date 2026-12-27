import type { PromptRoastResult, RewriteResult } from './types.js';

export interface PosterOptions {
  result: RewriteResult;
  rankTitle?: string;
  rewriteCount?: number;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const chars = Array.from(text);
  const lines: string[] = [];
  let line = '';

  for (const ch of chars) {
    if (ch === '\n') {
      lines.push(line);
      line = '';
      if (lines.length >= maxLines) break;
      continue;
    }
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth && line.length > 0) {
      lines.push(line);
      line = ch;
      if (lines.length >= maxLines) break;
    } else {
      line = test;
    }
  }
  if (line && lines.length < maxLines) {
    lines.push(line);
  }
  if (lines.length === maxLines && chars.join('').length > lines.join('').length) {
    const last = lines[maxLines - 1];
    lines[maxLines - 1] = last.slice(0, Math.max(1, last.length - 1)) + '…';
  }
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Generates a 1080x1440 (3:4 Xiaohongshu / X golden ratio) dark frosted-glass
 * battle report poster as a PNG Data URL.
 */
export function renderBattleReportPoster(opts: PosterOptions): string {
  const width = 1080;
  const height = 1440;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const isXqc = opts.result.level === 'xqc';

  // Background deep obsidian
  ctx.fillStyle = '#09090B';
  ctx.fillRect(0, 0, width, height);

  // Subtle top spotlight glow
  const glow = ctx.createRadialGradient(width / 2, 220, 40, width / 2, 220, 680);
  glow.addColorStop(
    0,
    isXqc ? 'rgba(239, 68, 68, 0.24)' : 'rgba(245, 158, 11, 0.22)'
  );
  glow.addColorStop(0.55, 'rgba(59, 130, 246, 0.08)');
  glow.addColorStop(1, 'rgba(9, 9, 11, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Outer frosted glass card
  drawRoundedRect(ctx, 64, 72, width - 128, height - 144, 36);
  ctx.fillStyle = 'rgba(24, 24, 27, 0.86)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = isXqc
    ? 'rgba(239, 68, 68, 0.35)'
    : 'rgba(255, 255, 255, 0.1)';
  ctx.stroke();

  // Header badge
  const charCount = Array.from(opts.result.original).length;
  ctx.font = '600 28px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillStyle = '#A1A1AA';
  ctx.fillText(`我只打了 ${charCount} 个字`, 120, 156);

  // Original mundane prompt with strikethrough
  ctx.font = '700 46px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillStyle = '#71717A';
  const origLines = wrapText(ctx, `“${opts.result.original}”`, 840, 2);
  let y = 226;
  for (const line of origLines) {
    ctx.fillText(line, 120, y);
    const w = ctx.measureText(line).width;
    ctx.strokeStyle = '#71717A';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(120, y - 14);
    ctx.lineTo(120 + w, y - 14);
    ctx.stroke();
    y += 62;
  }

  // Subheading
  y += 22;
  ctx.font = '600 28px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillStyle = '#F4F4F5';
  ctx.fillText('DeluluPrompt 帮我一键升级成这样 ✨', 120, y);
  y += 44;

  // 3-color semantic pillar cards
  const pillars = [
    {
      badge: '⚡ 100× 妄想目标',
      text: opts.result.summary.target,
      bg: 'rgba(245, 158, 11, 0.10)',
      border: 'rgba(245, 158, 11, 0.35)',
      accent: '#FBBF24',
    },
    {
      badge: '🛡️ 不可逾越底线',
      text: opts.result.summary.guardrail,
      bg: 'rgba(59, 130, 246, 0.10)',
      border: 'rgba(59, 130, 246, 0.35)',
      accent: '#60A5FA',
    },
    {
      badge: '📊 实证验收标准',
      text: opts.result.summary.empirical,
      bg: 'rgba(16, 185, 129, 0.10)',
      border: 'rgba(16, 185, 129, 0.35)',
      accent: '#34D399',
    },
  ];

  for (const pillar of pillars) {
    const boxH = 224;
    drawRoundedRect(ctx, 112, y, width - 224, boxH, 24);
    ctx.fillStyle = pillar.bg;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = pillar.border;
    ctx.stroke();

    ctx.font = '700 26px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillStyle = pillar.accent;
    ctx.fillText(pillar.badge, 144, y + 48);

    ctx.font = '500 27px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillStyle = '#F4F4F5';
    const lines = wrapText(ctx, pillar.text, width - 288, 3);
    let ly = y + 98;
    for (const l of lines) {
      ctx.fillText(l, 144, ly);
      ly += 42;
    }
    y += boxH + 26;
  }

  // Footer divider
  const footerY = height - 210;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(112, footerY);
  ctx.lineTo(width - 112, footerY);
  ctx.stroke();

  // Brand footer
  ctx.font = '800 34px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillStyle = '#FAFAFA';
  ctx.fillText('✨ DeluluPrompt 妄想提示', 112, footerY + 62);

  ctx.font = '500 24px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillStyle = '#A1A1AA';
  ctx.fillText('“你的提示词，就该带点妄想症。”', 112, footerY + 106);

  if (opts.rankTitle) {
    ctx.font = '600 22px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillStyle = '#FBBF24';
    const stat = `已戒掉 ${opts.rewriteCount ?? 1} 次 AI 敷衍 · ${opts.rankTitle}`;
    const statW = ctx.measureText(stat).width;
    ctx.fillText(stat, width - 112 - statW, footerY + 84);
  }

  return canvas.toDataURL('image/png');
}

/**
 * Generates a 1080x1440 (3:4 Xiaohongshu / X) dark frosted-glass
 * Prompt Roast Diagnosis Poster ("AI 提示词废话诊断书").
 */
export function renderRoastDiagnosisPoster(roast: PromptRoastResult): string {
  const width = 1080;
  const height = 1440;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const isCritical = roast.riskScore >= 70;

  // Obsidian background
  ctx.fillStyle = '#09090B';
  ctx.fillRect(0, 0, width, height);

  // Ambient crimson / amber spotlight
  const glow = ctx.createRadialGradient(width / 2, 240, 40, width / 2, 240, 680);
  glow.addColorStop(
    0,
    isCritical ? 'rgba(239, 68, 68, 0.28)' : 'rgba(245, 158, 11, 0.24)'
  );
  glow.addColorStop(1, 'rgba(9, 9, 11, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Outer frosted glass frame
  drawRoundedRect(ctx, 64, 72, width - 128, height - 144, 36);
  ctx.fillStyle = 'rgba(24, 24, 27, 0.88)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = isCritical
    ? 'rgba(239, 68, 68, 0.42)'
    : 'rgba(245, 158, 11, 0.35)';
  ctx.stroke();

  // Header
  ctx.font = '700 28px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillStyle = '#F87171';
  ctx.fillText('🔥 DeluluPrompt · AI 提示词毒舌诊断书', 112, 150);

  // Big Risk Score & Verdict
  ctx.font = '900 108px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillStyle = isCritical ? '#EF4444' : '#FBBF24';
  ctx.fillText(`${roast.riskScore}%`, 112, 280);

  ctx.font = '600 26px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillStyle = '#A1A1AA';
  ctx.fillText('AI 敷衍风险指数', 410, 224);

  ctx.font = '800 34px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillStyle = '#FAFAFA';
  ctx.fillText(roast.verdictTitle, 410, 276);

  // Patient prompt
  let y = 340;
  drawRoundedRect(ctx, 112, y, width - 224, 150, 22);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.font = '600 22px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillStyle = '#71717A';
  ctx.fillText('受检原话', 144, y + 42);

  ctx.font = '600 30px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillStyle = '#D4D4D8';
  const origLines = wrapText(ctx, `“${roast.input}”`, width - 288, 2);
  let ly = y + 90;
  for (const l of origLines) {
    ctx.fillText(l, 144, ly);
    ly += 42;
  }

  // Roast box
  y += 180;
  drawRoundedRect(ctx, 112, y, width - 224, 240, 22);
  ctx.fillStyle = 'rgba(239, 68, 68, 0.10)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(239, 68, 68, 0.35)';
  ctx.stroke();

  ctx.font = '700 25px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillStyle = '#FCA5A5';
  ctx.fillText('💀 毒舌诊断评语', 144, y + 46);

  ctx.font = '500 26px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillStyle = '#FEE2E2';
  const roastText = roast.roastLines.join(' ');
  const roastLines = wrapText(ctx, roastText, width - 288, 4);
  ly = y + 96;
  for (const l of roastLines) {
    ctx.fillText(l, 144, ly);
    ly += 38;
  }

  // Upgraded Delulu Cure box
  y += 270;
  drawRoundedRect(ctx, 112, y, width - 224, 320, 22);
  ctx.fillStyle = 'rgba(16, 185, 129, 0.10)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.35)';
  ctx.stroke();

  ctx.font = '700 25px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillStyle = '#34D399';
  ctx.fillText('⚡ Delulu 处方（敷衍风险暴跌至 3%）', 144, y + 46);

  ctx.font = '500 25px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillStyle = '#ECFDF5';
  const cureText = `目标：${roast.upgraded.summary.target} 底线：${roast.upgraded.summary.guardrail}`;
  const cureLines = wrapText(ctx, cureText, width - 288, 5);
  ly = y + 96;
  for (const l of cureLines) {
    ctx.fillText(l, 144, ly);
    ly += 40;
  }

  // Footer
  const footerY = height - 190;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.beginPath();
  ctx.moveTo(112, footerY);
  ctx.lineTo(width - 112, footerY);
  ctx.stroke();

  ctx.font = '800 32px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillStyle = '#FAFAFA';
  ctx.fillText('DeluluPrompt 妄想提示', 112, footerY + 56);

  ctx.font = '500 23px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillStyle = '#A1A1AA';
  ctx.fillText('免费安装 Chrome 插件 · 你的提示词，就该带点妄想症', 112, footerY + 98);

  return canvas.toDataURL('image/png');
}
