# 온라인 대전 서버 (2026-12-14)

사용자 결정 (2026-12-14): 서버는 **클라우드플레어**, 처음에는 **로그인 없이**(이름만, 등유·카드는 기기에 그대로), 첫 범위는 **원작 대기실까지**(방 목록·빠른 입장·접속자·전체 채팅·귓속말·방 만들기·비밀번호·방·온라인 판).

## 1. 구조

- 클라우드플레어 작업자(`server/src/worker.ts`) + 지속 객체 2종
  - `Lobby` 1개: 접속자, 방 목록, 대기실 채팅·귓속말 (`src/net/lobby-core.ts`)
  - `Room` 방마다 1개: 자리 6칸, 방 설정, 편성, 준비, 방 안 채팅, 판 진행 (`src/net/room-core.ts`)
- 판은 **서버가 진행**합니다. 사람은 행동을 서버에 보내고(`act`), 서버가 규칙 엔진으로 검사한 행동만 모두에게 돌려줍니다(`action`). 화면은 받은 행동을 차례대로 돌립니다 (규칙 엔진이 시드 고정이라 모두 같은 판이 됨).
- 화면이 연출을 다 보면 서버에 알립니다(`synced`). 봇은 모두가 다 본 뒤에 둡니다 (최대 30초 기다림).
- 사람 차례 시계: 방의 턴 제한 + 2초. 넘기면 서버가 시간 초과 행동을 대신 둡니다. 끊긴 사람은 10초 기다린 뒤 자동으로 진행합니다. 다시 붙으면 지금까지의 행동을 받아 그 자리부터 이어 갑니다.
- 기기 번호: 기기마다 무작위(`localStorage` `dbr-client`). 같은 기기로 다시 들어오면 같은 자리.
- 상태는 지속 객체의 메모리에만 있습니다. 서버가 다시 켜지면 방과 판이 사라집니다 (계정·저장은 다음 단계).
- 주고받는 글의 모양: `src/net/protocol.ts`. 시험: `tests/net.test.ts`(서버 논리), `scripts/net-smoke.ts`(로컬 서버에 두 기기로 한 판).

## 2. 내 컴퓨터에서 돌려 보기

```
npm run server:dev      # http://localhost:8787 (지속 객체까지 흉내)
npm run dev             # 개발 화면은 서버 주소를 자동으로 http://<이 컴퓨터>:8787 로 씀
npx vite-node scripts/net-smoke.ts   # 두 기기 시험
```

## 3. 공개 서버 올리기 (사용자가 한 번 할 일)

1. 클라우드플레어 가입 (무료 요금제로 충분).
2. 클라우드플레어 화면 → 내 프로필 → API 토큰 → 토큰 만들기 → 「작업자 편집(Edit Cloudflare Workers)」 틀로 만들기. 토큰 값은 한 번만 보입니다.
3. 계정 번호(Account ID): 클라우드플레어 첫 화면 오른쪽 아래, 또는 작업자 화면 오른쪽.
4. GitHub 저장소 → Settings → Secrets and variables → Actions
   - Secrets에 `CLOUDFLARE_API_TOKEN_DICE`(2번 토큰), `CLOUDFLARE_ACCOUNT_ID_DICE`(3번 번호) — 같은 계정의 다른 게임과 헷갈리지 않게 `_DICE`를 붙임 (2026-12-14 등록)
   - 저장소에 토큰을 적거나 Claude에게 붙여 넣지 않습니다.
5. Actions → Server → Run workflow 로 첫 배포. 끝나면 주소가 `https://dice-board-rpg.<계정 이름>.workers.dev` 로 나옵니다.
6. (선택) 같은 화면의 Variables에 `SERVER_URL` = 5번 주소. 없으면 코드에 적힌 공개 서버 주소를 씁니다.

**2026-12-14 첫 배포 완료**: `https://dice-board-rpg.road-haven-h0623-dev-13c8f055.workers.dev` (같은 클라우드플레어 계정의 다른 게임 서버와 하위 이름만 같고 따로 돌아감). 이 주소는 `src/game/net.ts`의 `PUBLIC_SERVER`. 공개 서버에서 두 브라우저로 한 판 끝까지 확인.

이후로는 `main`에 서버 코드(`server/`, `src/net/`, `src/rules/`)가 바뀌어 올라가면 자동으로 다시 배포됩니다.

## 4. 남은 것

- 계정(로그인), 등유·카드를 서버에 저장, 채널 선택, 기사단, 대회 방, 관전 목록, 욕설 거르기.

## 5. 더한 것

