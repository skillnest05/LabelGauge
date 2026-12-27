import { GAUGE_CARD } from '../../src/core/photo/gauge-card';
import { openArtwork, type ArtworkPage } from '../../src/pdf/artwork';

/** Where the first card is on the printed sheet, and the space around everything. */
const CARD_AT = [22, 70.7] as const;
const GAP = 4;

let card: Promise<ArtworkPage> | undefined;
async function openCard(): Promise<ArtworkPage> {
  const bytes = await (await fetch('/gauge-card.pdf')).arrayBuffer();
  return (await openArtwork(new Uint8Array(bytes))).readPage(1);
}

/** A label with the printed card lying under it, turned by some degrees. */
export async function withCard(label: ArtworkPage, degrees: number): Promise<ArtworkPage> {
  const sheet = await (card ??= openCard());
  const { widthMm, heightMm } = GAUGE_CARD;
  const angle = (degrees * Math.PI) / 180;
  const [cos, sin] = [Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))];
  const [wide, tall] = [widthMm * cos + heightMm * sin, widthMm * sin + heightMm * cos];
  const page = {
    widthMm: Math.max(label.widthMm, wide),
    heightMm: label.heightMm + GAP + tall,
  };
  return {
    ...label,
    ...page,
    async draw(_, scale) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(page.widthMm * scale);
      canvas.height = Math.round(page.heightMm * scale);
      const context = canvas.getContext('2d') as CanvasRenderingContext2D;
      context.fillStyle = '#8a6a4a';
      context.fillRect(0, 0, canvas.width, canvas.height);
      const { widthMm: w, heightMm: h } = label;
      context.drawImage(await label.draw([0, 0, w, h], scale), 0, 0);
      context.translate((wide / 2) * scale, (h + GAP + tall / 2) * scale);
      context.rotate(angle);
      const drawn = await sheet.draw([...CARD_AT, widthMm, heightMm], scale);
      context.drawImage(drawn, (-widthMm / 2) * scale, (-heightMm / 2) * scale);
      return canvas;
    },
  };
}
