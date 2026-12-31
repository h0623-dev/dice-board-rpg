import type { GameObjects, Input, Scene } from 'phaser';

// 밀어 보는 목록 [제안 2026-12-31]: 모든 화면의 목록이 같은 손맛.
//  - 손을 떼면 민 빠르기대로 미끄러지다 멈춤 (화면 주사율과 상관없이 같은 거리)
//  - 끝을 넘겨 밀면 뻑뻑하게 늘어났다가, 놓으면 제자리로
//  - 미끄러지는 목록을 톡 누르면 멈추기만 하고 그 자리의 것은 눌리지 않음
//  - 움직이는 동안 오른쪽에 얇은 위치 막대 (열 때도 잠깐 보여 더 있다는 것을 알림)
// 목록 안의 단추와 누르는 것은 theme.ts가 알아서 손을 뗄 때, 밀지 않았을 때만 움직임

/** 이만큼은 움직여야 미는 것으로 봄 (그보다 적으면 누름) */
const SLOP = 10;
/** 손 떼기 직전 이만큼(밀리초)의 움직임으로 빠르기를 잼. 시각은 손가락이 움직인 때 (받은 때가 아님) */
const FLICK = 80;
const MAX_SPEED = 7;

export interface Motion {
  at: number;
  /** 픽셀/밀리초 */
  v: number;
}

/** 손을 뗀 뒤 dt밀리초가 지났을 때의 자리와 빠르기 */
export function coast({ at, v }: Motion, max: number, dt: number): Motion {
  const edge = Math.max(0, Math.min(max, at));
  if (at !== edge) {
    // 끝을 넘어간 만큼은 곧 되돌아옴
    const speed = v * Math.exp(-dt / 40);
    const next = edge + (at - edge) * Math.exp(-dt / 90) + speed * dt;
    return Math.abs(next - edge) < 0.5 && Math.abs(speed) < 0.05 ? { at: edge, v: 0 } : { at: next, v: speed };
  }
  const speed = v * Math.exp(-dt / 330);
  return Math.abs(speed) < 0.02 ? { at, v: 0 } : { at: at + ((v + speed) / 2) * dt, v: speed };
}

/** 끝을 넘겨 민 만큼은 뻑뻑하게 (아무리 밀어도 room을 넘지 않음) */
export function stretch(want: number, max: number, room = 130): number {
  const edge = Math.max(0, Math.min(max, want));
  const over = want - edge;
  return edge + (Math.sign(over) * room * Math.abs(over)) / (Math.abs(over) + room * 2);
}

/** 손 떼기 직전의 빠르기 (멈췄다가 떼면 0). 화면이 느려 손가락 자리가 띄엄띄엄 와도 재도록, 가까운 것이 없으면 바로 앞의 것과 견줌 */
export function flick(trail: readonly { t: number; y: number }[], now: number): number {
  const last = trail.at(-1);
  const prev = trail.at(-2);
  // 자리가 오던 간격보다 한참 뒤에 뗐으면 멈췄다가 뗀 것
  if (!last || !prev || now - last.t > Math.max(FLICK, (last.t - prev.t) * 1.6)) return 0;
  const from = trail.find((p) => last.t - p.t <= FLICK && last.t - p.t >= 8) ?? [...trail].reverse().find((p) => last.t - p.t >= 8);
  if (!from) return 0;
  return Math.max(-MAX_SPEED, Math.min(MAX_SPEED, (from.y - last.y) / (last.t - from.t)));
}

interface ScrollerOptions {
  /** 목록이 보이는 자리의 위아래 (화면 좌표). bottom을 빼면 화면 끝까지 */
  top: number;
  bottom?: number;
  /** 밀지 않았을 때 목록의 y */
  base?: number;
  /** 위에 다른 창이 덮여 있으면 밀지 않음. over = 손가락 아래 있는 것들 */
  covered?: (over: GameObjects.GameObject[]) => boolean;
  onMove?: (at: number) => void;
  /** 위치 막대의 깊이 */
  depth?: number;
}

export class Scroller {
  at = 0;
  max = 0;
  /** 이번 손가락은 누름이 아니라 밀기 (또는 미끄러지던 것을 멈춤) */
  moved = false;
  private v = 0;
  private drag: { id: number; y: number; from: number; trail: { t: number; y: number }[] } | null = null;
  private readonly bar: GameObjects.Rectangle;
  private seen = 0;

