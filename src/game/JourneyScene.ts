import { GameObjects, Scene } from 'phaser';
import { BOT_LEVEL_NAMES, CHAPTERS, JOURNEY, chessman, foeUnits, formationProblems, goalTexts, journeyConfig, journeyRoom, mapById, openStages, starCount, totalStars, type JourneyStage, type UnitConfig } from '../rules';
import { assetId } from './assets';
import { onBack } from './backKey';
import { leather } from './chrome';
import type { FieldData } from './FieldScene';
import { mapPreview } from './mapPreview';
import { keepMyTeam, myTeam } from './myTeam';
import { ONLINE_UNITS_KEY } from './net';
import { chessmanFace, coverImage } from './portrait';
import { loadLobby, loadSave } from './save';
import { ATTR_COLORS, COLOR, button, fitText, onPress, text } from './theme';

const COLS = 3;
const ROWS = Math.ceil(JOURNEY.length / COLS);
const TOP = 132;
const FOOT = 124;
const CARD_W = 206;

/**
 * 원정길 [제안 2026-12-29]: 열두 구간을 아래에서 위로 굽이굽이 올라가 첫 등불 탑에 닿는 길. 구간을 누르면 상대·목표·내 편성을 보고 출발.
 * 규칙과 등유는 보통 판과 같고, 별은 내 연대기 기록에 남음
 */
export class JourneyScene extends Scene {
  private panel: GameObjects.Container | null = null;

  constructor() {
    super('journey');
  }

  create(data?: { open?: string }): void {
    const { width: W, height: H } = this.scale;
    this.panel = null;
    const log = loadSave().journey;
    const open = openStages(log);
    leather(this, 0, 0, W, H);
    this.add.rectangle(0, 0, W, 84, 0x000000, 0.25).setOrigin(0);
    button(this, 10, 16, '◀ 처음', () => this.scene.start('title'), { w: 110, h: 52, color: COLOR.subtle, align: 'center', size: 18 });
    text(this, 138, 42, '원정길', 34, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5);
    text(this, W - 20, 42, `★ ${totalStars(log)}/${JOURNEY.length * 3}`, 28, COLOR.gold, { fontStyle: 'bold' }).setOrigin(1, 0.5);
    fitText(text(this, W / 2, 106, '아래에서 위로, 이기면 다음 구간이 열려요. 구간마다 별이 셋이에요', 18, COLOR.muted).setOrigin(0.5), W - 40);
    onBack(this, () => this.scene.start('title'));

    // 길: 1번이 왼쪽 아래, 줄마다 방향을 바꿔 올라감
    const rowH = (H - TOP - FOOT) / ROWS;
    const gap = (W - COLS * CARD_W) / (COLS + 1);
    const at = (i: number) => {
      const row = Math.floor(i / COLS);
      const k = i % COLS;
      const col = row % 2 ? COLS - 1 - k : k;
      return { x: gap + col * (CARD_W + gap) + CARD_W / 2, y: H - FOOT - rowH * (row + 0.5) };
    };
    const g = this.add.graphics();
    for (let i = 1; i < JOURNEY.length; i++) {
      const [a, b] = [at(i - 1), at(i)];
      const lit = i < open;
      const steps = Math.max(3, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 18));
      for (let k = 0; k <= steps; k++) g.fillStyle(lit ? COLOR.goldN : 0x6a5a48, lit ? 1 : 0.6).fillCircle(a.x + ((b.x - a.x) * k) / steps, a.y + ((b.y - a.y) * k) / steps, lit ? 5 : 4);
    }
    const cardH = Math.min(rowH - 26, 250);
    JOURNEY.forEach((stage, i) => this.stageCard(stage, i, at(i).x, at(i).y, cardH, i < open, i === open - 1 && starCount(log?.[stage.id]?.stars ?? 0) === 0));

    // 아래 큰 단추: 지금 갈 구간 (다 이겼으면 별이 덜 찬 첫 구간)
    const last = JOURNEY[open - 1];
    const cleared = ((log?.[last.id]?.stars ?? 0) & 1) === 1;
    const rest = cleared ? JOURNEY.find((x) => (log?.[x.id]?.stars ?? 0) !== 7) : last;
    const n = rest ? JOURNEY.indexOf(rest) + 1 : 0;
    if (rest) button(this, 20, H - 100, `${cleared ? '별 마저 모으기 · ' : ''}${n}구간 「${rest.title}」 ▶`, () => this.openStage(rest), { w: W - 40, h: 80, size: 26, align: 'center' });
    else text(this, W / 2, H - 60, '모든 별을 모았어요! 첫 등불 탑이 환하게 빛나요', 22, COLOR.gold, { fontStyle: 'bold' }).setOrigin(0.5);

