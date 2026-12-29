import type { GameObjects, Scene } from 'phaser';
import { SIDE_NAMES, gameResult, practiceSeat, replayRanks, replayStateAt, type ReplayRecord } from '../rules';
import { chessmanFace } from './portrait';
import { seatStrip } from './seatMark';
import { COLOR, button, fitText, onPress, playerColor, playerSeat, text } from './theme';

const ROW = 88;
const LEFT = 40;

/**
 * 「직접 해 보기」 창 [제안 2026-12-28]: 어디서부터(이 장면·처음) 어느 자리로 둘지 고름.
 * at = 지금 보고 있는 다시보기의 수. 0이면 처음부터만.
 */
export function practicePanel(scene: Scene, r: ReplayRecord, at: number, myName: string, start: (at: number, seat: number) => void, onClose: () => void): GameObjects.Container {
  const { width: W, height: H } = scene.scale;
  const inner = W - LEFT * 2;
  const n = r.players.length;
  const h = 300 + n * ROW;
  const top = Math.max(16, (H - h) / 2);
  const ranks = replayRanks(r);
  const team = new Set(r.players.map((p, i) => p.alliance ?? i)).size < n;
  const mine = practiceSeat(r, myName);
  // 얼굴이 가장 많은 자리에 맞춰 이름을 한 줄로
  const textX = 36 + Math.min(4, Math.max(...r.players.map((p) => p.units.length))) * 60;
  const isMine = r.players[mine]?.name === myName;

  const shade = scene.add.rectangle(0, 0, W, H, 0x000000, 0.65).setOrigin(0).setInteractive();
  const c = scene.add.container(0, 0, [shade, scene.add.rectangle(W / 2, top + h / 2, W - 32, h, 0x24170e).setStrokeStyle(3, COLOR.goldN).setInteractive()]).setDepth(985);
  const close = () => {
    c.destroy();
    onClose();
  };
  shade.on('pointerdown', close);
  c.add(text(scene, LEFT, top + 38, '직접 해 보기', 28, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5));
  c.add(button(scene, W - 136, top + 12, '닫기', close, { w: 100, h: 48, size: 19, align: 'center', color: COLOR.subtle }));
  c.add(fitText(text(scene, LEFT, top + 82, '고른 자리는 내가, 나머지는 봇이 둬요. 그때와 같은 수를 두면 주사위도 같아요', 18, COLOR.ink).setOrigin(0, 0.5), inner));

  let body = scene.add.container(0, 0);
  c.add(body);
  const draw = (from: number) => {
    body.destroy();
    body = scene.add.container(0, 0);
    c.add(body);
    const state = replayStateAt(r, from);
    const now = new Map(gameResult(state).map((x) => [x.player, x]));
    const half = Math.floor((inner - 10) / 2);
    const tab = (x: number, label: string, on: boolean, go: number, disabled = false) => body.add(button(scene, x, top + 108, label, () => draw(go), { w: half, h: 54, size: 19, align: 'center', color: on ? 0x2f7d5a : COLOR.subtle, disabled }));
    tab(LEFT, at > 0 ? `${replayStateAt(r, at).turn.number}턴 이 장면부터` : '이 장면부터', from > 0, at, at <= 0);
    tab(LEFT + half + 10, '처음부터', from === 0, 0);
    body.add(text(scene, LEFT, top + 190, '어느 자리로 둘까요?', 20, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5));
    r.players.forEach((p, i) => {
      const y = top + 212 + i * ROW;
      const row = scene.add.rectangle(LEFT, y, inner, ROW - 8, 0x000000, 0.3).setOrigin(0).setStrokeStyle(isMine && i === mine ? 3 : 1, isMine && i === mine ? COLOR.goldN : COLOR.line);
      body.add(row);
      body.add(seatStrip(scene, LEFT, y, 20, ROW - 8, playerSeat(i)));
      p.units.slice(0, 4).forEach((u, k) => {
        const lead = u.members.find((m) => m.slot === 'attack') ?? u.members[0];
        if (lead) body.add(chessmanFace(scene, lead.chessman, LEFT + 26 + k * 60, y + 13, 54, playerColor(i)));
      });
      const tx = LEFT + textX;
      const w = now.get(i);
      const was = ranks.get(i);
      const side = team && p.alliance !== undefined ? `${SIDE_NAMES[p.alliance] ?? ''} · ` : '';
      body.add(fitText(text(scene, tx, y + 26, `${side}${p.name}${isMine && i === mine ? ' (나)' : ''}`, 21, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5), inner - textX - 112));
      const info = [from > 0 && w ? `남은 ${w.distance}칸` : '', was ? `그때 ${was}위` : ''].filter(Boolean).join(' · ');
      body.add(fitText(text(scene, tx, y + 56, info, 18, COLOR.muted).setOrigin(0, 0.5), inner - textX - 112));
      body.add(text(scene, LEFT + inner - 16, y + 40, '두기 ▶', 21, COLOR.gold, { fontStyle: '900' }).setOrigin(1, 0.5));
      onPress(row.setInteractive({ useHandCursor: true }), () => start(from, i));
    });
    body.add(fitText(text(scene, W / 2, top + h - 50, '연습 판이라 등유·연대기·순위표에는 남지 않아요', 18, COLOR.muted).setOrigin(0.5), inner));
  };
  draw(at);
  return c;
}
