// 오늘의 도전 순위표 창 [제안] (2026-12-15). 처음 화면과 결과 화면에서 같이 씀.
import type { GameObjects, Scene } from 'phaser';
import type { BoardRow, BoardView } from '../net/daily-board';
import { dailyConfig, packReplay, prevDay } from '../rules';
import type { FieldData } from './FieldScene';
import { lateText, sendWaiting, waitingOf, type SendResult } from './dailyWait';
import { getDailyBoard, getDailyReplay } from './net';
import { COLOR, button, fitText, text } from './theme';

const DEPTH = 900;
const WAIT = '순위표를 받는 중…';

/** 순위표 창을 띄움. view가 없으면 서버에서 받아 옴. 닫으면 없어짐 */
export function showDailyBoard(scene: Scene, day: string, view?: BoardView): void {
  const { width: W, height: H } = scene.scale;
  const c = scene.add.container(0, 0).setDepth(DEPTH);
  const pw = W - 60;
  const ph = Math.min(H - 120, 940);
  const [px, py] = [30, (H - ph) / 2];
  c.add(scene.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0).setInteractive());
  c.add(scene.add.rectangle(px, py, pw, ph, 0x24170e, 0.98).setOrigin(0).setStrokeStyle(3, COLOR.goldN).setInteractive());
  c.add(text(scene, W / 2, py + 40, `☀ 오늘의 도전 순위표`, 28, COLOR.gold, { fontStyle: '900' }).setOrigin(0.5));
  const sub = text(scene, W / 2, py + 78, '', 17, COLOR.muted).setOrigin(0.5);
  c.add(sub);
  // 오늘 ↔ 어제 (서버가 받는 날은 앞뒤 하루까지) [제안]
  const today = day;
  let shown = day;
  const flip = button(scene, px + pw - 116, py + 14, '◀ 어제', () => load(shown === today ? prevDay(today) : today, undefined), { w: 104, h: 48, size: 17, align: 'center', color: COLOR.subtle });
  c.add(flip);
  c.add(button(scene, px + pw / 2 - 90, py + ph - 72, '닫기', () => c.destroy(), { w: 180, h: 56, size: 20, align: 'center', color: COLOR.subtle }));
  const body = scene.add.container(0, 0);
  const note = text(scene, W / 2, py + ph - 152, '', 18, COLOR.gold).setOrigin(0.5);
  c.add([body, note]);
  const draw = (v: BoardView | string) => {
    if (!c.scene) return; // 이미 닫음
    body.removeAll(true);
    if (typeof v === 'string') {
      body.add(text(scene, W / 2, py + ph / 2, v, 20, COLOR.muted).setOrigin(0.5));
      if (v !== WAIT) body.add(button(scene, W / 2 - 90, py + ph / 2 + 34, '다시 받기', () => load(shown, undefined), { w: 180, h: 56, size: 20, align: 'center' }));
      return;
    }
    if (v.rows.length === 0) {
      body.add(text(scene, W / 2, py + ph / 2, shown === today ? '아직 아무도 올리지 않았어요. 첫 기록을 남겨 보세요!' : '이날은 아무도 올리지 않았어요', 19, COLOR.muted).setOrigin(0.5));
      return;
    }
    const top = py + 116;
    const rowH = Math.min(36, (ph - 116 - 150) / (v.rows.length + 1));
    const line = (r: BoardRow, y: number): GameObjects.GameObject[] => {
      const color = r.you ? COLOR.gold : COLOR.ink;
      const style = { fontStyle: r.you ? 'bold' : 'normal' };
      return [
        ...(r.you ? [scene.add.rectangle(px + 12, y - rowH / 2 + 2, pw - 24, rowH - 4, COLOR.goldN, 0.16).setOrigin(0)] : []),
        text(scene, px + 30, y, `${r.place}`, 19, color, style).setOrigin(0, 0.5),
        fitText(text(scene, px + 90, y, `${r.name}${r.you ? ' (나)' : ''}`, 19, color, style).setOrigin(0, 0.5), pw - 300),
        text(scene, px + pw - 140, y, `${r.rank}위`, 19, color, style).setOrigin(1, 0.5),
        text(scene, px + pw - 30, y, `${r.turns}턴`, 19, color, style).setOrigin(1, 0.5),
      ];
    };
    v.rows.forEach((r, i) => {
      const y = top + rowH / 2 + i * rowH;
      body.add(line(r, y));
      // 줄을 누르면 그 사람의 판 다시보기 [제안]
      const hit = scene.add.rectangle(px + 12, y - rowH / 2, pw - 24, rowH, 0x000000, 0).setOrigin(0).setInteractive({ useHandCursor: true });
      hit.on('pointerdown', () => void watch(r));
      body.add(hit);
    });
    const foot = top + rowH * v.rows.length + 22;
    if (v.mine && !v.rows.some((r) => r.you)) body.add(line(v.mine, foot + rowH / 2));
    body.add(text(scene, W / 2, py + ph - 124, `${v.total}명이 올렸어요${v.mine ? ` · 나는 ${v.mine.place}번째` : ''}`, 18, COLOR.muted).setOrigin(0.5));
    body.add(text(scene, W / 2, py + ph - 96, '줄을 누르면 그 판을 다시 봅니다', 17, COLOR.muted).setOrigin(0.5));
  };
  let loading = false;
  const watch = async (r: BoardRow) => {
    if (loading) return;
    loading = true;
    note.setText(`${r.place}번째 ${r.name} 님의 판을 받는 중…`);
    const rec = await getDailyReplay(shown, r.place);
    loading = false;
    if (!c.scene) return;
    if (typeof rec === 'string') return void note.setText(rec);
    const { config } = dailyConfig(shown, rec.name);
    scene.scene.start('field', { humans: [], replay: packReplay(config, rec.actions, `daily:${shown}`), replayHome: 'title' } satisfies FieldData);
  };
  const load = (d: string, v: BoardView | undefined) => {
    shown = d;
    note.setFontSize(18).setText('');
    sub.setText(`${d === today ? '오늘' : '어제'} ${d} · 1위가 위, 같으면 턴이 짧은 쪽`);
    (flip.list[1] as GameObjects.Text).setText(d === today ? '◀ 어제' : '오늘 ▶');
    if (v) return draw(v);
    draw(WAIT);
    // 못 올린 내 기록이 있으면 먼저 올려 보고 받음 [제안 2026-12-30]
    const mine = waitingOf(d);
    let sent: SendResult[] = [];
    void (mine ? sendWaiting().then((r) => void (sent = r)) : Promise.resolve())
      .then(() => getDailyBoard(d))
      .then((x) => {
        if (shown !== d) return;
        draw(x);
        const left = waitingOf(d);
        const late = sent.map(lateText).find((t) => t);
        if (!c.scene) return;
        if (late) fitText(note.setText(late), pw - 40);
        else if (left) note.setText(`아직 못 올린 내 기록: ${left.rank}위 · ${left.turns}턴 (이어지면 저절로 올려요)`);
      });
  };
  load(day, view);
}
