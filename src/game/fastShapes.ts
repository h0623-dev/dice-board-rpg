// 그리기 빠르게 [제안 2026-12-31]. Phaser의 Graphics는 바뀌지 않은 도형도 매 장면 처음부터 다시 삼각형으로 나눔
// (둥근 모서리 하나가 100조각이라, 단추가 많은 화면은 장면 시간의 4분의 3이 여기에 들었음).
//  1. 눈에 보이지 않는 조각(어긋남 0.1픽셀 아래)을 뺌: 둥근 사각형 400점 → 140점쯤
//  2. 두 장면 이어서 그대로인 도형은 나눈 결과를 기억해 두고 자리·크기·투명도만 바꿔 그림
//  3. 화면 밖에 있는 도형은 그리지 않음
// 그림은 달라지지 않음. clear()나 새 그리기 명령이 있으면 다시 나눔.
import { GameObjects, Renderer } from 'phaser';

export interface Pt {
  x: number;
  y: number;
  width: number;
}

const SLACK = 0.1;

/** 곧은 줄에서 거의 벗어나지 않는 가운데 점들을 뺌 (처음과 끝, 굵기가 바뀌는 점은 남김) */
export function slim(path: Pt[]): Pt[] {
  const n = path.length;
  if (n < 5) return path;
  const out = [path[0]];
  let from = 0;
  for (let i = 1; i < n - 1; i++) {
    const [a, b] = [path[from], path[i + 1]];
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const len = Math.hypot(dx, dy);
    let keep = path[i].width !== a.width;
    // 남긴 점에서 다음 점까지 그은 줄에서, 그 사이 점들이 모두 가까이 있어야 뺄 수 있음 (줄 뒤로 되돌아가는 점도 남김)
    for (let k = from + 1; k <= i && !keep; k++) {
      const [px, py] = [path[k].x - a.x, path[k].y - a.y];
      const along = len === 0 ? 0 : (px * dx + py * dy) / len;
      const off = len === 0 ? Math.hypot(px, py) : Math.abs(px * dy - py * dx) / len;
      keep = off > SLACK || along < -SLACK || along > len + SLACK;
    }
    if (!keep) continue;
    out.push(path[i]);
    from = i;
  }
  out.push(path[n - 1]);
  return out;
}

/** 나눠 둔 도형: 꼭짓점 셋이 한 삼각형. 좌표는 도형 자신의 자리 기준 */
interface Baked {
  length: number;
  xy: Float32Array;
  rgb: Uint32Array;
  /** 투명도 0~255 (도형의 투명도를 곱하기 전) */
  a: Uint8Array;
  box: [number, number, number, number];
}

interface Shape extends Phaser.GameObjects.Graphics {
  /** 나눠 둔 것. 숫자면 아직 나누지 않았고, 그 길이의 명령을 한 번 그렸음 */
  baked?: Baked | number;
}

interface Batch {
  start: number;
  count: number;
}

/** Phaser 그리기 통로에서 쓰는 것만 (형 선언에 없는 것들) */
interface Pipe {
  currentShader: { vertexComponentCount: number };
  vertexViewF32: Float32Array;
  vertexViewU32: Uint32Array;
  vertexCount: number;
  vertexCapacity: number;
  currentBatch: Batch | null;
  currentUnit: number;
  setTexture2D(): number;
  flush(): void;
  batchFillPath: (path: Pt[], ...rest: unknown[]) => void;
  batchStrokePath: (path: Pt[], ...rest: unknown[]) => void;
}

type Draw = (renderer: Phaser.Renderer.WebGL.WebGLRenderer, src: Shape, camera: Phaser.Cameras.Scene2D.Camera, parent?: Phaser.GameObjects.Components.TransformMatrix) => void;

/** 시험할 때 끄고 견주어 봄 */
export const fastShapes = { on: true };

let installed = false;

