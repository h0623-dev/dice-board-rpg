import { GameObjects, Scene } from 'phaser';
import type { CloudHead } from '../net/account';
import { summarizeTransfer, packTransfer } from '../net/transfer';
import { push, resolveConflict, useCloud } from './cloud';
import { COLOR, button, fitText, text } from './theme';

function when(at: number): string {
  const d = new Date(at);
  return Number.isNaN(d.getTime()) || !at ? '' : `${d.getMonth() + 1}월 ${d.getDate()}일 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/**
 * 서버 기록과 이 기기 기록 중 무엇을 남길지 묻기 [제안].
 * mode 'login': 로그인했는데 양쪽에 기록이 있음. 'conflict': 두 기기에서 서로 모르게 바뀜.
 * 고르면 서버 기록은 받아서 다시 열고, 이 기기 기록은 서버에 덮어씀.
 */
export function askWhichRecord(scene: Scene, head: CloudHead, mode: 'login' | 'conflict', done: (msg: string) => void): GameObjects.Container {
  const W = scene.scale.width;
  const H = scene.scale.height;
  const shade = scene.add.rectangle(0, 0, W, H, 0x000000, 0.7).setOrigin(0).setInteractive();
  const top = H / 2 - 260;
  const box = scene.add.rectangle(W / 2, H / 2, 660, 520, 0x24170e).setStrokeStyle(3, COLOR.goldN).setInteractive();
  const c = scene.add.container(0, 0, [shade, box]).setDepth(80);
  const title = mode === 'login' ? '어느 기록으로 이어 할까요?' : '두 기기의 기록이 엇갈렸어요';
  c.add(text(scene, W / 2, top + 46, title, 24, COLOR.gold, { fontStyle: '900' }).setOrigin(0.5));
  c.add(
    text(scene, W / 2, top + 92, mode === 'login' ? '계정에 저장된 기록과 이 기기의 기록이 둘 다 있어요.' : '다른 기기에서 올린 기록과 이 기기에서 바뀐 기록이 있어요.', 18, COLOR.muted).setOrigin(0.5),
  );
  const mine = summarizeTransfer(packTransfer((k) => localStorage.getItem(k)));
  const card = (y: number, label: string, s: CloudHead['summary'], sub: string) => {
    c.add(scene.add.rectangle(W / 2, y + 50, 600, 100, 0x000000, 0.3).setStrokeStyle(1, COLOR.line));
    c.add(text(scene, W / 2 - 280, y + 26, label, 18, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0, 0.5));
    c.add(text(scene, W / 2 + 280, y + 26, sub, 16, COLOR.muted).setOrigin(1, 0.5));
    const line = s ? `${s.name || '이름 없음'} · ${s.games}판 ${s.wins}승 · 등유 ${s.oil} · 카드 ${s.cards}장` : '기록 없음';
    c.add(fitText(text(scene, W / 2 - 280, y + 66, line, 21, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5), 560));
  };
  card(top + 120, '계정(서버) 기록', head.summary, when(head.at) ? `${when(head.at)} 저장` : '');
  card(top + 236, '이 기기 기록', mine, '');
  c.add(text(scene, W / 2, top + 372, '고르지 않은 쪽 기록은 사라져요.', 18, COLOR.muted).setOrigin(0.5));
  let busy = false;
  const pick = async (keep: 'cloud' | 'device') => {
    if (busy) return;
    busy = true;
    const r = mode === 'login' ? await (keep === 'cloud' ? useCloud() : push(true)) : await resolveConflict(keep);
    busy = false;
    if (r !== true) return done(`못 했어요 — ${r}`);
    c.destroy();
    if (keep === 'cloud') location.reload();
    else done('이 기기 기록을 계정에 저장했어요');
  };
  c.add(button(scene, W / 2 - 300, top + 410, '계정 기록 쓰기', () => void pick('cloud'), { w: 290, h: 68, size: 20, align: 'center' }));
  c.add(button(scene, W / 2 + 10, top + 410, '이 기기 기록 쓰기', () => void pick('device'), { w: 290, h: 68, size: 20, align: 'center', color: COLOR.subtle }));
  return c;
}
