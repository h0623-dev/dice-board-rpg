import { GameObjects, Scene, type Input, type Time } from 'phaser';
import {
  GAUGE_FULL,
  applyAction,
  addSeriesGame,
  roomConfig,
  newSeries,
  seriesDone,
  settleGuess,
  josa,
  seriesStandings,
  type Series,
  botAction,
  botActionFor,
  BOT_LEVEL_NAMES,
  HABIT_NAMES,
  HABIT_NOTES,
  addStyle,
  gameStyle,
  isShadowName,
  nerveText,
  shadowBotAction,
  type ShadowSeat,
  habitFor,
  type BotHabit,
  type BotLevel,
  timeoutAction,
  CHAPTERS,
  addBonds,
  bondBetween,
  bondsMet,
  addRun,
  bestRun,
  runLead,
  runOf,
  runTile,
  turnsDone,
  type BestRun,
  addReplay,
  newAchievements,
  nearestProgress,
  mapRecordLine,
  mapRecordSummary,
  STORY_MAPS,
  ROUND_LIMIT,
  packReplay,
  answerPuzzle,
  ownGame,
  practiceAt,
  practiceLead,
  practiceLine,
  replayConfig,
  replayRanks,
  replayStateAt,
  type OngoingGame,
  type ReplayRecord,
  ORDERS,
  battleLine,
  addGame,
  addDaily,
  gameSummary,
  gameHighlights,
  luckFor,
  distanceTimeline,
  type DailyRecord,
  type DiceSkin,
  JOURNEY,
  addJourney,
  goalMet,
  goalProgress,
  goalTexts,
  goalValue,
  isMyMap,
  isWeekMap,
  readNameCard,
  journeyStage,
  journeyStars,
  openStages,
  starCount,
  totalStars,
  type JourneyStage,
  diceOfFeat,
  diceSkin,
  chronicleEntry,
  minPlaySeconds,
  markChapterSeen,
  gameResult,
  matchGp,
  chessman,
  championChessman,
  playerDistance,
  TILE_NAMES,
  TILE_HELP,
  tileLegend,
  dailyCompare,
  findReplay,
  toggleKeep,
  marketFor,
  newlyAffordable,
  weekKey,
  createGame,
  currentPlayer,
  effectiveChessman,
  item,
  itemName,
  keeper as keeperDef,
  keeperAt,
  keeperLabel,
  legalActions,
  rollerOf,
  sampleConfig,
  unitById,
  unitLabel,
  tileLabel,
  tilePlace,
  unitsAt,
  type Action,
  type ChessmanDef,
  SIDE_NAMES,
  type GameConfig,
  type GameEvent,
  type GameState,
  type ItemId,
  type Target,
  type TileId,
  type UnitState,
  type Reach,
  rollReach,
  allied,
  unitDanger,
  reachPercent,
  fateFor,
  forecastBattle,
  forecastCard,
  withTeamGame,
} from '../rules';
import { ASSET_URLS, assetId } from './assets';
import { battleArtOf, fetchBattleArt } from './battleArt';
import { PaceMeter, storePace } from './pace';
import { abilityText } from './chessmanInfo';
import { BATTLE_BOOST, BattleStage, type AttackStyle, type Fighter } from './field/BattleStage';
import { BoardView } from './field/BoardView';
import { DieView } from './field/Dice';
import { Dock, type DockMode, type MenuButton, type MenuGroup } from './field/Dock';
import { PlayerBar } from './field/PlayerBar';
import { CasterBox } from './field/CasterBox';
import { chatBubble } from './field/ChatBubble';
import { loadFriends, toggleFriend } from './friends';
import { theirCardPanel } from './nameCard';
import { fieldMenuPanel, type FieldMenu, type MenuAct, type MenuSwitch } from './fieldMenu';
import { LENS_NAMES, lensSide, nextLensSide, setLensSide } from './lens';
import { portraitLayout, thumbLayout, TOP_H, type PortraitLayout, type Rect } from './layout';
import { loadThumbLeft, storeThumbLeft } from './thumb';
import { chessmanFace } from './portrait';
import { loadBattleFast, loadReachOn, loadReplays, loadSave, loadSpeed, loadTipsSeen, loadPuzzles, storeBattleFast, storeOngoing, storePuzzles, storeReachOn, storeReplays, storeSave, storeSpeed, storeTipsSeen } from './save';
import { sfx } from './sfx';
import { shake } from './shake';
import { haptics, keepScreenOn, shareText } from './device';
import { dayText, resultCard } from './resultView';
import { sharePanel } from './sharePanel';
import { talePanel } from './talePanel';
import { clipControl, type ClipControl } from './clipPanel';
import { photoInfo } from './photo';
import { photoPanel } from './photoPanel';
import { drum, drumPress, leather, orderName, parchment, ribbon } from './chrome';
import { onMeetTime } from './meet';
import { company, waitingAlone, watchWords, type WatchWords } from './waitGame';
import { online, serverUrl, shareReplay, storeRejoin, type RoomSession } from './net';
import { showDailyBoard } from './dailyBoard';
import { submitDaily } from './dailyWait';
import { drawSeatShape, seatBadge } from './seatMark';
import { needsPick, picksFor, type TilePick } from './picks';
import { practicePanel } from './practicePanel';
import { logText } from './logText';
import { compareDuel, duelInvite, duelRecord, duelReply, duelScore, scoreText, sentScore, type Duel } from './challenge';
import { sendDuel } from './challengePanel';
import { RECAP_KEEP, headline, justArrived, recap, runSteps, type RecapLine, type RecapStep } from './recap';
import { outlookPanel } from './outlookPanel';
import { reviewPanel } from './reviewPanel';
import { countUsed, type UsedCount } from './usedCards';
import { usedPanel } from './usedPanel';
import { lessonBox, lessonIntro, lessonOutro } from './lesson';
import { pointer } from './pointer';
import { loadPuzzleItems, pickIndex, puzzleAnswerPanel, startPuzzle } from './puzzles';
import { chatColor, chatText } from './OnlineLobbyScene';
import { heard, loadMutes, talkers } from './mutes';
import { BotTalk, loadBotTalk, storeBotTalk } from './botTalk';
import { Caster, type Call, loadCaster, storeCaster } from './caster';
import { loadNight, storeNight } from './night';
import { calm, saverOn, setSaver, stayAwake } from './calm';
import { ghostLabel, loadGhostOn, storeGhostOn } from './ghost';
import { QUICK_WORDS, mutePanel, talkMenu } from './talkPanel';
import { textInput } from './textInput';
import { ATTR_COLORS, COLOR, playerColor, playerSeat, usePlayerColors, STAT_NAMES, button, fitText, personalName, pillLabel, text, onPress, onTop } from './theme';
import { hardMove } from './hardBot';
import { advice, branchText, choiceText, dangerLevel, dangerLines, peekText, postText, reachText } from './advice';
import { onBack } from './backKey';
import { music } from './music';

export interface FieldData {
  /** 사람이 조작하는 플레이어 번호. 비우면 봇끼리 */
  humans: number[];
  players?: number;
  seed?: number;
  /** 대기방에서 정한 게임 설정 (없으면 기본 편성 4명). seed는 위 seed로 바꿔 씀 */
  config?: GameConfig;
  /** 턴 제한 시간(초). 사람 차례에 이 시간이 지나면 자동 굴림 [제안]. 비우면 제한 없음 */
  turnTime?: number | null;
  /** 판 기록 다시보기: 이 기록대로 돌림 (사람 없음, 연대기에 적지 않음) */
  replay?: ReplayRecord;
  /** 다시보기가 끝나면 돌아갈 화면 (비우면 연대기) */
  replayHome?: 'title' | 'chronicle' | 'lobby' | 'online-room';
  /** 오늘의 승부를 구경하는 중이면 그 날짜와 고른 자리 [제안 2026-12-30] */
  guess?: { day: string; pick: number };
  /** 다시보기를 이 행동 번호부터 (명장면 보기) [제안] */
  replayFrom?: number;
  /** 다시보기를 멈춘 채로 시작 (연습 판에서 돌아왔을 때) */
  replayHold?: boolean;
  /** 다시보기를 열면서 이 자리의 되짚기 창도 엶 */
  replayReview?: number;
  /** 직접 해 보기 [제안 2026-12-28]: 이 기록의 at수 뒤부터 이어서 두는 연습 판 (등유·연대기·이어 하기에 남기지 않음) */
  practice?: { record: ReplayRecord; at: number; home?: FieldData['replayHome']; /** 「한 수 문제」: 첫 수를 두면 답을 보여 줌 */ puzzle?: { index: number; total: number }; /** 되짚기에서 왔으면 그때 보던 자리 (돌아가면 창을 다시 엶) */ review?: number; /** 「배우기」: 기록에 담긴 데까지는 정해 둔 수를 하나씩 눌러 봄 */ lesson?: true; /** 도전장: 보낸 사람의 기록과 겨룸 */ duel?: Duel };
  /** 봇 실력 [제안]. 비우면 보통 */
  botLevel?: BotLevel;
  /** 하다 만 판 이어 하기: 이 기록까지 바로 돌린 뒤 이어서 [제안] */
  resume?: OngoingGame;
  /** 오늘의 도전 판이면 그 날짜 ('YYYY-MM-DD') */
  daily?: string;
  /** 원정길 판이면 그 구간 [제안 2026-12-29] */
  journey?: string;
  /** 내 그림자와 겨루는 판 [제안 2026-12-30]: 그림자 자리와 두는 법 */
  shadow?: ShadowSeat;
  /** 연전 중이면 지난 판까지의 순위 [제안] */
  series?: Series;
  /** 온라인 대전: 판 설정과 행동은 지금 방 연결(online.room)에서 받음 */
  online?: true;
}

const sameAction = (a: Action, b: Action): boolean => JSON.stringify(a) === JSON.stringify(b);

const SLOT_NAMES = { attack: '공격', defense: '방어', intellect: '지원' };

type LogKind = 'battle' | 'card' | 'other';
type LogFilter = 'all' | 'battle' | 'card' | 'mine';
const LOG_FILTERS: [LogFilter, string][] = [
  ['all', '전체'],
  ['battle', '전투'],
  ['card', '카드'],
  ['mine', '내 차례'],
];
function logKind(t: GameEvent['type']): LogKind {
  if (t.startsWith('battle') || t === 'retreat') return 'battle';
  if (t === 'card' || t === 'item' || t === 'ability') return 'card';
  return 'other';
}

/** 그동안 있었던 일 글자색 */
const RECAP_INK: Record<RecapLine['tone'], string> = { bad: '#ff9a8a', good: '#9be37a', plain: COLOR.ink };

const EVENT_COLOR: Partial<Record<GameEvent['type'], string>> = {
  turn: '#e9c46a',
  'battle-start': '#ff9f80',
  'battle-roll': '#ffc4b0',
  'battle-result': '#ff9f80',
  card: '#d0a8ff',
  item: '#a8e6cf',
  ability: '#8fd3ff',
  over: '#e9c46a',
};

/** 「자동 진행 중」 단추 너비 */
const AUTO_W = 280;

/**
 * 필드 화면: 규칙 엔진 상태를 그리고, 사람은 버튼·칸·카드를 눌러서, 봇은 자동으로 진행.
 * 그림은 manifest에 파일이 있으면 쓰고, 없으면 코드로 그린 단색 도형.
 */
export class FieldScene extends Scene {
  private state!: GameState;
  private humans = new Set<number>();
  /** 이번 판 처음 설정과 지금까지 고른 행동 (다시보기 저장용) */
  private config!: GameConfig;
  private actions: Action[] = [];
  /** 결과 공유로 받은 이 판 다시보기 주소 (두 번 올리지 않게) */
  private sharedUrl: string | undefined;
  /** 다시보기에서 다음에 둘 행동 번호 */
  private resumeFrom: OngoingGame | null = null;
  private fromLobby = false;
  /** 내가 고르지 않은 내 행동 번호 (자동 진행·시간 넘김) */
  private notMine = new Set<number>();
  /** 이 판을 시작한 시각 (하다 만 판 저장용) */
  private startedAt = '';
  /** 이 판을 연대기에 적은 시각 (다시보기 보관에 씀) */
  private recordedAt = '';
  /** 이 판을 진행한 시간 (화면이 돌아가는 동안만, 이어 하기면 이어서) */
  private playedMs = 0;
  private replayAt = 0;
  /** 소환사가 고른 기사단 (내 연대기). 없으면 자리 번호대로 */
  private myOrder: { pid: number; order: number } | null = null;
  /** 내가 고른 주사위 빛깔 (소환사 자리만) [제안 2026-12-29] */
  private myDice: { pid: number; skin: DiceSkin } | null = null;
  private data0!: FieldData;
  private board!: BoardView;
  private dock!: Dock;
  private playerBar!: PlayerBar;
  /** 세로 화면 배치 (판 = 가운데, 아래 = 엄지 자리) */
  private L!: PortraitLayout;
  private BOARD!: Rect;
  private menu: GameObjects.Container | null = null;
  /** 쓴 카드를 어디까지 세었는지 (창을 열 때만 셈) */
  private used: UsedCount | null = null;
  private overlay!: BattleStage;
  /** 카메라를 마지막으로 맞춘 차례 (턴·플레이어·대기 종류가 바뀌면 그 유닛으로) */
  private focusKey = '';
  /** 진행 기록 줄: kind = 거르기용 (전투·카드·그 밖), mine = 사람 차례이거나 사람이 한 일 */
  /** 그동안 있었던 일 [제안 2026-12-29]: 지나온 걸음들, 지금 보이는 줄들, 하다 만 판에 돌아온 참인지 */
  private steps: RecapStep[] = [];
  private caught: RecapLine[] = [];
  /** 지난 싸움을 다시 보여 주는 중 (진행 기록에 또 적지 않음) [제안 2026-12-29] */
  private rerun = false;
  private returned = false;
  /** from: 채팅 줄이면 말한 사람 */
  private logLines: { text: string; color: string; turn: boolean; kind: LogKind; mine: boolean; from?: string }[] = [];
  private logTurnHuman = false;
  /** 진행 기록 거르기 [제안] */
  private logFilter: LogFilter = 'all';
  private ticker!: GameObjects.Text;
  private tickerMore!: GameObjects.Text;
  private tickerBox!: GameObjects.Container;
  private turnPill!: GameObjects.Container;
  private tip!: GameObjects.Text;
  private popup: GameObjects.Container | null = null;
  private tipBox: GameObjects.Container | null = null;
  private speed = 1;
  private busy = false;
  /** 온라인 대전 연결 (혼자 하기면 null) */
  private net: RoomSession | null = null;
  /** 서버 행동 중 몇 번째까지 화면에 돌렸나 */
  private netAt = 0;
  /** 내 행동을 보내고 서버 답을 기다리는 중 */
  private netWait = false;
  /** 끊겨서 다시 붙는 중이었나 (이어지면 알림) */
  private netDown = false;
  /** 다 따라잡았다고 서버에 알린 행동 번호 */
  private netSynced = -1;
  private netChat = 0;
  private netClock = 0;
  /** 판 중 채팅 창 (온라인) */
  /** 자동 진행 [제안]: 켜면 내 차례를 봇(보통 실력)이 대신 둠 */
  private auto = false;
  /** 연습 판을 넘겨받기 전에 기록대로 보여 줄 수 (전투 도중에 시작할 때) */
  private lead: Action[] = [];
  /** 「한 수 문제」의 답을 아직 고르지 않음 */
  private answering = false;
  private answerShown = false;
  private puzzleTag: GameObjects.Text | null = null;
  /** 「배우기」에서 정해 둔 데까지 마침 */
  private lessonOver = false;
  private rollMark!: GameObjects.Container;
  /** 닿는 칸 보기: 켬끔 단추와, 켜면서 멀어졌으면 끌 때 되돌릴 배율 */
  private reachBtn!: GameObjects.Container;
  private reachOn = false;
  /** 닿는 칸을 엿보는 말 (내 말도 상대 말도) [제안 2026-12-29] */
  private peek: { unit: string; state: GameState; zoom: number; box: GameObjects.Container } | null = null;
  private tipTimer: Time.TimerEvent | null = null;
  private reachZoom: number | null = null;
  /** 내 말이 여럿일 때 닿는 칸을 볼 (둥근 단추가 굴릴) 말과, 다음 말로 바꾸는 단추 */
  private rollPick: string | null = null;
  private nextBtn: GameObjects.Container | null = null;
  /** 어려운 봇이 한 수를 셈하는 중 */
  private thinking = false;
  private autoQueued = false;
  private autoTag: GameObjects.Container | null = null;
  private chatPanel: GameObjects.Container | null = null;
  /** 봇의 한마디 (온라인·다시보기·연습 판에서는 null) [제안 2026-12-29] */
  private botTalk: BotTalk | null = null;
  /** 중계: 구경하는 판과 다시보기에서만 */
  private caster: Caster | null = null;
  private casterBox!: CasterBox;
  /** 이 맵의 지난 기록 (혼자 하는 판만, 온라인·다시보기·연습 판에서는 null) [제안 2026-12-29] */
  private pace = new PaceMeter();
  /** 전투 그림을 받은 시간 (이미 있었으면 0, 아직이면 null) */
  private artMs: number | null = null;
  private rival: BestRun | null = null;
  private rivalHome = false;
  /** 플레이어 번호 → 떠 있는 채팅 말풍선 */
  private bubbles = new Map<number, GameObjects.Container>();
  private chatLines: GameObjects.Container | null = null;
  private submenu: { title: string; groups: MenuGroup[]; picking?: { unit: string; tiles: Map<TileId, TilePick> } } | null = null;
  /** 칸 고르기를 여느라 멀어졌으면 그 전 배율 (닫을 때 되돌림) */
  private pickZoom: number | null = null;
  private tileChoice: ((id: TileId) => boolean) | null = null;
  private lastViewer = 0;
  /** 기기 건네기 가림막 (사람이 2명 이상일 때 다른 사람 차례가 되면) */
  private handoff: GameObjects.Container | null = null;
  private gameOver: GameObjects.Container | null = null;
  private replayTag: GameObjects.Text | null = null;
  private skipBtn: GameObjects.Container | null = null;
  private reviewBtn: GameObjects.Container | null = null;
  /** 다시보기: 끝으로 건너뛰기를 눌렀나 */
  private skipReplay = false;
  /** 다시보기 조작 [제안]: 멈춤 · 한 수 · 빠르기 */
  private replayPaused = false;
  private replayStepOnce = false;
  private replayBar: GameObjects.Container | null = null;
  /** 판 영상 찍기. 못 찍는 기기면 null */
  private clip: ClipControl | null = null;
  private clipBtn: GameObjects.Container | null = null;
  /** 진행 막대를 누른 자리 (움직이는 중이면 끝난 뒤 감) */
  private replayJump: number | null = null;
  /** 깃발 꽂는 중 (결과 화면을 두 번 띄우지 않게) */
  private ending = false;
  /** 판 오른쪽 아래 둥근 굴리기 단추 (사람 차례에만 보임) */
  private rollBtn!: GameObjects.Container;
  private rollDisc!: GameObjects.Arc;
  /** 흔들어 굴리기를 켜 두었는지 (안내 글) */
  private shakeOn = false;
  private rollAction: Action | null = null;
  /** 턴 제한 시간: 남은 초, 1초 시계, 시계를 건 상태 (같은 상태에서 다시 그려도 처음부터 세지 않게) */
  private clockLeft = 0;
  private clock: Phaser.Time.TimerEvent | null = null;
  private clockFor: GameState | null = null;
  private clockBadge!: GameObjects.Container;

  constructor() {
    super('field');
  }

  init(data: FieldData): void {
    const g = data.online ? online.room?.game : null;
    this.net = g ? online.room : null;
    this.watch = this.net ? null : online.room;
    this.watchTag = null;
    this.watchText = '';
    this.netAt = 0;
    this.netWait = false;
    this.netDown = false;
    this.netSynced = -1;
    this.netChat = this.net?.chat.length ?? 0;
    if (g) data = { humans: g.you === null ? [] : [g.you], seed: g.seed, config: g.config, turnTime: g.turnTime, botLevel: g.botLevel, series: g.series };
    if (data.practice) data = { humans: data.humans, seed: data.practice.record.seed, config: replayConfig(data.practice.record), practice: data.practice };
    const r = data.resume;
    this.resumeFrom = r ?? null;
    this.fromLobby = r ? r.lobby : !!data.config && !data.daily && !data.practice && !data.journey && !data.shadow;
    this.data0 = r
      ? { humans: r.humans, seed: r.record.seed, config: replayConfig(r.record), turnTime: r.turnTime, botLevel: r.botLevel, daily: r.daily, journey: r.journey, shadow: r.shadow, series: r.series }
      : { humans: data.replay ? [] : (data.humans ?? [0]), players: data.players ?? 4, seed: data.seed ?? Date.now() % 1_000_000_000, config: data.config, turnTime: data.replay ? null : (data.turnTime ?? null), replay: data.replay, replayHome: data.replayHome, replayFrom: data.replayFrom, replayReview: data.replayReview, guess: data.replay ? data.guess : undefined, botLevel: data.botLevel, daily: data.daily, journey: data.replay ? undefined : data.journey, shadow: data.replay ? undefined : data.shadow, series: data.replay ? undefined : data.series, practice: data.practice };
    this.startedAt = new Date().toISOString();
    this.playedMs = r?.playedMs ?? 0;
    this.speed = loadSpeed();
    this.actions = [];
    this.sharedUrl = undefined;
    this.notMine = new Set(r?.auto);
    this.replayAt = 0;
    this.humans = new Set(this.data0.humans);
    this.busy = false;
    this.submenu = null;
    this.menu = null;
    this.gameOver = null;
    this.replayTag = null;
    this.skipBtn = null;
    this.reviewBtn = null;
    this.skipReplay = false;
    this.replayPaused = !!data.replay && !!data.replayHold;
    this.replayStepOnce = false;
    this.replayBar = null;
    this.clip = this.clipBtn = null;
    this.replayJump = null;
    this.ending = false;
    this.popup = null;
    this.tipBox = null;
    this.logLines = [];
    this.used = null;
    this.steps = [];
    this.caught = [];
    this.rerun = false;
    this.returned = false;
    this.focusKey = '';
    this.clock = null;
    this.clockFor = null;
    // 앞 판에서 켜 둔 자동 진행이 표시 없이 이어지지 않게, 앞 판 기록의 보관 단추가 뜨지 않게
    this.auto = false;
    this.talked.clear();
    this.autoQueued = false;
    this.autoTag = null;
    this.recordedAt = '';
    this.lead = [];
    this.answering = !!data.practice?.puzzle;
    this.answerShown = false;
    this.lessonOver = false;
  }