    // 편성 화면에서 돌아왔으면 그 편성을 받아 구간 창을 다시 엶
    const units = this.registry.get(ONLINE_UNITS_KEY) as UnitConfig[] | undefined;
    if (units && this.registry.get('journey-edit')) {
      keepMyTeam(this, units);
      this.registry.remove(ONLINE_UNITS_KEY);
    }
    const back = (this.registry.get('journey-edit') as string | undefined) ?? data?.open;
    this.registry.remove('journey-edit');
    if (data) data.open = undefined;
    const target = JOURNEY.findIndex((x) => x.id === back);
    if (target >= 0 && target < open) this.openStage(JOURNEY[target]);
  }

  private stageCard(stage: JourneyStage, i: number, cx: number, cy: number, h: number, open: boolean, now: boolean): void {
    const x = cx - CARD_W / 2;
    const y = cy - h / 2;
    const stars = loadSave().journey?.[stage.id]?.stars ?? 0;
    const won = (stars & 1) === 1;
    if (now) {
      const glow = this.add.rectangle(cx, cy, CARD_W + 14, h + 14, COLOR.goldN, 0.35);
      this.tweens.add({ targets: glow, alpha: 0.25, duration: 700, yoyo: true, repeat: -1 });
    }
    const box = this.add.rectangle(x, y, CARD_W, h, 0x2a1c10).setOrigin(0).setStrokeStyle(now ? 4 : won ? 3 : 2, open ? COLOR.goldN : COLOR.line);
    const artH = h - 78;
    const key = assetId.map(stage.mapId);
    if (this.textures.exists(key)) coverImage(this, key, x + 4, y + 4, CARD_W - 8, artH, 0.45).setAlpha(open ? 1 : 0.3);
    this.add.circle(x + 28, y + 28, 20, open ? 0x8a3a1c : 0x3a3028).setStrokeStyle(2, open ? COLOR.goldN : COLOR.line);
    text(this, x + 28, y + 28, `${i + 1}`, 21, open ? '#ffffff' : COLOR.muted, { fontStyle: 'bold' }).setOrigin(0.5);
    if (!open) text(this, cx, y + artH / 2 + 8, '잠김', 24, COLOR.muted, { fontStyle: 'bold', stroke: '#1a100a', strokeThickness: 5 }).setOrigin(0.5);
    fitText(text(this, cx, y + artH + 24, stage.title, 20, open ? COLOR.ink : COLOR.muted, { fontStyle: 'bold' }).setOrigin(0.5), CARD_W - 14);
    [0, 1, 2].forEach((k) => text(this, cx + (k - 1) * 34, y + artH + 54, '★', 26, stars & (1 << k) ? '#ffd257' : '#5a4a3a', { stroke: '#1a100a', strokeThickness: 3 }).setOrigin(0.5));
    // 테두리가 그림 위로 오게
    this.children.bringToTop(this.add.rectangle(x, y, CARD_W, h).setOrigin(0).setStrokeStyle(now ? 4 : won ? 3 : 2, open ? COLOR.goldN : COLOR.line));
    onPress(box.setInteractive({ useHandCursor: true }), () => (open ? this.openStage(stage) : this.note(`앞 구간을 이기면 열려요 · ${openStages(loadSave().journey)}구간부터 차례로`)));
  }

  private note(msg: string): void {
    const t = fitText(text(this, this.scale.width / 2, this.scale.height - 132, msg, 19, COLOR.ink, { backgroundColor: '#1a1410', padding: { x: 14, y: 10 } }).setOrigin(0.5).setDepth(50), this.scale.width - 40);
    this.tweens.add({ targets: t, alpha: 0, delay: 2000, duration: 400, onComplete: () => t.destroy() });
  }

  /** 구간 창: 이야기 · 맵 · 상대 · 별 셋 · 내 편성 · 출발 */
  private openStage(stage: JourneyStage): void {
    this.panel?.destroy();
    const { width: W, height: H } = this.scale;
    const no = JOURNEY.indexOf(stage) + 1;
    const rec = loadSave().journey?.[stage.id];
    const mine = myTeam(this);
    const L = 40;
    const inner = W - L * 2;
    const face = 58;
    const h = 608 + stage.foes.length * 92 + (stage.hint ? 34 : 0);
    const top = Math.max(10, (H - h) / 2);
    const shade = this.add.rectangle(0, 0, W, H, 0x000000, 0.68).setOrigin(0).setInteractive();
    const c = this.add.container(0, 0, [shade, this.add.rectangle(W / 2, top + h / 2, W - 28, h, 0x24170e).setStrokeStyle(3, COLOR.goldN).setInteractive()]).setDepth(900);
    this.panel = c;
    const close = () => {
      c.destroy();
      this.panel = null;
    };
    shade.on('pointerdown', close);
    const put = <T extends GameObjects.GameObject>(o: T): T => (c.add(o), o);
    put(fitText(text(this, L, top + 40, `${no}구간 · ${stage.title}`, 30, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5), inner - 120));
    put(button(this, W - 136, top + 16, '닫기', close, { w: 100, h: 48, size: 19, align: 'center', color: COLOR.subtle }));
    put(text(this, L, top + 78, stage.line, 20, COLOR.ink, { lineSpacing: 5, wordWrap: { width: inner, useAdvancedWrap: true } }));
    let y = top + 146;
    const map = mapById(stage.mapId);
    put(fitText(text(this, L, y + 24, `${map.name} · ${CHAPTERS[map.id]?.title ?? ''}`, 19, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0, 0.5), inner - 150));
    put(button(this, W - L - 130, y, '맵 보기', () => mapPreview(this, map), { w: 130, h: 48, size: 18, align: 'center', color: COLOR.subtle }));
    y += 62;
    const how = [`봇 실력 · ${BOT_LEVEL_NAMES[stage.bot]}`, ...(stage.noBattle ? ['서로 싸우지 않음'] : []), ...(stage.foes.some((f) => f.ally) ? ['둘이 한편 2:2'] : [])];
    put(text(this, L, y + 12, `상대   ${how.join(' · ')}`, 19, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0, 0.5));
    y += 30;
    for (const f of stage.foes) {
      put(this.add.rectangle(L, y, inner, 84, f.ally ? 0x1f4a34 : 0x000000, f.ally ? 0.7 : 0.28).setOrigin(0));
      put(fitText(text(this, L + 14, y + (f.ally ? 30 : 42), f.name, 21, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5), 200));
      if (f.ally) put(text(this, L + 14, y + 58, '우리 편', 17, '#8fe0a0', { fontStyle: 'bold' }).setOrigin(0, 0.5));
      this.faces(foeUnits(f), L + 226, y + 13, face, inner - 240).forEach(put);
      y += 92;
    }
    if (stage.hint) {
      put(fitText(text(this, L, y + 12, `귀띔 · ${stage.hint}`, 18, '#9cd8ff', { fontStyle: 'bold' }).setOrigin(0, 0.5), inner));
      y += 34;
    }
    y += 6;
    // 별 셋: 판마다 따로 모아도 됨
    goalTexts(stage).forEach((goal, k) => {
      const got = ((rec?.stars ?? 0) >> k) & 1;
      put(text(this, L + 16, y + 18, '★', 28, got ? '#ffd257' : '#6a5a48', { stroke: '#1a100a', strokeThickness: 3 }).setOrigin(0.5));
      put(text(this, L + 44, y + 18, goal, 21, got ? COLOR.gold : COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5));
      y += 38;
    });
    const tried = rec ? `${rec.tries}번 해 봄${rec.turns ? ` · 가장 빠르게 ${rec.turns}턴` : ''}` : '별은 모두 이긴 판에서만 얻어요. 여러 판에 나누어 모아도 돼요';
    put(text(this, L, y + 14, tried, 17, COLOR.muted).setOrigin(0, 0.5));
    y += 40;
    put(this.add.rectangle(L, y, inner, 92, 0x3a2a14, 0.8).setOrigin(0).setStrokeStyle(2, COLOR.brass));
    put(text(this, L + 14, y + 30, '내 편성', 20, COLOR.gold, { fontStyle: 'bold' }).setOrigin(0, 0.5));
    put(text(this, L + 14, y + 62, `${mine.reduce((n, u) => n + u.members.length, 0)}장 · 팀 ${mine.length}`, 17, COLOR.muted).setOrigin(0, 0.5));
    this.faces(mine, L + 128, y + 17, face, inner - 128 - 150).forEach(put);
    put(button(this, W - L - 128, y + 18, '바꾸기', () => this.editTeam(stage, mine), { w: 116, h: 56, size: 20, align: 'center' }));
    y += 104;
    const bad = formationProblems(mine, null).length > 0;
    put(button(this, L, y, bad ? '편성을 고쳐 주세요' : '출발!', () => this.go(stage, mine), { w: inner, h: 80, size: 32, align: 'center', disabled: bad }));
  }

  /** 팀마다 얼굴을 붙이고 팀 사이는 띄움. 폭을 넘으면 함께 줄임 */
  private faces(units: UnitConfig[], x: number, y: number, size: number, width: number): GameObjects.GameObject[] {
    const count = units.reduce((n, u) => n + u.members.length, 0);
    const need = count * (size + 4) + (units.length - 1) * 10;
    const s = need > width ? Math.floor((width - (units.length - 1) * 10) / count) - 4 : size;
    let at = x;
    const out: GameObjects.GameObject[] = [];
    for (const u of units) {
      for (const m of u.members) {
        out.push(...chessmanFace(this, m.chessman, at, y + (size - s) / 2, s, ATTR_COLORS[chessman(m.chessman).attribute]));
        at += s + 4;
      }
      at += 10;
    }
    return out;
  }

  /** 편성 화면을 빌려 씀 (시험과 센 편성 찾기도 이 구간의 맵으로) */
  private editTeam(stage: JourneyStage, units: UnitConfig[]): void {
    this.registry.set('journey-edit', stage.id);
    this.scene.start('lobby', { editFor: { units, cap: null, settings: journeyRoom(stage), name: loadSave().name || '나', back: 'journey' } });
  }

  private go(stage: JourneyStage, units: UnitConfig[]): void {
    keepMyTeam(this, units);
    const seed = Date.now() % 1_000_000_000;
    const { config, humans } = journeyConfig(stage, { name: loadSave().name || '나', units }, seed);
    this.scene.start('field', { humans, seed, config, turnTime: loadLobby(seed)?.room.turnTime ?? null, botLevel: stage.bot, journey: stage.id } satisfies FieldData);
  }
}
