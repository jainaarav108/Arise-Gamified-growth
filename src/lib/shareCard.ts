/** Draws the Hunter License as a 1080x1920 story image (no libraries). */
import { RANKS, levelInfo, rankForLevel, statValue } from '../game/engine';
import { STATS, type Player } from '../game/types';

const RANK_HEX: Record<string, string> = { E: '#8a94a6', D: '#3ddc97', C: '#5ce1ff', B: '#4d7cff', A: '#ffb547', S: '#ff3d5a' };

function hex(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    const x = cx + r * Math.cos(a);
    const y = cy + r * Math.sin(a);
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.closePath();
}

export async function drawShareCard(p: Player, appUrl: string): Promise<Blob> {
  await document.fonts?.ready;
  const W = 1080;
  const H = 1920;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d')!;
  const lvl = levelInfo(p.totalXp);
  const rank = rankForLevel(lvl.level);
  const col = RANK_HEX[rank];
  const rankName = RANKS.find((r) => r.rank === rank)!.name;

  // ground
  c.fillStyle = '#07090d';
  c.fillRect(0, 0, W, H);
  const g = c.createRadialGradient(W / 2, 520, 0, W / 2, 520, 900);
  g.addColorStop(0, col + '55');
  g.addColorStop(0.5, 'rgba(77,124,255,0.08)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);

  // rift
  const lg = c.createLinearGradient(W / 2 - 40, 0, W / 2 + 40, 0);
  lg.addColorStop(0, 'rgba(92,225,255,0)');
  lg.addColorStop(0.5, 'rgba(235,252,255,0.9)');
  lg.addColorStop(1, 'rgba(92,225,255,0)');
  c.fillStyle = lg;
  c.beginPath();
  c.moveTo(W / 2, 80);
  c.quadraticCurveTo(W / 2 + 70, 520, W / 2, 960);
  c.quadraticCurveTo(W / 2 - 70, 520, W / 2, 80);
  c.fill();

  // header
  c.textAlign = 'center';
  c.fillStyle = '#5ce1ff';
  c.font = '600 30px "Chakra Petch", sans-serif';
  c.fillText('H U N T E R   L I C E N S E', W / 2, 150);

  // emblem
  hex(c, W / 2, 560, 210);
  c.fillStyle = '#0b0f16';
  c.fill();
  c.lineWidth = 14;
  c.strokeStyle = col;
  c.shadowColor = col;
  c.shadowBlur = 60;
  c.stroke();
  c.shadowBlur = 0;
  c.fillStyle = col;
  c.font = '700 230px "Chakra Petch", sans-serif';
  c.textBaseline = 'middle';
  c.fillText(rank, W / 2, 575);
  c.textBaseline = 'alphabetic';

  // name, rank, level
  c.fillStyle = '#ffffff';
  c.font = '700 96px "Chakra Petch", sans-serif';
  c.fillText(p.name.toUpperCase(), W / 2, 920);
  c.fillStyle = '#8a94a6';
  c.font = '500 44px "Inter Tight", sans-serif';
  c.fillText(rankName, W / 2, 990);

  // stat chips row
  const chips = [
    { k: 'LEVEL', v: String(lvl.level), col: '#ffffff' },
    { k: 'STREAK', v: `${p.streak}d`, col: '#fdba74' },
    { k: 'BEST', v: `${p.bestStreak}d`, col: '#ffffff' },
    { k: 'CLEARED', v: String(p.daysCleared), col: '#3ddc97' },
  ];
  chips.forEach((ch, i) => {
    const x = 120 + i * 220;
    c.fillStyle = 'rgba(255,255,255,0.05)';
    c.fillRect(x, 1070, 200, 160);
    c.fillStyle = ch.col;
    c.font = '700 64px "JetBrains Mono", monospace';
    c.fillText(ch.v, x + 100, 1160);
    c.fillStyle = '#8a94a6';
    c.font = '600 24px "Chakra Petch", sans-serif';
    c.fillText(ch.k, x + 100, 1205);
  });

  // stats bars
  const vals = STATS.map((s) => statValue(p, s));
  const max = Math.max(30, ...vals) + 5;
  STATS.forEach((s, i) => {
    const y = 1320 + i * 78;
    c.textAlign = 'left';
    c.fillStyle = '#e8edf5';
    c.font = '700 36px "Chakra Petch", sans-serif';
    c.fillText(s, 140, y + 12);
    c.fillStyle = 'rgba(255,255,255,0.07)';
    c.fillRect(280, y - 6, 560, 18);
    c.fillStyle = '#5ce1ff';
    c.fillRect(280, y - 6, (560 * vals[i]) / max, 18);
    c.textAlign = 'right';
    c.fillStyle = '#ffffff';
    c.font = '700 40px "JetBrains Mono", monospace';
    c.fillText(String(vals[i]), 940, y + 14);
  });

  // footer
  c.textAlign = 'center';
  c.fillStyle = '#ffffff';
  c.font = '700 64px "Chakra Petch", sans-serif';
  c.fillText('A R I S E', W / 2, 1790);
  c.fillStyle = '#5ce1ff';
  c.font = '500 34px "JetBrains Mono", monospace';
  c.fillText(appUrl.replace(/^https?:\/\//, ''), W / 2, 1845);

  return new Promise((res) => cv.toBlob((b) => res(b!), 'image/png'));
}

/** Share the card (phone share sheet) or download it. */
export async function shareCard(p: Player) {
  const url = location.origin;
  const blob = await drawShareCard(p, url);
  const file = new File([blob], 'arise-hunter-license.png', { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: 'My Hunter License', text: `I'm a ${rankForLevel(levelInfo(p.totalXp).level)}-Rank hunter on Arise. ${url}` });
      return;
    } catch {
      /* cancelled: fall through to nothing */
      return;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
