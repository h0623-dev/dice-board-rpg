// 온라인에 붙지 못할 때의 안내 [제안 2026-12-30]: 무엇이 문제인지 가려내 할 일을 알려 줌.
import type { GameObjects, Scene } from 'phaser';
import type { LinkStatus, LinkTrouble } from './net';
import { COLOR, button, text } from './theme';

export interface LinkWords {
  title: string;
  lines: string[];
}

/**
 * 안내 글. refused: 서버가 일부러 닫은 까닭 (다른 창에서 접속 등), fresh: 새 버전이 나와 있음
 * (서버 주소가 바뀐 뒤 옛 화면을 켜 둔 사람은 새로 열어야 붙음)
 */
export function linkWords(status: LinkStatus, trouble: LinkTrouble | null, opts: { refused?: string; fresh?: boolean } = {}): LinkWords {
  if (opts.refused)
    return opts.refused === '새 연결'
      ? { title: '다른 창에서 접속했어요', lines: ['같은 기기에서 온라인 대기실을 한 번 더 열어 이 창은 닫혔어요.', '여기서 하려면 「다시 연결」을 눌러 주세요.'] }
      : { title: '연결이 닫혔어요', lines: [opts.refused] };
  if (opts.fresh) return { title: '새 버전이 나왔어요', lines: ['지금 화면은 옛 버전이라 서버에 붙지 못할 수 있어요.', '새로 열면 이어질 거예요.'] };
  const again = status === 'closed' ? '「다시 연결」을 누르거나, 이어지면 저절로 다시 붙어요.' : '저절로 다시 붙는 중이에요.';
  if (trouble === 'offline') return { title: '인터넷이 끊겨 있어요', lines: ['와이파이나 데이터를 확인해 주세요.', again] };
  if (trouble === 'server') return { title: '게임 서버에 닿지 않아요', lines: ['내 인터넷은 괜찮아요. 서버가 잠시 쉬는 중일 수 있어요.', again] };
  if (trouble === 'socket') return { title: '대기실에 들어가지 못했어요', lines: ['서버는 열려 있어요. 지금 쓰는 와이파이가 막는 것일 수 있으니', '휴대폰 데이터로 바꿔 보세요.', again] };
  return { title: status === 'closed' ? '연결이 끊겼어요' : '게임 서버에 연결하는 중…', lines: status === 'connecting' ? [] : [again] };
}

export interface LinkActions {
  retry: () => void;
  solo: () => void;
  reload: () => void;
}

/** 안내를 그림. 처음 붙는 중이면 글만 */
export function linkPanel(scene: Scene, y: number, status: LinkStatus, words: LinkWords, fresh: boolean, act: LinkActions): GameObjects.Container {
  const W = scene.scale.width;
  const c = scene.add.container(0, y);
  if (status === 'connecting') {
    c.add(text(scene, W / 2, 60, words.title, 20, COLOR.muted).setOrigin(0.5));
    return c;
  }
  const h = 244 + words.lines.length * 30;
  c.add(scene.add.rectangle(12, 0, W - 24, h, COLOR.panelDark).setOrigin(0).setStrokeStyle(2, COLOR.goldN));
  c.add(text(scene, W / 2, 40, words.title, 26, COLOR.gold, { fontStyle: '900' }).setOrigin(0.5));
  words.lines.forEach((l, i) => c.add(text(scene, W / 2, 84 + i * 30, l, 19, COLOR.ink).setOrigin(0.5)));
  const top = 84 + words.lines.length * 30;
  const bw = (W - 84) / 2;
  c.add(
    fresh
      ? button(scene, 32, top + 4, '⟳ 새로 열기', act.reload, { w: bw, h: 64, size: 22, align: 'center', color: 0x2f7a3a })
      : button(scene, 32, top + 4, '다시 연결', act.retry, { w: bw, h: 64, size: 22, align: 'center' }),
  );
  c.add(button(scene, 52 + bw, top + 4, '봇과 하기', act.solo, { w: bw, h: 64, size: 22, align: 'center', color: 0x2f6fd6 }));
  c.add(text(scene, W / 2, top + 100, '봇과 하는 판과 오늘의 도전은 연결 없이도 할 수 있어요.', 17, COLOR.muted).setOrigin(0.5));
  c.add(text(scene, W / 2, top + 126, '못 올린 도전 기록은 보관했다가 이어지면 올려요.', 17, COLOR.muted).setOrigin(0.5));
  return c;
}
