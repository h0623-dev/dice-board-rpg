import { haptics, shareText } from './device';
import { forgetMeets, gotMeets, isNow, lobbyLine, meetInvite } from './meet';
import { meetPanel } from './meetPanel';
import { GameObjects, Scene } from 'phaser';
import { MAPS, rivalLine } from '../rules';
import { NAME_MAX, TITLE_MAX, type ChatLine, type MeetView, type RoomSummary } from '../net/protocol';
import { leather, sceneArt } from './chrome';
import { assetId } from './assets';
import { calm } from './calm';
import { glow } from './field/BattleBackdrop';
import { coverImage } from './portrait';
import { linkPanel, linkWords } from './linkPanel';
import { LobbySession, RoomSession, findTrouble, online, serverUrl, type LinkTrouble } from './net';
import { checkUpdateNow } from './update';
import { loadSave } from './save';
import { textInput, type TextField } from './textInput';
import { loadFriends, toggleFriend } from './friends';
import { heard, loadMutes, talkers } from './mutes';
import { askPromise } from './promise';
import { mutePanel } from './talkPanel';
import { COLOR, button, fitText, text, onPress } from './theme';
import { onBack } from './backKey';

const MEET_TOP = 76;
const LIST_TOP = 194;
/** 아래: 채팅 네 줄 · 적는 칸 · 큰 단추 둘 */
const CHAT_LINES = 4;
const FOOT_H = 298;
const FILTER_KEY = 'dbr-room-filter';
const ROW_H = 132;
const BAD = '#ff8a8a';

/**
 * 온라인 대기실 [원작 구성: 방 목록 · 접속자 · 채팅 · 방 만들기 · 빠른 입장].
 * 로그인 없이 소환사 이름으로 들어감 (사용자 결정 2026-12-14).
 */
export class OnlineLobbyScene extends Scene {
  private session: LobbySession | null = null;
  private off: (() => void) | null = null;
  private head!: GameObjects.Container;
  private list!: GameObjects.Container;
  private chatBox!: GameObjects.Container;
  private dialog: GameObjects.Container | null = null;
  private chatField: TextField | null = null;
  /** 대기 중인 방만 보기 [제안] */
  private waitingOnly = false;
  private filterBtn: GameObjects.Container | null = null;
  /** 모임 시간 창이 열려 있으면 이름을 보는 시간 (없으면 undefined) */
  private meetPick: number | null | undefined = undefined;
  private meetSeen: MeetView[] | null = null;
  /** 지난번 접속자 (친구가 새로 들어오면 알림) */
  private seenUsers: Set<string> | null = null;
  private scrollY = 0;
  private maxScroll = 0;
  private listBottom = 0;
  private drag: { y: number; start: number; moved: boolean } | null = null;
  /** 붙지 못하는 까닭 [제안 2026-12-30] (붙으면 지움) */
  private trouble: LinkTrouble | null = null;
  /** 까닭을 알아보는 중 */
  private asking = false;
  /** 새 버전이 나와 있음 */
  private fresh = false;

  constructor() {
    super('online');
  }

  create(): void {
    const { width: W, height: H } = this.scale;
    this.dialog = null;
    this.chatField = null;
    this.seenUsers = null;
    this.meetPick = undefined;
    this.meetSeen = null;
    this.trouble = null;
    this.asking = false;
    this.fresh = false;
    this.scrollY = 0;
    this.listBottom = H - FOOT_H;
    if (serverUrl() && askPromise(this, () => this.scene.start('title'))) return;
    leather(this, 0, 0, W, H);
    sceneArt(this, 'screen-bg-online', 0x857a80);
    this.list = this.add.container(0, 0);
    // 목록 밖으로 밀린 방은 가림
    const shape = this.make.graphics({}, false).fillRect(0, LIST_TOP, W, this.listBottom - LIST_TOP);
    this.list.setMask(shape.createGeometryMask());
    this.head = this.add.container(0, 0);
    this.chatBox = this.add.container(0, 0);
    this.events.once('shutdown', () => this.off?.());

    if (!serverUrl()) return this.notice('온라인 서버가 아직 준비되지 않았어요.\n서버를 배포한 뒤에 열립니다.');
    const name = loadSave().name;
    if (!name) return this.askName();
    this.connect(name);
  }

