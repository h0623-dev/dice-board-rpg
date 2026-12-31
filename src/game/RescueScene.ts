import { Scene } from 'phaser';
import { assetId } from './assets';
import { leather } from './chrome';
import { shareText } from './device';
import { glow } from './field/BattleBackdrop';
import { loadOngoing } from './save';
import { COLOR, button, text } from './theme';
import { troubleText, type Trouble } from './trouble';

/** 뜻밖의 오류로 게임이 멈췄을 때의 안내 [제안 2026-12-31]. 하던 판은 저장돼 있어 처음 화면에서 이어 할 수 있음 */
export class RescueScene extends Scene {
  constructor() {
    super('rescue');
  }

  create(trouble: Trouble): void {
    const { width: W, height: H } = this.scale;
    leather(this, 0, 0, W, H);
    const mid = H * 0.4;
    glow(this, W / 2, mid, 520, 420, 0xffa040, 0.5);
    this.add.ellipse(W / 2, mid + 128, 260, 50, 0x000000, 0.4);
    const key = assetId.piece('kay');
    if (this.textures.exists(key)) {
      const img = this.add.image(W / 2, mid + 130, key).setOrigin(0.5, 1);
      img.setScale(280 / img.height);
    }
    text(this, W / 2, mid - 236, '등불이 잠깐 꺼졌어요', 44, COLOR.gold, { fontStyle: '900', stroke: '#160a08', strokeThickness: 8 }).setOrigin(0.5);
    const kept = loadOngoing() ? '하던 판은 저장돼 있어요. 다시 켜고 「이어 하기」를 누르세요.' : '카드와 기록은 그대로 있어요.';
    text(this, W / 2, mid + 206, `뜻밖의 문제가 생겨 멈췄어요.\n${kept}`, 23, COLOR.ink, { align: 'center', lineSpacing: 10, wordWrap: { width: W - 80 } }).setOrigin(0.5);
    button(this, W / 2 - 260, mid + 276, '다시 켜기', () => location.reload(), { w: 520, h: 96, size: 38, align: 'center' });
    // 무슨 일이었는지 만든 사람에게 보낼 때 쓰는 글 (저절로 보내지 않음)
    const send = button(this, W / 2 - 260, mid + 392, '무슨 일인지 글로 보내기', () => {
      void shareText('굴려라 기사단 오류', troubleText(trouble), '').then((r) => r === 'copied' && done.setText('글을 복사했어요'));
    }, { w: 520, h: 62, size: 22, align: 'center', color: COLOR.subtle });
    const done = text(this, W / 2, mid + 486, '', 20, COLOR.gold, { fontStyle: 'bold' }).setOrigin(0.5);
    send.setVisible(!!trouble?.what);
  }
}