  constructor(
    private readonly scene: Scene,
    private readonly list: GameObjects.Container,
    private o: ScrollerOptions,
  ) {
    list.setData('scroller', this);
    this.bar = scene.add.rectangle(scene.scale.width - 4, 0, 5, 40, 0xffe2a8, 0.7).setOrigin(1, 0).setDepth(o.depth ?? 9).setAlpha(0);
    const down = (p: Input.Pointer, over: GameObjects.GameObject[]) => {
      if (this.drag) return;
      this.moved = Math.abs(this.v) > 0.25;
      this.v = 0;
      if (p.y > this.o.top && p.y < this.bottom && !this.o.covered?.(over)) this.drag = { id: p.id, y: p.y, from: this.at, trail: [{ t: p.downTime, y: p.y }] };
      else this.moved = false;
    };
    const move = (p: Input.Pointer) => {
      const d = this.drag;
      if (!d || p.id !== d.id) return;
      // 화면 밖에서 손을 떼 알림이 오지 않은 경우
      if (!p.isDown) return void (this.drag = null);
      d.trail.push({ t: p.moveTime, y: p.y });
      if (d.trail.length > 12) d.trail.shift();
      if (!this.moved && Math.abs(p.y - d.y) < SLOP) return;
      this.moved = true;
      this.put(stretch(d.from - (p.y - d.y), this.max));
    };
    const up = (p: Input.Pointer) => {
      const d = this.drag;
      if (!d || p.id !== d.id) return;
      this.drag = null;
      this.v = this.moved ? flick(d.trail, p.upTime) : 0;
    };
    const wheel = (_p: unknown, over: GameObjects.GameObject[], _dx: number, dy: number) => void (!this.o.covered?.(over) && this.set(this.at + dy));
    const flow = (_t: number, dt: number) => this.flow(Math.min(50, dt));
    scene.input.on('pointerdown', down).on('pointermove', move).on('pointerup', up).on('pointerupoutside', up).on('wheel', wheel);
    scene.events.on('update', flow);
    list.once('destroy', () => {
      scene.input.off('pointerdown', down).off('pointermove', move).off('pointerup', up).off('pointerupoutside', up).off('wheel', wheel);
      scene.events.off('update', flow);
      this.bar.destroy();
    });
  }

  private get bottom(): number {
    return this.o.bottom ?? this.scene.scale.height;
  }

  /** 지금 손가락으로 잡고 있는지 */
  get held(): boolean {
    return this.drag !== null;
  }

  /** 목록이 보이는 자리의 위쪽이 바뀜 (머리 줄 높이가 달라질 때) */
  setTop(top: number): void {
    this.o = { ...this.o, top, base: this.o.base === undefined ? undefined : top };
  }

  /** 바로 그 자리로 (미끄러지던 것은 멈춤) */
  set(v: number): void {
    this.v = 0;
    this.put(Math.max(0, Math.min(this.max, v)));
  }

  /** 목록 길이가 바뀜. 보던 자리는 그대로 두고, 넘치면 새 끝으로 */
  resize(max: number): void {
    const was = this.max;
    this.max = Math.max(0, max);
    if (!this.held && this.at > this.max) this.set(this.max);
    else if (this.max !== was) this.show();
  }

  private put(at: number): void {
    const same = at === this.at;
    this.at = at;
    this.list.setY((this.o.base ?? 0) - at);
    this.o.onMove?.(at);
    if (!same) this.show();
  }

  private flow(dt: number): void {
    if (!this.held && (this.v !== 0 || this.at < 0 || this.at > this.max)) {
      const next = coast({ at: this.at, v: this.v }, this.max, dt);
      this.v = next.v;
      this.put(next.at);
    }
    if (this.bar.alpha > 0 && !this.held && (this.seen -= dt) < 0) this.bar.setAlpha(Math.max(0, this.bar.alpha - dt / 260));
  }

  /** 위치 막대를 새 자리에 */
  private show(): void {
    if (this.max < 24) return void this.bar.setAlpha(0);
    const view = this.bottom - this.o.top;
    const full = Math.max(56, (view * view) / (view + this.max));
    const over = Math.max(0, -this.at, this.at - this.max);
    const h = Math.max(24, full - over);
    const t = Math.max(0, Math.min(1, this.at / this.max));
    this.bar.setPosition(this.scene.scale.width - 4, this.o.top + 4 + (view - 8 - h) * t).setSize(5, h).setAlpha(1);
    this.seen = 900;
  }
}