- **방장 내보내기 (2026-12-15) [원작: 방장 강퇴]**: 대기 중에만, 다른 사람 자리의 「내보내기」를 4초 안에 두 번 누름. 내보낸 기기는 그 방에 다시 못 들어옴(빠른 입장으로 그 방이 골라져도 거절됨).
- **욕설 거르기 (2026-12-15) [제안]**: 서버가 채팅(대기실·방·판 중)·이름·방 제목·오늘의 도전 순위표 이름에서 욕설을 ＊로 가려 모두에게 같게 보냄 (`src/net/profanity.ts`, `cleanChat`). 글자 사이에 띄어쓰기·숫자·기호를 3개까지 끼워도 잡고(예: 「시1발」), 「시발점」·「새끼 고양이」처럼 뜻이 다른 말은 그대로. 비밀번호는 거르지 않음.
- **판 중 채팅 (2026-12-15) [제안]**: 판 메뉴 「채팅」. 최근 9줄, 입력 칸, 짧은 말 단추 4개(잘 부탁해요·좋은 수!·아깝다·수고했어요). 받은 채팅은 진행 기록에도 한 줄.
- **하던 온라인 판으로 돌아가기 (2026-12-15) [제안]**: 내 자리가 있는 판이 시작되면 방 번호를 기기에 적어 둠(`dbr-online-game`, 3시간). 창을 닫거나 새로 고침해도 처음 화면의 「⚔ 하던 온라인 판으로 돌아가기」로 같은 자리에 다시 들어감. 판이 끝났거나 방이 닫혔으면 지움. 사람이 혼자인 판은 나가는 순간 판이 끝나므로 돌아갈 판이 없음.
- **친구 (2026-12-15) [제안]**: 대기실 접속자 줄 「접속자 n명 ▶」 → 접속자·친구 창 (귓속말 준비, 친구 넣기·빼기, 접속 안 한 친구도 보임). 친구는 ★로 먼저, 친구가 대기실에 들어오면 알림. 이름으로 이 기기에만 저장(`dbr-friends`, 50명). 계정이 생기면 계정으로 옮김.
- **빠른 입장이 내보낸 방을 피함 (2026-12-15)**: 방이 대기실에 보고할 때 내보낸 기기 목록도 함께 보내고(방 목록에는 안 보임), 빠른 입장은 그 방을 고르지 않음.
- **방 목록 「대기 중인 방만」 (2026-12-15) [제안]**: 누를 때마다 켬·끔, 이 기기에 저장(`dbr-room-filter`).
- **연대기의 온라인 판 (2026-12-15) [제안]**: 온라인 판은 내 연대기 카드에 「온라인」 표시. 칭호 「먼 곳의 등불」(온라인 판에서 이기기).
- **방장 넘기기 (2026-12-15) [제안]**: 방장 화면에서 연결된 다른 사람 자리의 「방장 주기」를 4초 안에 두 번 누름. 받은 사람은 준비가 풀리고 시작 단추를 가짐. 방장 화면에서는 남의 준비 상태를 ✔(준비)·…(아직)으로 줄여 보임.
- **구경꾼 목록 (2026-12-15) [원작: 관전]**: 자리 없이 보는 사람을 방 채팅 위에 「구경 n명 · 이름」으로.
- **방 초대 주소 (2026-12-15) [제안]**: 대기방 오른쪽 위 「초대 ↗」 → 휴대폰은 공유 창, 아니면 주소 복사. 주소는 게임 주소 뒤 `?room=방번호`(비밀방이면 `&pw=비밀번호`도). 받은 사람이 열면 처음 화면을 거쳐 그 방으로 바로 들어감 (처음 하는 사람은 프롤로그·이름 적기 뒤). 읽은 뒤 주소창에서 지워 새로 고침해도 다시 들어가지 않음. 코드 `src/net/invite.ts`, 시험 `tests/invite.test.ts`.
- **빈자리 모두 봇 (2026-12-15) [제안]**: 개인전에서 빈자리가 둘 이상이면 방장 화면의 첫 빈자리에 「빈자리 모두 봇」 단추. 누르면 남은 빈자리를 한꺼번에 봇으로.
- **오늘의 도전 순위표 (2026-12-15) [제안]**: `GET /daily?day=&client=` 순위표, `POST /daily` (글 모양 text/plain, `{day, client, name, actions}`) 판 기록 올리기. 대기실 객체 저장소에 `daily:날짜` 열쇠로 보관. 확인은 `verifyDaily` (판을 다시 돌림, 국경 숲 한 판 약 0.1초). `GET /daily/replay?day=&place=` 순위표 n번째 판 기록 (`dailyrec:날짜:기기` 열쇠, 순위표 밖으로 밀려나거나 사흘 지나면 지움).
- **계정·구글 로그인 (2026-12-16) [제안]**: 코드 `src/net/account.ts`(토큰 확인·계정 객체 규칙), `src/game/cloud.ts`(브라우저: 구글 단추, 올리기·받기·엇갈림), `src/game/cloudDialog.ts`, 시험 `tests/account.test.ts`.
  - 흐름: 구글 로그인 단추(구글 신분 서비스 스크립트 `accounts.google.com/gsi/client`) → ID 토큰 → `POST /account/login {idToken}`. 서버가 구글 공개 열쇠(`www.googleapis.com/oauth2/v3/certs`, 보관 기한만큼 기억)로 서명(RS256)·발급처·대상(클라이언트 아이디)·기한을 확인 → 계정 번호(sub)의 SHA-256 앞 32자로 `Account` 객체를 찾아 접속 표 `계정이름.비밀32자`를 줌(90일, 쓸 때마다 늘어남, 계정마다 10개).
  - `POST /account/load {token, rev}` → `{rev, at, summary, data?}`(내 판 번호와 같으면 묶음 뺌), `POST /account/save {token, data, rev, force?}` → `{rev}` 또는 `{conflict}`(서버 판 번호가 다르면 덮어쓰지 않음), `/account/logout`, `/account/delete`. 모두 글 모양 text/plain POST(미리 묻기 없이).
  - 클라이언트 아이디: `src/net/account.ts`의 `GOOGLE_CLIENT_ID`(공개 값, 비밀 아님). 비어 있으면 로그인 단추를 숨김. 바꿀 때는 빌드 `VITE_GOOGLE_CLIENT_ID`, 서버 변수 `GOOGLE_CLIENT_ID`.
  - 내 컴퓨터 시험: `server/.dev.vars`(git 제외)에 `TEST_GOOGLE_JWKS`(시험용 공개 열쇠)와 `GOOGLE_CLIENT_ID=test-client`, Vite는 `VITE_GOOGLE_CLIENT_ID=test-client`, 브라우저 시험은 구글 스크립트 주소를 시험용 열쇠로 서명하는 가짜 단추로 바꿔 끼움.
  - 클라이언트 아이디 (2026-12-16 사용자가 만듦, 구글 클라우드 프로젝트 「Gulryeora Gisadan」 계열, 웹 애플리케이션): `src/net/account.ts`에 넣음. 앱 게시에 필요한 개인정보 처리방침은 `public/privacy.html` → https://h0623-dev.github.io/dice-board-rpg/privacy.html, 홈페이지는 공개 사이트 주소. 안드로이드 앱으로 포장할 때(나중)도 서버는 이 웹 클라이언트 아이디로 확인함.
  - 구글 클라이언트 아이디 만들기(사용자): 구글 클라우드 콘솔 → 새 프로젝트 → 「API 및 서비스 → OAuth 동의 화면」(외부, 앱 이름 「굴려라 기사단」, 범위는 기본 openid·email·profile) → 「사용자 인증 정보 → 사용자 인증 정보 만들기 → OAuth 클라이언트 ID」 → 웹 애플리케이션, 승인된 자바스크립트 원본 `https://h0623-dev.github.io`, `http://localhost:5173` → 만들어진 「클라이언트 ID」(…apps.googleusercontent.com)를 Claude에게 알려 줌. 리디렉션 URI는 필요 없음.
