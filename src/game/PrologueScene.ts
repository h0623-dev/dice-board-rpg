import { GameObjects, Scene } from 'phaser';
import { NAME_MAX, PROLOGUE, SEAT_NAMES, cleanName, withName } from '../rules';
import { ASSET_URLS, FIRST_LOOK, assetId } from './assets';
import { onBack } from './backKey';
import { fetchBattleArt } from './battleArt';
import { calm } from './calm';
import { embers, glow } from './field/BattleBackdrop';
import { loadFonts } from './fonts';
import { cameByLink } from './net';
import { loadLessonDone, loadSave, storeSave } from './save';
import { textInput, type TextField } from './textInput';
import { COLOR, button, onPress, text } from './theme';

/** 이름을 적은 뒤 배우기를 권할지 [제안 2026-12-31]: 아직 안 배웠고 판을 거의 안 둔 사람. 초대·공유 주소로 왔으면 그 일이 먼저 */
export const offersLesson = (lessonDone: boolean, games: number, byLink: boolean): boolean => !lessonDone && games < 3 && !byLink;

/**
 * 프롤로그 [제안: 기획서 2-4절, 장면 연출 2026-12-31]: 처음 실행할 때 4장면(그림 + 글귀 2줄)을 누를 때마다 넘기고,
 * 마지막에 소환사 이름을 적음. 이름은 대기방 첫 자리와 빠른 시작의 내 이름이 됨. 그다음 배우기를 권함.
 * 그림은 천천히 다가가고, 장면이 바뀔 때 앞 그림 위로 겹쳐 나타남.
 * 그림이 아직 안 왔으면 타이틀 그림을 어둡게 깔고, 오는 대로 바꿔 줌.
 */
export class PrologueScene extends Scene {
  private page = 0;
  private art!: GameObjects.Container;
  private layer!: GameObjects.Container;
  private lines: GameObjects.Text[] = [];
  private nameField: TextField | null = null;

  constructor() {
    super('prologue');
  }

  create(): void {
    this.page = 0;
    this.lines = [];
    this.nameField = null;
    const { width: W, height: H } = this.scale;
    this.add.rectangle(0, 0, W, H, COLOR.bg).setOrigin(0);
    this.art = this.add.container(0, 0);
    // 그림 넷은 이 화면에서만 메모리에 둠. 처음 실행이면 BootScene이 가장 먼저 받고 있음
    const arts = PROLOGUE.map((p) => p.art);
    if (loadSave().prologueSeen) void fetchBattleArt(this, arts);
    this.events.once('shutdown', () => arts.forEach((id) => this.textures.exists(id) && this.textures.remove(id)));
    if (!calm()) embers(this, 0, W, H * 0.3, H);
    // 아래 글 자리로 갈수록 어둡게
    const g = this.add.graphics();
    g.fillGradientStyle(0x0c0705, 0x0c0705, 0x0c0705, 0x0c0705, 0, 0, 0.94, 0.94).fillRect(0, H * 0.46, W, H * 0.24);
    g.fillStyle(0x0c0705, 0.94).fillRect(0, H * 0.7, W, H * 0.3);
    this.layer = this.add.container(0, 0);
    onBack(this, () => this.page > 0 && this.layer.length > 0 && this.goTo(this.page - 1));
    // 글꼴과 첫 그림을 잠깐 기다림 (받기 전에 그리면 기본 글꼴로 굳음). 늦으면 온 것만으로 시작
    const first = PROLOGUE[0].art;
    const art = this.textures.exists(first) || !ASSET_URLS.has(first) ? Promise.resolve() : new Promise<void>((done) => (this.textures.once(`addtexture-${first}`, () => done()), setTimeout(done, 3000)));
    void Promise.all([loadFonts(), art]).then(() => {
      if (!this.scene.isActive()) return;
      this.show();
      this.game.events.emit(FIRST_LOOK);
    });
  }

  /** 뒤 그림: 앞 장면 위로 겹쳐 나타나 천천히 다가감. 아직 안 온 그림은 오는 대로 바꿈 */
  private showArt(): void {
    const { width: W, height: H } = this.scale;
    const page = this.page;
    const want = PROLOGUE[page].art;
    const has = this.textures.exists(want);
    const key = has ? want : this.textures.exists(assetId.keyArt) ? assetId.keyArt : null;
    const old = [...this.art.list] as GameObjects.Image[];
    if (key) {
      const img = this.add.image(W / 2, H / 2, key).setAlpha(old.length ? 0 : 1);
      const s = Math.max(W / img.width, H / img.height);
      img.setScale(s);
      if (!has) img.setTint(0x6a6068);
      this.art.add(img);
      this.tweens.add({ targets: img, alpha: 1, duration: 700, onComplete: () => old.forEach((o) => o.destroy()) });
      // 장면마다 다른 쪽으로 천천히
      if (!calm()) this.tweens.add({ targets: img, scale: s * 1.12, x: W / 2 + (page % 2 ? -1 : 1) * W * 0.03, y: H / 2 + H * 0.02, duration: 16000, ease: 'Sine.easeOut' });
    }
    if (!has) {
      const ev = `addtexture-${want}`;
      const swap = () => this.page === page && this.scene.isActive() && this.showArt();
      this.textures.once(ev, swap);
      this.events.once('shutdown', () => this.textures.off(ev, swap));
    }
  }