  create(): void {
    const replay = this.data0.replay;
    const config = replay ? replayConfig(replay) : this.data0.config ? { ...this.data0.config, seed: this.data0.seed! } : sampleConfig(this.data0.seed!, this.data0.players);
    // 빠른 시작: 내 자리(0번)에 소환사 이름
    const me = loadSave().name;
    if (!replay && !this.data0.config && me && this.humans.has(0)) config.players[0].name = me;
    this.config = config;
    const created = createGame(config);
    let state = created.state;
    const events = created.events;
    // 명장면 보기: 그 장면 앞까지 소리 없이 돌림
    const from = replay ? Math.max(0, Math.min(replay.actions.length - 1, this.data0.replayFrom ?? 0)) : 0;
    if (replay && from > 0) {
      for (let i = 0; i < from; i++) state = applyAction(state, replay.actions[i]).state;
      this.replayAt = from;
      events.push({ type: 'setup', text: `▶ ${state.turn.number}턴 장면부터 봅니다` });
    }
    // 이어 하기: 저장된 행동을 소리 없이 다시 돌려 그 자리까지
    if (this.resumeFrom) {
      ({ state, steps: this.steps } = runSteps(state, this.resumeFrom.record.actions));
      this.returned = true;
      for (const x of this.steps) events.push(...x.events);
      this.actions = [...this.resumeFrom.record.actions];
      events.push({ type: 'setup', text: `↻ 하다 만 판을 이어 합니다 (${state.turn.number}턴)` });
    }
    // 직접 해 보기: 다시보기의 그 장면까지 소리 없이
    const practice = this.data0.practice;
    if (practice) {
      // 전투 도중이면 그 전투의 첫 장면부터 기록대로 보여 준 뒤 넘겨받음 (굴림 결과를 보고 카드를 고르게)
      const lead = practiceLead(practice.record, practice.at);
      this.lead = practice.record.actions.slice(lead, practice.at);
      state = replayStateAt(practice.record, lead);
      this.actions = practice.record.actions.slice(0, lead);
      const seat = state.players[this.data0.humans[0]]?.name ?? '';
      if (practice.lesson) events.push({ type: 'setup', text: '배우기 판을 시작합니다' });
      else if (practice.puzzle) events.push({ type: 'setup', text: `문제 장면: ${state.turn.number}턴, ${seat} 자리에서 고릅니다` });
      else if (practice.duel) events.push({ type: 'setup', text: `도전장: ${practice.duel.from} 님이 둔 판을 똑같이 처음부터 둡니다` });
      else events.push({ type: 'setup', text: `연습 판: ${practice.at > 0 ? `${state.turn.number}턴 장면부터` : '처음부터'} ${seat} 자리로 둡니다` });
    }
    // 온라인: 이미 지난 행동을 소리 없이 돌려 지금 자리까지
    if (this.net) {
      ({ state, steps: this.steps } = runSteps(state, this.net.actions));
      this.returned = this.net.actions.length > 0;
      for (const x of this.steps) events.push(...x.events);
      this.actions = [...this.net.actions];
      this.netAt = this.actions.length;
      if (this.netAt > 0) events.push({ type: 'setup', text: `↻ 진행 중인 판에 들어왔습니다 (${state.turn.number}턴)` });
      if (this.humans.size === 0) events.push({ type: 'setup', text: '구경 중입니다' });
      const off = this.net.on(() => this.onNet());
      this.events.once('shutdown', off);
    }
    // 방 설정 알림
    if (state.noBattle) events.push({ type: 'setup', text: '전투 없음 방: 상대와는 싸우지 않습니다 (수문장은 싸움)' });
    if (this.data0.botLevel && this.data0.botLevel !== 'normal' && !this.data0.replay) {
      events.push({ type: 'setup', text: `봇 실력: ${BOT_LEVEL_NAMES[this.data0.botLevel]}` });
      if (this.data0.botLevel === 'habit') {
        const bots = state.players.filter((p) => !this.humans.has(p.id) && !this.net?.game?.humans.includes(p.id));
        events.push({ type: 'setup', text: `봇의 버릇: ${bots.map((p) => `${p.name} ${HABIT_NAMES[habitFor(state, p.id)]}`).join(' · ')}` });
      }
    }
    const shadow = replay ? undefined : this.data0.shadow;
    if (shadow) events.push({ type: 'setup', text: `${state.players[shadow.seat].name}: ${HABIT_NAMES[shadow.habit]} · ${nerveText(shadow.nerve ?? null)}` });
    usePlayerColors(state.players.map((p) => p.alliance));
    // 소환사(이름이 같은 사람 자리, 없으면 첫 사람 자리)의 기사단: 차례 배너 글과 깃발 끝 모양만 바뀜
    const save0 = loadSave();
    const summoner = [...this.humans].find((i) => state.players[i]?.name === save0.name) ?? [...this.humans][0];
    this.myOrder = save0.order !== null && summoner !== undefined ? { pid: summoner, order: save0.order } : null;
    this.myDice = summoner !== undefined ? { pid: summoner, skin: diceSkin(save0.die) } : null;
    this.state = state;
    this.lastViewer = this.data0.humans[0] ?? 0;
    this.handoff = null;
    this.L = portraitLayout(this.scale.height, state.players.length, this.scale.width);
    this.BOARD = this.L.board;

    // 이 판에 나오는 체스맨과 수문장의 전투 그림을 뒤에서 받음 (안 쓰는 앞 판 그림은 내림)
    this.timePace();
    const asked = performance.now();
    const art = battleArtOf(config.players.flatMap((p) => p.units.flatMap((u) => u.members.map((m) => m.chessman))), [...state.map.keepers, ...state.keepers].map((k) => k.keeper));
    const had = art.every((id) => !ASSET_URLS.has(id) || this.textures.exists(id));
    this.artMs = had ? 0 : null;
    const meter = this.pace;
    void fetchBattleArt(this, art, true).then(() => !had && this.pace === meter && (this.artMs = performance.now() - asked));
    this.board = new BoardView(this, state.map, this.BOARD, this.scale.height);
    this.board.shade = this.shadeSeat();
    this.board.onTileClick = (id) => {
      if (this.tileChoice?.(id)) return;
      const p = this.board.pos(id);
      this.showTileTip(id, p.x, p.y, true);
    };
    this.board.onTileHover = (id, x, y) => this.showTileTip(id, x, y, false);
    // 판을 하는 동안 화면이 꺼지지 않게 (장면을 떠나면 풀기)
    keepScreenOn(true);
    this.events.once('shutdown', () => keepScreenOn(false));
    this.drawTopBar();
    this.drawTicker();
    this.drawRollButton();
    this.drawReachButton();
    this.drawTalkButton();
    this.drawClock();
    this.playerBar = new PlayerBar(this, this.L.players, this.L.playerCols);
    this.playerBar.onPick = (pid) => this.showPlayer(pid);
    this.dock = new Dock(this, this.L.dock, () => this.placeHud());
    this.overlay = new BattleStage(this);
    this.overlay.onClose = () => this.syncStage();
    this.overlay.onBoost = (on) => this.setBoost(on);
    // 전투 도중 문제는 앞의 굴림을 빠르게, 굴리기 단추도 저절로 (이어서 두면 내 설정으로)
    const hurry = this.answering && this.lead.length > 0;
    if (hurry) this.speed = 3;
    this.overlay.alwaysFast = hurry || loadBattleFast();
    if (hurry) this.overlay.setAutoPress(true);
    this.listenShake();
    // 장면을 다시 열어도 앞 판의 빨리 보기 배율이 남지 않게 (시계 배율은 장면이 바뀌어도 그대로라서)
    this.setBoost(false);
    this.tip =text(this, 0, 0, '', 19, COLOR.ink, { backgroundColor: '#1c120a', padding: { x: 8, y: 6 } }).setDepth(900).setVisible(false).setInteractive({ useHandCursor: true });
    onPress(this.tip, (p) => this.pressTip(p));
    this.tip.input!.enabled = false;
    this.tipTimer = null;

    for (const e of events) this.log(e);
    this.board.sync(state);
    if (practice && !practice.lesson) this.drawPracticeTag();
    // 봇의 한마디: 목소리는 판을 시작할 때의 편성으로. 새 판이면 봇 하나가 인사
    this.botTalk = this.net || replay || practice || this.humans.size === state.players.length ? null : new BotTalk(created.state, this.humans, undefined, this.data0.shadow ? 'dark' : undefined);
    if (this.botTalk && !this.resumeFrom && loadBotTalk())
      this.time.delayedCall(1200, () => {
        const hi = this.gameOver ? null : this.botTalk?.hello(created.state);
        if (hi) this.bubbleAt(hi.player, hi.say);
      });
    // 중계 [제안 2026-12-30]: 손대지 않고 보기만 하는 판에서
    this.casterBox = new CasterBox(this, () => this.hudRect());
    this.caster = replay || (this.humans.size === 0 && !practice) ? new Caster((id) => personalName(chessman(id).name)) : null;
    if (this.caster && loadCaster()) {
      const hi = this.caster.opening(state);
      if (state.turn.number === 1 && !this.replayPaused) this.time.delayedCall(500, () => !this.gameOver && this.casterBox.show(hi, loadThumbLeft()));
    }
    // 처음 하는 맵이면 장 첫머리를 보여 주고 나서 시작 (구경 판은 바로)
    const save = loadSave();
    this.rival = this.net || replay || practice || this.humans.size !== 1 ? null : bestRun(save, loadReplays(), state.map.id);
    this.rivalHome = !!this.rival && !!runTile(this.rival, turnsDone(state, this.data0.humans[0]))?.arrived;
    const chapter = CHAPTERS[state.map.id];
    if (chapter && this.humans.size > 0 && !this.resumeFrom && !this.net && !practice && !save.seenChapters.includes(state.map.id)) {
      storeSave(markChapterSeen(save, state.map.id));
      this.drawTurnPill();
      this.playerBar.render(state, this.humans, this.flagCuts());
      this.showChapter(() => this.refresh());
    } else if (practice?.lesson) {
      this.renderPanel({ ...this.waitingMenu(null), hint: '' });
      this.drawTurnPill();
      this.playerBar.render(state, this.humans, this.flagCuts());
      lessonIntro(this, () => this.refresh());
    } else {
      this.refresh();
      // 이 맵 내 기록 [제안]: 사람이 있는 새 판이면 시작할 때 한 번
      const line = this.humans.size > 0 && !this.resumeFrom && !this.data0.replay && !practice ? mapRecordSummary(save, state.map.id) : null;
      if (line) this.time.delayedCall(400, () => this.toast(this.rival && loadGhostOn() ? `${line} · 지난 기록이 함께 달려요` : line, 2600));
    }
    this.startWatch();
    // 약속한 모임 시간 [제안 2026-12-30] (온라인 판이면 이미 와 있으니 알리지 않음)
    if (!this.net) this.events.once('shutdown', onMeetTime((msg) => this.toast(msg, 6000)));
    // 멈춘 채 시작한 다시보기는 다음 수가 없어도 조작 줄을 바로 보여 줌
    if (replay && this.replayPaused) this.drawReplayTag();
    if (replay && this.data0.replayReview !== undefined) {
      const seat = this.data0.replayReview;
      // 한 번만 (「처음부터 다시」로 또 열리지 않게)
      this.data0.replayReview = undefined;
      this.openReview(seat);
    }
  }

