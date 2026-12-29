import type { Scene } from 'phaser';
import { mapById, type ReplayRecord } from '../rules';
import { duelUrl } from '../net/invite';
import { shareText } from './device';
import { scoreText, type DuelScore } from './challenge';
import { LEFT, frame } from './formationFrame';
import { TEAM_ROW, teamRow } from './searchPanel';
import { COLOR, button, fitText, text } from './theme';

/** 받은 도전장 창 [제안 2026-12-29]: 누구의 어떤 기록인지, 어떤 편성으로 겨루는지 보여 주고 시작 */
export function duelPanel(scene: Scene, r: ReplayRecord, seat: number, sent: DuelScore, on: { start: () => void; watch: () => void }): void {
  const W = scene.scale.width;
  const inner = W - LEFT * 2;
  const p = r.players[seat];
  const { c, top, close } = frame(scene, 452 + p.units.length * TEAM_ROW, '도전장', () => undefined);
  c.add(fitText(text(scene, LEFT, top + 92, `${p.name} 님이 보냈어요`, 25, COLOR.ink, { fontStyle: '900' }).setOrigin(0, 0.5), inner));
  c.add(fitText(text(scene, LEFT, top + 128, `${mapById(r.mapId).name} · ${r.players.length}명 중 ${scoreText(sent)}`, 21, COLOR.gold, { fontStyle: 'bold' }).setOrigin(0, 0.5), inner));
  c.add(text(scene, LEFT, top + 170, '이 편성으로 겨뤄요 (없는 카드도 쓸 수 있어요)', 18, COLOR.ink).setOrigin(0, 0.5));
  p.units.forEach((u, i) => c.add(teamRow(scene, u, LEFT, top + 190 + i * TEAM_ROW, inner)));
  const y = top + 190 + p.units.length * TEAM_ROW + 18;
  const others = r.players.filter((_, i) => i !== seat).map((x) => x.name).join(', ');
  c.add(fitText(text(scene, LEFT, y, `상대: ${others} — 모두 봇이 둬요`, 18, COLOR.muted).setOrigin(0, 0.5), inner));
  c.add(fitText(text(scene, LEFT, y + 28, '맵·편성·주사위가 똑같이 시작해요. 등유와 연대기에는 남지 않아요', 18, COLOR.muted).setOrigin(0, 0.5), inner));
  c.add(button(scene, LEFT, y + 58, '겨루기 시작', () => (c.destroy(), on.start()), { w: inner, h: 72, size: 25, align: 'center' }));
  const half = Math.floor((inner - 10) / 2);
  c.add(button(scene, LEFT, y + 142, '이 기록 구경하기', () => (c.destroy(), on.watch()), { w: half, h: 56, size: 19, align: 'center', color: COLOR.subtle }));
  c.add(button(scene, LEFT + half + 10, y + 142, '나중에', close, { w: half, h: 56, size: 19, align: 'center', color: COLOR.subtle }));
  c.add(text(scene, W / 2, y + 218, '받은 주소는 보낸 날부터 7일 동안 열 수 있어요', 17, COLOR.muted).setOrigin(0.5));
}

/** 도전장 보내기: 맡겨 둔 다시보기 주소에 자리를 더해 공유 창으로 (공유 창이 없으면 복사) */
export async function sendDuel(watch: () => Promise<string>, seat: number, body: string, toast: (msg: string) => void): Promise<void> {
  let url: string;
  try {
    url = duelUrl(await watch(), seat);
  } catch (err) {
    return toast(`도전장 주소를 받지 못했어요 — ${(err as Error).message}`);
  }
  const how = await shareText('굴려라 기사단 도전장', body, url);
  if (how === 'copied') toast('도전장 주소를 복사했어요. 겨룰 사람에게 붙여 넣어 보내세요');
  else if (how === 'failed') toast('도전장을 보내지 못했어요');
}
