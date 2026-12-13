import { GameObjects, Scene } from 'phaser';
import { NAME_MAX, PROLOGUE, SEAT_NAMES, cleanName, withName } from '../rules';
import { assetId } from './assets';
import { loadSave, storeSave } from './save';
import { COLOR, button, text } from './theme';

/**
 * 프롤로그 [제안: 기획서 2-4절]: 처음 실행할 때 4장면(그림 + 글귀 2줄)을 누를 때마다 넘기고,
 * 마지막에 소환사 이름을 적음. 이름은 대기방 첫 자리와 빠른 시작의 내 이름이 됨.
 * 그림이 아직 없으면 타이틀 그림을 어둡게 깔고 글만.
 */
export class PrologueScene extends Scene {
  private page = 0;
  private layer!: GameObjects.Container;
  private input0: HTMLInputElement | null = null;

  constructor() {
    super('prologue');
  }

  create(): void {
    this.page = 0;
    this.layer = this.add.container(0, 0);
    this.events.once('shutdown', () => this.removeInput());
    this.scale.on('resize', this.placeInput, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.placeInput, this));
    this.show();
  }

  private show(): void {
    const { width: W, height: H } = this.scale;
    this.layer.removeAll(true);
    const scene = PROLOGUE[this.page];
    const key = this.textures.exists(scene.art) ? scene.art : this.textures.exists(assetId.keyArt) ? assetId.keyArt : null;
    if (key) {
      const img = this.add.image(W / 2, H / 2, key);
      img.setScale(Math.max(W / img.width, H / img.height));
      this.layer.add(img);
      if (key !== scene.art) this.layer.add(this.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0));
    } else this.layer.add(this.add.rectangle(0, 0, W, H, COLOR.bg).setOrigin(0));
    // 아래 글 자리: 어두운 띠
    this.layer.add(this.add.rectangle(0, H * 0.66, W, H * 0.34, 0x0c0705, 0.78).setOrigin(0));
    const last = this.page === PROLOGUE.length - 1;
    const lines = scene.lines.map((l, i) =>
      text(this, W / 2, H * 0.7 + i * 50, l, 22, COLOR.ink, { align: 'center', wordWrap: { width: W - 60 }, stroke: '#000000', strokeThickness: 4 }).setOrigin(0.5, 0).setAlpha(0),
    );
    this.layer.add(lines);
    lines.forEach((t, i) => this.tweens.add({ targets: t, alpha: 1, delay: 200 + i * 600, duration: 500 }));
    // 쪽 표시 · 건너뛰기
    this.layer.add(text(this, 20, 34, `${this.page + 1} / ${PROLOGUE.length}`, 18, COLOR.muted).setOrigin(0, 0.5));
    if (!last) {
      this.layer.add(button(this, W - 150, 10, '건너뛰기', () => this.goTo(PROLOGUE.length - 1), { w: 138, h: 50, size: 18, align: 'center', color: COLOR.subtle }));
      const hit = this.add.rectangle(0, 70, W, H - 70, 0x000000, 0).setOrigin(0).setInteractive();
      hit.on('pointerup', () => this.goTo(this.page + 1));
      this.layer.add(hit);
      this.layer.add(text(this, W / 2, H - 50, '누르면 다음', 18, COLOR.muted).setOrigin(0.5));
    } else {
      this.nameForm();
    }
  }

  private goTo(page: number): void {
    this.page = Math.min(page, PROLOGUE.length - 1);
    this.show();
  }

  /** 마지막 장면: 이름 칸 + 적기 */
  private nameForm(): void {
    const { width: W, height: H } = this.scale;
    const save = loadSave();
    const y = H * 0.7 + 120;
    this.layer.add(this.add.rectangle(W / 2 - 220, y, 440, 64, 0xfff3d6).setOrigin(0).setStrokeStyle(3, COLOR.brass));
    this.layer.add(button(this, W / 2 - 160, y + 84, '연대기에 적기', () => this.finish(), { w: 320, h: 64, size: 24, align: 'center' }));
    this.makeInput(save.name || SEAT_NAMES[0]);
    this.formY = y;
    this.placeInput();
  }

  private formY = 0;

  /** 글자 입력은 휴대폰 자판이 뜨도록 진짜 입력 칸을 캔버스 위에 겹침 */
  private makeInput(value: string): void {
    this.removeInput();
    const el = document.createElement('input');
    el.type = 'text';
    el.maxLength = NAME_MAX;
    el.value = value;
    el.setAttribute('aria-label', '소환사 이름');
    el.placeholder = '이름 (8자까지)';
    Object.assign(el.style, {
      position: 'fixed',
      border: 'none',
      background: 'transparent',
      color: '#2a1608',
      textAlign: 'center',
      fontFamily: 'Pretendard, sans-serif',
      fontWeight: '700',
      outline: 'none',
      zIndex: '10',
    } satisfies Partial<CSSStyleDeclaration>);
    el.addEventListener('keydown', (e) => e.key === 'Enter' && this.finish());
    document.body.appendChild(el);
    this.input0 = el;
  }

  private placeInput(): void {
    const el = this.input0;
    if (!el) return;
    const r = this.game.canvas.getBoundingClientRect();
    const s = r.width / this.scale.width;
    const W = this.scale.width;
    Object.assign(el.style, {
      left: `${r.left + (W / 2 - 210) * s}px`,
      top: `${r.top + (this.formY + 6) * s}px`,
      width: `${420 * s}px`,
      height: `${52 * s}px`,
      fontSize: `${Math.max(16, 28 * s)}px`,
    });
  }

  private removeInput(): void {
    this.input0?.remove();
    this.input0 = null;
  }

  private finish(): void {
    const raw = this.input0?.value ?? '';
    if (!cleanName(raw)) {
      this.input0?.focus();
      return;
    }
    storeSave(withName(loadSave(), raw));
    this.removeInput();
    this.scene.start('title');
  }
}
