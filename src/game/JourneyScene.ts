import { GameObjects, Input, Scene } from 'phaser';
import { BOT_LEVEL_NAMES, JOURNEY, chessman, foeUnits, formationProblems, goalTexts, STORY, journeyConfig, journeyRoom, mapById, openStages, tellStages, totalStars, untold, type JourneyLog, type JourneyStage, type UnitConfig } from '../rules';
import { assetId } from './assets';
import { onBack } from './backKey';
import { facePlace, type CardGet } from './bigCard';
import { calm } from './calm';
import { embers, glow } from './field/BattleBackdrop';
import type { FieldData } from './FieldScene';
import { mapPreview } from './mapPreview';
import { keepMyTeam, myTeam } from './myTeam';
import { ONLINE_UNITS_KEY } from './net';
import { trailLayout, trailSpot } from './layout';
import { chessmanFace, faceTexture } from './portrait';
import { loadLobby, loadSave, storeSave } from './save';
import { sfx } from './sfx';
import type { StoryData } from './StoryScene';
import { ATTR_COLORS, COLOR, button, fitText, onPress, text } from './theme';

/** 지도에서 구간 표지의 반지름 */
const NODE_R = 38;

/**
 * 원정길 [제안 2026-12-29, 지도 화면 2026-12-31]: 국경 숲에서 첫 등불 탑까지 이어진 지도를 밀어 올리며 열두 구간을 지남.
 * 지나온 곳은 등불로 밝고 앞길은 어둠에 잠겨 있음. 처음 출발할 때와 처음 이긴 뒤에 이야기가 나오고, 이기면 동료가 합류함.
 * 규칙과 등유는 보통 판과 같고, 별은 내 연대기 기록에 남음
 */
export class JourneyScene extends Scene {
  private panel: GameObjects.Container | null = null;
  private map!: GameObjects.Container;
  private lay!: ReturnType<typeof trailLayout>;
  /** 지도를 민 거리 (0 = 맨 위 탑, 최대 = 맨 아래 국경) */
  private scroll = 0;
  private drag: { y: number; from: number; moved: boolean; v: number } | null = null;
  private glide = 0;

  constructor() {
    super('journey');
  }