export function installFastShapes(): void {
  if (installed) return;
  installed = true;
  const Multi = Renderer.WebGL.Pipelines.MultiPipeline.prototype as unknown as Pipe;
  const { batchFillPath, batchStrokePath } = Multi;
  Multi.batchFillPath = function (path, ...rest) {
    batchFillPath.call(this, fastShapes.on ? slim(path) : path, ...rest);
  };
  Multi.batchStrokePath = function (path, ...rest) {
    batchStrokePath.call(this, fastShapes.on ? slim(path) : path, ...rest);
  };

  const proto = GameObjects.Graphics.prototype as unknown as { renderWebGL: Draw; clear(this: Shape): Shape };
  const { renderWebGL: draw, clear } = proto;
  proto.clear = function () {
    this.baked = undefined;
    return clear.call(this);
  };

  const { TransformMatrix } = GameObjects.Components;

  // ─ 나누기: Phaser의 그리기를 그대로 부르되, 삼각형을 화면 대신 여기에 받아 적음
  const xy: number[] = [];
  const rgb: number[] = [];
  const a: number[] = [];
  const note = (x: number, y: number, tint: number) => {
    xy.push(x, y);
    rgb.push(tint & 0xffffff);
    a.push(tint >>> 24);
  };
  const pad = Object.assign(Object.create(Multi) as object, {
    renderer: { pipelines: { set: () => undefined } },
    calcMatrix: new TransformMatrix(),
    fillTint: { TL: 0, TR: 0, BL: 0, BR: 0 },
    strokeTint: { TL: 0, TR: 0, BL: 0, BR: 0 },
    tempTriangle: [0, 1, 2, 3].map(() => ({ x: 0, y: 0, width: 0 })),
    firstQuad: [0, 0, 0, 0, 0],
    prevQuad: [0, 0, 0, 0, 0],
    polygonCache: [],
    batchTri(_o: unknown, x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, _u0: number, _v0: number, _u1: number, _v1: number, tl: number, tr: number, bl: number) {
      note(x0, y0, tl);
      note(x1, y1, tr);
      note(x2, y2, bl);
    },
    batchQuad(_o: unknown, x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, _u0: number, _v0: number, _u1: number, _v1: number, tl: number, tr: number, bl: number, br: number) {
      note(x0, y0, tl);
      note(x1, y1, bl);
      note(x2, y2, br);
      note(x0, y0, tl);
      note(x2, y2, br);
      note(x3, y3, tr);
    },
  });
  const paper = { pipelines: { set: () => pad, preBatch: () => undefined, postBatch: () => undefined } } as unknown as Phaser.Renderer.WebGL.WebGLRenderer;
  const eye = { addToRenderList: () => undefined, alpha: 1, matrix: new TransformMatrix(), scrollX: 0, scrollY: 0 } as unknown as Phaser.Cameras.Scene2D.Camera;
  const bake = (src: Shape): Baked => {
    xy.length = rgb.length = a.length = 0;
    draw(paper, { commandBuffer: src.commandBuffer, alpha: 1, x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, scrollFactorX: 0, scrollFactorY: 0 } as unknown as Shape, eye);
    const box: Baked['box'] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < xy.length; i += 2) {
      box[0] = Math.min(box[0], xy[i]);
      box[1] = Math.min(box[1], xy[i + 1]);
      box[2] = Math.max(box[2], xy[i]);
      box[3] = Math.max(box[3], xy[i + 1]);
    }
    return { length: src.commandBuffer.length, xy: Float32Array.from(xy), rgb: Uint32Array.from(rgb), a: Uint8Array.from(a), box };
  };

  proto.renderWebGL = function (renderer, src, camera, parent) {
    const length = src.commandBuffer.length;
    if (!fastShapes.on || length === 0) return draw(renderer, src, camera, parent);
    let b = src.baked;
    if (typeof b !== 'object' || b.length !== length) {
      // 매 장면 새로 그리는 것(움직이는 그림)은 기억하지 않음: 두 장면 이어서 같을 때만
      if (b !== length) {
        src.baked = length;
        return draw(renderer, src, camera, parent);
      }
      b = src.baked = bake(src);
    }
    camera.addToRenderList(src);
    const pipe = renderer.pipelines.set(src.pipeline as Phaser.Renderer.WebGL.WebGLPipeline, src) as unknown as Pipe;
    if (pipe.currentShader?.vertexComponentCount !== 7) return draw(renderer, src, camera, parent);
    const m = GameObjects.GetCalcMatrix(src, camera, parent as Phaser.GameObjects.Components.TransformMatrix).calc;
    const [ma, mb, mc, md, me, mf] = m.matrix;
    // 화면 밖이면 그만 (따로 만든 그림판에 그리는 중이면 크기가 달라 재지 않음)
    if (!renderer.currentFramebuffer) {
      const [x0, y0, x1, y1] = b.box;
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2;
      const [hw, hh] = [(x1 - x0) / 2, (y1 - y0) / 2];
      const [sx, sy] = [cx * ma + cy * mc + me, cx * mb + cy * md + mf];
      const [rx, ry] = [Math.abs(hw * ma) + Math.abs(hh * mc), Math.abs(hw * mb) + Math.abs(hh * md)];
      if (sx + rx < 0 || sy + ry < 0 || sx - rx > renderer.width || sy - ry > renderer.height) return;
    }
    renderer.pipelines.preBatch(src);
    const alpha = camera.alpha * src.alpha;
    const n = b.rgb.length;
    const { xy: pts, rgb: colors, a: clear8 } = b;
    for (let i = 0; i < n; ) {
      if (pipe.vertexCount + 3 > pipe.vertexCapacity) pipe.flush();
      const unit = pipe.currentBatch ? pipe.currentUnit : pipe.setTexture2D();
      const end = Math.min(n, i + Math.floor((pipe.vertexCapacity - pipe.vertexCount) / 3) * 3);
      const f32 = pipe.vertexViewF32;
      const u32 = pipe.vertexViewU32;
      let o = pipe.vertexCount * 7;
      pipe.vertexCount += end - i;
      for (; i < end; i++, o += 7) {
        const x = pts[i * 2];
        const y = pts[i * 2 + 1];
        f32[o] = x * ma + y * mc + me;
        f32[o + 1] = x * mb + y * md + mf;
        f32[o + 2] = 0;
        f32[o + 3] = 0;
        f32[o + 4] = unit;
        // 2 = 그림을 섞지 않고 색만
        f32[o + 5] = 2;
        u32[o + 6] = (((clear8[i] * alpha) << 24) | colors[i]) >>> 0;
      }
      const batch = pipe.currentBatch!;
      batch.count = pipe.vertexCount - batch.start;
    }
    renderer.pipelines.postBatch(src);
  };
}