  /** 장 첫머리: 맵 배경 위에 장 번호·제목·글귀 3줄 [제안: 기획서 2-4절] */
  private showChapter(done: () => void): void {
    const ch = CHAPTERS[this.state.map.id];
    const { x, y, w, h } = this.BOARD;
    const shade = this.add.rectangle(0, 0, w, h, 0x0c0705, 0.82).setOrigin(0).setInteractive();
    const parts: GameObjects.GameObject[] = [shade];
    const cy = h / 2 - 120;
    parts.push(text(this, w / 2, cy, ch.no === 0 ? '외전' : `제${ch.no}장`, 22, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0.5));
    parts.push(text(this, w / 2, cy + 44, ch.title, 36, COLOR.gold, { fontStyle: '900' }).setOrigin(0.5));
    parts.push(fitText(text(this, w / 2, cy + 86, this.state.map.name, 19, COLOR.ink).setOrigin(0.5), w - 60));
    parts.push(this.add.rectangle(w / 2 - 120, cy + 112, 240, 2, COLOR.brass).setOrigin(0));
    const lines = ch.lines.map((l, i) => text(this, w / 2, cy + 150 + i * 44, l, 19, COLOR.ink, { align: 'center', wordWrap: { width: w - 64 } }).setOrigin(0.5).setAlpha(0));
    parts.push(...lines);
    const c = this.add.container(x, y, parts).setDepth(980).setAlpha(0);
    this.tweens.add({ targets: c, alpha: 1, duration: 300 });
    lines.forEach((t, i) => this.tweens.add({ targets: t, alpha: 1, delay: 400 + i * 700, duration: 500 }));
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      this.tweens.add({ targets: c, alpha: 0, duration: 250, onComplete: () => (c.destroy(), done()) });
    };
    c.add(button(this, w / 2 - 120, cy + 300, '시작', close, { w: 240, h: 60, align: 'center', size: 24 }));
    onPress(shade, close);
  }

  /** 규칙 안내를 판 위에 띄움 (판과 턴 시계는 멈춤) */
  private openGuide(): void {
    this.scene.pause();
    this.scene.launch('guide', { from: 'field' });
  }

  /** 끝난 판을 내 연대기에 적고 등유를 지갑에 넣음. 사람이 없는 구경 판은 적지 않음 */
  /** 사람이 있는 판이면 지금까지를 저장 (창이 닫혀도 이어 하기). 끝난 판은 지움 */
  /** 진행 시간: 판이 끝나기 전, 화면이 돌아가는 동안만 셈 (다른 앱에 가 있던 시간은 1초까지만) */
  /** 판 빠르기 재기 (설정 「휴대폰 점검」의 「지난 판」). 이 기기에만 적음 */
  private timePace(): void {
    const meter = (this.pace = new PaceMeter());
    const back = () => meter.skip();
    this.game.events.on('visible', back);
    this.events.once('shutdown', () => {
      this.game.events.off('visible', back);
      storePace(meter.note(new Date().toISOString(), saverOn(), this.artMs));
    });
  }

  update(_time: number, delta: number): void {
    this.pace.tick(performance.now());
    // 절전: 사람이 고르기를 기다릴 때와 판이 끝난 뒤에만 쉼
    if (this.state && !this.gameOver && !this.waitingForTouch()) stayAwake();
    if (!this.state || this.data0.replay || this.state.pending.kind === 'over') return;
    this.playedMs += Math.min(delta, 1000);
  }

  /** 사람이 무언가 누르기를 기다리는 중인가 (저절로 진행되는 것이 없음) */
  private waitingForTouch(): boolean {
    if (this.data0.replay) return this.replayPaused && !this.busy;
    const who = this.pendingPlayer();
    return !this.busy && !this.netWait && !this.auto && who !== null && this.humans.has(who);
  }

  private saveOngoing(): void {
    if (this.humans.size === 0 || this.data0.replay || this.data0.practice || this.net) return;
    if (this.state.pending.kind === 'over') return storeOngoing(null);
    storeOngoing({
      version: 1,
      record: packReplay(this.config, this.actions, this.startedAt),
      humans: [...this.humans],
      turnTime: this.data0.turnTime ?? null,
      ...(this.data0.botLevel && this.data0.botLevel !== 'normal' ? { botLevel: this.data0.botLevel } : {}),
      lobby: this.fromLobby && !this.watch,
      ...(this.data0.daily ? { daily: this.data0.daily } : {}),
      ...(this.data0.journey ? { journey: this.data0.journey } : {}),
      ...(this.data0.shadow ? { shadow: this.data0.shadow } : {}),
      ...(this.notMine.size ? { auto: [...this.notMine] } : {}),
      playedMs: Math.round(this.playedMs),
      ...(this.data0.series ? { series: this.data0.series } : {}),
    });
  }

  private recordGame(): { oil: number; wallet: number; daily: DailyRecord | null; short: boolean; feats: string[]; dice: string[]; wishes: string[]; near: string | null; record: string | null; trail: { stars: number; line: string | null } | null; bond: string | null; run: string | null } | null {
    if (this.humans.size === 0 || this.data0.replay || this.data0.practice) return null;
    storeOngoing(null);
    const before = loadSave();
    // 온라인: 다른 기기의 사람 상대 (상대 전적) [제안]
    const others = this.net?.game?.humans.filter((i) => !this.humans.has(i)) ?? [];
    const base = chronicleEntry(this.state, [...this.humans], new Date().toISOString(), this.playedMs, !!this.net, others, this.data0.botLevel);
    // 내 주사위 운 (판 요약 「운」과 같음) [제안]
    let luck: number | null = null;
    try {
      luck = luckFor(gameSummary(this.config, this.actions), [...this.humans]);
    } catch {
      luck = null;
    }
    const entry = luck === null ? base : { ...base, luck };
    // 맵 첫 승리·최단 기록 [제안]
    const record = mapRecordLine(before, entry);
    let after = addGame(before, entry);
    // 오늘의 도전: 그날 가장 좋은 순위
    const day = this.data0.daily;
    const mine = entry.rows.find((r) => r.human);
    if (day && mine && !this.state.forfeit) after = { ...after, daily: addDaily(after.daily, day, mine.rank, entry.turns) };
    // 원정길: 이 판의 별을 더하고, 새 별·새로 열린 구간을 알림
    const stage = journeyStage(this.data0.journey);
    let trail: { stars: number; line: string | null } | null = null;
    if (stage) {
      const stars = journeyStars(stage, this.state, this.config, this.actions, this.data0.humans[0]);
      after = { ...after, journey: addJourney(after.journey, stage.id, stars, entry.turns) };
      const fresh = totalStars(after.journey) - totalStars(before.journey);
      const opened = openStages(after.journey) > openStages(before.journey) ? JOURNEY[openStages(after.journey) - 1] : null;
      trail = { stars, line: fresh ? `★ 원정길 새 별 ${fresh}개 · 모두 ${totalStars(after.journey)}/${JOURNEY.length * 3}${opened ? ` · 다음 구간 「${opened.title}」 열림` : ''}` : null };
    }
    // 인연 이야기: 이 판에서 만난 짝
    let bond: string | null = null;
    let met: string[] = [];
    try {
      met = bondsMet(this.config, this.actions, [...this.humans]);
    } catch {
      // 기록을 다시 돌리지 못해도 판 결과는 남김
    }
    const { log, fresh: tales } = addBonds(after.bonds, met);
    if (tales.length) {
      after = { ...after, bonds: log };
      bond = `새 인연 이야기 「${tales[0].title}」${tales.length > 1 ? ` 외 ${tales.length - 1}개` : ''} · 내 연대기에서 읽어요`;
    }
    // 편성 성적: 오늘의 도전은 편성이 날짜로 정해져 있어 빼고, 내가 짠 편성만 [제안]
    if (!day && this.humans.size === 1) after = withTeamGame(after, loadReplays(), this.config.players[this.data0.humans[0]].units, entry);
    // 내 버릇: 이 판에서 내가 고른 수를 여섯 버릇과 견줌
    try {
      if (this.humans.size === 1) after = { ...after, style: addStyle(after.style, gameStyle(this.config, this.actions, this.data0.humans[0], entry.at, (i) => this.notMine.has(i))) };
    } catch {
      // 기록을 다시 돌리지 못해도 판 결과는 남김
    }
    // 지난 기록과 달리기: 이 맵에서 가장 적은 차례 만에 도착했으면 발자취를 남김
    let run: string | null = null;
    try {
      const mine = this.humans.size === 1 ? runOf(this.config, this.actions, this.data0.humans[0]) : null;
      if (mine && !ownGame(entry)) {
        const r = addRun(before.runs, entry.mapId, mine, bestRun(before, loadReplays(), entry.mapId) ?? undefined);
        after = { ...after, runs: r.log };
        if (r.saved) run = `★ 지난 기록보다 ${r.saved}차례 빨랐어요 · 내 차례 ${mine.path.length}번 만에 도착`;
        else if (r.best && !before.runs) run = '다음에 이 맵을 하면 오늘의 내 말이 잔상으로 함께 달려요';
      }
    } catch {
      // 기록을 다시 돌리지 못해도 판 결과는 남김
    }
    storeSave(after);
    storeReplays(addReplay(loadReplays(), packReplay(this.config, this.actions, entry.at)));
    this.recordedAt = entry.at;
    const fresh = newAchievements(before, after, STORY_MAPS.map((m) => m.id));
    const feats = fresh.map((a) => a.name);
    const dice = fresh.flatMap((a) => (before.dice?.includes(diceOfFeat(a.id)?.id ?? '') ? [] : (diceOfFeat(a.id)?.name ?? [])));
    // 다음 칭호까지 [제안]: 이번 판으로 나아간 칭호 중 가장 가까운 것
    const n = nearestProgress(before, after, STORY_MAPS.map((m) => m.id));
    const near = n ? `다음 칭호 「${n.name}」 ${n.now}/${n.goal} · ${n.how}` : null;
    // 찜한 카드 중 이번 판 등유로 살 수 있게 된 카드 [제안]
    const wishes = newlyAffordable(before, after, marketFor(after, weekKey(new Date()))).map((id) => chessman(id).name);
    return { oil: entry.oil, wallet: after.oil, daily: day ? after.daily : null, short: !!entry.short, feats, dice, wishes, near, record, trail, bond, run };
  }

  // ─── 화면 틀 ──────────────────────────────────────

  /** 맨 위: ◀ (처음으로) · 가운데 차례 표시 · ☰ 메뉴 (소리, 속도, 기록). 단추는 엄지로 누르기 좋게 48px */
  private drawTopBar(): void {
    const W = this.scale.width;
    // 가죽 바탕 (위 줄 + 플레이어 깃발 줄), 아래 끝에 놋쇠 줄
    const topH = this.L.players.y + this.L.players.h;
    leather(this, 0, 0, W, topH);
    this.add.rectangle(0, topH - 3, W, 3, COLOR.brass).setOrigin(0);
    this.add.rectangle(0, this.L.top.h - 1, W, 1, COLOR.outline, 0.6).setOrigin(0);
    // 판만 덮는 창(진행 기록·플레이어·체스맨 정보)은 화면 전체 덮개가 아니라 여기서 닫음
    onBack(this, () => (this.popup ? this.closePopup() : this.peek ? this.endPeek() : this.submenu ? this.cancelSubmenu() : this.confirmLeave()));
    button(this, 8, 8, '◀', () => this.confirmLeave(), { w: 56, h: 48, color: COLOR.subtle, align: 'center', size: 22 });
    this.turnPill = this.add.container(W / 2, 8);
    this.clip = clipControl(this, {
      layout: this.L,
      caption: () => `${this.state.map.name} · ${this.state.turn.number}턴`,
      body: () => this.photoWords(),
      onChange: () => this.onClip(),
      floor: () => this.dock.top,
      // 찍는 동안 차례 이름판 자리에 「그만 찍기」 단추
      cover: (on) => this.turnPill.setVisible(!on),
      toast: (msg) => this.toast(msg, 3200),
      depth: 945,
    });
    button(this, W - 96, 8, '☰ 메뉴', () => this.toggleMenu(), { w: 88, h: 48, color: COLOR.subtle, align: 'center', size: 18 });
  }

  /**
   * 배경 음악 고르기 (music.ts가 자주 물어봄): 전투 연출 중이면 격돌, 아니면 행군.
   * 판이 끝나면 이 기기 사람(팀전이면 그 편)이 이겼을 때 승리 가락, 졌을 때 아쉬운 가락 (구경 판·몰수는 처음 화면 곡)
   */
  bgmMood(): 'field' | 'battle' | 'title' | 'victory' | 'defeat' {
    if (this.overlay?.open) return 'battle';
    if (this.state?.pending.kind === 'over') {
      if (this.humans.size === 0 || this.data0.replay || this.state.forfeit) return 'title';
      const rows = gameResult(this.state);
      const first = rows[0];
      if (!first) return 'title';
      const won = this.teamMode() ? [...this.humans].some((h) => this.state.players[h]?.alliance === first.alliance) : this.humans.has(first.player);
      return won ? 'victory' : 'defeat';
    }
    return 'field';
  }

  /** 팀전인가 (같은 편 번호를 나눠 가진 플레이어가 있음) */
  private teamMode(): boolean {
    return new Set(this.state.players.map((p) => p.alliance)).size < this.state.players.length;
  }

  /** 대기방에서 시작한 판은 대기방으로, 아니면 처음 화면으로 */
  private home(): string {
    if (this.net || this.watch) return 'online-room';
    return this.fromLobby ? 'lobby' : this.data0.journey ? 'journey' : this.data0.shadow ? 'chronicle' : 'title';
  }

  /** 이 판에서 이미 말을 주고받은 인연 (전투마다 되풀이하지 않게) */
  private talked = new Set<string>();

  private homeName(): string {
    return this.watch ? '방으로' : this.fromLobby ? '대기방으로' : this.data0.journey ? '원정길로' : this.data0.shadow ? '연대기로' : '처음으로';
  }

  /** 원정길 판: 별 둘의 지금 값을 판 왼쪽 위에 (금빛 = 지금 이기면 얻음) */
  private drawTrailTag(stage: JourneyStage): void {
    const me = this.data0.humans[0];
    const part = (g: JourneyStage['goals'][number]) => {
      const v = goalValue(g, this.state, this.config, this.actions, me);
      return `${goalMet(g, v) ? '★' : '☆'} ${goalProgress(g, v)}`;
    };
    const label = `원정길 ${JOURNEY.indexOf(stage) + 1}   ${stage.goals.map(part).join('   ')}`;
    if (this.puzzleTag?.active) return void this.puzzleTag.setText(label);
    this.puzzleTag = text(this, this.BOARD.x + 10, this.BOARD.y + 10, label, 18, '#ffe7a8', { fontStyle: 'bold', backgroundColor: '#4a2a10dd', padding: { x: 10, y: 6 } }).setDepth(640);
  }

  /** 게임 중 처음으로 가기는 한 번 더 확인 (실수로 눌러 판이 날아가지 않게) */
  private confirmLeave(): void {
    if (this.net && this.state.pending.kind !== 'over') return this.confirmLeaveOnline();
    const practice = this.data0.practice;
    // 문제를 풀기 전이면 잃을 것이 없으니 바로 목록으로
    if (this.answering) return this.backToReplay();
    if (this.state.pending.kind === 'over') {
      if (practice) this.backToReplay();
      else this.scene.start(this.home());
      return;
    }
    // 방을 열어 둔 채 하던 판은 저장돼 있어 잃을 것이 없음
    if (this.watch && !practice) return void this.scene.start('online-room');
    const W = this.scale.width;
    const H = this.scale.height;
    const shade = this.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0).setInteractive();
    const box = this.add.rectangle(W / 2, H / 2, 560, 230, 0x24170e).setStrokeStyle(3, COLOR.goldN).setInteractive();
    const msg = text(this, W / 2, H / 2 - 60, practice ? (practice.lesson ? '배우기를 그만두고 처음 화면으로 갈까요?' : practice.duel ? '겨루기를 그만두고 처음 화면으로 갈까요?' : practice.puzzle ? '연습을 그만두고 문제 목록으로 갈까요?' : '연습을 그만두고 다시보기로 돌아갈까요?') : this.fromLobby ? '게임을 그만두고 대기방으로 갈까요?' : this.data0.journey ? '게임을 그만두고 원정길로 갈까요?' : '게임을 그만두고 처음 화면으로 갈까요?', 21, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0.5);
    const c = this.add.container(0, 0, [shade, box, msg]).setDepth(980);
    c.add(button(this, W / 2 - 250, H / 2 + 10, practice ? this.practiceHome() : this.homeName(), () => (practice ? this.backToReplay() : (storeOngoing(null), this.scene.start(this.home()))), { w: 240, h: 60, color: 0xb23a48, align: 'center' }));
    c.add(button(this, W / 2 + 10, H / 2 + 10, '계속하기', () => c.destroy(), { w: 240, h: 60, align: 'center' }));
    shade.on('pointerdown', () => c.destroy());
  }

  private drawPracticeTag(): void {
    const z = this.data0.practice?.puzzle;
    const d = this.data0.practice?.duel;
    const sent = d ? sentScore(this.data0.practice!.record, d.seat) : null;
    const label = d && sent ? `도전장 · ${d.from}의 기록 ${scoreText(sent)}` : z && this.answering ? `문제 ${z.index + 1}/${z.total} · 1위를 하려면 어떤 수가 가장 좋을까요?` : '연습 판 · 기록에 남지 않아요';
    this.puzzleTag?.destroy();
    this.puzzleTag = text(this, this.BOARD.x + 10, this.BOARD.y + 10, label, 18, '#ffffff', { fontStyle: 'bold', backgroundColor: d ? '#8a3a2aee' : z && this.answering ? '#8a5a1cee' : '#2f7d5add', padding: { x: 10, y: 6 } }).setDepth(640);
  }

  /** 「한 수 문제」: 고른 수를 두지 않고 답부터 보여 줌 */
  private async answerPuzzle(a: Action): Promise<void> {
    const z = this.data0.practice?.puzzle;
    if (!z || !this.answering || this.answerShown) return;
    this.answerShown = true;
    const list = await loadPuzzleItems();
    const item = list[z.index];
    if (!item || !this.scene.isActive()) return;
    storePuzzles(answerPuzzle(loadPuzzles(), item, pickIndex(this.state, a)));
    const c = puzzleAnswerPanel(this, item, this.state, a, {
      ...z,
      label: (x) => choiceText(this.state, x),
      onAgain: () => {
        c.destroy();
        this.answerShown = false;
        this.refresh();
      },
      onGoOn: () => {
        c.destroy();
        this.answering = false;
        this.speed = loadSpeed();
        this.overlay.alwaysFast = loadBattleFast();
        this.overlay.setAutoPress(false);
        this.drawPracticeTag();
        this.act(a);
      },
      onNext: () => startPuzzle(this, list, z.index + 1),
      onList: () => this.backToReplay(),
    });
  }

  /** 연습 판을 떠나는 단추 글 */
  private practiceHome(): string {
    const p = this.data0.practice;
    return p?.lesson || p?.duel ? '처음으로' : p?.puzzle ? '문제 목록으로' : '다시보기로';
  }

  /** 「배우기」에서 지금 내가 눌러 볼 수. 정해 둔 데까지 마쳤거나 내 차례가 아니면 null */
  private lessonWant(): Action | null {
    const p = this.data0.practice;
    const who = this.pendingPlayer();
    return p?.lesson && who !== null && this.humans.has(who) ? (p.record.actions[this.actions.length] ?? null) : null;
  }

  /** 「배우기」에서 정해 둔 데까지 아직 가는 중인가 */
  private inLesson(): boolean {
    const p = this.data0.practice;
    return !!p?.lesson && this.actions.length < p.record.actions.length;
  }

  /** 「배우기」 단계 설명과 표시. 마쳤으면 한 번 알리고 마음대로 두게 함 */
  private guideLesson(): void {
    const want = this.lessonWant();
    this.closeTip();
    this.rollMark.setVisible(want?.type === 'roll');
    if (want) {
      // 지금까지 내가 둔 수가 몇 번째인지 = 단계
      const { record } = this.data0.practice!;
      let st = createGame(this.config).state;
      let index = 0;
      for (const a of record.actions.slice(0, this.actions.length)) {
        if (st.pending.kind !== 'over' && this.humans.has(st.pending.player)) index += 1;
        st = applyAction(st, a).state;
      }
      this.tipBox = lessonBox(this, this.BOARD.x + 12, this.BOARD.y + 12, this.BOARD.w - 24, index, !!this.submenu);
    } else if (!this.lessonOver) {
      this.lessonOver = true;
      // 배우기에서 다룬 도움말은 첫 판에서 또 띄우지 않음
      storeTipsSeen(new Set([...loadTipsSeen(), ...Object.keys(TIPS)]));
      lessonOutro(this, playerDistance(this.state, this.data0.humans[0]), () => this.drawPracticeTag(), () => this.scene.start('title'));
    }
  }

  /** 연습 판에서 보던 다시보기로 (시작한 장면에 멈춘 채). 문제였으면 문제 목록으로 */
  private backToReplay(): void {
    const p = this.data0.practice;
    if (p?.lesson || p?.duel) this.scene.start('title');
    else if (p?.puzzle) this.scene.start('title', { puzzles: true });
    else if (p) this.scene.start('field', { humans: [], replay: p.record, replayFrom: p.at, replayHold: true, replayHome: p.home, replayReview: p.review } satisfies FieldData);
  }

  /** 온라인 판을 나가기: 방에서 나와 대기실로. 남은 내 차례는 서버가 자동으로 진행 */
  private confirmLeaveOnline(): void {
    const W = this.scale.width;
    const H = this.scale.height;
    const shade = this.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0).setInteractive();
    const box = this.add.rectangle(W / 2, H / 2, 600, 250, 0x24170e).setStrokeStyle(3, COLOR.goldN).setInteractive();
    const msg = text(this, W / 2, H / 2 - 70, '판을 나가 대기실로 갈까요?', 21, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0.5);
    const sub = text(this, W / 2, H / 2 - 34, '남은 내 차례는 자동으로 진행됩니다', 17, COLOR.muted).setOrigin(0.5);
    const c = this.add.container(0, 0, [shade, box, msg, sub]).setDepth(980);
    const leave = () => {
      storeRejoin(null);
      online.room?.close();
      online.room = null;
      this.scene.start('online');
    };
    c.add(button(this, W / 2 - 250, H / 2 + 20, '나가기', leave, { w: 240, h: 60, color: 0xb23a48, align: 'center' }));
    c.add(button(this, W / 2 + 10, H / 2 + 20, '계속하기', () => c.destroy(), { w: 240, h: 60, align: 'center' }));
    shade.on('pointerdown', () => c.destroy());
  }

  /** 판 중 채팅 창: 최근 채팅, 입력 칸, 짧은 말 단추 [제안] */
  private openChat(): void {
    if (this.chatPanel || !this.net) return;
    const W = this.scale.width;
    const H = this.scale.height;
    const ph = 560;
    const top = H - ph;
    const shade = this.add.rectangle(0, 0, W, H, 0x000000, 0.45).setOrigin(0).setInteractive();
    const box = this.add.rectangle(0, top, W, ph, 0x24170e, 0.98).setOrigin(0).setStrokeStyle(3, COLOR.goldN).setInteractive();
    const title = text(this, 18, top + 14, '방 채팅', 22, COLOR.gold, { fontStyle: 'bold' });
    const c = this.add.container(0, 0, [shade, box, title]).setDepth(985);
    const close = () => {
      c.destroy();
      this.chatPanel = null;
      this.chatLines = null;
    };
    shade.on('pointerdown', close);
    c.add(button(this, W - 112, top + 8, '닫기', close, { w: 100, h: 48, color: COLOR.subtle, align: 'center', size: 18 }));
    const mute = () => {
      close();
      this.openMutes(() => this.openChat());
    };
    c.add(button(this, W - 252, top + 8, '말 가리기', mute, { w: 132, h: 48, color: COLOR.subtle, align: 'center', size: 18 }));
    this.chatLines = this.add.container(0, 0);
    c.add(this.chatLines);
    // 짧은 말 단추 (휴대폰에서 치기 번거로울 때)
    const quick = QUICK_WORDS.slice(0, 4);
    const qw = (W - 24 - 8 * 3) / 4;
    quick.forEach((q, i) => c.add(button(this, 12 + i * (qw + 8), H - 150, q, () => this.sendChat(q), { w: qw, h: 52, size: 17, align: 'center', color: COLOR.subtle })));
    const input = textInput(this, 12, H - 82, W - 148, 64, { placeholder: '할 말', max: 120, onEnter: (v) => (this.sendChat(v), (input.field.value = '')) });
    c.add(input);
    c.add(button(this, W - 128, H - 82, '보내기', () => (this.sendChat(input.field.value), (input.field.value = '')), { w: 116, h: 64, size: 19, align: 'center' }));
    this.chatPanel = c;
    this.drawChatLines();
  }

  /** 온라인에서 내가 쓰는 이름 (구경 중이면 들어올 때 쓴 이름) */
  private talkName(): string {
    return this.net?.view?.seats.find((x) => x.you)?.name ?? this.net?.name ?? '';
  }

  /** 온라인 판 왼쪽 위 「말하기」 [제안 2026-12-29]: 누르면 빠른 말이 펼쳐지고, 하나 더 누르면 바로 보냄 */
  private drawTalkButton(): void {
    if (!this.net) return;
    const [x, y] = [this.BOARD.x + 10, this.BOARD.y + 12];
    button(this, x, y, '말하기', () => talkMenu(this, x, y + 54, { say: (v) => this.sendChat(v), write: () => this.openChat(), mute: () => this.openMutes() }).setDepth(985), { w: 104, h: 48, size: 18, align: 'center', color: 0x1f6f94 }).setDepth(300);
  }

  /** 말 가리기 창: 이 방에서 말한 사람부터 */
  private openMutes(back?: () => void): void {
    const n = this.net;
    if (!n) return;
    const here = [...(n.view?.seats ?? []).filter((x) => x.kind === 'human').map((x) => x.name), ...(n.view?.spectators ?? [])];
    const change = (name: string, muted: boolean): void => {
      if (!muted) return;
      const i = this.state?.players.findIndex((p) => p.name === name) ?? -1;
      this.bubbles.get(i)?.destroy();
      if (this.ticker?.text.startsWith(`💬 ${name}:`)) this.ticker.setText('');
    };
    mutePanel(this, talkers(n.chat, here, this.talkName(), loadMutes()), { change, close: () => back?.() }).setDepth(985);
  }

  private drawChatLines(): void {
    const box = this.chatLines;
    if (!box || !this.net) return;
    box.removeAll(true);
    const W = this.scale.width;
    const top = this.scale.height - 560 + 60;
    const me = this.talkName();
    const muted = loadMutes();
    const lines = this.net.chat.filter((l) => heard(l, me, muted)).slice(-9);
    lines.forEach((l, i) => box.add(fitText(text(this, 18, top + i * 36, chatText(l), 18, chatColor(l, me)), W - 36)));
    if (!lines.length) box.add(text(this, 18, top, '아직 채팅이 없습니다', 18, COLOR.muted));
  }

  /** 말한 사람 깃발 칩 아래 말풍선 (같은 사람이 또 말하면 바꿈) [제안] */
  private bubble(from: string, msg: string): void {
    const i = this.state?.players.findIndex((p) => p.name === from) ?? -1;
    if (i >= 0) this.bubbleAt(i, msg);
  }

  /** 자리 번호로 (봇 이름은 겹칠 수 있음) */
  private bubbleAt(i: number, msg: string): void {
    const s = this.state;
    this.bubbles.get(i)?.destroy();
    const c = chatBubble(this, this.playerBar.chipRect(s.players.length, i), msg, 960);
    this.bubbles.set(i, c);
    c.once('destroy', () => this.bubbles.get(i) === c && this.bubbles.delete(i));
  }

  private sendChat(v: string): void {
    const t = v.trim();
    if (t) this.net?.send({ t: 'chat', text: t });
  }

  /** 온라인: 서버에서 새 소식 (행동·시계·채팅·오류) */
  private onNet(): void {
    const n = this.net;
    if (!n || !this.state) return;
    // 판 중 채팅은 진행 기록 한 줄로
    if (n.chat.length < this.netChat) this.netChat = 0;
    const muted = loadMutes();
    for (const l of n.chat.slice(this.netChat)) {
      if (!heard(l, this.talkName(), muted)) continue;
      this.log({ type: 'setup', text: `💬 ${chatText(l)}` }, l.system ? undefined : l.from);
      if (!l.system && !l.to) this.bubble(l.from, l.text);
    }
    this.netChat = n.chat.length;
    this.drawChatLines();
    if (n.error) {
      if (this.netWait) this.netWait = false;
      this.toast(n.error);
      n.error = '';
      if (!this.busy) this.refresh();
      return;
    }
    if (n.denied || n.status === 'closed') this.toast(n.denied || '연결이 끊겼습니다');
    else if (n.status === 'retrying') this.toast('연결이 끊겨 다시 붙는 중…');
    else if (n.status === 'open' && this.netDown) this.toast('다시 이어졌어요');
    this.netDown = n.status === 'retrying';
    // 같은 판에 다시 붙으면 서버가 행동 목록을 처음부터 다시 보냄: 이미 돌린 만큼은 건너뜀
    this.pumpNet();
    // 시계가 새로 왔으면 남은 초를 맞춤
    if (!this.busy && n.clock && n.clock.at === this.netAt && this.clock && n.clock.got !== this.netClock) {
      this.netClock = n.clock.got;
      this.stopClock();
      this.refresh();
    }
  }

  /** 받은 행동을 하나씩 화면에 돌림. 다 따라잡으면 서버에 알림 (봇은 모두 따라잡은 뒤에 둠) */
  private pumpNet(): void {
    const n = this.net;
    if (!n || this.busy || !this.state) return;
    if (this.netAt < n.actions.length) {
      const at = this.netAt++;
      this.netWait = false;
      this.closeSubmenu();
      this.closePopup();
      if (n.auto.has(at)) this.log({ type: 'setup', text: '⏳ 시간 초과 · 자동으로 진행' });
      void this.step(n.actions[at]);
      return;
    }
    if (this.netSynced !== this.netAt) {
      this.netSynced = this.netAt;
      n.send({ t: 'synced', at: this.netAt });
    }
  }

  /** ☰ 메뉴: 화면 아래에서 할 일과 켜고 끌 것을 나눠 보여 줌 (fieldMenu.ts) */
  private toggleMenu(): void {
    if (this.menu) {
      this.menu.destroy();
      this.menu = null;
      return;
    }
    this.menu = fieldMenuPanel(this, () => this.menuItems(), () => this.menu && this.toggleMenu());
  }

  /** 이 판에서 할 수 있는 일은 지금 못 해도 자리를 지켜 흐리게, 아예 없는 것(다시보기의 무르기 등)은 뺌 */
  private menuItems(): FieldMenu {
    const mine = this.humans.size > 0 && !this.data0.replay;
    const acts: MenuAct[] = [
      { label: '규칙 안내 · 찾기', run: () => this.openGuide() },
      { label: '이 맵의 칸 안내', run: () => this.showLegend() },
      { label: '진행 기록 보기', run: () => this.showLog() },
      { label: '쓴 카드 보기', run: () => this.showUsed(null) },
    ];
    if (!this.answering && !this.inLesson()) acts.push({ label: '판세 보기', run: () => this.showOutlook(970) });
    // 봇에게 물어보기 [제안]: 내 차례일 때 보통 실력 봇의 수를 한 줄로 (대신 두지는 않음)
    if (mine && !this.answering && !this.inLesson()) {
      acts.push({ label: '봇에게 물어보기', off: !this.canAsk(), run: () => this.canAsk() && this.toast(advice(this.state) ?? '', 3600) });
      acts.push({ label: this.auto ? '자동 진행 끄기' : '자동 진행', run: () => this.setAuto(!this.auto) });
    }
    if (this.undoable()) acts.push({ label: '한 수 무르기', off: !this.canUndo(), run: () => this.undo() });
    if (this.net) acts.push({ label: '채팅', run: () => this.openChat() });
    acts.push({ label: '판 사진 찍기', run: () => this.takePhoto() });
    const clip = this.clip;
    if (clip) acts.push({ label: clip.on ? '영상 그만 찍기' : '판 영상 찍기', run: () => (clip.on ? clip.stop() : clip.start()) });
    acts.push({
      label: '도움말 다시 켜기',
      run: () => {
        storeTipsSeen(new Set());
        this.toast('처음 하는 사람 도움말을 다시 보여 줘요');
      },
    });

    const flag = (label: string, on: boolean, flip: () => void): MenuSwitch => ({ label, state: on ? '켬' : '끔', on, flip });
    const switches: MenuSwitch[] = [
      flag('효과음', sfx.enabled, () => sfx.toggle()),
      // 배경 음악 [제안 2026-12-17]: 끄기 · 켜기 (켜면 예전 크기, 처음이면 작게)
      flag('배경 음악', music.level > 0, () => music.toggle()),
      ...(haptics.supported ? [flag('진동', haptics.enabled, () => haptics.toggle())] : []),
      { label: '판 속도', state: this.speed === 1 ? '보통 ×1' : '빠르게 ×3', on: this.speed !== 1, flip: () => storeSpeed((this.speed = this.speed === 1 ? 3 : 1)) },
      // 전투 늘 빠르게 [제안 2026-12-19]: 전투 창이 처음부터 3배 (지금 전투 중이면 바로)
      flag('전투 늘 빠르게', this.overlay.alwaysFast, () => this.setAlwaysFast(!this.overlay.alwaysFast)),
      flag('절전', saverOn(), () => setSaver(!saverOn())),
      // 긴 밤이 다가오는 판 [제안 2026-12-30]
      flag('판에 드는 밤', loadNight(), () => (storeNight(!loadNight()), this.board.refreshNight())),
      { label: '굴리기 단추', state: loadThumbLeft() ? '왼쪽' : '오른쪽', flip: () => this.swapThumb() },
      { label: '돋보기', state: LENS_NAMES[lensSide()], on: lensSide() !== 'off', flip: () => setLensSide(nextLensSide(lensSide())) },
      ...(this.caster ? [flag('중계', loadCaster(), () => (storeCaster(!loadCaster()), this.casterBox.clear()))] : []),
      ...(this.botTalk ? [flag('봇의 한마디', loadBotTalk(), () => storeBotTalk(!loadBotTalk()))] : []),
      ...(this.rival ? [flag('지난 기록 잔상', loadGhostOn(), () => (storeGhostOn(!loadGhostOn()), this.syncGhost()))] : []),
    ];
    return { acts, switches, leave: { label: this.data0.practice ? this.practiceHome() : this.net ? (this.state.pending.kind === 'over' ? '방으로' : '판에서 나가기') : this.homeName(), run: () => this.confirmLeave() } };
  }

  private drawTurnPill(): void {
    this.turnPill.removeAll(true);
    const s = this.state;
    const now = s.pending.kind === 'over' ? null : currentPlayer(s);
    const label = now === null ? '게임 끝' : `${s.turn.number}턴 · ${s.players[now].name}의 차례`;
    const color = now === null ? COLOR.brass : playerColor(now);
    // 양피지 이름판 + 왼쪽에 그 플레이어 깃발 색
    const t = fitText(text(this, 10, 24, label, 20, COLOR.paperInk, { fontStyle: 'bold' }).setOrigin(0.5), this.scale.width - 230);
    const w = t.width + 72;
    const plate = parchment(this, -w / 2, 2, w, 44);
    this.turnPill.add([plate, this.add.rectangle(-w / 2, 2, w, 44).setOrigin(0).setStrokeStyle(2, COLOR.brass), this.add.rectangle(-w / 2 + 6, 8, 22, 32, color).setOrigin(0).setStrokeStyle(1, COLOR.outline), t]);
    if (now === null) return;
    const mark = this.add.graphics();
    drawSeatShape(mark, playerSeat(now), -w / 2 + 17, 24, 7, 0xffffff);
    this.turnPill.add(mark);
  }

  /**
   * 판 아래 구석(처음에는 오른쪽, 설정에서 왼쪽으로) 둥근 굴리기 단추 (판 안에서 바로 굴림, 세로 화면에서는 엄지 자리). 누르면 지금 카메라가 비추는 유닛을 굴림.
   * 유닛이 여럿이면 아래 단추 목록에서 고를 수도 있음
   */
  private drawRollButton(): void {
    const spot = thumbLayout(this.hudRect(), loadThumbLeft()).drum;
    const [x, y] = [spot.x + spot.w / 2, spot.y + spot.h / 2];
    // 전쟁 북: 북 위에 흰 주사위, 아래에 「굴리기」
    const ring = this.add.circle(0, 0, 72, 0xffd166, 0.35);
    const { parts, hit: disc } = drum(this, 58);
    const die = new DieView(this, 0, -17, 40, 6, this.myDice?.skin);
    this.add.existing(die);
    const label = pillLabel(this, 0, 60, '굴리기', 23);
    const who = text(this, 0, -92, '', 18, '#ffffff', { fontStyle: 'bold', backgroundColor: '#1c120acc', padding: { x: 6, y: 2 } }).setOrigin(0.5);
    this.rollBtn = this.add.container(x, y, [ring, ...parts, die, ...label, who]).setDepth(310).setVisible(false);
    this.rollDisc = disc.setInteractive(drumPress(disc));
    onPress(disc, () => this.pressDrum());
    if (!calm()) this.tweens.add({ targets: ring, scale: 1.18, alpha: 0, duration: 900, repeat: -1 });
    this.rollMark = pointer(this, x - 66, y - 66, 132, 132, 66).setDepth(311).setVisible(false);
  }

  /** 지금 판이 보이는 자리: 아래 칸 위쪽 끝까지 */
  private hudRect(): Rect {
    const bottom = this.dock && !this.overlay?.open ? this.dock.top : this.BOARD.y + this.BOARD.h;
    return { ...this.BOARD, h: bottom - this.BOARD.y };
  }

  /** 아래 칸이 오르내리면 판, 굴리기 북, 한 줄 알림, 보기 단추가 함께 움직임 [제안 2026-12-31]. 전투 중이면 무대가 남은 자리에 맞춤 */
  private placeHud(): void {
    if (this.overlay.open) {
      const top = this.tipBox ? this.tipBox.getBounds().bottom : TOP_H;
      this.autoTag?.setPosition(10, this.dock.top - 62);
      return this.overlay.fit({ x: 0, y: top, w: this.scale.width, h: this.dock.top - top });
    }
    const hud = this.hudRect();
    const { drum: d, reach, next } = thumbLayout(hud, loadThumbLeft());
    this.board.setBottom(hud.y + hud.h);
    this.tickerBox.setY(hud.y + hud.h);
    this.rollBtn.setPosition(d.x + d.w / 2, d.y + d.h / 2);
    this.rollMark.setPosition(this.rollBtn.x, this.rollBtn.y);
    this.reachBtn.setPosition(reach.x, reach.y);
    this.nextBtn?.setPosition(next.x, next.y);
    this.autoTag?.setPosition(loadThumbLeft() ? d.x : d.x + d.w - AUTO_W, d.y + d.h - 48);
  }

  /** 전투 무대가 열리고 닫힐 때: 판 위의 것들을 숨기고 되살림 */
  private syncStage(): void {
    const open = this.overlay.open;
    this.board.frozen = open;
    this.board.setMinimapVisible(!open);
    this.tickerBox.setVisible(!open);
    this.placeHud();
  }

  /** 굴리기 자리 바꾸기 [제안 2026-12-29]: 북과 전체 지도·보기 단추가 좌우를 맞바꿈 (판 도중에도 바로) */
  private swapThumb(): void {
    storeThumbLeft(!loadThumbLeft());
    this.board.redrawMinimap(this.state, !this.overlay.open);
    this.placeHud();
    this.syncGhost();
    if (!this.busy) this.syncReach();
    this.toast(loadThumbLeft() ? '굴리기 단추를 왼쪽으로 옮겼어요' : '굴리기 단추를 오른쪽으로 옮겼어요');
  }

  private readonly pressDrum = (): void => {
    const a = this.rollAction;
    if (!a || this.busy) return;
    this.tweens.add({ targets: this.rollBtn, scale: 0.9, duration: 70, yoyo: true });
    sfx.drum(this);
    haptics.buzz(15);
    this.act(a);
  };

  /**
   * 흔들어 굴리기 [제안 2026-12-29]: 흔들다 멈추면 판의 굴리기 단추(전투 중이면 VS 아래 단추)를 누른 것과 같음.
   * 단추를 손가락으로도 누를 수 없을 때(창이 덮였거나 기기를 건네는 중)는 아무 일도 없음
   */
  private listenShake(): void {
    this.shakeOn = shake.enabled;
    const target = () => this.overlay.shakeTarget() ?? (this.rollAction && !this.busy && onTop(this, this.rollDisc) ? { box: this.rollBtn, press: this.pressDrum } : null);
    const off = shake.listen({
      rattle: () => {
        const t = target();
        if (!t) return;
        sfx.clack(this, 0.6);
        this.tweens.add({ targets: t.box, angle: { from: Math.random() < 0.5 ? -9 : 9, to: 0 }, duration: 110 });
      },
      toss: () => target()?.press(),
    });
    this.events.once('shutdown', off);
  }

  private updateRollButton(a: Action | null, unitLabel: string): void {
    this.rollAction = a;
    this.rollBtn.setVisible(a !== null);
    if (!a) this.rollMark.setVisible(false);
    this.syncReach();
    (this.rollBtn.getAt(this.rollBtn.length - 1) as GameObjects.Text).setText(unitLabel).setVisible(unitLabel !== '');
  }

  /** 「전체 보기」 옆 단추: 굴리기 전에 멈출 수 있는 칸과 확률을 켜고 끔 [제안 2026-12-28] */
  private drawReachButton(): void {
    const { x, y, w, h } = thumbLayout(this.hudRect(), loadThumbLeft()).reach;
    this.reachOn = loadReachOn();
    this.reachZoom = null;
    this.pickZoom = null;
    this.peek = null;
    this.rollPick = null;
    this.nextBtn = null;
    this.reachBtn = button(this, x, y, '닿는 칸 보기', () => this.toggleReach(), { w, h, size: 16, align: 'center', color: 0x1f6f94 }).setDepth(300).setVisible(false);
  }

  private toggleReach(): void {
    if (this.busy) return;
    this.reachOn = !this.reachOn;
    storeReachOn(this.reachOn);
    this.showTileTip(null, 0, 0, false);
    if (!this.reachOn && this.reachZoom) {
      this.board.setZoom(this.reachZoom);
      this.reachZoom = null;
    }
    this.refresh();
  }

  /** 지금 굴리기 단추가 굴릴 유닛이 닿는 칸. 굴릴 차례가 아니면 null */
  private reach(): (Reach & { unit: string }) | null {
    const a = this.rollAction;
    if (a?.type !== 'roll' || this.auto || this.inLesson()) return null;
    return { ...rollReach(this.state, a.unit), unit: a.unit };
  }

  /** 유닛과 닿는 칸이 한눈에 들어오게 */
  private focusReach(r: Reach & { unit: string }): void {
    const near = this.board.zoomLevel;
    this.board.fitTiles([unitById(this.state, r.unit).tile, ...r.tiles.map((t) => t.tile)]);
    if (this.board.zoomLevel < near) this.reachZoom ??= near;
  }

  private syncReach(): void {
    const r = this.peek ? null : this.reach();
    this.reachBtn.setVisible(r !== null);
    (this.reachBtn.getAt(1) as GameObjects.Text).setText(this.reachOn ? '닿는 칸 끄기' : '닿는 칸 보기');
    this.nextBtn?.destroy();
    this.nextBtn = null;
    if (r && this.reachOn) {
      const rolls = this.rolls();
      const next = rolls[(rolls.findIndex((a) => a.unit === r.unit) + 1) % rolls.length];
      if (rolls.length > 1) {
        const pick = () => {
          this.rollPick = next.unit;
          this.refresh();
        };
        const at = thumbLayout(this.hudRect(), loadThumbLeft()).next;
        this.nextBtn = button(this, at.x, at.y, `${this.shortUnit(unitById(this.state, next.unit))} 보기`, pick, { w: at.w, h: at.h, size: 16, align: 'center', color: COLOR.subtle }).setDepth(300);
      }
    }
    const pick = this.submenu?.picking;
    if (pick) return this.board.showReach([...pick.tiles].map(([tile, p]) => ({ tile, chance: 0.2, label: p.tiles.find((t) => t.tile === tile)!.label })), 'pick');
    if (this.peek) {
      const u = unitById(this.state, this.peek.unit);
      // 구경과 다시보기는 편이 없으니 모두 파랑
      const mine = this.humans.size === 0 || [...this.humans].some((i) => allied(this.state, i, u.owner));
      return this.board.showReach(rollReach(this.state, u.id).tiles.map((t) => ({ tile: t.tile, chance: t.chance, label: reachPercent(t.chance) })), mine ? 'reach' : 'foe');
    }
    this.board.showReach(r && this.reachOn ? r.tiles.map((t) => ({ tile: t.tile, chance: t.chance, label: reachPercent(t.chance) })) : []);
  }

  /** 말 창의 「이 말이 닿는 칸」 [제안 2026-12-29]: 판에 그 말이 다음에 멈출 수 있는 칸을 비춤. 판이 움직이면 저절로 끝남 */
  private startPeek(unitId: string): void {
    this.closePopup();
    this.closeTip();
    this.hideTip();
    if (this.busy) return;
    this.pauseReplay();
    this.endPeek();
    const s = this.state;
    const r = rollReach(s, unitId);
    const w = this.BOARD.w - 16;
    // 다시보기에서는 위쪽 단추 두 줄을 다 덮게
    const h = this.data0.replay ? 104 : 78;
    const box = this.add.container(this.BOARD.x + 8, this.BOARD.y + 8).setDepth(935);
    box.add([
      this.add.rectangle(0, 0, w, h, 0x24170e, 0.97).setOrigin(0).setStrokeStyle(2, playerColor(unitById(s, unitId).owner)).setInteractive(),
      fitText(text(this, 16, h / 2 - 14, peekText(s, unitId, r), 19, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5), w - 166),
      fitText(text(this, 16, h / 2 + 16, `칸의 숫자는 거기 멈출 확률이에요${r.tiles.some((t) => t.choice) ? ' (갈림길 뒤는 그 길을 고를 때)' : ''}`, 17, COLOR.muted).setOrigin(0, 0.5), w - 166),
      button(this, w - 134, h / 2 - 26, '그만 보기', () => this.endPeek(), { w: 120, h: 52, size: 18, align: 'center' }),
    ]);
    this.peek = { unit: unitId, state: s, zoom: this.board.zoomLevel, box };
    this.board.fitTiles([unitById(s, unitId).tile, ...r.tiles.map((t) => t.tile)], h + 8);
    this.syncReach();
  }

  private endPeek(): void {
    const p = this.peek;
    if (!p) return;
    this.peek = null;
    p.box.destroy();
    this.board.setZoom(p.zoom);
    if (this.busy) return this.board.showReach([]);
    this.syncReach();
    this.focusKey = '';
    this.focusPending();
  }

  /** 깃발 끝 모양: 소환사만 고른 기사단 모양, 나머지는 기본 (제비 꼬리) */
  private flagCuts(): ReadonlyMap<number, number> {
    return new Map(this.myOrder ? [[this.myOrder.pid, this.myOrder.order]] : []);
  }

  /** 차례 시작 배너: 판 가운데에 그 플레이어 색 군기 띠가 펼쳐지고 「○○, 진군!」이 튀어나왔다 사라짐 */
  private turnBanner(pid: number): Promise<void> {
    const color = playerColor(pid);
    const [cx, cy] = [this.BOARD.x + this.BOARD.w / 2, this.BOARD.y + (this.BOARD.h - 40) * 0.42];
    const band = ribbon(this, this.BOARD.w - 20, 112, color);
    const order = this.teamMode() ? SIDE_NAMES[this.state.players[pid].alliance] : this.myOrder?.pid === pid ? ORDERS[this.myOrder.order].name : orderName(pid);
    const sub = text(this, 0, -28, `${this.state.turn.number}턴${order ? ` · ${order}` : ''}`, 18, '#fff3d6', { fontStyle: 'bold', stroke: '#1a0e06', strokeThickness: 4 }).setOrigin(0.5);
    const big = text(this, 0, 12, `${this.state.players[pid].name}, 진군!`, 42, '#ffffff', { fontStyle: 'bold', stroke: '#1a0e06', strokeThickness: 8 }).setOrigin(0.5).setScale(1.8).setAlpha(0);
    const c = this.add.container(cx, cy, [band, sub, big]).setDepth(320).setScale(1, 0);
    sfx.horn(this);
    // 내 차례면 짧게 두 번 떨림
    if (this.humans.has(pid)) haptics.buzz([30, 60, 30]);
    this.tweens.add({ targets: c, scaleY: 1, duration: 150 / this.speed, ease: 'Quad.easeOut' });
    this.tweens.add({ targets: big, scale: 1, alpha: 1, duration: 260 / this.speed, delay: 90 / this.speed, ease: 'Back.easeOut' });
    this.tweens.add({ targets: c, alpha: 0, scaleY: 0.2, duration: 220 / this.speed, delay: 900 / this.speed, onComplete: () => c.destroy() });
    return new Promise((r) => this.time.delayedCall(760 / this.speed, r));
  }

  // ─── 턴 제한 시간 ─────────────────────────────────

  /** 판 오른쪽 위 모래시계 원: 사람 차례에만 남은 초를 보여 줌 */
  private drawClock(): void {
    const [x, y] = [this.BOARD.x + this.BOARD.w - 52, this.BOARD.y + 52];
    const ring = this.add.circle(0, 0, 38, 0x1c120a, 0.88).setStrokeStyle(3, COLOR.brass);
    const label = text(this, 0, -4, '', 30, COLOR.ink, { fontStyle: '900' }).setOrigin(0.5);
    const unit = text(this, 0, 22, '초', 15, COLOR.muted).setOrigin(0.5);
    this.clockBadge = this.add.container(x, y, [ring, label, unit]).setDepth(940).setVisible(false);
  }

  /** 사람이 고를 차례가 새로 오면 처음부터 셈 (같은 상태면 이어서) */
  private startClock(): void {
    let limit = this.data0.turnTime;
    // 온라인: 서버 시계가 이 차례 것이면 남은 초를 따름
    const nc = this.net?.clock;
    if (limit && nc && nc.at === this.netAt) limit = Math.max(1, Math.round(nc.seconds - (Date.now() - nc.got) / 1000));
    if (!limit || this.state.pending.kind === 'over') return this.stopClock();
    if (this.clockFor === this.state && this.clock) return;
    this.stopClock();
    this.clockFor = this.state;
    this.clockLeft = limit;
    this.showClock();
    this.clock = this.time.addEvent({
      delay: 1000,
      repeat: limit - 1,
      callback: () => {
        this.clockLeft -= 1;
        this.showClock();
        if (this.clockLeft <= 0) this.timeUp();
      },
    });
    // 전투 빨리 보기 중이어도 차례 시계는 진짜 1초마다
    this.clock.timeScale = 1 / this.time.timeScale;
  }

  /**
   * 전투 빨리 보기 [제안 2026-12-19]: 전투 창을 누르면 그 전투만 움직임·기다림이 3배 빨라짐 (규칙·주사위는 그대로).
   * 사람이 고르는 차례 시계는 배율을 되돌려 그대로 셈
   */
  private setAlwaysFast(on: boolean): void {
    this.overlay.alwaysFast = on;
    storeBattleFast(on);
    if (this.overlay.open) this.overlay.setBoost(on, false);
    this.toast(on ? `전투를 처음부터 ${BATTLE_BOOST}배로 보여 줘요 · 전투 창을 누르면 그 전투만 보통` : '전투를 보통 빠르기로 보여 줘요 · 전투 창을 누르면 그 전투만 빠르게');
  }

  private setBoost(on: boolean): void {
    const k = on ? BATTLE_BOOST : 1;
    this.tweens.timeScale = k;
    this.time.timeScale = k;
    if (this.clock) this.clock.timeScale = 1 / k;
  }

  private stopClock(): void {
    this.clock?.remove();
    this.clock = null;
    this.clockFor = null;
    this.clockBadge?.setVisible(false);
  }

  private showClock(): void {
    const [ring, label] = this.clockBadge.list as [GameObjects.Arc, GameObjects.Text];
    const hurry = this.clockLeft <= 5;
    label.setText(String(Math.max(0, this.clockLeft))).setColor(hurry ? '#ff6b5a' : COLOR.ink);
    ring.setStrokeStyle(3, hurry ? 0xff6b5a : COLOR.brass);
    this.clockBadge.setVisible(true);
    if (hurry) this.tweens.add({ targets: this.clockBadge, scale: 1.15, duration: 120, yoyo: true });
  }

  /** 시간이 다 됨: 열린 창을 닫고 대신 행동 (차례 시작이면 굴림) */
  private timeUp(): void {
    this.stopClock();
    if (this.busy || this.state.pending.kind === 'over') return;
    this.menu && this.toggleMenu();
    // 온라인: 시간 초과는 서버가 대신 둠
    if (this.net) return this.toast('시간 초과 · 곧 자동으로 진행합니다');
    this.toast('시간 초과 · 자동으로 진행합니다');
    this.notMine.add(this.actions.length);
    this.act(timeoutAction(this.state));
  }

  /** 판 아래 한 줄: 가장 최근 일 */
  private drawTicker(): void {
    // 가죽 띠 위에 연대기 한 줄
    // 띠를 누르면 진행 기록 창
    const { x, w } = this.BOARD;
    const strip = this.add.rectangle(x, -38, w, 38, COLOR.panelDark, 0.9).setOrigin(0);
    onPress(strip.setInteractive({ useHandCursor: true }), () => (this.caught.length ? this.showRecap() : this.showLog()));
    this.tickerMore = text(this, x + w - 12, -19, '기록 ▸', 17, COLOR.gold, { fontStyle: 'bold' }).setOrigin(1, 0.5);
    this.ticker = text(this, x + 14, -19, '', 19).setOrigin(0, 0.5);
    this.tickerBox = this.add.container(0, this.BOARD.y + this.BOARD.h, [strip, this.add.rectangle(x, -38, w, 2, COLOR.brass).setOrigin(0), this.tickerMore, this.ticker]).setDepth(240);
  }

  /** 내 차례가 막 왔으면 판 아래 한 줄에 그동안 있었던 가장 큰 일을, 누르면 모두. 자리를 비웠다 돌아온 참이면 저절로 펼침 */
  private syncRecap(ready: boolean): void {
    const p = this.state.pending;
    const on = ready && p.kind === 'turn' && !this.auto && !this.answering && !this.inLesson() && justArrived(this.steps);
    this.caught = on ? recap(this.steps, p.player, (u) => this.shortUnit(u), (id) => personalName(chessman(id).name)) : [];
    const top = headline(this.caught);
    this.tickerMore.setText(top ? `${this.caught.length}가지 ▸` : '기록 ▸');
    if (!top) return;
    const who = top.mine || top.player === null ? '' : `${this.state.players[top.player].name}: `;
    this.ticker.setText(`그동안 · ${who}${top.text}`).setColor(RECAP_INK[top.tone]).setFontSize(19);
    fitText(this.ticker, this.BOARD.w - 40 - this.tickerMore.width, 15);
    if (this.returned) {
      this.returned = false;
      this.time.delayedCall(350, () => this.caught.length && !this.popup && this.showRecap());
    }
  }

  /** 그동안 있었던 일 창: 나와 얽힌 일이 먼저, 그다음 사람마다 한 줄 */
  /** 싸움 다시 보기 [제안 2026-12-29]: 그때의 판으로 잠깐 돌아가 싸움만 보통 빠르기로 보여 주고, 지금 판으로 돌아옴 */
  private async rewatch(clips: readonly RecapStep[][]): Promise<void> {
    if (this.busy || !clips.length) return;
    this.closePopup();
    this.closeTip();
    this.endPeek();
    this.closeSubmenu();
    this.busy = true;
    this.rerun = true;
    const left = this.clock ? this.clockLeft : null;
    this.stopClock();
    this.updateRollButton(null, '');
    this.tileChoice = null;
    this.board.highlight([]);
    this.board.showReach([]);
    this.renderPanel({ ...this.waitingMenu(null), hint: '싸움을 다시 보는 중…' });
    const speed = this.speed;
    this.speed = 1;
    this.overlay.alwaysFast = false;
    let skip = false;
    // 누르면 보던 싸움을 얼른 끝내고 지금 판으로
    const tag = button(this, this.BOARD.x + 10, this.BOARD.y + 10, '싸움 다시 보는 중 · 넘기기 ▶▶', () => {
      skip = true;
      this.speed = 8;
      this.time.timeScale = this.tweens.timeScale = 12;
    }, { w: 310, h: 48, size: 18, align: 'center', color: 0x2f6fd6 }).setDepth(420);
    for (const clip of clips) {
      if (skip) break;
      const first = clip[0].before;
      const start = clip[0].events.find((e) => e.type === 'battle-start');
      this.board.sync(first);
      if (start?.unit) this.board.focusTile(unitById(first, start.unit).tile);
      await new Promise<void>((r) => this.time.delayedCall(450 / this.speed, r));
      for (const x of clip) await this.present(x.before, x.after, [...x.events]);
    }
    tag.destroy();
    this.time.timeScale = this.tweens.timeScale = 1;
    this.speed = speed;
    this.overlay.alwaysFast = loadBattleFast();
    this.board.sync(this.state);
    this.focusKey = '';
    this.rerun = false;
    this.busy = false;
    this.refresh();
    // 다시 보기로 제한 시간을 벌지 못하게 남은 시간부터 이어서
    if (left !== null && this.clock) {
      this.clockLeft = left;
      this.showClock();
    }
  }

  private showRecap(): void {
    const { width: W, height: H } = this.scale;
    const c = this.add.container(0, 0).setDepth(970);
    const close = () => (this.popup === c ? this.closePopup() : c.destroy());
    const shade = this.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0).setInteractive();
    shade.on('pointerdown', close);
    const rows = this.add.container(0, 0);
    let y = 70;
    for (const [i, l] of this.caught.entries()) {
      // 나와 얽힌 일과 다른 사람 일 사이에 금
      if (i > 0 && this.caught[i - 1].mine && !l.mine) {
        rows.add(this.add.rectangle(36, y + 2, W - 72, 2, COLOR.brass, 0.7).setOrigin(0));
        y += 16;
      }
      if (l.player !== null) rows.add(seatBadge(this, 36, y + 13, 26, l.player));
      const name = l.mine ? '나' : l.player === null ? '판' : this.state.players[l.player].name;
      const who = fitText(text(this, 72, y, name, 19, COLOR.gold, { fontStyle: 'bold' }), 104);
      // 싸움이 있던 줄: 오른쪽에 「▶ 보기」 (온라인은 제한 시간이 흘러가므로 빼고)
      const watch = l.clips.length > 0 && !this.net;
      const body = text(this, 184, y, l.text, 19, RECAP_INK[l.tone], { wordWrap: { width: W - 184 - 36 - (watch ? 116 : 0), useAdvancedWrap: true }, lineSpacing: 4, fontStyle: l.mine ? 'bold' : 'normal' });
      rows.add([who, body]);
      if (watch) rows.add(button(this, W - 36 - 104, y - 6, '▶ 보기', () => void this.rewatch(l.clips), { w: 104, h: 50, size: 18, align: 'center', color: 0x2f6fd6 }));
      y += Math.max(body.height, watch ? 44 : 0) + 14;
    }
    const h = y + 84;
    const top = Math.max(12, (H - h) / 2);
    rows.y = top;
    c.add([shade, this.add.rectangle(16, top, W - 32, h, COLOR.panel).setOrigin(0).setStrokeStyle(2, COLOR.line).setInteractive()]);
    c.add(text(this, 36, top + 34, '그동안 있었던 일', 25, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5));
    c.add(text(this, W - 36, top + 36, '내 지난 차례 뒤부터', 17, COLOR.muted).setOrigin(1, 0.5));
    c.add(rows);
    const bw = (W - 72 - 12) / 2;
    c.add(button(this, 36, top + y + 8, '전체 기록 보기', () => this.showLog(), { w: bw, h: 60, size: 20, align: 'center', color: COLOR.subtle }));
    c.add(button(this, 48 + bw, top + y + 8, '닫기', close, { w: bw, h: 60, size: 20, align: 'center' }));
    this.popup?.destroy();
    this.popup = c;
  }

  /** 진행 기록에 이 사람이 받은 카드 이름을 적어도 되는지. 기록은 남으므로 한 기기에서 여럿이 하면 아무 것도 적지 않음 */
  private seesHand(pid: number): boolean {
    if (this.data0.replay) return true;
    if (this.humans.size === 0) return !this.net;
    return this.humans.size === 1 && this.humans.has(pid);
  }

  private log(e: GameEvent, from?: string): void {
    if (this.rerun && from === undefined) return;
    const color = EVENT_COLOR[e.type] ?? COLOR.ink;
    if (e.type === 'turn') this.logTurnHuman = e.player !== undefined && this.humans.has(e.player);
    const mine = this.logTurnHuman || (e.player !== undefined && this.humans.has(e.player));
    const line = logText(e, this.state, (pid) => this.seesHand(pid));
    this.logLines.push({ text: line, color, turn: e.type === 'turn', kind: logKind(e.type), mine, from });
    if (this.logLines.length > 300) this.logLines.shift();
    // 채팅은 말풍선으로도 보이므로 「그동안」 줄을 밀어내지 않음
    if (from !== undefined && this.caught.length) return;
    this.caught = [];
    this.tickerMore?.setText('기록 ▸');
    this.ticker?.setText(line).setColor(color).setFontSize(19);
    if (this.ticker) fitText(this.ticker, this.BOARD.w - 100, 15);
  }

  /** 진행 기록 창: 판 전체를 덮고, 위아래로 끌어 지난 일을 봄 (처음엔 가장 최근이 보이게 맨 아래) */
  /** 이 맵의 칸 안내 [제안]: 지금 판에 있는 칸 종류 · 개수 · 효과 (수수께끼 칸이 정해졌으면 정해진 칸으로) */
  private showLegend(): void {
    const W = this.scale.width;
    const H = this.scale.height;
    const rows = tileLegend(this.state);
    const c = this.add.container(0, 0).setDepth(970);
    const shade = this.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0).setInteractive();
    shade.on('pointerdown', () => c.destroy());
    c.add(shade);
    const body: GameObjects.GameObject[] = [text(this, W / 2, 38, `${this.state.map.name} · 칸 안내`, 24, COLOR.gold, { fontStyle: '900' }).setOrigin(0.5)];
    // 칸 종류가 많으면 두 줄로 나눔 (한 줄로는 화면 아래로 넘쳐 「닫기」가 안 보임)
    const cols = rows.length > 12 ? 2 : 1;
    const cw = (W - 72 - 24 * (cols - 1)) / cols;
    const cells = rows.map((r) => {
      const name = text(this, 0, 0, `${TILE_NAMES[r.kind]} ×${r.count}`, 19, COLOR.ink, { fontStyle: 'bold' });
      const help = text(this, 0, 0, TILE_HELP[r.kind], 17, COLOR.muted, { wordWrap: { width: cw, useAdvancedWrap: true } });
      return { name, help, h: 34 + help.height };
    });
    const half = cells.reduce((n, r) => n + r.h, 0) / cols;
    const at = Array.from({ length: cols }, () => 74);
    let col = 0;
    for (const r of cells) {
      if (col < cols - 1 && at[col] - 74 + r.h / 2 > half) col++;
      const x = 36 + col * (cw + 24);
      body.push(r.name.setPosition(x, at[col]), r.help.setPosition(x, at[col] + 26));
      at[col] += r.h;
    }
    let y = Math.max(...at);
    body.push(text(this, W / 2, y + 4, '빈 칸·장식 칸은 효과가 없어 뺐어요 · 칸을 누르면 그 칸 설명', 16, COLOR.muted).setOrigin(0.5, 0));
    y += 40;
    const top = Math.max(12, (H - (y + 70)) / 2);
    c.add(this.add.rectangle(16, top, W - 32, y + 70, COLOR.panel).setOrigin(0).setStrokeStyle(2, COLOR.line).setInteractive());
    for (const o of body) (o as GameObjects.Text).y += top;
    c.add(body);
    c.add(button(this, W / 2 - 100, top + y + 4, '닫기', () => c.destroy(), { w: 200, h: 52, align: 'center', size: 19 }));
  }

  private showLog(): void {
    const { x: bx, y: by, w: bw, h: bh } = this.BOARD;
    const head = 64;
    const parts: GameObjects.GameObject[] = [this.add.rectangle(0, 0, bw, bh, 0x1a1009, 0.96).setOrigin(0).setInteractive()];
    parts.push(text(this, 20, head / 2, `진행 기록 · ${this.state.turn.number}턴째`, 20, COLOR.gold, { fontStyle: 'bold' }).setOrigin(0, 0.5));
    parts.push(text(this, 20, bh - 20, '위아래로 끌어서 보기', 16, COLOR.muted).setOrigin(0, 0.5));
    // 거르기 단추 (제목 아래 한 줄)
    const fw = (bw - 24 - 18) / LOG_FILTERS.length;
    LOG_FILTERS.forEach(([f, label], i) =>
      parts.push(button(this, 12 + i * (fw + 6), head + 2, label, () => ((this.logFilter = f), this.showLog()), { w: fw, h: 48, size: 17, align: 'center', color: this.logFilter === f ? COLOR.button : COLOR.subtle })),
    );
    const headAll = head + 58;
    parts.push(this.add.rectangle(12, headAll, bw - 24, 2, COLOR.brass).setOrigin(0));
    // 기록 줄: 턴 시작 줄은 굵게, 앞에 틈. 거르면 맞는 줄이 있는 턴의 제목 줄만 남김
    const f = this.logFilter;
    const keep = (l: (typeof this.logLines)[number]) => f === 'all' || (f === 'mine' ? l.mine : l.kind === f);
    const shown: typeof this.logLines = [];
    let header: (typeof this.logLines)[number] | null = null;
    const muted = loadMutes();
    for (const l of this.logLines) {
      if (l.from !== undefined && l.from !== this.talkName() && muted.includes(l.from)) continue;
      if (l.turn) {
        header = l;
        if (f === 'all' || (f === 'mine' && l.mine)) (shown.push(l), (header = null));
        continue;
      }
      if (!keep(l)) continue;
      if (header) (shown.push(header), (header = null));
      shown.push(l);
    }
    const list = this.add.container(0, 0);
    let y = 0;
    if (!shown.length) list.add(text(this, 20, 0, '아직 이런 기록이 없어요', 18, COLOR.muted));
    for (const l of shown) {
      if (l.turn && y > 0) y += 10;
      const t = text(this, l.turn ? 20 : 34, y, l.text, l.turn ? 19 : 17, l.turn ? COLOR.gold : l.color, { fontStyle: l.turn ? 'bold' : 'normal', wordWrap: { width: bw - 60 } });
      list.add(t);
      y += t.height + 6;
    }
    const view = { top: headAll + 8, h: bh - headAll - 48 };
    const minY = Math.min(view.top, view.top + view.h - y);
    list.y = minY;
    const maskShape = this.make.graphics({}, false).fillRect(bx, by + view.top, bw, view.h);
    list.setMask(maskShape.createGeometryMask());
    parts.push(list);
    const c = this.add.container(bx, by, parts);
    c.add(button(this, bw - 128, 8, '닫기', () => this.closePopup(), { w: 116, h: 48, color: COLOR.subtle, align: 'center', size: 18 }));
    // 끌어서 스크롤
    let last: number | null = null;
    const bg = parts[0] as GameObjects.Rectangle;
    bg.on('pointerdown', (p: Phaser.Input.Pointer) => (last = p.y));
    bg.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (last === null || !p.isDown) return;
      list.y = Phaser.Math.Clamp(list.y + p.y - last, minY, view.top);
      last = p.y;
    });
    bg.on('pointerup', () => (last = null));
    bg.on('pointerout', () => (last = null));
    c.once('destroy', () => maskShape.destroy());
    this.popup?.destroy();
    this.popup = c.setDepth(700);
  }

  private showTileTip(id: TileId | null, x: number, y: number, sticky: boolean): void {
    if (!id) {
      if (!this.tip.getData('sticky')) this.tip.setVisible(false);
      return;
    }
    const s = this.state;
    const lines = [tileLabel(s, id)];
    const units = unitsAt(s, id);
    const warp = this.board.warpOf(id);
    if (warp) lines.push(`→ ${tilePlace(s, warp)} 자리로 이동`);
    const k = keeperAt(s, id);
    if (k) lines.push(keeperLabel(k));
    if (s.bombs.includes(id)) lines.push('매설 화약');
    for (const u of units) lines.push(`${unitLabel(s, u)}${u.jail ? ` (감옥 ${u.jail})` : ''}${sticky ? this.dangerNote(u.id) : ''}`);
    if (sticky && units.length) lines.push(units.length > 1 ? '이름을 누르면 말 정보 ▶' : '누르면 말 정보 ▶');
    this.tip.setText(lines.join('\n')).setVisible(true).setData('sticky', sticky);
    // 말이 있으면 설명을 눌러 말 창으로. 여럿이면 누른 줄의 말
    this.tip.setData('units', sticky ? units.map((u) => u.id) : []);
    this.tip.input!.enabled = sticky && units.length > 0;
    this.tip.setPosition(Math.min(x + 20, this.BOARD.x + this.BOARD.w - this.tip.width - 4), Math.max(this.BOARD.y + 4, y - this.tip.height - 22));
    this.tipTimer?.remove();
    this.tipTimer = sticky ? this.time.delayedCall(units.length ? 4500 : 2500, () => this.hideTip()) : null;
  }

  private hideTip(): void {
    this.tip.setVisible(false).setData('sticky', false);
  }

  /** 칸 설명을 누르면 말 창. 말 이름은 마지막 안내 줄 바로 위에 한 줄씩이라, 여럿이면 누른 줄의 말 */
  private pressTip(p: Input.Pointer): void {
    const ids = this.tip.getData('units') as string[];
    if (!ids?.length) return;
    const row = this.tip.height / (this.tip.text.split('\n').length || 1);
    const fromEnd = Math.floor((this.tip.y + this.tip.height - p.y) / row) - 1;
    this.hideTip();
    this.showUnit(ids[Math.max(0, Math.min(ids.length - 1, ids.length - 1 - fromEnd))]);
  }

  /** 칸 설명에 붙는 위험 한 마디 [제안 2026-12-29] */
  private dangerNote(unitId: string): string {
    if (!this.showsDanger()) return '';
    const { total } = unitDanger(this.state, unitId);
    return total > 0 ? ` · 노려질 위험 ${reachPercent(total)}` : '';
  }

  /** 배우기와 끝난 판에서는 위험을 내지 않음 */
  private showsDanger(): boolean {
    return !this.inLesson() && this.state.pending.kind !== 'over';
  }

  /** 판 위에 뜨는 창 하나 (기록, 체스맨 상세). 배경을 누르면 닫힘 */
  private openPopup(c: GameObjects.Container, closer: GameObjects.Rectangle): void {
    this.popup?.destroy();
    this.popup = c.setDepth(700);
    closer.setInteractive().on('pointerdown', () => this.closePopup());
  }

  private closePopup(): void {
    this.popup?.destroy();
    this.popup = null;
  }

  /** 지금 보이는 장면까지의 행동 (다시보기는 본 데까지만) */
  private doneActions(): readonly Action[] {
    const r = this.data0.replay;
    return r ? r.actions.slice(0, this.replayAt) : this.actions;
  }

  /** 판세 창 [제안 2026-12-29]. 다시보기는 멈추고, 끝난 판과 다시보기에서는 고른 장면으로 갈 수 있음 */
  private showOutlook(depth: number): void {
    const s = this.state;
    const replay = !!this.data0.replay;
    const over = s.pending.kind === 'over';
    this.pauseReplay();
    outlookPanel(this, {
      config: this.config,
      actions: this.doneActions(),
      keep: !replay && this.humans.size === 1 ? [...this.humans][0] : null,
      people: s.players.map((p) => ({ id: p.id, name: p.name, alliance: p.alliance })),
      over,
      depth,
      onWatch: this.canWatch() ? (at) => this.watchFrom(at) : null,
    });
  }

  /** 장면을 골라 다시보기로 갈 수 있나: 다시보기와 끝난 판. 연전 도중에는 판 흐름이 끊기지 않게 막음 */
  private canWatch(): boolean {
    const series = this.data0.series;
    return !!this.data0.replay || (this.state.pending.kind === 'over' && (!series || seriesDone(addSeriesGame(series, gameResult(this.state)))));
  }

  /** 판 이야기 [제안 2026-12-29]: 끝난 판을 연대기 한 쪽 분량의 글로 */
  private showTale(): void {
    const { record } = this.recordAndHome();
    // 알림(950)보다는 뒤에
    talePanel(this, { config: this.config, actions: record.actions, date: dayText(record.at), depth: 945, onWatch: this.canWatch() ? (at) => this.watchFrom(at) : null, toast: (msg) => this.toast(msg, 3200) });
  }

  /** 쓴 카드 창 [제안 2026-12-29]. pid: 이 사람의 최근 카드를 먼저 (null이면 모두 가운데 가장 최근) */
  private showUsed(pid: number | null): void {
    const done = this.doneActions();
    // 다시보기에서 뒤로 갔으면 처음부터 다시 셈
    if (!this.used || this.used.at > done.length) this.used = { at: 0, state: createGame(this.config).state, list: [] };
    this.used = countUsed(this.used, done);
    const s = this.state;
    usedPanel(this, this.used.list, s.players.map((p) => ({ id: p.id, name: p.name, hand: p.hand.length })), pid);
  }

  /** 봇의 버릇 [제안 2026-12-30]: 봇 실력이 「저마다 다르게」인 판의 봇만. 사람이거나 다른 실력이면 null */
  private botHabit(pid: number): BotHabit | null {
    if (this.data0.shadow?.seat === pid) return this.data0.shadow.habit;
    if (this.data0.botLevel !== 'habit' || this.data0.replay || this.humans.has(pid) || this.net?.game?.humans.includes(pid)) return null;
    return habitFor(this.state, pid);
  }

  /** 플레이어 칩을 누르면 [제안]: 지금 순위·남은 칸·전투 승·걸린 효과·손패(내 것만 이름)·유닛 목록 (누르면 유닛 정보) */
  private showPlayer(pid: number): void {
    const s = this.state;
    const p = s.players[pid];
    if (!p) return;
    const units = s.units.filter((u) => u.owner === pid);
    const order = [...s.players].sort((a, b) => playerDistance(s, a.id) - playerDistance(s, b.id) || s.order.indexOf(a.id) - s.order.indexOf(b.id));
    const rank = order.findIndex((x) => x.id === pid) + 1;
    // 손패 이름은 이 기기에서 지금 보는 사람 것만 (상대 손패는 장 수만)
    const viewer = this.humans.size === 1 ? [...this.humans][0] : this.lastViewer;
    const mine = this.humans.has(pid) && pid === viewer && !this.data0.replay;
    const color = playerColor(pid);
    const habit = this.botHabit(pid);
    // 봇의 버릇 한 줄이 들어가는 만큼 아래로
    const dy = habit ? 30 : 0;
    const h = 196 + dy + units.length * 76;
    const [w, x0, y0] = [620, this.BOARD.x + (this.BOARD.w - 620) / 2, this.BOARD.y + Math.max(10, (this.BOARD.h - h) / 2)];
    const shade = this.add.rectangle(-x0 + this.BOARD.x, -y0 + this.BOARD.y, this.BOARD.w, this.BOARD.h, 0x000000, 0.5).setOrigin(0);
    const box = this.add.rectangle(0, 0, w, h, 0x24170e).setOrigin(0).setStrokeStyle(3, color);
    const parts: GameObjects.GameObject[] = [shade, box];
    parts.push(seatBadge(this, 18, 22, 22, pid));
    parts.push(fitText(text(this, 48, 22, `${p.name}${this.humans.has(pid) && this.humans.size < s.players.length ? ' (나)' : ''} · 지금 ${rank}위`, 24, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5), w - 70));
    parts.push(text(this, 20, 52, `남은 ${playerDistance(s, pid)}칸 · 전투 승 ${p.battleWins} · 손패 ${p.hand.length}장`, 18, COLOR.gold, { fontStyle: 'bold' }));
    // 온라인 상대의 명함 [제안 2026-12-30]
    const seat = this.humans.has(pid) || this.data0.replay ? undefined : this.net?.view?.seats.find((x) => x.kind === 'human' && x.name === p.name);
    const card = readNameCard(seat?.card);
    const eff = p.effects.map((e) => `${PLAYER_EFFECT_NAMES[e.type] ?? e.type} ${e.turns}턴`).join(', ');
    parts.push(fitText(text(this, 20, 84, eff ? `걸린 효과: ${eff}` : '걸린 효과 없음', 17, COLOR.muted), w - (card ? 320 : 180)));
    const hand = mine ? (p.hand.length ? p.hand.map((id) => `「${itemName(id)}」`).join(' ') : '없음') : '상대 손패는 장 수만 보여요';
    parts.push(fitText(text(this, 20, 114, `손패: ${hand}`, 17, mine ? COLOR.ink : COLOR.muted), w - 40));
    const used = () => {
      this.closePopup();
      this.showUsed(pid);
    };
    parts.push(button(this, w - 146, 48, '쓴 카드', () => this.time.delayedCall(0, used), { w: 130, h: 50, size: 18, align: 'center', color: COLOR.subtle }));
    if (seat && card) {
      const open = () => {
        this.closePopup();
        theirCardPanel(this, { name: seat.name, badge: seat.badge ?? '', card }, { toast: (msg) => this.toast(msg), depth: 720 });
      };
      parts.push(button(this, w - 286, 48, '명함', () => this.time.delayedCall(0, open), { w: 130, h: 50, size: 18, align: 'center', color: 0x1f5a6a }));
    }
    if (habit) parts.push(fitText(text(this, 20, 144, `버릇: ${HABIT_NAMES[habit]} — ${this.data0.shadow ? '최근 판의 나를 닮았어요' : HABIT_NOTES[habit]}`, 17, COLOR.gold), w - 40));
    parts.push(text(this, 20, 150 + dy, '유닛 (누르면 자세히)', 17, COLOR.muted, { fontStyle: 'bold' }));
    units.forEach((u, i) => {
      const y = 178 + dy + i * 76;
      const row = this.add.rectangle(16, y, w - 32, 68, 0x000000, 0.25).setOrigin(0).setStrokeStyle(1, COLOR.line).setInteractive({ useHandCursor: true });
      row.on('pointerdown', () => this.time.delayedCall(0, () => this.showUnit(u.id)));
      parts.push(row);
      const lead = u.members[0];
      parts.push(...chessmanFace(this, lead.chessman, 24, y + 6, 56, ATTR_COLORS[chessman(lead.chessman).attribute]));
      parts.push(fitText(text(this, 92, y + 8, unitLabel(s, u), 18, COLOR.ink, { fontStyle: 'bold' }), w - 140));
      const ready = u.members.filter((m) => m.gauge >= GAUGE_FULL).length;
      parts.push(fitText(text(this, 92, y + 38, `${tilePlace(s, u.tile)}${u.jail ? ` · 감옥 ${u.jail}턴` : ''} · 어빌리티 준비 ${ready}/${u.members.length}`, 16, ready ? COLOR.gold : COLOR.muted), w - 140));
    });
    this.openPopup(this.add.container(x0, y0, parts), shade);
    box.setInteractive().on('pointerdown', () => this.closePopup());
  }

  /** 내 유닛을 누르면: 체스맨별 자리·능력치·게이지·어빌리티 */
  private showUnit(unitId: string): void {
    const s = this.state;
    const u = s.units.find((x) => x.id === unitId);
    if (!u) return;
    const color = playerColor(u.owner);
    const danger = this.showsDanger() ? unitDanger(s, u.id) : null;
    const foes = danger ? dangerLines(s, danger, 3) : [];
    const dy = 86 + u.members.length * 96;
    const h = danger ? dy + 72 + Math.max(1, foes.length) * 30 + 74 : 120 + u.members.length * 96;
    const [w, x0, y0] = [620, this.BOARD.x + (this.BOARD.w - 620) / 2, this.BOARD.y + (this.BOARD.h - h) / 2];
    const shade = this.add.rectangle(-x0 + this.BOARD.x, -y0 + this.BOARD.y, this.BOARD.w, this.BOARD.h, 0x000000, 0.5).setOrigin(0);
    const parts: GameObjects.GameObject[] = [shade, this.add.rectangle(0, 0, w, h, 0x24170e).setOrigin(0).setStrokeStyle(3, color)];
    parts.push(text(this, 20, 18, `${unitLabel(s, u)} · ${tileLabel(s, u.tile)}`, 22, COLOR.ink, { fontStyle: 'bold' }));
    const effects = u.effects.map((e) => `${effectLabel(e)} ${e.turns}턴`).join(', ');
    parts.push(fitText(text(this, 20, 52, `${u.jail ? `감옥 ${u.jail}턴 · ` : ''}${effects ? `효과: ${effects}` : '지속 효과 없음'}`, 16, COLOR.muted), w - 40));
    u.members.forEach((m, i) => {
      const y = 86 + i * 96;
      const def = chessman(m.chessman);
      const eff = effectiveChessman(s, u, m);
      parts.push(...chessmanFace(this, m.chessman, 20, y, 80, ATTR_COLORS[def.attribute]));
      parts.push(text(this, 116, y + 2, `[${SLOT_NAMES[m.slot]}] ${def.name}`, 20, COLOR.ink, { fontStyle: 'bold' }));
      const changed = (a: number, b: number) => (a === b ? `${a}` : `${a}→${b}`);
      parts.push(text(this, 116, y + 32, `이동 ${changed(def.move, eff.move)} · 공격 ${changed(def.attack, eff.attack)} · 방어 ${changed(def.defense, eff.defense)} · 지력 ${changed(def.intellect, eff.intellect)}`, 16, COLOR.muted));
      const ab = abilityText(def);
      const full = m.gauge >= GAUGE_FULL;
      parts.push(fitText(text(this, 116, y + 56, `어빌리티 「${ab.name}」 ${m.gauge}%${full ? ' 준비됨' : ''} — ${ab.summary}`, 16, full ? COLOR.gold : '#8fd3ff'), w - 136));
    });
    if (danger) {
      const tone = { 없음: '#8fdc9c', 낮음: '#8fdc9c', 보통: '#ffd76b', 높음: '#ff9c8f' }[dangerLevel(danger.total)];
      parts.push(this.add.rectangle(20, dy, w - 40, 2, COLOR.goldN, 0.5).setOrigin(0));
      parts.push(text(this, 20, dy + 26, '노려질 위험', 20, COLOR.gold, { fontStyle: 'bold' }).setOrigin(0, 0.5));
      parts.push(text(this, w - 20, dy + 26, danger.total > 0 ? `${dangerLevel(danger.total)} · ${reachPercent(danger.total)}` : '없음', 22, tone, { fontStyle: '900' }).setOrigin(1, 0.5));
      parts.push(text(this, 20, dy + 54, s.noBattle ? '전투 없음 방이라 상대와 싸우지 않아요' : '상대가 저마다 한 번씩 굴릴 때 이 말이 전투에 걸릴 확률이에요', 17, COLOR.muted).setOrigin(0, 0.5));
      if (!foes.length && !s.noBattle) parts.push(text(this, 20, dy + 86, '지금 바로 닿을 수 있는 상대가 없어요', 17, COLOR.ink).setOrigin(0, 0.5));
      foes.forEach((f, i) => {
        const y = dy + 86 + i * 30;
        if (f.player !== null) parts.push(seatBadge(this, 20, y, 20, f.player));
        const odds = text(this, w - 20, y, f.odds, 17, COLOR.ink).setOrigin(1, 0.5);
        parts.push(odds, fitText(text(this, f.player !== null ? 46 : 20, y, f.name, 17, COLOR.ink).setOrigin(0, 0.5), w - 76 - odds.width));
      });
      if (!this.busy) parts.push(button(this, 20, h - 66, '이 말이 닿는 칸 보기', () => this.time.delayedCall(0, () => this.startPeek(u.id)), { w: 260, h: 52, size: 18, align: 'center', color: 0x1f6f94 }));
    }
    parts.push(text(this, w - 16, h - 14, '누르면 닫힘', 14, COLOR.muted).setOrigin(1, 1));
    this.openPopup(this.add.container(x0, y0, parts), shade);
    (parts[1] as GameObjects.Rectangle).setInteractive().on('pointerdown', () => this.closePopup());
  }

  /** 지금 떠 있는 알림 (새 알림이 오면 걷음 — 같은 자리라 겹쳐 보임) */
  private toastText: GameObjects.Text | null = null;

  // ─── 기다리며 하기 [제안 2026-12-30] ─────────────────

  /** 온라인 방을 열어 둔 채 다른 판을 하는 중이면 그 방 */
  private watch: RoomSession | null = null;
  private watchTag: GameObjects.Container | null = null;
  private watchText = '';

  /** 방 소식을 지켜봄: 누가 들어오면 판 왼쪽 위에 알리고, 방에서 판이 시작되면 그리로 감 */
  private startWatch(): void {
    const room = this.watch;
    if (!room) return;
    const aside = !!this.data0.replay || !!this.data0.practice;
    // 온라인 판 뒤의 다시보기라면 함께 있던 사람은 새로 온 것이 아님
    const known = new Set(aside ? company(room.view).map((s) => s.name) : []);
    room.setBusy(this.data0.replay ? 'replay' : 'game');
    let heardAt = Math.max(0, ...room.chat.map((l) => l.at));
    let here = company(room.view).map((s) => s.name);
    const look = () => {
      if (room.game && !room.ended && room.started) {
        room.started = false;
        this.scene.stop('guide');
        return void this.scene.start('field', { humans: [], online: true } satisfies FieldData);
      }
      const muted = loadMutes();
      for (const l of room.chat) {
        if (l.at <= heardAt) continue;
        heardAt = l.at;
        if (!l.system && l.from !== room.name && heard(l, room.name, muted)) this.toast(chatText(l), 3600);
      }
      // 끊긴 동안은 나간 것으로 치지 않음
      if (room.status === 'open') {
        const now = company(room.view).map((s) => s.name);
        const gone = here.find((n) => !now.includes(n));
        if (gone) this.toast(`${gone} 님이 방에서 나갔어요`);
        here = now;
      }
      this.drawWatch(watchWords(room.view, room.status, known));
    };
    const offs = [room.on(look)];
    // 혼자 기다리는 동안 대기실에 누가 오면 한 번씩 알림 (방 화면의 「초대」로 부를 수 있음)
    const lobby = online.lobby;
    if (lobby && !aside) {
      const seen = new Set([lobby.name, ...lobby.users]);
      offs.push(
        lobby.on(() => {
          const fresh = lobby.users.filter((u) => !seen.has(u));
          fresh.forEach((u) => seen.add(u));
          if (fresh.length && waitingAlone(room.view)) this.toast(`${fresh[0]} 님이 대기실에 왔어요 · 방에서 부를 수 있어요`, 3600);
        }),
      );
    }
    this.events.once('shutdown', () => offs.forEach((off) => off()));
    look();
  }

  /** 방 소식 자리: 다시보기 조작 줄, 연습·원정길 표시가 있으면 그 아래 */
  private watchTop(): number {
    return this.BOARD.y + (this.data0.replay ? 134 : this.data0.practice || this.data0.journey ? 56 : 10);
  }

  private drawWatch(words: WatchWords): void {
    if (words.text === this.watchText && this.watchTag?.scene) return;
    const wasHot = !!this.watchTag?.getData('hot');
    this.watchText = words.text;
    this.watchTag?.destroy();
    const w = words.hot ? 340 : 300;
    const tag = button(this, this.BOARD.x + 10, this.watchTop(), words.text, () => this.scene.start('online-room'), { w, h: 48, size: words.hot ? 19 : 17, align: 'center', color: words.hot ? 0x2f8a4a : COLOR.subtle }).setDepth(945);
    tag.setData('hot', words.hot);
    this.watchTag = tag;
    if (!words.hot || wasHot) return;
    sfx.horn(this);
    haptics.buzz([60, 60, 60]);
    if (!calm()) this.tweens.add({ targets: tag, alpha: 0.55, duration: 260, yoyo: true, repeat: 3 });
  }

  private toast(value: string, hold = 2200, color: string = COLOR.ink): void {
    if (this.toastText?.scene) {
      this.tweens.killTweensOf(this.toastText);
      this.toastText.destroy();
    }
    // 위쪽 설명 상자가 떠 있으면 그 아래에
    // 판 왼쪽 위의 방 소식도, 전투 중에는 점수도 가리지 않게
    const tags = this.watchTag?.scene ? [this.watchTag.y + 58] : [];
    const y = this.tipBox ? this.tipBox.getBounds().bottom + 12 : this.overlay.open ? TOP_H + (this.scale.height - TOP_H) * 0.24 : Math.max(this.BOARD.y + 24, ...tags);
    const t = text(this, this.BOARD.x + this.BOARD.w / 2, y, value, 18, color, { backgroundColor: '#1c120a', padding: { x: 12, y: 8 }, align: 'center', wordWrap: { width: 560 } })
      .setOrigin(0.5, 0)
      .setDepth(950);
    this.toastText = t;
    this.tweens.add({ targets: t, alpha: 0, delay: hold, duration: 300, onComplete: () => t.destroy() });
  }

  // ─── 진행 ─────────────────────────────────────────

  /** 기기 건네기: 판 전체를 가리고 다음 사람 이름을 크게. 「준비됐어요」를 누르면 그 사람 손패로 */
  private showHandoff(who: number): void {
    const W = this.scale.width;
    const H = this.scale.height;
    const name = this.state.players[who]?.name ?? '';
    const parts: GameObjects.GameObject[] = [this.add.rectangle(0, 0, W, H, COLOR.bg, 1).setOrigin(0).setInteractive()];
    parts.push(leather(this, 0, 0, W, H));
    parts.push(this.add.rectangle(W / 2 - 220, H / 2 - 160, 440, 12, playerColor(who)).setOrigin(0, 0.5));
    parts.push(fitText(text(this, W / 2, H / 2 - 100, `${name} 차례`, 44, COLOR.gold, { fontStyle: '900' }).setOrigin(0.5), W - 60));
    parts.push(
      text(this, W / 2, H / 2 - 20, `기기를 ${name}에게 건네 주세요.\n다른 사람은 손패를 보지 않게 화면에서 눈을 떼 주세요.`, 20, COLOR.ink, {
        align: 'center',
        lineSpacing: 8,
        wordWrap: { width: W - 60, useAdvancedWrap: true },
      }).setOrigin(0.5),
    );
    const c = this.add.container(0, 0, parts).setDepth(1500);
    c.add(
      button(this, W / 2 - 200, H / 2 + 60, '준비됐어요', () => {
        c.destroy();
        this.handoff = null;
        this.lastViewer = who;
        haptics.buzz(20);
        this.refresh();
      }, { w: 400, h: 84, size: 28, align: 'center' }),
    );
    this.handoff = c;
  }

  private pendingPlayer(): number | null {
    const p = this.state.pending;
    return p.kind === 'over' ? null : p.player;
  }

  private refresh(): void {
    // 다시보기 진행 막대를 움직이는 중에 눌렀으면 끝난 뒤 그 자리로
    if (this.replayJump !== null && !this.busy && this.data0.replay) {
      const at = this.replayJump;
      this.replayJump = null;
      return this.replayGo(at, `▶ 다시보기 ${at}번째 수로`);
    }
    // 연습 판: 시작한 장면까지 남은 수는 기록대로
    const led = this.busy ? undefined : this.lead.shift();
    if (led) return void this.step(led);
    // 판이 움직였으면 엿보던 칸은 옛것
    if (this.peek && this.peek.state !== this.state) this.endPeek();
    const s = this.state;
    const who = this.pendingPlayer();
    const human = who !== null && this.humans.has(who);
    if (who !== null && (human || this.humans.size === 0)) {
      // 한 기기에서 여럿이 할 때: 다른 사람 차례면 가림막을 띄우고, 그 사람이 누른 뒤에야 손패를 바꿔 보여 줌 [제안]
      if (human && this.humans.size >= 2 && who !== this.lastViewer) {
        if (!this.busy && !this.handoff) this.showHandoff(who);
      } else this.lastViewer = who;
    }
    const ready = human && !this.busy && !this.handoff && !this.netWait;
    const view = ready ? this.humanMenu() : this.waitingMenu(who);
    // 배우기에서는 위쪽 상자가 안내하므로 아래 글은 비움 (화살표에 가리지 않게)
    if (ready && this.lessonWant()) view.hint = '';
    this.renderPanel(view);
    this.playerBar.render(s, this.humans, this.flagCuts());
    this.drawTurnPill();
    const stage = journeyStage(this.data0.journey);
    if (stage) this.drawTrailTag(stage);
    this.syncRollButton(human);
    this.board.highlight(view.highlight);
    this.syncGhost();
    this.tileChoice = view.tileChoice;
    this.focusPending();
    this.syncRecap(ready);

    if (ready && this.auto) this.queueAuto();
    else if (ready) this.startClock();
    else this.stopClock();
    if (ready && !this.auto && this.data0.practice?.lesson) this.guideLesson();
    else if (ready && !this.auto) this.maybeTip();
    if (s.pending.kind === 'over') void this.endWithFlag();
    else if (this.net) this.pumpNet();
    else if (!human && !this.busy) this.time.delayedCall(450 / this.speed, () => {
      // 기다리는 사이 무르기 등으로 사람 차례가 됐으면 봇이 두지 않음
      const now = this.pendingPlayer();
      if (this.busy || now === null || this.humans.has(now)) return;
      // 다시보기를 멈췄으면 기다림 (「한 수」는 하나만 넘김)
      if (this.data0.replay && this.replayPaused && !this.skipReplay) {
        if (!this.replayStepOnce) return;
        this.replayStepOnce = false;
      }
      // 어려운 봇은 따로 셈 (그동안 판이 바뀌었으면 버림)
      if (this.data0.botLevel === 'hard' && !this.data0.replay) {
        if (this.thinking) return;
        this.thinking = true;
        const at = this.state;
        void hardMove(at).then((a) => {
          this.thinking = false;
          if (!this.scene.isActive()) return;
          if (this.state === at && !this.busy) void this.step(a);
          // 셈하는 사이 판이 바뀌었으면(무르기 등) 다시 물음
          else if (!this.busy) this.refresh();
        });
        return;
      }
      const next = this.nextAction();
      if (next) void this.step(next);
    });
  }

  /** 봇에게 물어볼 수 있나: 사람이 두는 판의 내 차례 (다시보기·자동 진행 중 빼고) */
  private canAsk(): boolean {
    const pd = this.state.pending;
    return !this.data0.replay && !this.answering && !this.inLesson() && !this.auto && pd.kind !== 'over' && this.humans.has(pd.player);
  }

  /** 자동 진행 켜기·끄기: 북이 있던 자리에 「자동 진행 중 · 눌러서 멈추기」 (전투 중에는 왼쪽 아래) */
  private setAuto(on: boolean): void {
    this.auto = on;
    this.overlay.setAutoPress(on);
    this.autoTag?.destroy();
    this.autoTag = null;
    if (on) {
      this.closeTip();
      this.autoTag = button(this, 0, 0, '자동 진행 중 · 눌러서 멈추기', () => this.setAuto(false), { w: AUTO_W, h: 48, size: 18, align: 'center', color: 0x2f6fd6 }).setDepth(930);
      this.placeHud();
      this.toast('내 차례를 봇이 대신 둡니다');
    } else this.toast('자동 진행을 멈췄어요');
    this.refresh();
  }

  /** 내 차례에 잠깐 쉬었다가 봇의 수를 내 행동으로 냄 (온라인이면 서버로) */
  private queueAuto(): void {
    if (this.autoQueued) return;
    this.stopClock();
    this.autoQueued = true;
    const at = this.state;
    this.time.delayedCall(600 / this.speed, () => {
      this.autoQueued = false;
      const who = this.pendingPlayer();
      if (!this.auto || this.state !== at || this.busy || this.netWait || this.handoff || who === null || !this.humans.has(who)) return;
      this.notMine.add(this.actions.length);
      this.act(botAction(this.state));
    });
  }

  /** 무르기가 있는 판인지 (지금 무를 수가 있는지는 canUndo) */
  private undoable(): boolean {
    return this.humans.size > 0 && !this.data0.replay && !this.data0.daily && !this.net && !this.inLesson() && !this.data0.practice?.duel;
  }

  /** 한 수 무르기 [제안]: 사람이 있고 오늘의 도전·다시보기가 아닌 판, 사람이 고른 적이 있을 때 */
  private canUndo(): boolean {
    if (!this.undoable() || this.busy || this.state.pending.kind === 'over') return false;
    return this.lastHumanIndex() >= 0;
  }

  /** 기록을 처음부터 다시 돌려 사람이 마지막으로 고른 행동의 번호를 찾음 */
  private lastHumanIndex(): number {
    let st = createGame(this.config).state;
    let last = -1;
    // 연습 판은 시작한 장면보다 앞으로는 무르지 않음
    const p0 = this.data0.practice;
    const from = p0?.lesson ? p0.record.actions.length : (p0?.at ?? 0);
    this.actions.forEach((a, i) => {
      const p = st.pending;
      if (i >= from && p.kind !== 'over' && this.humans.has(p.player)) last = i;
      st = applyAction(st, a).state;
    });
    return last;
  }

  /** 사람이 마지막으로 고르기 직전으로 되돌림 (그 뒤 봇 행동도 함께) */
  /** 지난 기록 잔상을 끝난 내 차례 수에 맞는 칸으로 */
  private syncGhost(): void {
    const s = this.state;
    const me = this.data0.humans[0];
    const at = this.rival && loadGhostOn() && s.pending.kind !== 'over' ? runTile(this.rival, turnsDone(s, me)) : null;
    if (!at) return this.board.setGhost(null);
    this.board.setGhost({ who: this.rival!.who, tile: at.tile, label: ghostLabel(runLead(s, me, at.tile), at.arrived) });
    if (at.arrived && !this.rivalHome) this.toast('지난 기록은 이번 차례에 도착했어요', 2600);
    this.rivalHome = at.arrived;
  }

  private undo(): void {
    if (!this.canUndo()) return;
    const cut = this.lastHumanIndex();
    this.actions = this.actions.slice(0, cut);
    for (const i of this.notMine) if (i >= cut) this.notMine.delete(i);
    this.used = null;
    const { state: st, steps } = runSteps(createGame(this.config).state, this.actions);
    this.steps = steps;
    this.state = st;
    if (this.overlay.open) this.overlay.close();
    this.closeTip();
    this.board.sync(st);
    this.log({ type: 'setup', text: '↶ 한 수 무름' });
    this.saveOngoing();
    this.refresh();
  }

  /** 처음 하는 사람 도움말 [제안]: 그 상황을 처음 만나면 한 번만 판 아래쪽에 짧게 */
  private maybeTip(): void {
    // 문제 글을 가리지 않게, 답을 고른 뒤부터
    if (this.answering) return;
    if (this.tipBox || this.data0.replay) return;
    const p = this.state.pending;
    const key = p.kind === 'turn' ? (this.state.turn.rolled ? '' : 'turn') : p.kind;
    const body = TIPS[key];
    if (!body) return;
    const seen = loadTipsSeen();
    if (seen.has(key)) return;
    seen.add(key);
    storeTipsSeen(seen);
    const { x, y, w } = this.BOARD;
    const bw = w - 32;
    const lines = text(this, 0, 0, body, 18, COLOR.ink, { wordWrap: { width: bw - 40, useAdvancedWrap: true }, lineSpacing: 6 });
    const bh = lines.height + 96;
    const bg = this.add.rectangle(0, 0, bw, bh, 0x1c120a, 0.96).setOrigin(0).setStrokeStyle(2, COLOR.goldN).setInteractive();
    lines.setPosition(20, 16);
    // 굴리기 단추(판 오른쪽 아래)를 가리지 않게 판 위쪽에
    const c = this.add.container(x + 16, y + 16, [bg, lines]).setDepth(650);
    c.add(button(this, bw - 156, bh - 64, '알겠어요', () => this.closeTip(), { w: 140, h: 52, size: 18, align: 'center' }));
    c.add(text(this, 20, bh - 38, '도움말 · 메뉴에서 다시 켤 수 있음', 17, COLOR.muted).setOrigin(0, 0.5));
    this.tipBox = c;
  }

  private closeTip(): void {
    this.tipBox?.destroy();
    this.tipBox = null;
  }

  private botMove(): Action {
    const shadow = this.data0.shadow;
    return shadow && this.pendingPlayer() === shadow.seat ? shadowBotAction(this.state, shadow) : botActionFor(this.data0.botLevel)(this.state);
  }

  /** 봇 차례의 다음 행동. 다시보기면 기록에서 차례로 (기록이 끝나면 멈춤) */
  private nextAction(): Action | null {
    const r = this.data0.replay;
    // 배우기는 상대 수도 정해 둔 대로
    if (!r) return (this.data0.practice?.lesson && this.data0.practice.record.actions[this.actions.length]) || this.botMove();
    // 끝으로 건너뛰기: 마지막 하나 앞까지는 연출 없이 바로, 마지막 행동만 보여 줌 (깃발·결과 창)
    if (this.skipReplay && this.replayAt < r.actions.length - 1) {
      let st = this.state;
      for (; this.replayAt < r.actions.length - 1; this.replayAt++) st = applyAction(st, r.actions[this.replayAt]).state;
      this.state = st;
      this.steps = [];
      this.board.sync(st);
      this.playerBar.render(st, this.humans, this.flagCuts());
      this.drawTurnPill();
    }
    const a = r.actions[this.replayAt] ?? null;
    if (a) this.replayAt += 1;
    this.drawReplayTag();
    return a;
  }

  /** 다시보기 표시: 판 왼쪽 위 「다시보기 · 지금/전체」 */
  private drawReplayTag(): void {
    const r = this.data0.replay;
    if (!r) return;
    this.replayTag?.destroy();
    this.replayTag = null;
    // 영상을 찍는 동안은 다시보기 단추를 모두 숨겨 판만 담음
    if (this.clip?.on) {
      this.dropSkip();
      return this.drawReplayBar();
    }
    const guess = this.data0.guess;
    const label = guess ? `오늘의 승부 · ${josa(this.state.players[guess.pick].name, '을', '를')} 응원 중` : `▶ 다시보기 · ${this.replayAt}/${r.actions.length}`;
    this.replayTag = text(this, this.BOARD.x + 10, this.BOARD.y + 10, label, 18, '#ffffff', { fontStyle: 'bold', backgroundColor: '#8c2f24dd', padding: { x: 10, y: 6 } }).setDepth(930);
    if (!this.skipBtn && !this.skipReplay && this.replayAt < r.actions.length) {
      this.skipBtn = button(this, this.BOARD.x + this.BOARD.w - 196, this.BOARD.y + 8, '끝으로 건너뛰기', () => {
        this.skipReplay = true;
        this.dropSkip();
        // 멈춰 둔 다시보기에서도 끝으로 감
        this.replayPaused = false;
        this.drawReplayBar();
        if (!this.busy) this.refresh();
      }, { w: 186, h: 48, size: 18, align: 'center', color: COLOR.subtle }).setDepth(930);
      this.reviewBtn = button(this, this.BOARD.x + this.BOARD.w - 304, this.BOARD.y + 8, '되짚기', () => this.openReview(), { w: 100, h: 48, size: 18, align: 'center', color: 0x1f5a6a }).setDepth(930);
      const clip = this.clip;
      if (clip) this.clipBtn = button(this, this.BOARD.x + this.BOARD.w - 412, this.BOARD.y + 8, '● 영상', () => clip.start(), { w: 100, h: 48, size: 18, align: 'center', color: 0xb23a48 }).setDepth(930);
    }
    if (this.replayAt >= r.actions.length) this.dropSkip();
    this.drawReplayBar();
  }

  private dropSkip(): void {
    this.skipBtn?.destroy();
    this.reviewBtn?.destroy();
    this.clipBtn?.destroy();
    this.skipBtn = this.reviewBtn = this.clipBtn = null;
  }

  /** 다시보기 중이면 멈춤 (창을 여는 동안 판이 움직이지 않게) */
  private pauseReplay(): void {
    if (!this.data0.replay || this.gameOver) return;
    this.replayPaused = true;
    this.replayStepOnce = false;
    this.drawReplayBar();
  }

  /** 되짚기 [제안 2026-12-28]: 이 판(또는 보고 있는 다시보기)에서 가장 아쉬웠던 수. 다시보기는 멈춤 */
  private openReview(seat?: number, canTry = true): void {
    const replay = this.data0.replay;
    this.pauseReplay();
    const { record, home } = this.recordAndHome();
    const myName = loadSave().name;
    const named = record.players.findIndex((p) => !!myName && p.name === myName);
    // 한 기기에서 여럿이 했거나 남의 판이면 누구의 수를 볼지 먼저 고름
    const mine = replay ? (named >= 0 ? named : null) : this.humans.size === 1 ? [...this.humans][0] : null;
    const onTry = canTry ? (at: number, who: number) => void this.scene.start('field', { humans: [who], practice: { record, at, home, review: who } } satisfies FieldData) : null;
    reviewPanel(this, record, { seat: seat ?? mine, mine, onTry, onClose: () => undefined });
  }

  /** 다시보기 한 수 뒤로: 처음부터 하나 앞까지 다시 돌림 */
  private replayBack(): void {
    if (!this.busy && this.replayAt > 0) this.replayGo(this.replayAt - 1, '◀ 다시보기 한 수 뒤로');
  }

  /** 다시보기의 i번째 행동 앞으로 바로 감 (처음부터 다시 돌림). 마지막 행동은 연출로 보이게 그 앞까지만 */
  private replayGo(target: number, note: string): void {
    const r = this.data0.replay;
    if (!r || this.busy) return;
    this.replayAt = Math.max(0, Math.min(r.actions.length - 1, target));
    let st = createGame(this.config).state;
    for (let i = 0; i < this.replayAt; i++) st = applyAction(st, r.actions[i]).state;
    this.state = st;
    this.steps = [];
    this.casterBox.clear();
    if (this.overlay.open) this.overlay.close();
    this.board.sync(st);
    this.log({ type: 'setup', text: note });
    this.drawReplayTag();
    this.refresh();
  }

  /** 다시보기 조작 줄 [제안]: 멈춤/이어 보기 · 한 수 넘기기(멈췄을 때) · 빠르기 ×1/×3/×6 (이 다시보기에서만) */
  private drawReplayBar(): void {
    const r = this.data0.replay;
    this.replayBar?.destroy();
    this.replayBar = null;
    if (!r || this.skipReplay || this.clip?.on || this.replayAt >= r.actions.length) return;
    const x = this.BOARD.x + 10;
    const y = this.BOARD.y + 58;
    const paused = this.replayPaused;
    const opt = { w: 120, h: 48, size: 18, align: 'center' as const, color: COLOR.subtle };
    const parts: GameObjects.GameObject[] = [
      button(this, x, y, paused ? '이어 보기' : '멈춤', () => {
        this.replayPaused = !this.replayPaused;
        this.replayStepOnce = false;
        this.drawReplayBar();
        if (!this.busy) this.refresh();
      }, { ...opt, color: paused ? COLOR.button : COLOR.subtle }),
    ];
    let bx = x + 128;
    if (paused) {
      parts.push(button(this, bx, y, '◀ 한 수', () => this.replayBack(), { ...opt, disabled: this.replayAt <= 0 }));
      parts.push(button(this, bx + 128, y, '한 수 ▶', () => {
        if (this.busy) return;
        this.replayStepOnce = true;
        this.refresh();
      }, opt));
      bx += 256;
    }
    const speeds = [1, 3, 6];
    parts.push(button(this, bx, y, `빠르기 ×${this.speed}`, () => {
      this.speed = speeds[(speeds.indexOf(this.speed) + 1) % speeds.length] ?? 1;
      this.drawReplayBar();
    }, opt));
    parts.push(button(this, this.BOARD.x + this.BOARD.w - 170, y, '직접 해 보기', () => this.openPractice(), { ...opt, w: 160, color: 0x2f7d5a }));
    // 진행 막대: 누르면 멈추고 그 자리로 [제안]
    const bw = this.BOARD.w - 20;
    const by = y + 60;
    const ratio = r.actions.length ? this.replayAt / r.actions.length : 0;
    parts.push(this.add.rectangle(x, by, bw, 14, 0x000000, 0.55).setOrigin(0).setStrokeStyle(1, 0xffffff, 0.5));
    parts.push(this.add.rectangle(x, by, Math.max(2, bw * ratio), 14, COLOR.goldN).setOrigin(0));
    parts.push(this.add.circle(x + bw * ratio, by + 7, 11, 0xffffff).setStrokeStyle(2, COLOR.goldN));
    const hit = this.add.rectangle(x, by - 10, bw, 40, 0xffffff, 0.001).setOrigin(0).setInteractive();
    hit.on('pointerdown', (pt: Input.Pointer) => {
      const i = Math.round(((pt.worldX - x) / bw) * r.actions.length);
      this.replayPaused = true;
      this.replayStepOnce = false;
      if (this.busy) {
        this.replayJump = i;
        this.drawReplayBar();
      } else this.replayGo(i, `▶ 다시보기 ${Math.max(0, Math.min(r.actions.length - 1, i))}번째 수로`);
    });
    parts.push(hit);
    this.replayBar = this.add.container(0, 0, parts).setDepth(930);
  }

  /** 직접 해 보기 [제안 2026-12-28]: 다시보기를 멈추고, 이 장면(또는 처음)부터 둘 자리를 고름 */
  private openPractice(): void {
    const r = this.data0.replay;
    if (!r) return;
    this.replayPaused = true;
    this.replayStepOnce = false;
    this.drawReplayBar();
    practicePanel(this, r, practiceAt(r, this.replayAt), loadSave().name, (at, seat) => this.scene.start('field', { humans: [seat], practice: { record: r, at, home: this.data0.replayHome } } satisfies FieldData), () => undefined);
  }

  /** 사람 차례 시작이면 둥근 굴리기 단추에 굴릴 유닛을 정함 (카메라가 비추는 첫 유닛) */
  private rolls(): Extract<Action, { type: 'roll' }>[] {
    return legalActions(this.state).filter((a): a is Extract<Action, { type: 'roll' }> => a.type === 'roll');
  }

  /** 둥근 단추가 굴릴 것: 고른 말이 있으면 그 말, 없으면 첫 번째 */
  private pickedRoll(): Extract<Action, { type: 'roll' }> | undefined {
    const rolls = this.rolls();
    return rolls.find((a) => a.unit === this.rollPick) ?? rolls[0];
  }

  /** 닿는 칸을 켰을 때 아래 글: 몇 칸 가나, 도착 확률, 숫자 읽는 법 */
  private reachHint(): string | null {
    const roll = this.pickedRoll();
    if (!this.reachOn || !roll || this.auto || this.inLesson()) return null;
    const who = this.rolls().length > 1 ? `${this.shortUnit(unitById(this.state, roll.unit))}: ` : '';
    return who + reachText(this.state, rollReach(this.state, roll.unit));
  }

  private syncRollButton(human: boolean): void {
    const s = this.state;
    if (!human || this.busy || this.submenu || s.pending.kind !== 'turn') return this.updateRollButton(null, '');
    const want = this.lessonWant();
    if (want && want.type !== 'roll') return this.updateRollButton(null, '');
    const rolls = this.rolls();
    if (rolls.length === 0) return this.updateRollButton(null, '');
    const roll = this.pickedRoll()!;
    const u = unitById(s, roll.unit);
    this.updateRollButton(roll, rolls.length > 1 || u.jail ? `${this.shortUnit(u)}${u.jail ? ' 탈출' : ''}` : '');
  }

  /** 지금 움직일 유닛 쪽으로 카메라를 옮김 (같은 대기 상태에서는 다시 옮기지 않아 끌어서 둘러보기를 방해하지 않음) */
  private focusPending(): void {
    const s = this.state;
    const p = s.pending;
    if (p.kind === 'over') this.board.setActive([]);
    if (p.kind === 'over' || p.kind === 'battle-card') return;
    // 발밑 빛 고리: 차례 시작이면 그 플레이어의 유닛 전부, 갈림길·공격 선택이면 그 유닛
    this.board.setActive(p.kind === 'turn' ? s.units.filter((u) => u.owner === p.player).map((u) => u.id) : [p.unit]);
    const pick = this.submenu?.picking;
    if (pick) {
      const key = `고르기|${s.turn.number}|${pick.unit}|${[...pick.tiles.keys()].join(',')}`;
      if (key === this.focusKey) return;
      this.focusKey = key;
      this.pickZoom ??= this.board.zoomLevel;
      return this.board.fitTiles([unitById(s, pick.unit).tile, ...pick.tiles.keys()]);
    }
    const r = this.reachOn ? this.reach() : null;
    const unitId = p.kind === 'turn' ? (r?.unit ?? s.units.find((u) => u.owner === p.player)?.id) : p.unit;
    // 닿는 칸이 보이면 그 칸들이 바뀔 때(켬·다른 말·카드로 주사위가 늘어남)도 다시 맞춤
    const key = `${s.turn.number}|${p.player}|${p.kind}|${unitId}|${r ? r.tiles.map((t) => t.tile).join(',') : ''}`;
    if (!unitId || key === this.focusKey) return;
    this.focusKey = key;
    if (r) this.focusReach(r);
    else this.board.focusTile(unitById(s, unitId).tile);
  }

  private renderPanel(view: MenuView, state: GameState = this.state): void {
    const roller = view.mode === 'turn' ? this.pickedRoll()?.unit : undefined;
    this.dock.render({
      state,
      // 전투 중에는 고를 카드가 있을 때만 올라옴
      mode: this.overlay.open && view.mode !== 'choice' ? 'hidden' : view.mode,
      roller,
      rollable: new Set(this.rolls().map((a) => a.unit)),
      onRoller: (id) => {
        this.rollPick = id;
        this.refresh();
      },
      viewer: this.lastViewer,
      hint: view.hint,
      groups: view.groups,
      playable: new Set(view.cards.keys()),
      onCard: (id, playable) => {
        const play = view.cards.get(id);
        if (playable && play) play();
        else this.toast(`「${itemName(id)}」 ${item(id).summary}${item(id).timing === 'turn' ? '' : ' (전투 중에 사용)'}`);
      },
      onUnit: (id) => this.showUnit(id),
      markCard: view.markCard,
    });
  }

  private act(a: Action): void {
    if (this.busy || this.netWait) return;
    this.endPeek();
    this.closeSubmenu();
    this.closePopup();
    if (this.answering) return void this.answerPuzzle(a);
    // 배우기: 가리킨 것과 다른 것을 눌렀으면 두지 않고 다시 알려 줌
    const want = this.lessonWant();
    if (want && !sameAction(a, want)) {
      this.refresh();
      return this.toast('지금은 금빛으로 반짝이는 것을 눌러 보세요', 2200, COLOR.gold);
    }
    // 온라인: 서버에 보내고, 서버가 돌려준 행동을 받아 돌림
    if (this.net) {
      this.netWait = true;
      this.net.send({ t: 'act', at: this.netAt, action: a });
      this.refresh();
      return;
    }
    void this.step(a);
  }

  private async step(a: Action): Promise<void> {
    if (this.busy) return;
    this.closeTip();
    if (a.type === 'roll') this.rollPick = null;
    this.busy = true;
    this.stopClock();
    this.updateRollButton(null, '');
    this.tileChoice = null;
    this.board.highlight([]);
    const before = this.state;
    let result: { state: GameState; events: GameEvent[] };
    try {
      result = applyAction(before, a);
    } catch (err) {
      this.log({ type: 'setup', text: `⚠ ${(err as Error).message}` });
      this.busy = false;
      this.refresh();
      return;
    }
    this.state = result.state;
    this.steps = [...this.steps.slice(1 - RECAP_KEEP), { before, action: a, after: result.state, events: result.events }];
    if (!this.data0.replay) {
      this.actions.push(a);
      this.saveOngoing();
    }
    this.renderPanel({ ...this.waitingMenu(null), hint: '진행 중…' }, before);
    // 중계는 결과를 미리 알려 주지 않게 연출이 끝난 뒤에 (싸움의 끝은 무대가 걷히자마자)
    const call = this.caster?.hear(this.steps) ?? null;
    await this.present(before, result.state, result.events, call);
    if (call && !call.fight) this.cast(call);
    this.busy = false;
    const word = this.botTalk && loadBotTalk() ? this.botTalk.hear(this.steps) : null;
    if (word) this.bubbleAt(word.player, word.say);
    this.refresh();
  }

  /** 중계 자막 한 줄 */
  private cast(call: Call | null): void {
    if (call && loadCaster()) this.casterBox.show(call, loadThumbLeft());
  }

  /** 이벤트를 차례로 보여 줌: 말 이동, 이동 주사위, 전투 창 */
  private async present(before: GameState, after: GameState, events: GameEvent[], call: Call | null = null): Promise<void> {
    const wait = (ms: number) => new Promise<void>((r) => this.time.delayedCall(ms / this.speed, r));
    for (const e of events) {
      if (e.unit && e.tile && e.type !== 'battle-start') await this.board.moveUnit(e.unit, e.tile, before, after, this.speed);
      // 주사위 결과 글(이동·감옥 탈출·전투)은 주사위가 다 멈춘 뒤에 (아래 한 줄이 결과를 미리 알려 주지 않게)
      const mapDice = (e.type === 'move-roll' || e.type === 'jail') && !!e.unit && !!e.dice?.length;
      if (!mapDice && !(e.type === 'battle-roll' && e.roll && this.overlay.open)) this.log(e);
      switch (e.type) {
        case 'turn':
          this.drawTurnPill();
          if (e.player !== undefined) await this.turnBanner(e.player);
          else await wait(260);
          break;
        case 'move-roll':
          if (mapDice) {
            await this.board.rollMoveDice(e.unit!, e.dice!, e.sides ?? 6, this.speed, this.diceOf(unitById(before, e.unit!).owner));
            this.log(e);
          } else await wait(420);
          break;
        case 'jail':
          if (mapDice) {
            await this.board.rollMoveDice(e.unit!, e.dice!, 6, this.speed, this.diceOf(unitById(before, e.unit!).owner));
            this.log(e);
          } else await wait(110);
          break;
        case 'battle-start':
          if (e.target && e.unit) {
            const unit = this.fighterForUnit(before, after, e.unit, 'attacker');
            // 다시 볼 때는 사람이 굴린 싸움도 저절로 굴러감
            const atk = this.rerun ? { ...unit, human: false } : unit;
            const def = this.fighterForTarget(before, after, e.target);
            const bond = e.target.kind === 'unit' ? bondBetween(atk.members.map((m) => m.chessman), def.members.map((m) => m.chessman)) : null;
            const rival = bond?.bond.title;
            const line = battleLine(before.turn.number, atk.name, def.name, e.text?.includes('무조건'));
            // 관계 짝이면 제목줄이 길어지지 않게 「제목」 · 등불 전쟁 ○년 (이름은 양쪽 이름표에 있음)
            this.overlay.show(atk, def, rival ? `「${rival}」 · 등불 전쟁 ${before.turn.number}년` : line, this.board.ground(this.battleTile(before, e.target)));
            this.syncStage();
            this.renderPanel(this.waitingMenu(null), before);
            // 무대 발판 위에 같은 캐릭터가 서므로 맵 위 말은 잠시 숨김
            this.board.hideUnits(e.target.kind === 'unit' ? [e.unit, e.target.id] : [e.unit]);
            const clash = this.rerun ? null : this.caster?.clash({ before, after }, e);
            if (clash && loadCaster()) this.casterBox.clash(clash);
            await wait(500);
            // 인연 이야기: 한 판에 처음 맞붙을 때만 첫 두 마디를 주고받음
            if (bond && !this.talked.has(bond.bond.id)) {
              this.talked.add(bond.bond.id);
              await this.overlay.talk(bond.bond.lines.slice(0, 2).map(([who, say]) => ({ side: who === bond.aSide ? 0 : 1, say })), this.speed);
            }
          }
          break;
        case 'battle-roll':
          if (!this.overlay.open) break;
          if (e.roll) {
            await this.overlay.roll(e.roll, this.speed);
            this.log(e);
            await wait(700);
          } else {
            this.overlay.say(e.text);
            await wait(600);
          }
          break;
        case 'card':
          if (!this.overlay.open) break;
          this.overlay.say(e.text);
          if (e.roll) this.overlay.update(e.roll);
          await wait(900);
          break;
        case 'battle-result':
          if (!this.overlay.open) break;
          await this.overlay.finish(e.text, this.speed);
          await wait(900);
          this.overlay.close();
          this.board.hideUnits([]);
          if (call?.fight) this.cast(call);
          break;
        default:
          await wait(110);
      }
    }
    for (const u of after.units) await this.board.moveUnit(u.id, u.tile, before, after, this.speed);
    this.board.sync(after);
    if (!this.overlay.open) this.board.hideUnits([]);
  }

  /** 싸우는 칸 (방어 쪽이 서 있는 칸) */
  private battleTile(before: GameState, t: Target): TileId {
    return t.kind === 'unit' ? unitById(before, t.id).tile : before.keepers.find((k) => k.id === t.id)!.tile;
  }

  private fighterForUnit(before: GameState, after: GameState, unitId: string, side: 'attacker' | 'defender'): Fighter {
    const s = after.units.some((u) => u.id === unitId) ? after : before;
    const u = unitById(s, unitId);
    const m = rollerOf(u, side);
    const def = chessman(m.chessman);
    // 이름표는 제목줄(규칙 엔진 글)과 같게 대표(공격 자리) 이름으로. 주사위를 굴리는 팀원은 앞에 크게 섬
    return {
      name: `${s.players[u.owner].name} ${this.shortUnit(u)}`,
      color: playerColor(u.owner),
      members: u.members.map((x) => ({ chessman: x.chessman, roller: x === m, slot: x.slot })),
      hero: u.members.some((x) => chessman(x.chessman).tier === 'hero'),
      keeper: null,
      short: personalName(def.name),
      attrColor: ATTR_COLORS[def.attribute],
      human: this.humans.has(u.owner),
      shade: u.owner === this.board.shade,
      style: attackStyle(def),
      dice: this.diceOf(u.owner),
    };
  }

  /** 어둡게 그릴 그림자 자리. 다시보기에서는 이름으로 앎 */
  private shadeSeat(): number | null {
    if (this.data0.shadow) return this.data0.shadow.seat;
    const at = this.net ? -1 : this.config.players.findIndex((p) => isShadowName(p.name));
    return at < 0 ? null : at;
  }

  private diceOf(pid: number): DiceSkin | undefined {
    return this.myDice?.pid === pid ? this.myDice.skin : undefined;
  }

  private fighterForTarget(before: GameState, after: GameState, t: Target): Fighter {
    if (t.kind === 'unit') return this.fighterForUnit(before, after, t.id, 'defender');
    const k = before.keepers.find((x) => x.id === t.id) ?? after.keepers.find((x) => x.id === t.id)!;
    const def = keeperDef(k.keeper);
    return { name: `그림자 군단 ${def.name}`, color: 0x8d0801, members: [], keeper: assetId.keeper(k.keeper), short: def.name, attrColor: ATTR_COLORS[def.attribute], human: false, style: 'claw', hero: false };
  }

  // ─── 사람 차례의 버튼 ──────────────────────────────

  private waitingMenu(who: number | null): MenuView {
    const paused = this.data0.replay && this.replayPaused && !this.busy;
    return { mode: 'wait', hint: who === null ? '게임이 끝났습니다' : paused ? '다시보기 멈춤 — 「한 수 ▶」·「◀ 한 수」로 한 수씩 볼 수 있어요' : '', groups: [], cards: new Map(), highlight: [], tileChoice: null };
  }

  private humanMenu(): MenuView {
    const s = this.state;
    const p = s.pending;
    const view: MenuView = { mode: 'choice', hint: '', groups: [], cards: new Map(), highlight: [], tileChoice: null };
    if (this.submenu) {
      const cancel: MenuButton = { label: '취소', color: COLOR.subtle, onClick: () => this.cancelSubmenu() };
      const pick = this.submenu.picking;
      view.hint = this.submenu.title;
      if (pick) {
        // 말이 여럿이면 다른 말로 바꿔 보는 단추를 「취소」 옆에
        const [grid, others] = this.submenu.groups;
        view.groups = [grid, { pair: true, buttons: [cancel, ...(others?.buttons ?? [])] }];
        view.tileChoice = (id) => pick.tiles.has(id) && (this.act(pick.tiles.get(id)!.action), true);
      } else view.groups = [...this.submenu.groups, { buttons: [cancel] }];
      return view;
    }
    // 배우기: 차례 시작에는 지금 배우는 것만 보여 줌
    const want = this.lessonWant();
    const acts = want && p.kind === 'turn' ? [want] : legalActions(s);
    if (want?.type === 'item') view.markCard = want.item;
    switch (p.kind) {
      case 'turn': {
        view.mode = 'turn';
        const buttons: MenuButton[] = [];
        for (const [, list] of groupBy(acts.filter((a) => a.type === 'ability'), (a) => `${a.unit}|${a.chessman}`)) {
          const a = list[0] as Extract<Action, { type: 'ability' }>;
          const def = chessman(a.chessman);
          const ab = abilityText(def);
          const label = `✦ ${personalName(def.name)} 「${ab.name}」`;
          buttons.push({ label, color: 0x6a4c93, mark: !!want, onClick: () => this.openSubmenu(`${personalName(def.name)} 어빌리티 「${ab.name}」 — ${ab.summary}`, list) });
        }
        for (const [, list] of groupBy(acts.filter((a) => a.type === 'merge'), (a) => `${a.unit}|${a.into}`)) {
          const a = list[0] as Extract<Action, { type: 'merge' }>;
          buttons.push({ label: `합류 ${this.shortUnit(unitById(s, a.unit))} → ${this.shortUnit(unitById(s, a.into))}`, color: 0x2a6f6a, onClick: () => this.act(a) });
        }
        for (const [id, list] of groupBy(acts.filter((a) => a.type === 'item'), (a) => a.item)) {
          view.cards.set(id as ItemId, () => this.openSubmenu(`「${itemName(id as ItemId)}」 ${item(id as ItemId).summary}`, list));
        }
        // 굴리기는 판 위의 북 하나로 (같은 일을 하는 단추를 두 곳에 두지 않음)
        const extra = view.cards.size > 0 || buttons.length > 0;
        view.hint = this.reachHint() ?? `북을 눌러 굴리세요${this.shakeOn ? ' (흔들어도 돼요)' : ''}${extra ? '. 그 전에 빛나는 카드나 어빌리티를 쓸 수 있어요' : ''}`;
        view.groups = [{ buttons }];
        break;
      }
      case 'branch':
        view.hint = '갈림길 — 갈 길을 고르세요 (판의 노란 칸을 눌러도 돼요)';
        view.highlight = want?.type === 'branch' ? [want.tile] : p.options;
        view.tileChoice = (id) => p.options.includes(id) && (this.act({ type: 'branch', tile: id }), true);
        // 갈림길 미리보기 [제안]: 남은 걸음으로 그 길을 가면 어디서 멈추나
        view.groups = [{ buttons: p.options.map((tile) => ({ label: branchText(s, tile), mark: want?.type === 'branch' && want.tile === tile, onClick: () => this.act({ type: 'branch', tile }) })) }];
        break;
      case 'attack':
        view.hint = '같은 칸에 상대가 있어요. 싸울까요? 막대의 초록은 이길 때, 주황·빨강은 질 때예요. (전투 카드는 빼고 셈)';
        view.highlight = [unitById(s, p.unit).tile];
        view.groups = [
          {
            buttons: [
              ...p.targets.map((target) => ({ label: `⚔ ${this.targetName(target)}${this.chanceText(p.unit, target)}`, odds: fateFor(forecastBattle(s, p.unit, target), 'attacker'), color: 0xb23a48, mark: want?.type === 'attack' && want.target?.id === target.id, onClick: () => this.act({ type: 'attack', target }) })),
              { label: '싸우지 않음', color: COLOR.subtle, onClick: () => this.act({ type: 'attack', target: null }) },
            ],
          },
        ];
        break;
      case 'battle-card':
        view.hint = p.phase === 'pre' ? '전투 전 — 노획한 창을 쓸까요? 막대의 초록은 이길 때, 주황·빨강은 질 때예요.' : '굴림 결과를 보고 카드를 쓸까요?';
        for (const id of p.options) view.cards.set(id, () => this.act({ type: 'card', item: id }));
        view.groups = [
          {
            buttons: [
              ...p.options.map((id) => ({ label: `「${itemName(id)}」 쓰기${this.preChance(id)}`, ...this.cardForecast(id), color: 0x7a2e55, mark: want?.type === 'card' && want.item === id, onClick: () => this.act({ type: 'card', item: id }) })),
              { label: `카드 안 씀${this.preChance(null)}`, ...this.cardForecast(null), color: COLOR.subtle, onClick: () => this.act({ type: 'card', item: null }) },
            ],
          },
        ];
        break;
    }
    return view;
  }

  /** 카드·어빌리티: 설명을 보여 주고, 칸 수·대상·위치를 고르게 함 */
  private openSubmenu(title: string, list: Action[]): void {
    if (needsPick(list)) return this.openPicks(title, list);
    const s = this.state;
    const buttons = list.map((a): MenuButton => {
      if (list.length === 1) return { label: '사용하기', mark: !!this.lessonWant(), onClick: () => this.act(a) };
      // 유닛만 고르는 카드 (그림자 표식): 어느 칸에 서 있는지 함께
      const u = unitById(s, 'unit' in a ? a.unit! : '');
      return { label: this.shortUnit(u), sub: `서 있는 칸: ${tileLabel(s, u.tile)}`, onClick: () => this.act(a) };
    });
    this.submenu = { title, groups: [{ buttons }] };
    this.refresh();
  }

  /** 칸 고르기 미리보기 [제안 2026-12-28]: 걸음마다 멈추는 칸, 놓는 자리마다 걸릴 확률. 판의 금빛 칸을 눌러도 됨 */
  private openPicks(title: string, list: Action[], unit?: string): void {
    const s = this.state;
    const units = [...new Set(list.map((a) => ('unit' in a && a.unit) || ''))];
    const first = this.rollPick && units.includes(this.rollPick) ? this.rollPick : units[0];
    const at = unit ?? first;
    const place = list.some((a) => 'tile' in a && a.tile);
    const picks = picksFor(s, at, list.filter((a) => 'unit' in a && a.unit === at), (id) => this.board.worldPos(id));
    const tiles = new Map(picks.flatMap((p) => p.tiles.map((t) => [t.tile, p] as const)));
    const groups: MenuGroup[] = [{ grid: true, buttons: picks.map((p) => ({ label: p.label, sub: p.sub, color: p.action.type === 'ability' ? 0x6a4c93 : undefined, onClick: () => this.act(p.action) })) }];
    if (units.length > 1) {
      const next = units[(units.indexOf(at) + 1) % units.length];
      groups.push({ buttons: [{ label: `${this.shortUnit(unitById(s, next))} 고르기`, color: 0x1f6f94, onClick: () => this.openPicks(title, list, next) }] });
    }
    const note = place ? '퍼센트는 다음에 굴려 걸릴 확률이에요.' : '판의 금빛 칸을 눌러도 돼요.';
    this.submenu = { title: `${title}. ${note}`, groups, picking: { unit: at, tiles } };
    this.refresh();
  }

  /** 「취소」와 휴대폰 뒤로 단추 */
  private cancelSubmenu(): void {
    this.closeSubmenu();
    this.refresh();
  }

  private closeSubmenu(): void {
    this.submenu = null;
    if (this.pickZoom !== null && this.pickZoom !== this.board.zoomLevel) this.board.setZoom(this.pickZoom);
    this.pickZoom = null;
  }

  private shortUnit(u: UnitState): string {
    const lead = u.members.find((m) => m.slot === 'attack') ?? u.members[0];
    return `${personalName(chessman(lead.chessman).name)}${u.members.length > 1 ? ' 팀' : ''}`;
  }

  private targetName(t: Target): string {
    const s = this.state;
    if (t.kind === 'unit') {
      const u = unitById(s, t.id);
      return `${s.players[u.owner].name}의 ${this.shortUnit(u)}`;
    }
    const k = keeperDef(s.keepers.find((x) => x.id === t.id)!.keeper);
    return `그림자 군단 ${k.name} (방어 ${k.defense})`;
  }

  // ─── 끝 ───────────────────────────────────────────

  /** 게임 끝: 도착 칸에 이긴 쪽 깃발을 꽂은 뒤 결과 화면 */
  private async endWithFlag(): Promise<void> {
    if (this.gameOver || this.ending) return;
    this.ending = true;
    const s = this.state;
    const rows = gameResult(s);
    // 도착 칸이 여럿인 맵: 이긴 쪽이 닿은 도착 칸에 깃발
    const goals = s.map.tiles.filter((t) => t.kind === 'goal');
    const reached = new Set(s.units.map((u) => u.tile));
    const goal = goals.find((g) => reached.has(g.id)) ?? goals[0];
    if (goal && rows.length && !s.forfeit) {
      const team = this.teamMode();
      const label = team ? SIDE_NAMES[rows[0].alliance] : rows[0].name;
      await this.board.plantFlag(goal.id, playerColor(rows[0].player), label);
    }
    this.ending = false;
    this.showGameOver();
  }

  /** 공격 단추에 붙는 이길 확률 어림 (카드는 빼고 셈) [제안] */
  /** 전투 전 카드 단추 이름 뒤 이길 확률 */
  private preChance(id: ItemId | null): string {
    const p = this.state.pending;
    const f = forecastCard(this.state, id);
    return f && 'pre' in f && p.kind === 'battle-card' ? ` (${reachPercent(fateFor(f.pre, p.side).win)})` : '';
  }

  /** 전투 카드 단추에 붙는 미리 셈: 굴리기 전이면 막대, 굴린 뒤면 바뀔 판정 한 줄 */
  private cardForecast(id: ItemId | null): Pick<MenuButton, 'odds' | 'sub'> {
    const p = this.state.pending;
    const f = forecastCard(this.state, id);
    if (!f || p.kind !== 'battle-card') return {};
    return 'pre' in f ? { odds: fateFor(f.pre, p.side) } : { sub: postText(f.post, p.side) };
  }

  private chanceText(unitId: string, target: Target): string {
    if (target.kind !== 'unit') return '';
    try {
      return ` (${reachPercent(forecastBattle(this.state, unitId, target).win)})`;
    } catch {
      return '';
    }
  }

  /** 판 요약 창: 행동 기록을 다시 돌려 셈 */
  private showSummary(): void {
    const actions = this.data0.replay ? this.data0.replay.actions : this.actions;
    const sum = gameSummary(this.config, actions);
    const rows = gameResult(this.state);
    const W = this.scale.width;
    const H = this.scale.height;
    const bw = W - 40;
    const rowH = 52;
    const chartH = 300;
    // 이 판의 명장면 [제안]
    const best = gameHighlights(this.config, actions);
    const bestH = best.length ? 44 + best.length * 46 : 0;
    const bh = 206 + rows.length * rowH + chartH + bestH;
    const shade = this.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0).setInteractive();
    const box = this.add.rectangle(W / 2, H / 2, bw, bh, 0x24170e).setStrokeStyle(3, COLOR.goldN).setInteractive();
    const c = this.add.container(0, 0, [shade, box]).setDepth(990);
    const top = H / 2 - bh / 2;
    const left = 20;
    c.add(text(this, W / 2, top + 32, '판 요약', 26, COLOR.gold, { fontStyle: '900' }).setOrigin(0.5));
    const cols: [string, number][] = [['전투', left + bw - 446], ['최고점', left + bw - 364], ['카드', left + bw - 284], ['어빌', left + bw - 212], ['이동', left + bw - 140], ['운', left + bw - 58]];
    const hy = top + 76;
    c.add(text(this, left + 20, hy, '플레이어', 17, COLOR.muted).setOrigin(0, 0.5));
    for (const [label, x] of cols) c.add(text(this, x, hy, label, 17, COLOR.muted).setOrigin(0.5));
    rows.forEach((r, i) => {
      const y = hy + 34 + i * rowH;
      const v = sum[r.player];
      c.add(seatBadge(this, left + 16, y, 22, r.player));
      c.add(fitText(text(this, left + 44, y, `${r.rank}위 ${r.name}`, 19, COLOR.ink, { fontStyle: this.humans.has(r.player) ? 'bold' : 'normal' }).setOrigin(0, 0.5), cols[0][1] - left - 90));
      [v.battles, v.bestTotal, v.cards, v.abilities, v.steps].forEach((n, k) => c.add(text(this, cols[k][1], y, `${n}`, 20, COLOR.ink).setOrigin(0.5)));
      // 주사위 운: 60 이상 초록(좋았음), 40 이하 빨강(나빴음)
      const luck = v.luck;
      const tone = luck === null ? COLOR.muted : luck >= 60 ? '#7ddc6a' : luck <= 40 ? '#ff7a6a' : COLOR.ink;
      c.add(text(this, cols[5][1], y, luck === null ? '-' : `${luck}`, 20, tone, { fontStyle: 'bold' }).setOrigin(0.5));
    });
    let by = hy + 34 + rows.length * rowH - 10;
    if (best.length) {
      c.add(text(this, left + 20, by, '이 판의 명장면', 18, COLOR.gold, { fontStyle: 'bold' }));
      by += 34;
      // 장면이 있는 줄은 「▶ 보기」로 그 턴부터 다시보기 (연전 도중에는 판 흐름이 끊기지 않게 빼 둠)
      const canWatch = this.canWatch();
      for (const line of best) {
        const watch = canWatch && line.at !== null;
        c.add(fitText(text(this, left + 32, by, `★ ${line.text}`, 18, COLOR.ink), bw - (watch ? 160 : 64)));
        if (watch) c.add(button(this, left + bw - 116, by - 10, '▶ 보기', () => this.watchFrom(line.at!), { w: 96, h: 42, size: 17, align: 'center', color: COLOR.subtle }));
        by += 46;
      }
      by += 10;
    }
    this.drawTimeline(c, left + 20, by + 10, bw - 40, chartH - 20, actions);
    c.add(text(this, W / 2, top + bh - 82, '최고점 = 한 전투에서 낸 가장 높은 최종값 · 이동 = 주사위로 나아간 칸\n운 = 굴린 주사위 눈이 얼마나 높았나 (50 보통, 100이면 늘 가장 높은 눈)', 16, COLOR.muted, { align: 'center', lineSpacing: 4 }).setOrigin(0.5, 1));
    const tale = () => {
      c.destroy();
      this.showTale();
    };
    c.add(button(this, W / 2 - 314, top + bh - 60, '판 이야기', tale, { w: 200, h: 50, align: 'center', size: 19, color: 0x7a4a1c }));
    c.add(button(this, W / 2 - 100, top + bh - 60, '판세 흐름', () => this.showOutlook(992), { w: 200, h: 50, align: 'center', size: 19, color: 0x1f5a6a }));
    c.add(button(this, W / 2 + 114, top + bh - 60, '닫기', () => c.destroy(), { w: 200, h: 50, align: 'center', size: 19 }));
    shade.on('pointerdown', () => c.destroy());
  }

  /** 명장면 보기: 이 판(또는 보고 있는 다시보기)을 그 행동 번호부터 다시보기 */
  private watchFrom(at: number): void {
    const { record, home } = this.recordAndHome();
    this.scene.start('field', { humans: [], replay: record, replayFrom: at, replayHome: home } satisfies FieldData);
  }

  /** 이 판(또는 보고 있는 다시보기)의 기록과, 다시보기를 끝내면 돌아갈 화면 */
  private recordAndHome(): { record: ReplayRecord; home: NonNullable<FieldData['replayHome']> } {
    const record = this.data0.replay ?? packReplay(this.config, this.actions, this.startedAt);
    const home: NonNullable<FieldData['replayHome']> = this.data0.replay || this.data0.practice ? (this.data0.replayHome ?? this.data0.practice?.home ?? 'chronicle') : this.net || this.watch ? 'online-room' : this.fromLobby ? 'lobby' : 'title';
    return { record, home };
  }

  /** 판 요약 아래 「남은 칸 흐름」: 바퀴마다 각자 도착까지 남은 칸을 선으로 [제안] */
  private drawTimeline(c: GameObjects.Container, x: number, y: number, w: number, h: number, actions: readonly Action[]): void {
    const t = distanceTimeline(this.config, actions);
    c.add(text(this, x, y + 4, '남은 칸 흐름 (바퀴마다)', 18, COLOR.gold, { fontStyle: 'bold' }).setOrigin(0, 0.5));
    if (t.battles.length) c.add(text(this, x + w, y + 4, `전투 ${t.battles.length}번 (이긴 쪽 무늬)`, 16, COLOR.muted).setOrigin(1, 0.5));
    const gx = x + 44;
    const gy = y + 30;
    const gw = w - 56;
    const gh = h - 70;
    const max = Math.max(1, ...t.dist.flat());
    const last = t.rounds[t.rounds.length - 1] || 1;
    const px = (r: number) => gx + (r / last) * gw;
    const py = (d: number) => gy + gh - (d / max) * gh;
    const g = this.add.graphics();
    c.add(g);
    g.lineStyle(1, 0xffffff, 0.15);
    for (let k = 0; k <= 4; k++) g.lineBetween(gx, gy + (gh * k) / 4, gx + gw, gy + (gh * k) / 4);
    g.lineStyle(2, 0xd8c39a, 0.6);
    g.lineBetween(gx, gy, gx, gy + gh);
    g.lineBetween(gx, gy + gh, gx + gw, gy + gh);
    c.add(text(this, gx - 8, gy, `${max}`, 16, COLOR.muted).setOrigin(1, 0.5));
    c.add(text(this, gx - 8, gy + gh, '0', 16, COLOR.muted).setOrigin(1, 0.5));
    c.add(text(this, gx, gy + gh + 16, '시작', 16, COLOR.muted).setOrigin(0, 0.5));
    c.add(text(this, gx + gw, gy + gh + 16, `${last}바퀴`, 16, COLOR.muted).setOrigin(1, 0.5));
    // 전투 눈금 [제안]: 그 바퀴 자리 바닥에 이긴 쪽 무늬, 같은 바퀴는 위로 쌓음 (수문장 승리·결사 돌격은 회색 막대)
    const stack = new Map<number, number>();
    for (const b of t.battles) {
      const k = stack.get(b.round) ?? 0;
      stack.set(b.round, k + 1);
      const bx = px(Math.max(0, Math.min(last, b.round - 0.5)));
      const by = gy + gh - 8 - k * 15;
      if (b.winner === null) g.fillStyle(0x9a8f80, 0.95).fillRect(bx - 6, by - 2, 12, 4);
      else drawSeatShape(g, playerSeat(b.winner), bx, by, 6, playerColor(b.winner), 1);
    }
    // 사람은 굵게, 같은 자리에 겹치면 조금씩 비켜 그림
    t.dist.forEach((d, p) => {
      const off = (p - (t.dist.length - 1) / 2) * 1.5;
      g.lineStyle(this.humans.has(p) ? 5 : 3, playerColor(p), 1);
      g.beginPath();
      d.forEach((v, i) => (i ? g.lineTo(px(t.rounds[i]), py(v) + off) : g.moveTo(px(t.rounds[i]), py(v) + off)));
      g.strokePath();
      drawSeatShape(g, playerSeat(p), px(t.rounds[d.length - 1]), py(d[d.length - 1]) + off, 8, playerColor(p));
    });
  }

  /** 결과 창 보관 단추: 누르면 보관하기·풀기, 모양이 바로 바뀜 */
  private keepButton(at: string, x: number, y: number): GameObjects.Container {
    const kept = !!findReplay(loadReplays(), at)?.kept;
    const b = button(this, x, y, kept ? '★ 보관' : '☆ 보관', () => {
      const next = toggleKeep(loadReplays(), at);
      if (typeof next === 'string') return this.toast(next, 3000);
      storeReplays(next);
      b.destroy();
      // 푼 판이 최근 5판이 아니면 다시보기 기록이 지워짐 → 단추도 없앰
      if (!findReplay(next, at)) return this.toast('보관을 풀어 이 다시보기는 지워졌어요 (최근 5판이 아님)', 3200);
      this.toast(kept ? '보관을 풀었어요' : '이 판을 보관했어요 · 연대기 「보관한 다시보기」에 남아요', 3000);
      this.gameOver?.add(this.keepButton(at, x, y));
    }, { w: 100, h: 48, color: kept ? 0x8a5a1c : COLOR.subtle, align: 'center', size: 18 });
    return b;
  }

  /** 결과 화면 친구 단추: 누르면 넣기·빼기, 모양이 바로 바뀜 */
  private friendButton(c: GameObjects.Container, x: number, y: number, name: string): void {
    const friend = loadFriends().includes(name);
    const b = button(this, x, y - 22, friend ? '★' : '☆', () => {
      const added = toggleFriend(name);
      this.toast(added ? `★ ${name} 님을 친구로 넣었어요` : `${name} 님을 친구에서 뺐어요`);
      b.destroy();
      this.friendButton(c, x, y, name);
    }, { w: 48, h: 44, size: 22, align: 'center', color: friend ? 0x8a5a1c : COLOR.subtle });
    c.add(b);
  }

  /** 결과 자랑하기: 결과 그림을 미리 보고 보내거나, 이 판 다시보기 주소를 글과 함께 보냄 */
  /** 판 영상 찍기를 시작하거나 그만둠 [제안 2026-12-30]: 다시보기는 찍는 동안 단추를 숨기고, 멈춰 있었으면 이어서 보여 줌 */
  private onClip(): void {
    if (!this.data0.replay || this.gameOver) return;
    // 그만 찍으면 영상을 보는 동안 놓치지 않게 다시보기도 멈춤
    this.replayPaused = !this.clip?.on;
    this.replayStepOnce = false;
    this.drawReplayTag();
    if (!this.busy) this.refresh();
  }

  /** 사진·영상과 함께 보내는 글 */
  private photoWords(): string {
    return `굴려라 기사단 · ${this.state.map.name} · ${this.state.turn.number}턴\nhttps://h0623-dev.github.io/dice-board-rpg/`;
  }

  /** 판 사진 찍기 [제안 2026-12-29]: 지금 보이는 판을 단추 없이 담아 보내거나 저장 */
  private takePhoto(): void {
    const s = this.state;
    sfx.clack(this, 0.8);
    photoPanel(this, this.board, photoInfo(s, this.humans, new Date()), {
      body: this.photoWords(),
      toast: (msg) => this.toast(msg, 3200),
      // 저장했다는 알림(950)보다는 뒤에
      depth: 945,
      hide: this.overlay.open ? this.overlay.controls : [],
      stage: this.overlay.open ? this.overlay.layer : null,
    });
  }

  private openShare(rows: ReturnType<typeof gameResult>, winSide: number | null): void {
    const s = this.state;
    const winner = winSide === null ? rows[0]?.name ?? '' : SIDE_NAMES[winSide];
    const me = rows.find((r) => this.humans.has(r.player));
    const body = `굴려라 기사단 · ${s.map.name} · ${s.turn.number}턴 — ${s.forfeit ? `${ROUND_LIMIT}바퀴 시간 초과, 아무도 도착하지 못함` : `${winner} 승리!`}${me ? ` 나는 ${rows.length}명 중 ${me.rank}위` : ''}`;
    const home = 'https://h0623-dev.github.io/dice-board-rpg/';
    const order = loadSave().order;
    sharePanel(this, {
      card: resultCard(s, this.humans, this.startedAt, order === null ? null : ORDERS[order].name),
      mapId: s.map.id,
      body: `${body}\n${home}`,
      link: () => this.shareLink(body, home),
      duel: this.duelSender(),
      toast: (msg) => this.toast(msg, 3200),
    });
  }

  /** 도전장 보내기 [제안 2026-12-29]: 이 기기 사람 중 가장 앞선 자리로 겨루게 함. 서버가 없거나 몰수 판이면 null */
  private duelSender(): (() => Promise<void>) | null {
    const s = this.state;
    const me = gameResult(s).find((r) => this.humans.has(r.player));
    const sent = me && !s.forfeit ? duelScore(s, me.player) : null;
    if (!me || !sent || !serverUrl() || !this.actions.length) return null;
    return () => sendDuel(() => this.watchLink(), me.player, duelInvite(s.map.name, s.players.length, sent), (msg) => this.toast(msg, 3200));
  }

  /** 이 판의 다시보기 주소 (한 번 받으면 다시 씀). 안 되면 까닭을 던짐 */
  private async watchLink(): Promise<string> {
    if (!this.sharedUrl) this.toast('이 판의 주소를 받는 중…', 1200);
    return (this.sharedUrl ??= await shareReplay(packReplay(this.config, this.actions, this.startedAt)));
  }

  /** 이 판의 다시보기 주소를 서버에서 받아 함께 보냄 [제안]. 서버가 안 되면 게임 주소만 */
  private async shareLink(body: string, home: string): Promise<void> {
    let url = home;
    let watch = false;
    if (serverUrl() && this.actions.length) {
      try {
        url = await this.watchLink();
        watch = true;
      } catch (err) {
        this.toast(`다시보기 주소를 받지 못해 게임 주소만 보냅니다 — ${(err as Error).message}`);
      }
    }
    const how = await shareText('굴려라 기사단', watch ? `${body} — 이 판 다시보기 ▶` : body, url);
    if (how === 'copied') this.toast(watch ? '이 판 다시보기 주소를 복사했어요 (7일 동안 볼 수 있음)' : '게임 주소를 복사했어요');
    else if (how === 'failed') this.toast('공유하지 못했어요');
  }

  /** 연전 다음 판: 같은 자리·편성, 새 시드. 맵 무작위면 맵도 다시 고름 */
  private nextSeriesGame(series: Series): void {
    const seed = Date.now() % 1_000_000_000;
    const lobby = series.lobby;
    const config = lobby?.room.randomMap ? roomConfig(lobby.room, lobby.seats, seed).config : this.data0.config;
    this.scene.restart({ ...this.data0, seed, config, series } satisfies FieldData);
  }

  /** 결과 화면: 순위 · 남은 거리 · 전투 승 · 얻은 등유(GP) (기획서 3절 결과, 15절 보상) */
  /**
   * 결과 창 위에 이긴 쪽 대표 체스맨이 뛰어오름 [제안 2026-12-18]: 1위(팀전은 이긴 편 1위)의 도착한 유닛 공격 자리,
   * 뛰어오르기 동작 그림(없으면 말 그림). 결과 창 위에 자리가 없거나 시간 초과 몰수 판이면 안 보임
   */
  private championPose(player: number | undefined, boxH: number): void {
    if (player === undefined || this.state.forfeit || !this.gameOver) return;
    const id = championChessman(this.state, player);
    if (!id) return;
    const key = [`chessman-pose-${id}-jump`, assetId.piece(id)].find((k) => this.textures.exists(k));
    const space = (this.BOARD.h - boxH) / 2 - 6;
    if (!key || space < 110) return;
    const img = this.add.image(0, -boxH / 2 + 4, key).setOrigin(0.5, 1);
    const scale = Math.min(230, space + 4) / img.height;
    const y = img.y;
    img.setScale(scale * 0.7).setAlpha(0).setY(y + 40);
    this.gameOver.addAt(img, 0);
    this.tweens.add({ targets: img, y, alpha: 1, scale, duration: 420, delay: 250, ease: 'Back.easeOut' });
    if (!calm()) this.tweens.add({ targets: img, y: y - 10, duration: 900, delay: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  /** 원정길 결과 창의 첫 단추: 이겼으면 다음 구간, 아니면 같은 구간을 다시 */
  private nextStage(stage: JourneyStage, stars: number): [string, () => void] {
    const next = JOURNEY[JOURNEY.indexOf(stage) + 1];
    if (starCount(stars) > 0 && next) return ['다음 구간 ▶', () => this.scene.start('journey', { open: next.id })];
    return ['다시 도전', () => this.scene.restart({ ...this.data0, seed: undefined })];
  }

  /** 결과 창 아래 「이름 — 말」 한 줄 */
  private byeLine(player: number, say: string, y: number): GameObjects.Container {
    const name = text(this, 0, 0, this.state.players[player].name, 18, '#7a3a10', { fontStyle: 'bold' }).setOrigin(0, 0.5);
    const line = text(this, 0, 0, say, 20, '#2a1a0c', { fontStyle: 'bold' }).setOrigin(0, 0.5);
    const w = name.width + line.width + 48;
    const g = this.add.graphics();
    g.fillStyle(0xfff3d6, 0.97).fillRoundedRect(-w / 2, -21, w, 42, 14);
    g.lineStyle(3, playerColor(player), 1).strokeRoundedRect(-w / 2, -21, w, 42, 14);
    name.setX(-w / 2 + 16);
    line.setX(name.x + name.width + 16);
    const c = this.add.container(0, y, [g, name, line]);
    return c.setScale(Math.min(1, (this.BOARD.w - 24) / w));
  }

  private showGameOver(): void {
    if (this.gameOver) return;
    this.clip?.endSoon();
    // 중계의 마지막 자막이 결과 창에 겹치지 않게
    this.casterBox.clear();
    const s = this.state;
    const rows = gameResult(s);
    const cx = this.BOARD.x + this.BOARD.w / 2;
    const cy = this.BOARD.y + this.BOARD.h / 2;
    const bw = Math.min(680, this.BOARD.w - 24);
    const rowH = rows.length > 4 ? 46 : 54;
    const series = this.data0.series ? addSeriesGame(this.data0.series, rows) : null;
    const boxH = Math.min(this.BOARD.h - 16, 302 + rows.length * rowH + (series ? 64 : 0));
    const got = this.recordGame();
    const practice = this.data0.practice;
    const guess = this.data0.guess;
    const stage = journeyStage(this.data0.journey);
    // 판 끝 알림과 겹치지 않게
    if (stage) this.puzzleTag?.setVisible(false);
    const lesson = !!practice?.lesson;
    // 이번 주의 맵은 내 맵 모양이어도 보통 맵과 같이 셈
    const own = isMyMap(s.map.id) && !isWeekMap(s.map.id, this.data0.replay?.at ?? new Date());
    const was = practice && !lesson ? replayRanks(practice.record) : null;
    const duel = practice?.duel;
    const [sent, mineNow] = duel ? [sentScore(practice.record, duel.seat), duelScore(s, duel.seat)] : [null, null];
    sfx.horn(this, true);
    haptics.buzz([80, 60, 160]);
    const [left, top] = [-bw / 2, -boxH / 2];
    const parts: GameObjects.GameObject[] = [this.add.rectangle(0, 0, bw, boxH, 0x24170e, 0.97).setStrokeStyle(3, COLOR.goldN).setInteractive()];
    const winSide = this.teamMode() && rows.length ? rows[0].alliance : null;
    const title = s.forfeit ? (own ? '시간 초과' : '시간 초과 — 등유 몰수') : winSide === null ? `${rows[0]?.name ?? ''} 승리!` : `${SIDE_NAMES[winSide]} 승리!`;
    // 위쪽 양옆 단추(판 요약·순위표 | 보관·공유) 사이에 들어가게
    parts.push(fitText(text(this, 0, top + 38, title, 34, s.forfeit ? '#ff9a7a' : COLOR.gold, { fontStyle: '900' }).setOrigin(0.5), bw - 2 * 250));
    parts.push(fitText(text(this, 0, top + 78, `${s.map.name} · ${s.turn.number}턴 · ${duel ? `${duel.from}의 도전장` : practice ? '연습 판' : stage ? `원정길 ${JOURNEY.indexOf(stage) + 1}구간` : own ? '내 맵' : guess ? '오늘의 승부' : `판당 등유 ${matchGp(s)}`}`, 17, COLOR.muted).setOrigin(0.5), bw - 40));
    // 표 머리
    const col = { rank: left + 24, name: left + 104, dist: left + bw - 250, wins: left + bw - 160, gp: left + bw - 24 };
    const hy = top + 116;
    parts.push(text(this, col.rank, hy, '순위', 17, COLOR.muted).setOrigin(0, 0.5));
    parts.push(text(this, col.name, hy, '플레이어', 17, COLOR.muted).setOrigin(0, 0.5));
    parts.push(text(this, col.dist, hy, '남은 거리', 17, COLOR.muted).setOrigin(0.5));
    parts.push(text(this, col.wins, hy, '전투 승', 17, COLOR.muted).setOrigin(0.5));
    parts.push(text(this, col.gp, hy, was ? '그때' : lesson || own || guess ? '' : '등유', 17, COLOR.muted).setOrigin(1, 0.5));
    parts.push(this.add.rectangle(left + 16, hy + 18, bw - 32, 2, COLOR.brass).setOrigin(0));
    // 온라인: 다른 사람 줄에 친구 단추 (☆ 넣기 / ★ 빼기) [제안]
    const otherHumans = new Set(this.net?.game?.humans.filter((i) => !this.humans.has(i)) ?? []);
    const friendBtns: [number, string][] = [];
    rows.forEach((r, i) => {
      const y = hy + 22 + rowH / 2 + i * rowH;
      const mine = this.humans.has(r.player);
      if (i === 0 || (winSide !== null && r.alliance === winSide)) parts.push(this.add.rectangle(left + 16, y - rowH / 2 + 3, bw - 32, rowH - 6, COLOR.goldN, 0.14).setOrigin(0));
      parts.push(text(this, col.rank, y, `${r.rank}위`, 22, i === 0 ? COLOR.gold : COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5));
      parts.push(seatBadge(this, col.name - 30, y, 22, r.player));
      const side = winSide === null ? '' : `${SIDE_NAMES[r.alliance]} · `;
      const other = otherHumans.has(r.player);
      parts.push(fitText(text(this, col.name, y, `${side}${r.name}${mine ? (this.net ? ' (나)' : ' (사람)') : other ? ' (사람)' : ''}`, 20, COLOR.ink, { fontStyle: mine ? 'bold' : 'normal' }).setOrigin(0, 0.5), col.dist - col.name - (other ? 84 : 64)));
      if (other) friendBtns.push([y, r.name]);
      parts.push(text(this, col.dist, y, r.distance === 0 ? '도착' : `${r.distance}칸`, 20, r.distance === 0 ? COLOR.gold : COLOR.ink).setOrigin(0.5));
      parts.push(text(this, col.wins, y, `${r.battleWins}`, 20).setOrigin(0.5));
      parts.push(text(this, col.gp, y, was ? (was.has(r.player) ? `${was.get(r.player)}위` : '-') : lesson || own || guess ? '' : `+${r.gp}`, 22, was ? COLOR.muted : COLOR.gold, { fontStyle: 'bold' }).setOrigin(1, 0.5));
    });
    parts.push(
      fitText(text(this, 0, boxH / 2 - 132, guess ? '내일 또 새 판이 나와요' : lesson ? (this.humans.has(rows[0]?.player) ? '이겼어요! 이제 진짜 판을 해 보세요' : '아깝네요! 그래도 배울 것은 다 배웠어요') : duel && sent && mineNow ? compareDuel(sent, mineNow, duel.from).line : was ? practiceLine(was.get(this.data0.humans[0]), rows.find((x) => x.player === this.data0.humans[0])?.rank ?? rows.length) : own && got ? (s.forfeit ? `${ROUND_LIMIT}바퀴 안에 아무도 도착하지 못했어요` : (mapRecordSummary(loadSave(), s.map.id) ?? '')) : s.forfeit ? `${ROUND_LIMIT}바퀴 안에 아무도 도착하지 못해 등유를 모두 몰수 (원작 규칙)` : got?.short ? `${Math.round(minPlaySeconds(s.players.length) / 60 * 10) / 10}분(1명당 1분 30초)보다 빨리 끝나 등유를 받지 못함` : got ? `등유 +${got.oil} 지갑에 넣음 · 지갑 ${got.wallet}${got.daily ? ` · 오늘의 도전 최고 ${got.daily.bestRank}위 (${got.daily.tries}번째)${(got.daily.streak ?? 1) > 1 ? ` · 연속 ${got.daily.streak}일` : ''}` : ''}` : this.data0.replay ? '다시보기 — 연대기에 다시 적지 않음' : '구경 판은 연대기에 적지 않음', 19, got || practice ? COLOR.gold : COLOR.muted, { fontStyle: 'bold' }).setOrigin(0.5), bw - 32),
    );
    if (series) {
      const table = seriesStandings(series, s.players.map((p) => p.name));
      const done = seriesDone(series);
      const head = done ? `연전 끝! 우승 ${table.filter((r) => r.place === 1).map((r) => r.name).join(' · ')}` : `연전 ${series.ranks.length}/${series.total}판`;
      const body = table.map((r) => `${r.place}. ${r.name} ${r.points}점`).join('  ');
      parts.push(
        text(this, 0, boxH / 2 - 180, `${head} — ${body}`, 18, done ? COLOR.gold : COLOR.ink, {
          fontStyle: 'bold',
          align: 'center',
          wordWrap: { width: bw - 40, useAdvancedWrap: true },
        }).setOrigin(0.5),
      );
    }
    // 원정길: 이 판에서 얻은 별 (등유 셈 자리에)
    const goals = stage ? goalTexts(stage).map((t, k) => `${((got?.trail?.stars ?? 0) >> k) & 1 ? '★' : '☆'} ${t}`).join('   ') : '';
    if (stage) parts.push(fitText(text(this, 0, boxH / 2 - 98, goals, 18, got?.trail?.stars ? COLOR.gold : COLOR.ink, { fontStyle: 'bold' }).setOrigin(0.5), bw - 32));
    else parts.push(text(this, 0, boxH / 2 - 98, duel ? `${duel.tries}번째 도전 · 등유·연대기·순위표에는 남지 않아요` : practice ? '연습 판이라 등유·연대기·순위표에는 남지 않아요' : guess ? '맞힌 기록만 남고 등유·전적에는 들어가지 않아요' : own ? '내 맵 판이라 등유·전적·칭호에는 들어가지 않아요' : '등유 = 1위 100% · 2위 70% · 3위 50% · 그 외 30% + 전투 승마다 2', 16, COLOR.muted).setOrigin(0.5));
    this.gameOver = this.add.container(cx, cy, parts).setDepth(600);
    this.championPose(rows[0]?.player, boxH);
    // 봇의 한마디: 결과 창 아래 빈자리에 (좁으면 생략)
    const bye = this.botTalk && loadBotTalk() ? this.botTalk.farewell(s) : null;
    if (bye && (this.BOARD.h - boxH) / 2 >= 58) this.gameOver.add(this.byeLine(bye.player, bye.say, boxH / 2 + 32));
    // 오늘의 승부: 맞혔는지 적고 결과 창 아래에
    if (guess && s.ranking) {
      const save = loadSave();
      const won = s.ranking[0];
      const rec = save.guess?.open?.day === guess.day ? settleGuess(save.guess, won) : save.guess;
      if (rec && rec !== save.guess) storeSave({ ...save, guess: rec });
      const run = rec?.run ?? 0;
      this.gameOver.add(this.byeLine(guess.pick, guess.pick !== won ? '골랐지만 아쉽게 빗나갔어요' : `맞혔어요!${run > 1 ? ` 이어서 ${run}번째` : ''}`, boxH / 2 + 32));
    }
    for (const [y, name] of friendBtns) this.friendButton(this.gameOver, col.dist - 84, y, name);
    const by = boxH / 2 - 72;
    // 되짚기 [제안 2026-12-28]: 사람이 있던 판과 다시보기에서
    const review = !practice && !s.forfeit && (this.humans.size > 0 || !!this.data0.replay);
    const four = review || !!duel;
    const bwid = four ? (bw - 48 - 36) / 4 : (bw - 48 - 24) / 3;
    if (this.net) {
      // 온라인: 같은 방 대기 화면으로 (다시 하기는 방장이 새로 시작)
      const label = series && !seriesDone(series) ? `대기방으로 (다음 ${series.ranks.length + 1}/${series.total}판)` : '대기방으로';
      this.gameOver.add(button(this, left + 24, by, label, () => this.scene.start('online-room'), { w: bwid * 2 + 12, h: 56, align: 'center', size: 19 }));
    } else if (this.data0.replay) {
      // 다시보기: 처음부터 다시 · 연대기로
      this.gameOver.add(button(this, left + 24, by, '처음부터 다시', () => this.scene.restart({ ...this.data0, replayFrom: undefined }), { w: bwid, h: 56, align: 'center', size: 19 }));
      const home = this.data0.replayHome ?? 'chronicle';
      const homeName = this.data0.guess ? '오늘의 승부로' : { title: '처음으로', chronicle: '연대기로', lobby: '대기방으로', 'online-room': '대기방으로' }[home];
      this.gameOver.add(button(this, left + 36 + bwid, by, homeName, () => this.scene.start(home, this.data0.guess ? { guess: true } : undefined), { w: bwid, h: 56, color: COLOR.subtle, align: 'center', size: 19 }));
    } else if (lesson) {
      this.gameOver.add(button(this, left + 24, by, '첫 판 하러 가기', () => this.scene.start('lobby'), { w: bwid, h: 56, align: 'center', size: 19 }));
      this.gameOver.add(button(this, left + 36 + bwid, by, '처음으로', () => this.backToReplay(), { w: bwid, h: 56, color: COLOR.subtle, align: 'center', size: 19 }));
    } else if (duel) {
      // 도전장: 답장(내 판을 새 도전장으로) · 다시 도전 · 처음으로. 몰수 판이면 답장은 없음
      const reply = sent && mineNow && !s.forfeit && serverUrl() ? () => void sendDuel(() => this.watchLink(), duel.seat, duelReply(s.map.name, sent, mineNow, duel), (msg) => this.toast(msg, 3200)) : null;
      this.gameOver.add(button(this, left + 24, by, '답장 ↗', () => reply?.(), { w: bwid, h: 56, align: 'center', size: 19, color: 0x8a3a2a, onRelease: true, disabled: !reply }));
      this.gameOver.add(button(this, left + 36 + bwid, by, '다시 도전', () => this.scene.restart({ humans: this.data0.humans, practice: { ...practice, duel: { ...duel, tries: duel.tries + 1 } } } satisfies FieldData), { w: bwid, h: 56, align: 'center', size: 19 }));
      this.gameOver.add(button(this, left + 48 + bwid * 2, by, '처음으로', () => this.backToReplay(), { w: bwid, h: 56, color: COLOR.subtle, align: 'center', size: 19 }));
      const back = duelRecord(practice.record, duel.seat, duel.from);
      this.gameOver.add(button(this, left + bw - 166, top + 14, '그 기록 보기', () => this.scene.start('field', { humans: [], replay: back, replayHome: 'title' } satisfies FieldData), { w: 150, h: 48, color: COLOR.subtle, align: 'center', size: 18 }));
    } else if (practice) {
      // 연습 판: 같은 장면에서 다시 · 보던 다시보기로
      this.gameOver.add(button(this, left + 24, by, '그 장면부터 다시', () => this.scene.restart({ humans: this.data0.humans, practice } satisfies FieldData), { w: bwid, h: 56, align: 'center', size: 19 }));
      this.gameOver.add(button(this, left + 36 + bwid, by, practice.puzzle ? '문제 목록으로' : '다시보기로', () => this.backToReplay(), { w: bwid, h: 56, color: COLOR.subtle, align: 'center', size: 19 }));
    } else {
      const again: [string, () => void] = series
        ? seriesDone(series)
          ? ['새 연전', () => this.nextSeriesGame(newSeries(series.total, series.lobby))]
          : [`다음 판 ${series.ranks.length + 1}/${series.total}`, () => this.nextSeriesGame(series)]
        : stage
          ? this.nextStage(stage, got?.trail?.stars ?? 0)
        : [this.data0.daily ? '한 번 더 도전' : '다시 하기', () => this.scene.restart(this.data0.daily ? { ...this.data0 } : { ...this.data0, seed: undefined })];
      this.gameOver.add(button(this, left + 24, by, again[0], again[1], { w: bwid, h: 56, align: 'center', size: 19 }));
      this.gameOver.add(button(this, left + 36 + bwid, by, this.homeName(), () => this.scene.start(this.home()), { w: bwid, h: 56, color: COLOR.subtle, align: 'center', size: 19 }));
    }
    // 연전 도중에는 판을 떠나면 다음 판으로 이어 갈 수 없으니 보기만
    if (review) this.gameOver.add(button(this, left + 48 + bwid * 2, by, '되짚기', () => this.openReview(undefined, !(series && !seriesDone(series))), { w: bwid, h: 56, color: 0x1f5a6a, align: 'center', size: 19 }));
    this.gameOver.add(button(this, left + 24 + (bwid + 12) * (four ? 3 : 2), by, '기록 보기', () => this.showLog(), { w: bwid, h: 56, color: COLOR.subtle, align: 'center', size: 19 }));
    // 판 요약 (플레이어마다 전투·최고점·카드·어빌리티·이동)
    this.gameOver.add(button(this, left + 16, top + 14, '판 요약', () => this.showSummary(), { w: 110, h: 48, color: COLOR.subtle, align: 'center', size: 18 }));
    // 판 이야기 [제안 2026-12-29]. 오늘의 도전은 그 자리에 순위표가 있음 (판 요약에서 열기)
    if (!this.data0.daily || !serverUrl()) this.gameOver.add(button(this, left + 136, top + 14, '이야기', () => this.showTale(), { w: 100, h: 48, color: 0x7a4a1c, align: 'center', size: 18 }));
    // 결과 자랑하기 [제안 2026-12-28]: 결과 그림 · 다시보기 주소
    if (!this.data0.replay && !practice) {
      this.gameOver.add(button(this, left + bw - 116, top + 14, '자랑 ↗', () => this.openShare(rows, winSide), { w: 100, h: 48, color: 0x1f5a6a, align: 'center', size: 18, onRelease: true }));
    }
    // 다시보기 보관 [제안]: 이 판(또는 보고 있는 다시보기)이 저장돼 있으면 ☆ 보관 / ★ 보관
    const keepAt = this.data0.replay?.at ?? this.recordedAt;
    if (keepAt && findReplay(loadReplays(), keepAt)) this.gameOver.add(this.keepButton(keepAt, left + bw - (this.data0.replay ? 116 : 226), top + 14));
    // 오늘의 도전: 판 기록을 서버 순위표에 올림 (서버가 다시 돌려 확인) [제안]
    const day = this.data0.daily;
    if (day && got && serverUrl() && !s.forfeit) {
      const me = s.players[[...this.humans][0] ?? 0];
      const board = button(this, left + 136, top + 14, '순위표', () => showDailyBoard(this, day), { w: 110, h: 48, color: COLOR.subtle, align: 'center', size: 18 });
      this.gameOver.add(board);
      // 닿지 않으면 이 기기에 보관했다가 이어질 때 저절로 올림 [제안 2026-12-30]
      const rank = gameResult(s).find((r) => r.player === me?.id)?.rank ?? s.players.length;
      void submitDaily({ day, name: me?.name ?? '', rank, turns: s.turn.number, actions: [...this.actions] }).then((r) => {
        if (!this.scene.isActive()) return;
        if (r.kind === 'waiting') return this.toast('서버에 닿지 않아 기록을 보관했어요 · 이어지면 저절로 올려요', 3600);
        if (r.kind === 'refused') return this.toast(`순위표에 올리지 못함 — ${r.why}`);
        const v = r.view;
        const place = v.mine ? `${v.mine.place}번째 / ${v.total}명` : '';
        this.toast(`오늘의 순위표에 올렸어요${place ? ` · ${place}` : ''}`);
      });
    }
    // 판 끝 알림 [제안]: 맵 기록 → 새 칭호 → 찜한 카드 → (앞 둘이 없을 때) 다음 칭호, 겹치지 않게 차례로
    if (got) {
      const notes: [string, string][] = [];
      if (got.trail?.line) notes.push([got.trail.line, COLOR.gold]);
      if (got.bond) notes.push([got.bond, COLOR.gold]);
      if (got.record) notes.push([got.record, COLOR.gold]);
      if (got.run) notes.push([got.run, COLOR.gold]);
      // 오늘의 도전: 어제와 비교 [제안]
      const cmp = day ? dailyCompare(got.daily, day) : null;
      if (cmp) notes.push([cmp, COLOR.ink]);
      if (got.feats.length) notes.push([`★ 칭호를 얻었어요: ${got.feats.map((f) => `「${f}」`).join(' ')}`, COLOR.gold]);
      if (got.dice.length) notes.push([`★ 새 주사위가 열렸어요: ${got.dice.map((d) => `「${d}」`).join(' ')} (내 연대기)`, COLOR.gold]);
      if (got.wishes.length) notes.push([`★ 찜한 카드를 이제 살 수 있어요: ${got.wishes.map((n) => `「${n}」`).join(' ')} (불씨 보관소)`, COLOR.gold]);
      if (got.near && !got.feats.length && !got.wishes.length) notes.push([got.near, COLOR.ink]);
      notes.forEach(([msg, color], i) => this.time.delayedCall((day ? 2600 : 500) + i * 4400, () => this.toast(msg, 4000, color)));
    }
    this.gameOver.setScale(0.85).setAlpha(0);
    this.tweens.add({ targets: this.gameOver, scale: 1, alpha: 1, duration: 260, ease: 'Back.Out' });
  }
}

/** 처음 하는 사람 도움말 (상황 → 글) */
const TIPS: Record<string, string> = {
  turn: '내 차례예요. 판 아래 구석의 둥근 「굴리기」나 맨 아래 굴리기 단추를 누르면 주사위만큼 말이 움직여요. 손패 카드와 어빌리티는 굴리기 전에 쓸 수 있어요.',
  branch: '갈림길이에요. 판 위에서 빛나는 칸을 눌러 갈 길을 고르세요. 길마다 도착까지 남은 칸 수와 칸 효과가 달라요.',
  attack: '같은 칸에 상대가 있어요. 아래에서 공격할 상대를 고르거나 「싸우지 않음」을 누르세요. 공격·방어 주사위 합에 지력과 속성 보정을 더해 큰 쪽이 이겨요.',
  'battle-card': '전투 카드를 낼 때예요. 아래 손패에서 이번 전투에 쓸 카드를 고르거나 「카드 안 씀」을 누르세요.',
};

interface MenuView {
  /** 아래 칸 모양 (Dock) */
  mode: DockMode;
  hint: string;
  groups: MenuGroup[];
  /** 지금 낼 수 있는 손패 → 눌렀을 때 */
  cards: Map<ItemId, () => void>;
  /** 「배우기」에서 눌러 볼 카드 */
  markCard?: ItemId;
  highlight: TileId[];
  tileChoice: ((id: TileId) => boolean) | null;
}

/** 플레이어에게 걸린 효과 이름 (아이템 카드 이름) */
const PLAYER_EFFECT_NAMES: Record<string, string> = { 'gale-boots': '전령의 군화', truce: '정전 나팔', collapse: '보급로 차단' };

function effectLabel(e: UnitState['effects'][number]): string {
  switch (e.type) {
    case 'general':
      return `${personalName(chessman(e.chessman).name)} ${STAT_NAMES[e.stat]} ${e.grade}`;
    case 'fixed':
      return `${e.role === 'attack' ? '공격' : '방어'} ${e.value} 고정`;
    case 'star-wisdom':
      return '성좌의 지혜';
    case 'gatekeeper':
      return '문지기';
    case 'raider':
      return '약탈자';
    case 'battle-card':
      return `「${itemName(e.item)}」`;
  }
}

function groupBy<T>(list: T[], key: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of list) m.set(key(x), [...(m.get(key(x)) ?? []), x]);
  return m;
}

/** 체스맨의 휘두르는 동작: 마물은 할퀴기, 기본형(무 속성)은 찌르기, 나머지는 속성마다 (BattleStage AttackStyle) */
/** 총·활을 든 캐릭터는 달려들지 않고 제자리에서 쏨 */
const SHOOTERS = new Set(['vivian', 'trainee-scout', 'trainee-archer']);

function attackStyle(def: ChessmanDef): AttackStyle {
  if (SHOOTERS.has(def.id)) return 'shot';
  if (def.tier === 'monster') return 'claw';
  return ({ sword: 'sword', cup: 'magic', wand: 'smash', disk: 'rush', none: 'jab' } as const)[def.attribute];
}