  create(data?: { open?: string; walk?: string }): void {
    if (this.tellPending()) return;
    const { width: W, height: H } = this.scale;
    this.panel = null;
    this.drag = null;
    this.glide = 0;
    const log = loadSave().journey;
    const open = openStages(log);
    const lay = (this.lay = trailLayout(H, W));
    const here = open - 1;
    this.map = this.add.container(0, 0);
    this.drawMap(open, here);
    this.drawFrame(log, open);
    onBack(this, () => this.scene.start('title'));

    // 방금 이긴 구간에서 다음 구간으로 말이 걸어감
    const from = data?.walk ? JOURNEY.findIndex((x) => x.id === data.walk) : -1;
    const token = this.token();
    const stand = (i: number) => {
      const p = trailSpot(i, lay);
      return { x: p.x + (p.x > W / 2 ? -1 : 1) * (NODE_R + 34), y: p.y + 16 };
    };
    const walk = from >= 0 && here === from + 1;
    token.setPosition(stand(walk ? from : here).x, stand(walk ? from : here).y);
    this.setScroll(this.centerOn(walk ? from : here));
    if (walk) {
      const to = stand(here);
      const o = { s: this.scroll };
      this.tweens.add({ targets: o, s: this.centerOn(here), delay: 500, duration: 1300, ease: 'Sine.easeInOut', onUpdate: () => !this.drag && this.setScroll(o.s) });
      this.tweens.add({ targets: token, x: to.x, delay: 500, duration: 1300, ease: 'Sine.easeInOut', onUpdate: (tw) => (token.y = stand(from).y + (to.y - stand(from).y) * tw.progress - Math.abs(Math.sin(tw.progress * Math.PI * 5)) * 16), onComplete: () => sfx.slam(this, 0.4) });
      [0, 1, 2, 3, 4].forEach((k) => this.time.delayedCall(500 + k * 260, () => sfx.step(this, k)));
    }
    if (data) data.walk = undefined;

    this.input.on('pointerdown', (p: Input.Pointer) => {
      if (this.panel || p.y < lay.top || p.y > H - lay.foot) return;
      this.glide = 0;
      this.drag = { y: p.y, from: this.scroll, moved: false, v: 0 };
    });
    this.input.on('pointermove', (p: Input.Pointer) => {
      const d = this.drag;
      if (!d || !p.isDown) return;
      if (!d.moved && Math.abs(p.y - d.y) < 10) return;
      d.moved = true;
      const was = this.scroll;
      this.setScroll(d.from - (p.y - d.y));
      d.v = d.v * 0.6 + (this.scroll - was) * 0.4;
    });
    this.input.on('pointerup', () => {
      const d = this.drag;
      if (d?.moved) this.glide = d.v;
      this.time.delayedCall(0, () => (this.drag = null));
    });
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => !this.panel && this.setScroll(this.scroll + dy));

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
    if (!walk && target >= 0 && target < open) this.openStage(JOURNEY[target]);
  }

  update(): void {
    if (Math.abs(this.glide) < 0.4 || this.drag) return;
    this.setScroll(this.scroll + this.glide);
    this.glide *= 0.93;
  }

  /** 이겼는데 아직 이야기를 보지 않은 구간이 있으면 동료를 받고 이야기부터. 예전 기록처럼 여럿이면 마지막 이야기만 */
  private tellPending(): boolean {
    const ids = untold(loadSave());
    const last = ids.at(-1);
    if (!last) return false;
    const { save, joined } = tellStages(loadSave(), ids);
    storeSave(save);
    const gets = joined.map((j): CardGet => {
      const name = chessman(j.chessman).name;
      return { id: j.chessman, title: '동료 합류!', note: j.oil ? `${name} 카드가 이미 3장이라 등유 ${j.oil}을 받았어요` : `${name} 카드 1장을 받았어요` };
    });
    const stage = JOURNEY.find((x) => x.id === last)!;
    this.scene.start('story', { lines: STORY[last].after, mapId: stage.mapId, gets, ending: stage === JOURNEY.at(-1), next: { key: 'journey', data: { walk: last } } } satisfies StoryData);
    return true;
  }

  private centerOn(i: number): number {
    return trailSpot(i, this.lay).y - this.lay.view * 0.56;
  }

  private setScroll(v: number): void {
    this.scroll = Math.max(0, Math.min(this.lay.mapH - this.lay.view, v));
    this.map.setY(this.lay.top - this.scroll);
  }

  /** 지도 그림 · 길 · 앞길의 어둠 · 구간 표지 */
  private drawMap(open: number, here: number): void {
    const { width: W } = this.scale;
    const { mapH, mapW } = this.lay;
    const key = 'screen-bg-journey';
    if (this.textures.exists(key)) this.map.add(this.add.image(W / 2, 0, key).setOrigin(0.5, 0).setDisplaySize(mapW, mapH));
    else {
      const g = this.add.graphics();
      g.fillGradientStyle(0x2a2048, 0x2a2048, 0x5a4a3a, 0x5a4a3a, 1, 1, 1, 1).fillRect(0, 0, W, mapH / 2);
      g.fillGradientStyle(0x5a4a3a, 0x5a4a3a, 0x3f5a34, 0x3f5a34, 1, 1, 1, 1).fillRect(0, mapH / 2, W, mapH / 2);
      this.map.add(g);
    }
    const at = JOURNEY.map((_, i) => trailSpot(i, this.lay));
    // 길: 지나온 곳은 금빛 점, 앞길은 흐린 점
    const road = this.add.graphics();
    for (let i = 1; i < at.length; i++) {
      const [a, b] = [at[i - 1], at[i]];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const lit = i < open;
      for (let s = NODE_R + 12; s < len - NODE_R - 6; s += 21) {
        const [x, y] = [a.x + ((b.x - a.x) * s) / len, a.y + ((b.y - a.y) * s) / len];
        road.fillStyle(0x1a0f08, lit ? 0.85 : 0.5).fillCircle(x, y, 8).fillStyle(lit ? COLOR.goldN : 0x9a8a78, lit ? 1 : 0.7).fillCircle(x, y, 5);
      }
    }
    this.map.add(road);
    // 등불이 닿지 않은 앞길
    if (open < JOURNEY.length) {
      const edge = at[here].y - 110;
      const fog = this.add.graphics();
      fog.fillStyle(0x0a0714, 0.62).fillRect(0, 0, W, Math.max(0, edge - 160));
      fog.fillGradientStyle(0x0a0714, 0x0a0714, 0x0a0714, 0x0a0714, 0.62, 0.62, 0, 0).fillRect(0, Math.max(0, edge - 160), W, 160 + Math.min(0, edge - 160));
      this.map.add(fog);
    }
    if (!calm()) this.map.add(embers(this, 0, W, Math.max(0, at[here].y - 100), mapH));
    this.map.add(glow(this, at[here].x, at[here].y, 420, 420, 0xffc060, 0.5));
    JOURNEY.forEach((stage, i) => this.node(stage, i, at[i], i < open, i === here));
  }

  private node(stage: JourneyStage, i: number, at: { x: number; y: number }, open: boolean, now: boolean): void {
    const stars = loadSave().journey?.[stage.id]?.stars ?? 0;
    const won = (stars & 1) === 1;
    const last = i === JOURNEY.length - 1;
    const r = last ? NODE_R + 14 : NODE_R;
    const c = this.add.container(at.x, at.y);
    if (now && !won) {
      const ring = this.add.circle(0, 0, r + 8).setStrokeStyle(6, COLOR.goldN);
      c.add(ring);
      if (!calm()) this.tweens.add({ targets: ring, scale: 1.35, alpha: 0, duration: 1100, repeat: -1 });
    }
    c.add(this.add.circle(0, 5, r + 6, 0x000000, 0.45));
    c.add(this.add.circle(0, 0, r + 5, open ? (won ? COLOR.goldN : 0xf08a2a) : 0x4a4250).setStrokeStyle(3, 0x1a0f08));
    const face = faceTexture(this, STORY[stage.id].boss);
    if (face) c.add(this.add.image(0, 0, face).setDisplaySize(r * 2, r * 2).setTint(open ? 0xffffff : 0x2c2636));
    else c.add(this.add.circle(0, 0, r, open ? 0x8a3a1c : 0x2c2636));
    if (!open) {
      // 자물쇠
      const g = this.add.graphics();
      g.lineStyle(5, 0xb8aac0, 1).beginPath().arc(0, -7, 10, Math.PI, 0).strokePath();
      g.fillStyle(0xb8aac0, 1).fillRoundedRect(-15, -7, 30, 24, 5).fillStyle(0x2c2636, 1).fillCircle(0, 4, 4);
      c.add(g);
    }
    const tag = this.add.graphics();
    tag.fillStyle(0x1a0f08, 1).fillCircle(-r + 4, -r + 6, 18).fillStyle(open ? 0xb23a22 : 0x4a4250, 1).fillCircle(-r + 4, -r + 6, 15);
    c.add([tag, text(this, -r + 4, -r + 6, `${i + 1}`, 19, '#ffffff', { fontStyle: '900' }).setOrigin(0.5)]);
    if (open) {
      c.add(text(this, 0, r + 22, stage.title, last ? 24 : 20, now ? COLOR.gold : COLOR.ink, { fontStyle: '900', stroke: '#160a08', strokeThickness: 6 }).setOrigin(0.5));
      if (won) [0, 1, 2].forEach((k) => c.add(text(this, (k - 1) * 27, -r - 10 - (k === 1 ? 6 : 0), '★', 25, stars & (1 << k) ? '#ffd257' : '#6a5a50', { stroke: '#160a08', strokeThickness: 5 }).setOrigin(0.5)));
    }
    const hit = this.add.circle(0, 0, r + 16, 0x000000, 0).setInteractive({ useHandCursor: true });
    onPress(hit, () => {
      if (this.panel || this.drag?.moved) return;
      if (open) this.openStage(stage);
      else this.note(`앞 구간을 이기면 열려요 · ${openStages(loadSave().journey)}구간부터 차례로`);
    });
    c.add(hit);
    this.map.add(c);
  }

  /** 지도 위를 걷는 내 대표 체스맨 */
  private token(): GameObjects.Container {
    const lead = myTeam(this)[0]?.members[0]?.chessman;
    const c = this.add.container(0, 0, [this.add.ellipse(0, 6, 62, 20, 0x000000, 0.45)]);
    const key = lead ? assetId.piece(lead) : '';
    if (this.textures.exists(key)) {
      const img = this.add.image(0, 10, key).setOrigin(0.5, 1);
      img.setScale(118 / img.height);
      c.add(img);
      if (!calm()) this.tweens.add({ targets: img, scaleY: img.scaleY * 1.035, duration: 900, ease: 'Sine.easeInOut', yoyo: true, repeat: -1 });
    }
    this.map.add(c);
    return c;
  }

  /** 지도 위아래를 덮는 머리 줄과 아래 카드 (지금 갈 구간 하나) */
  private drawFrame(log: JourneyLog | undefined, open: number): void {
    const { width: W, height: H } = this.scale;
    const { foot, top } = this.lay;
    this.add.rectangle(0, 0, W, top, 0x1a0f0a).setOrigin(0).setInteractive();
    this.add.rectangle(0, top - 3, W, 3, COLOR.brass).setOrigin(0);
    button(this, 10, 16, '◀ 처음', () => this.scene.start('title'), { w: 110, h: 52, color: COLOR.subtle, align: 'center', size: 18 });
    text(this, 138, 42, '원정길', 34, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5);
    text(this, W - 20, 42, `★ ${totalStars(log)}/${JOURNEY.length * 3}`, 28, COLOR.gold, { fontStyle: 'bold' }).setOrigin(1, 0.5);
    const y = H - foot;
    this.add.rectangle(0, y, W, foot, 0x1a0f0a).setOrigin(0).setInteractive();
    this.add.rectangle(0, y, W, 3, COLOR.brass).setOrigin(0);
    // 지금 갈 구간 (다 이겼으면 별이 덜 찬 첫 구간)
    const last = JOURNEY[open - 1];
    const cleared = ((log?.[last.id]?.stars ?? 0) & 1) === 1;
    const rest = cleared ? JOURNEY.find((x) => (log?.[x.id]?.stars ?? 0) !== 7) : last;
    if (!rest) {
      text(this, W / 2, y + foot / 2, '모든 별을 모았어요! 첫 등불 탑이 환하게 빛나요', 25, COLOR.gold, { fontStyle: 'bold' }).setOrigin(0.5);
      return;
    }
    const line = cleared ? '아직 모으지 않은 별이 있어요' : stageLead(rest);
    fitText(text(this, W / 2, y + 36, line, 21, COLOR.ink).setOrigin(0.5), W - 48);
    button(this, 20, y + 66, `${JOURNEY.indexOf(rest) + 1}구간 「${rest.title}」 ▶`, () => !this.panel && this.openStage(rest), { w: W - 40, h: 96, size: 32, align: 'center' });
  }

  private note(msg: string): void {
    const t = fitText(text(this, this.scale.width / 2, this.scale.height - this.lay.foot - 44, msg, 20, COLOR.ink, { backgroundColor: '#1a1410', padding: { x: 14, y: 10 } }).setOrigin(0.5).setDepth(50), this.scale.width - 40);
    this.tweens.add({ targets: t, alpha: 0, delay: 2000, duration: 400, onComplete: () => t.destroy() });
  }

  /** 구간 창: 상대 얼굴과 제목 · 상대 편성 · 별 셋 · 내 편성 · 출발 */
  private openStage(stage: JourneyStage): void {
    this.panel?.destroy();
    this.glide = 0;
    const { width: W, height: H } = this.scale;
    const no = JOURNEY.indexOf(stage) + 1;
    const rec = loadSave().journey?.[stage.id];
    const won = ((rec?.stars ?? 0) & 1) === 1;
    const mine = myTeam(this);
    const L = 40;
    const inner = W - L * 2;
    const face = 56;
    const foeH = stage.foes.length > 2 ? 72 : 82;
    const body = 34 + stage.foes.length * (foeH + 6) + (stage.hint ? 36 : 0) + 124 + 104 + 100;
    const artH = Math.min(330, H - 40 - body);
    const h = artH + body;
    const top = Math.round((H - h) / 2);
    const shade = this.add.rectangle(0, 0, W, H, 0x000000, 0.72).setOrigin(0).setInteractive();
    const c = this.add.container(0, 0, [shade, this.add.rectangle(W / 2, top + h / 2, W - 28, h, 0x24170e).setStrokeStyle(4, COLOR.goldN).setInteractive()]).setDepth(900);
    this.panel = c;
    const close = () => {
      c.destroy();
      this.panel = null;
    };
    shade.on('pointerdown', close);
    const put = <T extends GameObjects.GameObject>(o: T): T => (c.add(o), o);
    // 상대 얼굴이 가득한 머리 그림
    const boss = STORY[stage.id].boss;
    const key = assetId.card(boss);
    const box = { l: 16, r: W - 16, t: top + 2, b: top + artH };
    if (this.textures.exists(key)) {
      const img = put(this.add.image(0, 0, key).setOrigin(0));
      const s = ((box.r - box.l) / img.width) * 1.02;
      const p = facePlace(boss, s, { w: img.width, h: img.height }, box, box.t + artH * 0.44);
      img.setScale(s).setPosition(p.x, p.y).setCrop((box.l - p.x) / s, (box.t - p.y) / s, (box.r - box.l) / s, (artH - 6) / s);
    }
    const veil = put(this.add.graphics());
    veil.fillGradientStyle(0x24170e, 0x24170e, 0x24170e, 0x24170e, 0, 0, 1, 1).fillRect(box.l, box.b - 170, box.r - box.l, 170);
    put(text(this, L, box.b - 92, `${no}구간`, 22, '#ffd9a0', { fontStyle: 'bold', stroke: '#160a08', strokeThickness: 5 }).setOrigin(0, 0.5));
    put(fitText(text(this, L, box.b - 54, stage.title, 44, COLOR.gold, { fontStyle: '900', stroke: '#160a08', strokeThickness: 8 }).setOrigin(0, 0.5), inner));
    put(fitText(text(this, L, box.b - 14, stageLead(stage), 20, COLOR.ink, { stroke: '#160a08', strokeThickness: 4 }).setOrigin(0, 0.5), inner));
    put(button(this, W - 136, top + 18, '닫기', close, { w: 100, h: 50, size: 19, align: 'center', color: COLOR.subtle }));
    put(button(this, W - 262, top + 18, '맵 보기', () => mapPreview(this, mapById(stage.mapId)), { w: 118, h: 50, size: 19, align: 'center', color: COLOR.subtle }));
    if (won) put(button(this, 34, top + 18, '이야기 보기', () => this.retell(stage), { w: 150, h: 50, size: 19, align: 'center', color: COLOR.subtle }));

    let y = box.b + 8;
    const how = [mapById(stage.mapId).name, `봇 실력 ${BOT_LEVEL_NAMES[stage.bot]}`, ...(stage.noBattle ? ['서로 싸우지 않음'] : []), ...(stage.foes.some((f) => f.ally) ? ['둘이 한편 2:2'] : [])];
    put(fitText(text(this, L, y + 12, how.join(' · '), 19, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0, 0.5), inner));
    y += 30;
    for (const f of stage.foes) {
      put(this.add.rectangle(L, y, inner, foeH, f.ally ? 0x1f4a34 : 0x000000, f.ally ? 0.7 : 0.28).setOrigin(0));
      put(fitText(text(this, L + 14, y + foeH / 2 - (f.ally ? 13 : 0), f.name, 21, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5), 200));
      if (f.ally) put(text(this, L + 14, y + foeH / 2 + 15, '우리 편', 17, '#8fe0a0', { fontStyle: 'bold' }).setOrigin(0, 0.5));
      this.faces(foeUnits(f), L + 226, y + (foeH - face) / 2, face, inner - 240).forEach(put);
      y += foeH + 6;
    }
    if (stage.hint) {
      put(fitText(text(this, L, y + 14, `귀띔 · ${stage.hint}`, 18, '#9cd8ff', { fontStyle: 'bold' }).setOrigin(0, 0.5), inner));
      y += 36;
    }
    // 별 셋: 판마다 따로 모아도 됨
    const cell = inner / 3;
    goalTexts(stage).forEach((goal, k) => {
      const got = ((rec?.stars ?? 0) >> k) & 1;
      const cx = L + cell * (k + 0.5);
      put(this.add.rectangle(cx, y + 54, cell - 8, 100, got ? 0x4a3410 : 0x000000, got ? 0.9 : 0.28).setStrokeStyle(2, got ? COLOR.goldN : COLOR.line));
      put(text(this, cx, y + 34, '★', 44, got ? '#ffd257' : '#6a5a48', { stroke: '#1a100a', strokeThickness: 5 }).setOrigin(0.5));
      put(fitText(text(this, cx, y + 80, goal, 18, got ? COLOR.gold : COLOR.ink, { fontStyle: 'bold' }).setOrigin(0.5), cell - 18, 12));
    });
    y += 124;
    put(this.add.rectangle(L, y, inner, 92, 0x3a2a14, 0.8).setOrigin(0).setStrokeStyle(2, COLOR.brass));
    put(text(this, L + 14, y + 46, '내 편성', 21, COLOR.gold, { fontStyle: 'bold' }).setOrigin(0, 0.5));
    this.faces(mine, L + 112, y + 18, face, inner - 112 - 146).forEach(put);
    put(button(this, W - L - 128, y + 18, '바꾸기', () => this.editTeam(stage, mine), { w: 116, h: 56, size: 20, align: 'center' }));
    y += 104;
    const bad = formationProblems(mine, null).length > 0;
    put(button(this, L, y, bad ? '편성을 고쳐 주세요' : '출발!', () => this.go(stage, mine), { w: inner, h: 84, size: 34, align: 'center', disabled: bad }));
  }

  /** 지난 이야기를 앞뒤 이어서 다시 봄 */
  private retell(stage: JourneyStage): void {
    const { before, after } = STORY[stage.id];
    this.scene.start('story', { lines: [...before, ...after], mapId: stage.mapId, head: head(stage), ending: stage === JOURNEY.at(-1), next: { key: 'journey', data: { open: stage.id } } } satisfies StoryData);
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
    const field = { humans, seed, config, turnTime: loadLobby(seed)?.room.turnTime ?? null, botLevel: stage.bot, journey: stage.id } satisfies FieldData;
    // 처음 도전하는 구간은 이야기부터
    if (loadSave().journey?.[stage.id]) this.scene.start('field', field);
    else this.scene.start('story', { lines: STORY[stage.id].before, mapId: stage.mapId, head: head(stage), next: { key: 'field', data: field } } satisfies StoryData);
  }
}

const head = (stage: JourneyStage): { no: string; title: string } => ({ no: `${JOURNEY.indexOf(stage) + 1}구간`, title: stage.title });

/** 구간 이야기의 첫 문장 */
const stageLead = (stage: JourneyStage): string => stage.line.split(/(?<=[.!?]) /)[0];