- **대표 칭호 (2026-12-16) [제안]**: 대기실·방 웹소켓 주소에 `badge=칭호id`. 서버는 `badgeName`으로 아는 칭호만 이름으로 바꿈. 대기실은 `welcome`·`users`에 `badges: {이름: 칭호}`(옛 화면은 무시), 방은 `SeatView.badge`. 시험 `tests/net.test.ts`, `tests/badge.test.ts`.
- **기록 옮기기 (2026-12-16) [제안]**: `POST /move` (text/plain, `{data}`) → `{code}` (8자, `CODE_ALPHABET`), `GET /move?code=` → `{data}`. 옮기는 칸만(`TRANSFER_KEYS`), 150만 자까지, 연대기가 있어야 받음(`checkTransfer`). 대기실 객체 저장소에 `move:코드`, 목록 `move-index`, 24시간·300개 넘으면 지움(`pruneTransfers`). 코드 `src/net/transfer.ts`, 시험 `tests/transfer.test.ts`.
- **판 다시보기 주소 (2026-12-15) [제안]**: `POST /replay` (글 모양 text/plain, `{record}`) → `{id}`, `GET /replay?id=` → `{record}`. 서버가 판을 끝까지 다시 돌려 확인(`checkSharedReplay`)한 뒤 대기실 객체 저장소에 `rep:번호`로 보관, 목록 `rep-index`, 7일·500판 넘으면 지움(`pruneShared`). 코드 `src/net/shared-replay.ts`, 시험 `tests/shared-replay.test.ts`. 결과 창 「공유」와 내 연대기 최근 판의 「공유 ↗」(`ChronicleScene.share`)가 이 주소를 씀.