  private connect(name: string): void {
    // 방에서 돌아왔으면 방 연결은 닫고, 대기실 연결은 다시 씀
    online.room?.close();
    online.room = null;
    if (!online.lobby || online.lobby.status === 'closed') {
      online.lobby?.close();
      online.lobby = new LobbySession(name);
    }
    this.session = online.lobby;
    this.session.go = null;
    this.off = this.session.on(() => this.update2());
    this.drawStatic();
    this.update2();
    // 방에서 쫓겨나거나 들어가지 못했으면 그 까닭
    const why = this.registry.get('online-notice') as string | undefined;
    if (why) {
      this.registry.remove('online-notice');
      this.toast(why);
    }
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!this.dialog && p.y > LIST_TOP && p.y < this.listBottom) this.drag = { y: p.y, start: this.scrollY, moved: false };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!this.drag || !p.isDown) return;
      if (!this.drag.moved && Math.abs(p.y - this.drag.y) < 10) return;
      this.drag.moved = true;
      this.setScroll(this.drag.start - (p.y - this.drag.y));
    });
    this.input.on('pointerup', () => this.time.delayedCall(0, () => (this.drag = null)));
  }

  /** 이름이 없으면 먼저 적음 (연대기의 소환사 이름과 같음) */
  private askName(): void {
    const { width: W, height: H } = this.scale;
    text(this, W / 2, H / 2 - 120, '온라인에서 쓸 이름을 적어 주세요', 24, COLOR.gold, { fontStyle: '900' }).setOrigin(0.5);
    const box = textInput(this, 60, H / 2 - 60, W - 120, 64, { max: NAME_MAX, placeholder: '소환사 이름' });
    const go = () => {
      const v = box.field.value.trim();
      if (!v) return;
      box.destroy();
      this.children.removeAll(true);
      leather(this, 0, 0, W, H);
      this.list = this.add.container(0, 0);
      this.head = this.add.container(0, 0);
      this.chatBox = this.add.container(0, 0);
      this.connect(v);
    };
    box.field.addEventListener('keydown', (e) => e.key === 'Enter' && go());
    button(this, 60, H / 2 + 30, '들어가기', go, { w: W - 120, h: 64, size: 24, align: 'center' });
    onBack(this, () => this.scene.start('title'));
    button(this, 10, 8, '◀ 처음', () => this.scene.start('title'), { w: 110, h: 48, color: COLOR.subtle, align: 'center', size: 18 });
  }

  private notice(msg: string): void {
    const { width: W, height: H } = this.scale;
    onBack(this, () => this.scene.start('title'));
    button(this, 10, 8, '◀ 처음', () => this.scene.start('title'), { w: 110, h: 48, color: COLOR.subtle, align: 'center', size: 18 });
    text(this, W / 2, H / 2, msg, 22, COLOR.ink, { align: 'center', lineSpacing: 10 }).setOrigin(0.5);
  }

  // ─── 그리기 ────────────────────────────────────────

  /** 바뀌지 않는 것: 머리 줄, 단추, 채팅 입력 */
  private drawStatic(): void {
    const { width: W, height: H } = this.scale;
    this.add.rectangle(0, 0, W, 64, 0x000000, 0.25).setOrigin(0).setDepth(-1);
    onBack(this, () => this.leave());
    button(this, 10, 8, '◀ 처음', () => this.leave(), { w: 110, h: 48, color: COLOR.subtle, align: 'center', size: 18 });
    text(this, 136, 32, '온라인 대기실', 28, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5);
    // 큰 단추 하나: 빠른 입장. 방 만들기는 그 옆에 작게
    button(this, 12, H - 98, '방 만들기', () => this.whenOpen(() => this.createDialog()), { w: 214, h: 84, size: 25, align: 'center', color: 0x35528f });
    button(this, 238, H - 98, '빠른 입장', () => this.whenOpen(() => this.session?.send({ t: 'quick', friends: loadFriends() })), { w: W - 250, h: 84, size: 34, align: 'center' });
    text(this, 18, LIST_TOP - 32, '열린 방', 24, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5);
    try {
      this.waitingOnly = localStorage.getItem(FILTER_KEY) === 'waiting';
    } catch {
      this.waitingOnly = false;
    }
    this.drawFilter();
    this.add.rectangle(0, this.listBottom, W, FOOT_H, 0x140b07, 0.86).setOrigin(0).setDepth(-1);
    this.add.rectangle(0, this.listBottom, W, 3, COLOR.brass).setOrigin(0);
    // 채팅 입력: 「@이름 할 말」은 귓속말
    const input = textInput(this, 12, H - 168, W - 150, 58, { max: 200, placeholder: '할 말 (@이름 으로 귓속말)' });
    this.chatField = input;
    const sendChat = () => {
      const v = input.field.value.trim();
      if (!v || !this.whenOpen()) return;
      const m = v.match(/^@(\S+)\s+(.+)$/);
      this.session?.send(m ? { t: 'chat', text: m[2], to: m[1] } : { t: 'chat', text: v });
      input.field.value = '';
    };
    input.field.addEventListener('keydown', (e) => e.key === 'Enter' && sendChat());
    button(this, W - 128, H - 168, '보내기', sendChat, { w: 116, h: 58, size: 20, align: 'center', color: COLOR.subtle });
  }

  /** 받은 내용이 바뀔 때마다 */
  private update2(): void {
    const s = this.session;
    if (!s) return;
    if (s.go) {
      const go = s.go;
      s.go = null;
      return this.enterRoom(go.roomId, go.password ?? '');
    }
    const { width: W } = this.scale;
    this.head.removeAll(true);
    const status = s.status === 'open' ? `접속 ${s.users.length}명` : s.status === 'closed' ? '연결 끊김' : '연결 중…';
    const pals = s.users.filter((u) => loadFriends().includes(u)).length;
    if (s.status === 'open') this.head.add(button(this, W - 226, 8, `${status}${pals ? ` · ★${pals}` : ''} ▸`, () => this.usersDialog(), { w: 214, h: 50, size: 19, align: 'center', color: COLOR.subtle }));
    else this.head.add(text(this, W - 16, 32, status, 19, BAD, { fontStyle: 'bold' }).setOrigin(1, 0.5));
    if (s.error) {
      this.toast(s.error);
      s.error = '';
    }
    this.drawMiddle(s);
    this.drawChat(s);
    this.drawMeet(s);
    if (s.invite) {
      const inv = s.invite;
      s.invite = null;
      if (!loadMutes().includes(inv.from)) this.inviteDialog(inv);
    }
  }

  /** 모임 시간 [제안 2026-12-30]: 방 단추 아래 한 줄. 누르면 앞으로 24시간 창 */
  private drawMeet(s: LobbySession): void {
    const { width: W } = this.scale;
    if (s.meets !== this.meetSeen) {
      this.meetSeen = s.meets;
      if (s.meets) {
        gotMeets(s.meets);
        forgetMeets();
      }
      if (this.meetPick !== undefined) this.openMeet();
    }
    const meets = s.meets ?? [];
    const now = Date.now();
    const live = meets.some((m) => isNow(m, now));
    // 예전 서버면 비활성
    this.head.add(button(this, 12, MEET_TOP, lobbyLine(meets, now), () => this.whenOpen(() => ((this.meetPick = null), this.openMeet())), { w: W - 24, h: 50, size: 19, align: 'center', color: live ? 0x2f8a4a : meets.length ? 0x6a4a18 : COLOR.subtle, disabled: s.status === 'open' && !s.meets }));
  }

  private openMeet(): void {
    const s = this.session;
    if (!s) return;
    const pick = this.meetPick ?? null;
    this.closeDialog();
    this.meetPick = pick;
    this.openDialog(
      meetPanel(this, {
        meets: s.meets ?? [],
        picked: pick,
        toggle: (at, on) =>
          this.whenOpen(() => {
            this.meetPick = at;
            s.send({ t: 'meet', at, on });
          }),
        share: (m) =>
          void shareText('굴려라 기사단', meetInvite(m, Date.now()), `${location.origin}${location.pathname}`).then((r) => {
            if (this.scene.isActive() && r !== 'shared') this.toast(r === 'copied' ? '글과 주소를 복사했어요. 대화방에 붙여 넣으세요' : '보내지 못했어요');
          }),
        close: () => this.closeDialog(),
      }),
    );
  }

  /** 누가 나를 방으로 부름 [제안]: 들어가기 / 괜찮아요 */
  private inviteDialog(inv: { from: string; roomId: string; number: number; title: string; password?: string }): void {
    const { width: W, height: H } = this.scale;
    this.closeDialog();
    haptics.buzz([40, 60, 40]);
    const c = this.add.container(0, 0).setDepth(100);
    c.add(this.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0).setInteractive());
    c.add(this.add.rectangle(40, H / 2 - 150, W - 80, 280, COLOR.panelDark).setOrigin(0).setStrokeStyle(3, COLOR.goldN));
    const friend = loadFriends().includes(inv.from);
    c.add(fitText(text(this, W / 2, H / 2 - 104, `${friend ? '★ ' : ''}${inv.from} 님이 부릅니다`, 26, COLOR.gold, { fontStyle: '900' }).setOrigin(0.5), W - 120));
    c.add(fitText(text(this, W / 2, H / 2 - 54, `${inv.number}번 방 「${inv.title}」`, 21, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0.5), W - 120));
    const bw = (W - 160) / 2;
    c.add(button(this, 70, H / 2 + 10, '들어가기', () => {
      this.closeDialog();
      this.enterRoom(inv.roomId, inv.password ?? '');
    }, { w: bw, h: 64, size: 22, align: 'center' }));
    c.add(button(this, 90 + bw, H / 2 + 10, '괜찮아요', () => this.closeDialog(), { w: bw, h: 64, size: 22, align: 'center', color: COLOR.subtle }));
    this.openDialog(c);
  }

  /** 「대기 중인 방만」 단추: 누를 때마다 켬·끔 (이 기기에 저장) */
  private drawFilter(): void {
    const W = this.scale.width;
    this.filterBtn?.destroy();
    this.filterBtn = button(this, W - 232, LIST_TOP - 52, this.waitingOnly ? '● 대기 중인 방만' : '○ 대기 중인 방만', () => {
      this.waitingOnly = !this.waitingOnly;
      try {
        localStorage.setItem(FILTER_KEY, this.waitingOnly ? 'waiting' : 'all');
      } catch {
        /* 막힌 브라우저 */
      }
      this.drawFilter();
      if (this.session) this.drawMiddle(this.session);
    }, { w: 220, h: 48, size: 17, align: 'center', color: this.waitingOnly ? 0x2f6fd6 : COLOR.subtle });
  }

  /** 붙어 있을 때만 함. 아니면 까닭을 알림 (예전에는 눌러도 아무 일이 없었음) */
  private whenOpen(fn?: () => void): boolean {
    if (this.session?.status !== 'open') return this.toast('아직 연결되지 않았어요'), false;
    fn?.();
    return true;
  }

  /** 붙어 있으면 방 목록, 아니면 까닭과 할 일 [제안 2026-12-30] */
  private drawMiddle(s: LobbySession, ask = true): void {
    if (s.status === 'open') {
      this.trouble = null;
      return this.drawRooms(s.rooms);
    }
    this.list.removeAll(true);
    this.maxScroll = 0;
    this.setScroll(0);
    // 다시 붙어 볼 때마다 까닭도 새로 알아봄 (인터넷이 끊겼다가 서버만 안 되는 식으로 바뀔 수 있음)
    if (ask && !this.asking && s.status !== 'connecting' && !s.refused) {
      this.asking = true;
      void Promise.all([findTrouble(), checkUpdateNow()]).then(([trouble, fresh]) => {
        this.asking = false;
        if (!this.scene.isActive() || this.session !== s || s.status === 'open') return;
        this.trouble = trouble;
        this.fresh = fresh && trouble !== 'offline';
        this.drawMiddle(s, false);
      });
    }
    this.list.add(
      linkPanel(this, LIST_TOP + 8, s.status, linkWords(s.status, this.trouble, { refused: s.refused, fresh: this.fresh }), this.fresh && !s.refused, {
        retry: () => this.reconnect(),
        solo: () => {
          online.lobby?.close();
          online.lobby = null;
          this.scene.start('lobby');
        },
        reload: () => location.reload(),
      }),
    );
  }

  private drawRooms(all: RoomSummary[]): void {
    const { width: W } = this.scale;
    this.list.removeAll(true);
    const rooms = this.waitingOnly ? all.filter((r) => r.status === 'waiting') : all;
    if (rooms.length === 0 && all.length > 0) this.list.add(text(this, W / 2, LIST_TOP + 60, `대기 중인 방이 없어요 (진행 중 ${all.length}개는 숨김)`, 18, COLOR.muted).setOrigin(0.5));
    if (all.length === 0) this.drawCamp();
    const friends = new Set(loadFriends());
    rooms.forEach((r, i) => this.roomCard(r, LIST_TOP + i * (ROW_H + 10), friends));
    this.maxScroll = Math.max(0, rooms.length * (ROW_H + 10) + 10 - (this.listBottom - LIST_TOP));
    this.setScroll(this.scrollY);
  }

  /** 방 한 칸: 왼쪽에 맵 그림, 오른쪽에 제목과 자리 등불(찬 자리는 밝게) */
  private roomCard(r: RoomSummary, y: number, friends: ReadonlySet<string>): void {
    const W = this.scale.width;
    const put = (o: GameObjects.GameObject) => this.list.add(o);
    // 친구가 있는 방은 금테와 「★ 이름」 [제안]
    const inRoom = (r.names ?? []).filter((n) => friends.has(n));
    const playing = r.status === 'playing';
    const full = r.players >= r.max;
    const bg = this.add.rectangle(12, y, W - 24, ROW_H, playing ? 0x1d1410 : 0x2f2016, 0.97).setOrigin(0);
    put(onPress(bg.setInteractive({ useHandCursor: true }), () => !this.drag?.moved && this.pickRoom(r)));
    const map = MAPS.find((m) => m.name === r.mapName);
    const key = map ? assetId.map(map.id) : '';
    if (key && this.textures.exists(key)) put(coverImage(this, key, 12, y, 196, ROW_H, 0.45).setAlpha(playing ? 0.55 : 1));
    else put(text(this, 110, y + ROW_H / 2, '?', 84, '#ffd98a', { fontStyle: '900', stroke: '#1a0e08', strokeThickness: 10 }).setOrigin(0.5));
    const g = this.add.graphics();
    g.fillGradientStyle(0x2f2016, 0x2f2016, 0x2f2016, 0x2f2016, 0, 1, 0, 1).fillRect(140, y, 69, ROW_H);
    g.lineStyle(inRoom.length ? 4 : 2, inRoom.length ? COLOR.goldN : COLOR.brass, inRoom.length ? 1 : 0.7).strokeRect(12, y, W - 24, ROW_H);
    // 자리 등불
    for (let i = 0; i < r.max; i++) {
      const [lx, ly] = [234 + i * 30, y + 104];
      if (i < r.players) g.fillStyle(0xffb44a, 0.28).fillCircle(lx, ly, 15).fillStyle(0xffd98a, 1).fillCircle(lx, ly, 9);
      else g.fillStyle(0x000000, 0.5).fillCircle(lx, ly, 9).lineStyle(2, 0x7a6248, 1).strokeCircle(lx, ly, 9);
    }
    put(g);
    put(text(this, 26, y + 24, `${r.number}번`, 21, '#ffffff', { fontStyle: '900', stroke: '#160a08', strokeThickness: 6 }).setOrigin(0, 0.5));
    const [state, tone] = playing ? [r.noWatch ? '진행 중' : '구경하기 ▸', '#9fc3ff'] : full ? ['꽉 참', COLOR.muted] : ['들어가기 ▸', '#9be37a'];
    const tag = text(this, W - 28, y + 104, state, 21, tone, { fontStyle: '900' }).setOrigin(1, 0.5);
    put(tag);
    put(fitText(text(this, 222, y + 30, `${r.locked ? '비밀 · ' : ''}${r.title}`, 27, '#ffffff', { fontStyle: '900' }).setOrigin(0, 0.5), W - 250));
    const note = inRoom.length ? `★ ${inRoom.join(', ')} 님이 있어요` : `${r.mapName} · ${r.mode} · ${r.rule}${r.cap === null ? '' : ` · 상한 ${r.cap}`}`;
    put(fitText(text(this, 222, y + 66, note, 19, inRoom.length ? COLOR.gold : '#d9c6a2', { fontStyle: 'bold' }).setOrigin(0, 0.5), W - 250));
  }

  /** 아직 방이 없을 때: 등불을 둘러싼 셋이 기다리는 자리 */
  private drawCamp(): void {
    const W = this.scale.width;
    const mid = (LIST_TOP + this.listBottom) / 2;
    const put = <T extends GameObjects.GameObject>(o: T): T => (this.list.add(o), o);
    put(glow(this, W / 2, mid + 40, 620, 420, 0xffa040, 0.5));
    put(this.add.ellipse(W / 2, mid + 112, 520, 96, 0x000000, 0.4));
    ([['kay', -178, 224, false], ['tessa', 178, 224, true], ['gren', 0, 252, false]] as const).forEach(([id, dx, h, flip], i) => {
      const key = assetId.piece(id);
      if (!this.textures.exists(key)) return;
      const img = put(this.add.image(W / 2 + dx, mid + 112 + (i === 2 ? 14 : 0), key).setOrigin(0.5, 1).setFlipX(flip));
      img.setScale(h / img.height);
      if (!calm()) this.tweens.add({ targets: img, scaleY: img.scaleY * 1.025, duration: 900 + i * 130, ease: 'Sine.easeInOut', yoyo: true, repeat: -1 });
    });
    put(text(this, W / 2, mid - 226, '아직 열린 방이 없어요', 36, COLOR.gold, { fontStyle: '900', stroke: '#160a08', strokeThickness: 7 }).setOrigin(0.5));
    put(text(this, W / 2, mid - 178, '「빠른 입장」을 누르면 방이 열리고, 봇과 두며 기다릴 수 있어요', 20, COLOR.ink, { fontStyle: 'bold', stroke: '#160a08', strokeThickness: 4 }).setOrigin(0.5));
    put(text(this, W / 2, mid + 168, '누가 들어오면 알려 드려요', 20, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0.5));
  }

  private setScroll(v: number): void {
    this.scrollY = Math.max(0, Math.min(this.maxScroll, v));
    this.list.setY(-this.scrollY);
  }

  private drawChat(s: LobbySession): void {
    const W = this.scale.width;
    this.chatBox.removeAll(true);
    const top = this.listBottom + 14;
    // 친구가 새로 들어오면 알림
    const friends = new Set(loadFriends());
    if (this.seenUsers && s.status === 'open') for (const u of s.users) if (friends.has(u) && !this.seenUsers.has(u)) this.toast(`★ 친구 ${u} 님이 접속했습니다`);
    if (s.status === 'open' && s.users.length) this.seenUsers = new Set(s.users);
    const muted = loadMutes();
const lines = s.chat.filter((l) => heard(l, s.name, muted)).slice(-CHAT_LINES);
    if (!lines.length) this.chatBox.add(text(this, W / 2, top + 52, '여기에 이야기가 올라와요. 먼저 인사해 보세요', 19, COLOR.muted).setOrigin(0.5));
    lines.forEach((l, i) => this.chatBox.add(fitText(text(this, 18, top + i * 28, chatText(l), 19, chatColor(l, s.name)), W - 36)));
  }

  // ─── 방 ────────────────────────────────────────────

  private pickRoom(r: RoomSummary): void {
    if (r.status === 'playing' && r.noWatch) return this.toast('관전을 막은 방이에요. 판이 끝나면 들어갈 수 있어요');
    if (r.locked) return this.passwordDialog(r);
    this.enterRoom(r.id, '');
  }

  private enterRoom(roomId: string, password: string): void {
    const name = this.session?.name || loadSave().name || '손님';
    online.room?.close();
    online.room = new RoomSession(roomId, name, password);
    this.scene.start('online-room');
  }

  private createDialog(): void {
    const { width: W, height: H } = this.scale;
    this.closeDialog();
    const c = this.add.container(0, 0).setDepth(100);
    c.add(this.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0).setInteractive());
    c.add(this.add.rectangle(40, H / 2 - 220, W - 80, 400, COLOR.panelDark).setOrigin(0).setStrokeStyle(3, COLOR.goldN));
    c.add(text(this, W / 2, H / 2 - 180, '방 만들기', 28, COLOR.gold, { fontStyle: '900' }).setOrigin(0.5));
    const name = this.session?.name ?? '';
    const title = textInput(this, 70, H / 2 - 130, W - 140, 60, { max: TITLE_MAX, placeholder: `방 제목 (비우면 「${name}의 방」)` });
    const pw = textInput(this, 70, H / 2 - 56, W - 140, 60, { max: NAME_MAX, placeholder: '비밀번호 (비우면 누구나)' });
    c.add([title, pw]);
    const make = () => {
      this.session?.send({ t: 'create', title: title.field.value, password: pw.field.value });
      this.closeDialog();
    };
    c.add(button(this, 70, H / 2 + 40, '만들기', make, { w: (W - 160) / 2, h: 64, size: 22, align: 'center' }));
    c.add(button(this, 90 + (W - 160) / 2, H / 2 + 40, '그만두기', () => this.closeDialog(), { w: (W - 160) / 2, h: 64, size: 22, align: 'center', color: COLOR.subtle }));
    this.openDialog(c);
  }

  /** 접속자·친구 창 [제안]: 귓속말 준비, 친구 넣기·빼기 (친구는 이 기기에 이름으로 저장) */
  private usersDialog(): void {
    const s = this.session;
    if (!s) return;
    const { width: W, height: H } = this.scale;
    this.closeDialog();
    const friends = loadFriends();
    const online2 = new Set(s.users);
    const save = loadSave();
    const rows: { name: string; on: boolean }[] = [
      ...s.users.filter((u) => friends.includes(u)).map((name) => ({ name, on: true })),
      ...s.users.filter((u) => !friends.includes(u)).map((name) => ({ name, on: true })),
      ...friends.filter((f) => !online2.has(f)).map((name) => ({ name, on: false })),
    ].slice(0, 14);
    const c = this.add.container(0, 0).setDepth(100);
    c.add(this.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0).setInteractive().on('pointerdown', () => this.closeDialog()));
    const boxH = Math.min(H - 80, 130 + Math.max(1, rows.length) * 62);
    const y0 = (H - boxH) / 2;
    c.add(this.add.rectangle(20, y0, W - 40, boxH, COLOR.panelDark).setOrigin(0).setStrokeStyle(3, COLOR.goldN).setInteractive());
    c.add(text(this, 40, y0 + 34, `접속자 ${s.users.length}명 · 친구 ${friends.length}명`, 24, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5));
    c.add(button(this, W - 132, y0 + 10, '닫기', () => this.closeDialog(), { w: 96, h: 48, size: 18, align: 'center', color: COLOR.subtle }));
    c.add(button(this, W - 272, y0 + 10, '말 가리기', () => this.muteDialog(), { w: 132, h: 48, size: 18, align: 'center', color: COLOR.subtle }));
    const muted = loadMutes();
    if (!rows.length) c.add(text(this, 40, y0 + 90, '아무도 없습니다', 19, COLOR.muted));
    rows.forEach((r, i) => {
      const y = y0 + 76 + i * 62;
      const isFriend = friends.includes(r.name);
      const me = r.name === s.name;
      const badge = r.on ? s.badges[r.name] : undefined;
      const where = s.rooms.find((x) => x.names?.includes(r.name));
      const label = `${isFriend ? '★ ' : ''}${r.name}${badge ? ` 「${badge}」` : ''}${me ? ' (나)' : ''}${!me && muted.includes(r.name) ? ' · 말 가림' : ''}${where ? ` · ${where.number}번 방에 있음` : r.on ? '' : ' · 접속 안 함'}`;
      // 온라인 상대 전적이 있으면 이름 아래 한 줄 [제안]
      const record = me ? null : rivalLine(save, r.name);
      c.add(fitText(text(this, 40, y + (record ? 15 : 26), label, 20, r.on ? COLOR.ink : COLOR.muted, { fontStyle: isFriend ? 'bold' : 'normal' }).setOrigin(0, 0.5), W - 380));
      if (record) c.add(fitText(text(this, 40, y + 41, record, 17, COLOR.muted).setOrigin(0, 0.5), W - 380));
      if (me) return;
      if (r.on)
        c.add(button(this, W - 336, y, '귓속말', () => {
          this.closeDialog();
          if (this.chatField) {
            this.chatField.field.value = `@${r.name} `;
            this.chatField.field.focus();
          }
        }, { w: 130, h: 52, size: 18, align: 'center' }));
      c.add(button(this, W - 196, y, isFriend ? '친구 빼기' : '친구 넣기', () => {
        const added = toggleFriend(r.name);
        this.toast(added ? `★ ${r.name} 님을 친구로 넣었습니다` : `${r.name} 님을 친구에서 뺐습니다`);
        this.usersDialog();
        if (this.session) this.drawChat(this.session);
      }, { w: 160, h: 52, size: 18, align: 'center', color: isFriend ? COLOR.subtle : 0x2f6fd6 }));
    });
    this.openDialog(c);
  }

  /** 말 가리기 창: 닫으면 접속자 창으로 돌아감 */
  private muteDialog(): void {
    const s = this.session;
    if (!s) return;
    this.closeDialog();
    const people = talkers(s.chat, s.users, s.name, loadMutes());
    this.openDialog(mutePanel(this, people, { change: () => this.session && this.drawChat(this.session), complain: (name, reason) => s.send({ t: 'complain', name, reason }), close: () => this.usersDialog() }).setDepth(100));
  }

  private passwordDialog(r: RoomSummary): void {
    const { width: W, height: H } = this.scale;
    this.closeDialog();
    const c = this.add.container(0, 0).setDepth(100);
    c.add(this.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0).setInteractive());
    c.add(this.add.rectangle(40, H / 2 - 170, W - 80, 300, COLOR.panelDark).setOrigin(0).setStrokeStyle(3, COLOR.goldN));
    c.add(fitText(text(this, W / 2, H / 2 - 130, `${r.number}번 「${r.title}」 비밀번호`, 24, COLOR.gold, { fontStyle: '900' }).setOrigin(0.5), W - 120));
    const pw = textInput(this, 70, H / 2 - 90, W - 140, 60, { max: NAME_MAX, placeholder: '비밀번호' });
    c.add(pw);
    const go = () => {
      const v = pw.field.value;
      this.closeDialog();
      this.enterRoom(r.id, v);
    };
    pw.field.addEventListener('keydown', (e) => e.key === 'Enter' && go());
    c.add(button(this, 70, H / 2 + 10, '들어가기', go, { w: (W - 160) / 2, h: 64, size: 22, align: 'center' }));
    c.add(button(this, 90 + (W - 160) / 2, H / 2 + 10, '그만두기', () => this.closeDialog(), { w: (W - 160) / 2, h: 64, size: 22, align: 'center', color: COLOR.subtle }));
    this.openDialog(c);
  }

  /** 창이 떠 있는 동안은 아래 채팅 칸이 눌리지 않게 숨김 */
  private openDialog(c: GameObjects.Container): void {
    this.dialog = c;
    this.chatField?.setVisible(false);
  }

  private closeDialog(): void {
    this.dialog?.destroy();
    this.dialog = null;
    this.meetPick = undefined;
    this.chatField?.setVisible(true);
  }

  private reconnect(): void {
    online.lobby?.close();
    online.lobby = null;
    this.off?.();
    this.scene.restart();
  }

  private leave(): void {
    online.lobby?.close();
    online.lobby = null;
    this.scene.start('title');
  }

  private toast(msg: string): void {
    const W = this.scale.width;
    const t = fitText(text(this, W / 2, this.scale.height - 120, msg, 20, '#ffffff', { fontStyle: 'bold', backgroundColor: '#1c120aee', padding: { x: 14, y: 10 } }).setOrigin(0.5).setDepth(150), W - 40);
    this.tweens.add({ targets: t, alpha: 0, delay: 2200, duration: 400, onComplete: () => t.destroy() });
  }
}

export function chatText(l: ChatLine): string {
  if (l.system) return `· ${l.text}`;
  if (l.to) return `${l.from} → ${l.to} (귓속말): ${l.text}`;
  return `${l.from}: ${l.text}`;
}

export function chatColor(l: ChatLine, me: string): string {
  if (l.system) return COLOR.muted;
  if (l.to) return '#e7a8ff';
  return l.from === me ? COLOR.gold : COLOR.ink;
}