  private show(): void {
    const { width: W, height: H } = this.scale;
    this.layer.removeAll(true);
    this.nameField = null;
    this.showArt();
    const last = this.page === PROLOGUE.length - 1;
    const top = H * (last ? 0.62 : 0.755);
    let y = top;
    this.lines = PROLOGUE[this.page].lines.map((l, i) => {
      const t = text(this, W / 2, y + 14, l, 30, i ? '#ffe2a8' : '#ffffff', { align: 'center', fontStyle: '700', wordWrap: { width: W - 90 }, lineSpacing: 6, stroke: '#0c0705', strokeThickness: 6 }).setOrigin(0.5, 0).setAlpha(0);
      this.tweens.add({ targets: t, alpha: 1, y, delay: 250 + i * 900, duration: 600, ease: 'Sine.easeOut' });
      y += t.height + 22;
      return t;
    });
    this.layer.add(this.lines);
    // 쪽 표시: 작은 등불 넷
    const g = this.add.graphics();
    PROLOGUE.forEach((_, i) => {
      const x = W / 2 + (i - (PROLOGUE.length - 1) / 2) * 34;
      if (i <= this.page) g.fillStyle(0xffb44a, 0.3).fillCircle(x, 40, 14).fillStyle(0xffd98a, 1).fillCircle(x, 40, 7);
      else g.fillStyle(0x000000, 0.45).fillCircle(x, 40, 7).lineStyle(2, 0xc9a24a, 0.7).strokeCircle(x, 40, 7);
    });
    this.layer.add(g);
    if (last) return this.nameForm(y + 14);
    const hit = this.add.rectangle(0, 0, W, H, 0x000000, 0).setOrigin(0).setInteractive();
    onPress(hit, () => this.next());
    this.layer.add(hit);
    this.layer.add(button(this, W - 150, 14, '건너뛰기', () => this.goTo(PROLOGUE.length - 1), { w: 138, h: 52, size: 19, align: 'center', color: COLOR.subtle }));
    this.layer.add(text(this, W / 2, H - 46, '화면을 누르면 다음', 20, COLOR.muted, { fontStyle: '600' }).setOrigin(0.5));
  }

  /** 글이 아직 나오는 중이면 먼저 다 보여 주고, 다 나왔으면 다음 장면 */
  private next(): void {
    if (this.lines.every((t) => t.alpha >= 1)) return this.goTo(this.page + 1);
    for (const t of this.lines) {
      for (const w of this.tweens.getTweensOf(t)) w.complete();
      t.setAlpha(1);
    }
  }

  private goTo(page: number): void {
    this.page = Math.min(page, PROLOGUE.length - 1);
    this.show();
  }

  /** 마지막 장면: 이름 칸 + 적기 */
  private nameForm(y: number): void {
    const W = this.scale.width;
    this.nameField = textInput(this, W / 2 - 230, y, 460, 72, {
      value: loadSave().name || SEAT_NAMES[0],
      max: NAME_MAX,
      placeholder: '이름 (8자까지)',
      label: '소환사 이름',
      size: 32,
      bold: true,
      center: true,
      fill: 0xfff3d6,
      stroke: COLOR.brass,
      onEnter: () => this.finish(),
    });
    this.layer.add(this.nameField);
    this.layer.add(button(this, W / 2 - 230, y + 92, '연대기에 적기', () => this.finish(), { w: 460, h: 84, size: 32, align: 'center' }));
  }

  private finish(): void {
    const raw = this.nameField?.field.value ?? '';
    if (!cleanName(raw)) {
      this.nameField?.field.focus();
      return;
    }
    const save = withName(loadSave(), raw);
    storeSave(save);
    if (offersLesson(loadLessonDone(), save.games, cameByLink())) this.welcome(save.name);
    else this.scene.start('title');
  }

  /** 이름을 적은 뒤 [제안 2026-12-31]: 배우며 시작할지 고름. 큰 단추는 배우기 하나 */
  private welcome(name: string): void {
    const { width: W, height: H } = this.scale;
    this.layer.removeAll(true);
    this.nameField = null;
    const y = H * 0.62;
    this.layer.add(glow(this, W / 2, y + 10, 760, 300, 0xffb040, 0.45));
    const hello = text(this, W / 2, y, `${name} 님, 어서 오세요`, 44, COLOR.gold, { fontStyle: '900', stroke: '#160a08', strokeThickness: 8 }).setOrigin(0.5);
    this.layer.add(hello);
    this.tweens.add({ targets: hello, scale: { from: 0.7, to: 1 }, alpha: { from: 0, to: 1 }, duration: 420, ease: 'Back.easeOut' });
    this.layer.add(text(this, W / 2, y + 58, '주사위를 굴려 첫 등불 탑으로. 한 판을 두며 배워 볼까요?', 23, '#ffffff', { fontStyle: '700', stroke: '#160a08', strokeThickness: 5 }).setOrigin(0.5));
    this.layer.add(button(this, W / 2 - 280, y + 110, '배우며 시작하기 · 3분', () => this.scene.start('title', { lesson: true }), { w: 560, h: 100, size: 36, align: 'center' }));
    this.layer.add(button(this, W / 2 - 280, y + 226, '먼저 둘러보기', () => this.scene.start('title'), { w: 560, h: 64, size: 24, align: 'center', color: COLOR.subtle }));
  }
}
