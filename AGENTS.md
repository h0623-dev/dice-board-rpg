# AGENTS.md — Codex 작업 지침

이 저장소는 웹 기반 주사위 보드게임 「굴려라 기사단」(부제 「등불 전쟁 연대기」) 프로젝트입니다.

## 개발 담당이 Codex로 바뀌었습니다 (2026-12-15)

- **2026-12-15부터 Codex(당신)가 기획·게임 코드·테스트·배포·그림을 모두 이어서 맡습니다.** 그 전에는 Claude(Claude Code)가 코드를, Codex가 그림만 맡았습니다.
- **작업을 시작하기 전에 [docs/codex-handoff.md](docs/codex-handoff.md)(인수인계 문서)를 끝까지 읽습니다.** 절대 규칙, 지금 상태, 명령, 배포 절차, 남은 일이 모두 있습니다.
- 꼭 지킬 것 (자세한 것은 인수인계 문서 1절):
  1. 사용자에게 보이는 모든 글은 **한국어로만**. 영어 단어·약어도 섞지 않습니다 (코드·경로·명령어·주소만 예외).
  2. 표준 레퍼런스는 「주사위의 잔영 : 포립」. 규칙과 수치는 원작 그대로, 새로 정한 것은 기획서에 [제안].
  3. 공개 배포(`main`에 올리기)는 사용자가 「배포해줘」라고 할 때만. 평소에는 작업 가지 `main-1ol1pj`.
  4. 공개 저장소: 비밀 값·개인정보를 커밋하지 않습니다. 커밋 작성자는 `h0623-dev <261550809+h0623-dev@users.noreply.github.com>`.
- `CLAUDE.md`의 규칙과 사용자 지시도 그대로 적용됩니다 (「Claude」를 「Codex」로 읽음. 「Claude는 그림을 그리지 않는다」만 빼고).

## 그림

- 체스맨 필드 말 그림(`chessman-piece`)도 Codex가 2D로 그립니다 (Tripo 3D는 보류, 2026-12-10).

사용자가 "아트 요청 처리해줘", "manifest 처리", "codex-art 이슈 처리" 등으로 지시하거나 개발 중 그림이 필요하면 아래 절차를 따릅니다.

## 아트 작업 절차

1. `art/manifest.json`에서 처리 대상을 고릅니다.
   - id가 지정되면 그 항목만, 아니면 `status`가 `requested` 또는 `revise`인 모든 항목.
   - **`producer`가 `codex`이거나 없는 항목만** 그립니다. `tripo`(3D 모델, 보류), `render`(3D 모델을 렌더한 말 그림), `z-image`(Claude가 만드는 캐릭터 카드 일러스트)는 건드리지 않습니다.
   - `chessman-card`는 이미 완성된 카드 일러스트(`assets/images/chessmen/cards/`)를 참고 그림으로 넣어 화풍을 똑같이 맞춥니다 (인물은 따라 그리지 않음).
   - `chessman-ref`는 같은 체스맨의 카드 일러스트를 참고 그림으로 넣어 얼굴·머리·옷·무기를 똑같이 맞춥니다.
   - `chessman-piece`는 같은 체스맨의 카드 일러스트와 `chessman-ref` 전신 그림을 참고 그림으로 넣어 똑같은 인물로, **투명 배경**(알파 채널) 전신 말 그림을 그립니다. 받침대·그림자·바닥 없이. 크기와 발 아래 여백은 `codex-art`가 나중에 맞춥니다.
   - Claude가 `npm run codex-art`로 실행할 때는 참고 그림이 첨부되고, 한 번에 한 항목만 맡깁니다.
   - `chessman-ref`는 말 그림의 참고 그림이자, 나중에 Tripo가 3D 모델로 바꿀 기준 그림입니다. 전신 정면, A자 자세, 단색 배경을 꼭 지킵니다 (STYLE_GUIDE 4·6절).
2. 프롬프트 = `art/STYLE_GUIDE.md`의 공통 규칙 + 항목의 `style` 그룹 규칙 + 항목의 `prompt` + `avoid`.
3. `$imagegen` 스킬의 **built-in `image_gen` 도구**로 생성합니다.
   - 서로 다른 에셋은 항목마다 따로 호출합니다 (`n`으로 묶지 않기).
   - `transparent: true` → 투명 배경을 요청하고 알파 채널을 유지합니다.
   - `size`는 가능한 한 맞추고, 다르면 manifest의 `notes`에 실제 크기를 적습니다.
