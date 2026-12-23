/**
 * Sharing a discovery: the native share sheet where available, a copied link otherwise, and an
 * optional branded image card. Only public text is ever shared (title, price, BHK, locality, URL),
 * never an owner, address or any internal detail.
 */

export type ShareContent = { title: string; text: string; url: string };
export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'failed';

export function absoluteUrl(path: string): string {
  if (typeof window === 'undefined') return path;
  return new URL(path, window.location.origin).toString();
}

/** Native share (with the card image when the device can share files), else copy the link. */
export async function shareDiscovery(content: ShareContent, card?: Blob | null): Promise<ShareResult> {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  if (nav?.share) {
    try {
      const file = card ? new File([card], 'aapnu-homes.png', { type: 'image/png' }) : null;
      if (file && nav.canShare?.({ files: [file] })) await nav.share({ ...content, files: [file] });
      else await nav.share(content);
      return 'shared';
    } catch (error) {
      if ((error as Error)?.name === 'AbortError') return 'cancelled';
    }
  }
  const text = `${content.text} ${content.url}`.trim();
  try {
    if (!nav?.clipboard) throw new Error('no clipboard');
    await nav.clipboard.writeText(text);
    return 'copied';
  } catch {
    return legacyCopy(text) ? 'copied' : 'failed';
  }
}

/** Copy through a hidden text field, for browsers that block the async clipboard. */
function legacyCopy(text: string): boolean {
  if (typeof document === 'undefined') return false;
  const field = document.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  field.style.position = 'fixed';
  field.style.opacity = '0';
  (document.fullscreenElement ?? document.body).appendChild(field);
  field.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    field.remove();
  }
}

export type CardContent = {
  /** Small line above the title, e.g. "Home in Bopal" or "Badge unlocked". */
  kicker: string;
  title: string;
  /** Up to three short lines: price and BHK, locality, a note. */
  lines: string[];
  emoji?: string;
  url: string;
};

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, maxLines: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > width && line) {
      lines.push(line);
      line = word;
      if (lines.length === maxLines - 1) break;
    } else line = next;
  }
  const rest = words.slice(lines.join(' ').split(/\s+/).filter(Boolean).length).join(' ');
  lines.push(lines.length === maxLines - 1 && ctx.measureText(rest).width > width ? `${rest.slice(0, 40)}…` : rest || line);
  return lines.filter(Boolean).slice(0, maxLines);
}

/** A 1080×1080 branded card as a PNG blob, drawn on a canvas (no network, no dependencies). */
export async function makeShareCard(card: CardContent): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  const size = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const bg = ctx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, '#063D2C');
  bg.addColorStop(1, '#0B5A41');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);
  // Soft gold arc
  ctx.strokeStyle = 'rgba(216,190,132,0.25)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(size * 0.92, size * 0.08, 380, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#D8BE84';
  ctx.font = '600 34px system-ui, sans-serif';
  ctx.fillText('AAPNU HOMES', 90, 130);
  ctx.fillStyle = 'rgba(247,246,241,0.6)';
  ctx.font = '500 26px system-ui, sans-serif';
  ctx.fillText('Your Property. Your Place.', 90, 172);

  if (card.emoji) {
    ctx.font = '150px system-ui, sans-serif';
    ctx.fillText(card.emoji, 90, 420);
  }
  const top = card.emoji ? 500 : 380;
  ctx.fillStyle = '#D8BE84';
  ctx.font = '600 30px system-ui, sans-serif';
  ctx.fillText(card.kicker.toUpperCase(), 90, top);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 66px Georgia, serif';
  const titleLines = wrap(ctx, card.title, size - 180, 3);
  titleLines.forEach((line, i) => ctx.fillText(line, 90, top + 90 + i * 80));
  ctx.fillStyle = 'rgba(247,246,241,0.85)';
  ctx.font = '500 36px system-ui, sans-serif';
  card.lines.slice(0, 3).forEach((line, i) => ctx.fillText(line, 90, top + 120 + titleLines.length * 80 + i * 54));

  ctx.fillStyle = 'rgba(216,190,132,0.9)';
  ctx.fillRect(90, size - 150, 120, 4);
  ctx.fillStyle = 'rgba(247,246,241,0.8)';
  ctx.font = '500 30px system-ui, sans-serif';
  ctx.fillText(card.url.replace(/^https?:\/\//, '').slice(0, 52), 90, size - 95);

  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
}
