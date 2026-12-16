// 어려운 봇의 계산을 화면과 따로 돌림 (휴대폰에서 판이 멈칫하지 않게) [제안 2026-12-17]
import { hardBotAction, type GameState } from '../rules';

self.onmessage = (e: MessageEvent<{ id: number; state: GameState }>) => {
  self.postMessage({ id: e.data.id, action: hardBotAction(e.data.state) });
};
