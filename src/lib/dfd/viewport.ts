import { NODE_HEIGHT, NODE_WIDTH } from "./graph";

/**
 * O zoom mínimo com que o canvas abre: abaixo disto os nomes dos componentes ficam ilegíveis. Um diagrama grande deixava de caber
 * no ecrã sem descer até 15% e ficava impossível de ler; agora abre neste zoom e o resto vê-se a arrastar ou no minimapa (o botão
 * de afastar continua a ir até ao mínimo do canvas).
 */
export const READABLE_ZOOM = 0.75;
/** Margem à volta do diagrama, em px do ecrã. */
const MARGIN = 40;
/** Em cima: deixa livres as barras que flutuam no canto do canvas. */
const MARGIN_TOP = 72;

export type Viewport = { x: number; y: number; zoom: number };

/**
 * Onde pôr a vista para mostrar os nós: o diagrama inteiro, centrado, se couber com um zoom legível (até 100%); senão, com o zoom
 * legível e centrado no componente principal (`focus`, ver mainNodeId) no sentido em que não cabe. Sem `focus`, começa pela
 * esquerda e por cima. As posições são o canto superior esquerdo de cada nó.
 */
export function readableViewport(positions: { x: number; y: number }[], width: number, height: number, focus?: { x: number; y: number }): Viewport {
  if (positions.length === 0 || width <= 0 || height <= 0) return { x: 0, y: 0, zoom: 1 };
  const minX = Math.min(...positions.map((p) => p.x));
  const minY = Math.min(...positions.map((p) => p.y));
  const maxX = Math.max(...positions.map((p) => p.x + NODE_WIDTH));
  const maxY = Math.max(...positions.map((p) => p.y + NODE_HEIGHT));
  const w = maxX - minX;
  const h = maxY - minY;

  // A área útil começa abaixo das barras que flutuam no canto do canvas
  const usableW = width - MARGIN * 2;
  const usableH = height - MARGIN_TOP - MARGIN;
  const fit = Math.min(1, usableW / w, usableH / h);
  const zoom = Math.max(fit, READABLE_ZOOM);
  const fitsX = w * zoom <= usableW;
  const fitsY = h * zoom <= usableH;
  // O centro do componente principal fica no meio da área útil
  const centerOn = (start: number, usable: number, at: number) => start + usable / 2 - at * zoom;
  return {
    zoom,
    x: fitsX ? MARGIN + (usableW - w * zoom) / 2 - minX * zoom : focus ? centerOn(MARGIN, usableW, focus.x + NODE_WIDTH / 2) : MARGIN - minX * zoom,
    y: fitsY ? MARGIN_TOP + (usableH - h * zoom) / 2 - minY * zoom : focus ? centerOn(MARGIN_TOP, usableH, focus.y + NODE_HEIGHT / 2) : MARGIN_TOP - minY * zoom,
  };
}