4. 결과를 검수합니다: 주제, 스타일, 구도, 금지 사항, 글자 유무.
   - **인체·소품 검수 (사용자 지시 2026-12-11 「손이 왜 저래, 등불도 그렇고」)**: 인물마다 손·얼굴·들고 있는 물건을 크게 확대해 봅니다. 손가락 다섯 개·자연스러운 길이와 마디, 모든 손이 그 인물의 팔에 이어짐(주인 없는 손 금지), 물건은 손이 실제로 쥠(팔이 물건을 뚫지 않음), 등불은 손잡이를 쥐고 매달리거나 걸이 고리·사슬에 매달리거나 기둥 위에 얹힘(공중에 뜨거나 걸이와 떨어지지 않음). 틀리면 그 부분을 편집해 고치고 다시 봅니다.
   - `revise` 항목은 지금 그림을 원본으로 편집하고, `notes`의 고칠 점만 고칩니다.
5. 최종본을 항목의 `path`로 복사합니다. `$CODEX_HOME/generated_images/`에만 남겨두지 않습니다.
   - 같은 경로에 파일이 이미 있으면 덮어쓰지 말고 `-v2`, `-v3` 파일명으로 저장하고 `path`를 갱신합니다.
   - 예외: `replace: true`인 항목은 덮어씁니다.
6. manifest 항목을 갱신합니다.
   - `status`: `generated`
   - `generatedAt`: 오늘 날짜 (YYYY-MM-DD)
   - `finalPrompt`: 실제로 사용한 프롬프트
   - `tool`: `image_gen` 또는 `cli`
7. 마무리 보고: 생성한 파일 경로, 사용한 프롬프트, 사용 도구를 한국어로 요약합니다.

## 커밋 규칙

- GitHub Actions(`codex-art.yml`) 안에서 실행 중이면 **커밋·푸시하지 말고 파일만 변경**합니다. 워크플로가 브랜치와 PR을 만듭니다.
- 로컬 Codex 앱/CLI 또는 Codex 클라우드에서는 `codex/art-YYYYMMDD` 브랜치에 커밋하고 PR을 엽니다. 사용자가 main에 바로 올리라고 하면 그렇게 합니다.
- 커밋 메시지: `art: <id 목록> 생성 (Codex)`

## 금지 사항

- 레퍼런스 게임(2001년 「주사위의 잔영」)과 「창세기전」 등 기존 IP의 캐릭터·로고·UI·아트를 모사하지 않습니다.
- 실존 브랜드, 로고, 워터마크, 서명을 넣지 않습니다.
- 이미지 안에 글자를 넣지 않습니다. 게임 텍스트는 코드에서 렌더링합니다. (항목에 `text`가 지정된 경우만 예외)
- 그림만 그리는 작업에서는 `src/` 등 게임 코드를 아트 연결에 꼭 필요한 경우가 아니면 수정하지 않습니다 (개발 작업은 인수인계 문서를 따름).
- built-in `image_gen`을 쓸 수 없으면 파일을 바꾸지 말고 그 사실을 보고합니다. CLI 폴백(`gpt-image-2`, `OPENAI_API_KEY` 필요)은 사용자가 명시적으로 허락했을 때만 씁니다.

## manifest 항목 형식

```json
{
  "id": "hero-warrior-portrait",
  "path": "assets/images/heroes/warrior-portrait.png",
  "kind": "character",
  "style": "B",
  "size": "1024x1024",
  "transparent": true,
  "status": "requested",
  "prompt": "영문 또는 한글 프롬프트",
  "avoid": ["text", "logo"],
  "notes": "선택 사항",
  "producer": "codex | tripo | render | z-image (생략하면 codex)",
  "source": "이 항목을 만들 때 쓰는 다른 항목 id (tripo·render)",
  "issue": 12
}
```

`status` 흐름: `requested` → `generated` → (`approved` | `revise`) → `generated` …
