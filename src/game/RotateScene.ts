import { Scene } from 'phaser';
import { COLOR, text } from './theme';

/** 휴대폰을 가로로 든 때 (태블릿·컴퓨터의 넓은 창은 빼고) */
const SIDEWAYS = '(orientation: landscape) and (max-height: 600px)';

/**
 * 세로 화면 전용 게임: 휴대폰을 가로로 들면 세로로 돌려 달라는 안내. 늘 켜져 있는 맨 위 장면 (main.ts 장면 목록의 맨 끝).
 * 가로로 들면 게임 화면이 아주 작아지므로 글자를 크게 그림.
 */
export class RotateScene extends Scene {
  constructor() {
    super({ key: 'rotate', active: true });
  }

  create(): void {
    const { width: W, height: H } = this.scale;
    const y = H / 2 - 150;
    // 안내가 떠 있는 동안 아래 화면이 눌리지 않게 막음
    const cover = this.add.rectangle(0, 0, W, H, 0x1c130c).setOrigin(0).setInteractive();
    const phone = this.add.graphics();
    phone.lineStyle(14, COLOR.goldN).strokeRoundedRect(W / 2 - 85, y - 150, 170, 290, 34);
    phone.fillStyle(COLOR.goldN).fillRoundedRect(W / 2 - 26, y + 104, 52, 10, 5);
    const label = text(this, W / 2, y + 290, '휴대폰을\n세로로 세워 주세요', 66, COLOR.ink, { align: 'center', fontStyle: 'bold', lineSpacing: 14 }).setOrigin(0.5);
    const all = this.add.container(0, 0, [cover, phone, label]);

    const query = window.matchMedia(SIDEWAYS);
    const apply = () => {
      // 작은 폰은 자판이 뜨면 남은 화면이 가로로 길어 보임: 글자를 쓰는 동안은 안내를 띄우지 않음
      const on = query.matches && document.activeElement?.tagName !== 'INPUT';
      all.setVisible(on);
      this.input.enabled = on;
      // 자판을 받는 보이지 않는 칸도 쉬게 함 (그린 안내보다 위에 있어 눌림)
      if (this.game.domContainer) this.game.domContainer.style.display = on ? 'none' : 'block';
      if (on) this.scene.bringToTop();
    };
    // 자판이 내려가고 화면 크기가 돌아온 다음에 다시 봄
    const later = () => this.time.delayedCall(600, apply);
    apply();
    query.addEventListener('change', apply);
    window.addEventListener('focusout', later);
    this.events.once('shutdown', () => {
      query.removeEventListener('change', apply);
      window.removeEventListener('focusout', later);
    });
  }
}
