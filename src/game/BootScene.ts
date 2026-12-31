import { Scene } from 'phaser';
import { ASSETS_PROGRESS, ASSETS_READY, ASSET_URLS, assetId, preloadAssets } from './assets';
import { takeAppCode, takeAppLogin } from './appLogin';
import { isLateArt, warmScreens } from './battleArt';
import { isPrivacyPath } from './privacy';
import { loadSave } from './save';
import { PROLOGUE } from '../rules';

/**
 * 시작: 타이틀을 바로 띄우고, 그림은 이 장면이 뒤에서 받는다 (휴대폰 첫 로딩 대기 줄이기).
 * 이 장면은 아무것도 그리지 않고 계속 살아 있으면서 불러오기만 맡음. 진행 상황은 registry로 알림.
 * 싸울 때만 쓰는 그림은 판이 시작될 때, 화면 배경은 그 화면을 열 때 받음 (battleArt.ts).
 * 그림이 다 오기 전에 게임을 시작하려 하면 타이틀이 진행률을 보여 주고 기다림. 없는 그림은 각 화면이 플레이스홀더로 그림.
 */
export class BootScene extends Scene {
  constructor() {
    super('boot');
  }

  preload(): void {
    // 그림 하나가 깨져도 게임은 플레이스홀더로 계속
    this.load.on('loaderror', (file: { key: string }) => console.warn(`그림을 불러오지 못함: ${file.key}`));
    // 타이틀 배경(대표 그림)이 있으면 그것만 먼저
    const keyArt = ASSET_URLS.get(assetId.keyArt);
    if (keyArt) this.load.image(assetId.keyArt, keyArt);
  }

  create(): void {
    this.registry.set(ASSETS_READY, false);
    this.registry.set(ASSETS_PROGRESS, 0);
    // 처음 실행이면 프롤로그 그림 넷을 먼저 받고, 그다음 나머지 (첫 장면부터 그림이 보이게)
    const first = loadSave().prologueSeen ? [] : PROLOGUE.map((p) => p.art);
    for (const id of first) if (ASSET_URLS.has(id) && !this.textures.exists(id)) this.load.image(id, ASSET_URLS.get(id)!);
    if (this.load.list.size > 0) {
      this.load.once('complete', () => this.loadRest());
      this.load.start();
    } else this.loadRest();
    // 처리방침 주소로 들어왔으면 그 화면부터. 앱 로그인을 오가는 중이면 그 화면
    const challenge = takeAppLogin();
    const code = takeAppCode();
    if (challenge) this.scene.launch('app-login', { challenge });
    else if (code) this.scene.launch('settings', { code });
    else this.scene.launch(isPrivacyPath(location.pathname) ? 'privacy' : 'title');
  }

  private loadRest(): void {
    this.load.on('progress', (v: number) => this.registry.set(ASSETS_PROGRESS, v));
    const queued = preloadAssets(this.load, (id) => isLateArt(id) || this.textures.exists(id));
    if (queued === 0) return void this.registry.set(ASSETS_READY, true);
    this.load.once('complete', () => {
      this.registry.set(ASSETS_READY, true);
      this.time.delayedCall(4000, () => void warmScreens());
    });
    // 한꺼번에 요청: Phaser는 동시 요청 수(기본 32)를 넘는 파일을 화면이 그려질 때만 꺼내므로,
    // 그리기가 멈추면(앱 전환·가려진 창) 받기도 멈춤. 모두 바로 보내면 끝까지 이벤트로 진행 (GitHub Pages는 HTTP/2)
    this.load.maxParallelDownloads = Math.max(this.load.maxParallelDownloads, queued);
    this.load.start();
  }
}
