# AGENTS.md — Codex 작업 지침

이 저장소는 웹 기반 주사위 보드 RPG 프로젝트입니다.

- **Claude (Claude Code)**: 기획, 게임 코드, 테스트, 아트 요청서 작성. 이미지를 직접 그리지 않습니다.
- **Codex (당신)**: 게임에 들어가는 이미지(래스터 아트)를 그립니다. 체스맨 필드 말 그림(`chessman-piece`)도 지금은 Codex가 2D로 그립니다 (게임에 3D는 넣지 않음, 2026-12-17).

사용자가 "아트 요청 처리해줘", "manifest 처리", "codex-art 이슈 처리" 등으로 지시하면 아래 절차를 따릅니다.

## 아트 작업 절차

1. `art/manifest.json`에서 처리 대상을 고릅니다.
   - id가 지정되면 그 항목만, 아니면 `status`가 `requested` 또는 `revise`인 모든 항목.
   - **`producer`가 `codex`이거나 없는 항목만** 그립니다. `z-image`(Claude가 만드는 캐릭터 카드 일러스트)는 건드리지 않습니다.
   - `chessman-card`는 이미 완성된 카드 일러스트(`assets/images/chessmen/cards/`)를 참고 그림으로 넣어 화풍을 똑같이 맞춥니다 (인물은 따라 그리지 않음).
   - `chessman-ref`는 같은 체스맨의 카드 일러스트를 참고 그림으로 넣어 얼굴·머리·옷·무기를 똑같이 맞춥니다.
   - `chessman-piece`는 같은 체스맨의 카드 일러스트와 `chessman-ref` 전신 그림을 참고 그림으로 넣어 똑같은 인물로, **투명 배경**(알파 채널) 전신 말 그림을 그립니다. 받침대·그림자·바닥 없이. 크기와 발 아래 여백은 `codex-art`가 나중에 맞춥니다.
   - Claude가 `npm run codex-art`로 실행할 때는 참고 그림이 첨부되고, 한 번에 한 항목만 맡깁니다.
   - `chessman-ref`는 말 그림·동작 그림의 참고 그림입니다. 전신 정면, A자 자세, 단색 배경을 꼭 지킵니다 (STYLE_GUIDE 4절).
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
- `src/` 등 게임 코드는 아트 연결에 꼭 필요한 경우가 아니면 수정하지 않습니다.
- built-in `image_gen`을 쓸 수 없으면 파일을 바꾸지 말고 그 사실을 보고합니다. CLI 폴백(`gpt-image-2`, `OPENAI_API_KEY` 필요)은 사용자가 명시적으로 허락했을 때만 씁니다.

## 또렷하게 키운 그림

- `assets/images/big/`와 `art/big-sources.json`은 `tools/sharpen.py`가 만듭니다. 직접 그리거나 고치지 않습니다.
- manifest의 `sharpened`는 다 그린 뒤 점 수를 그만큼 늘려 두었다는 표시입니다. `size`는 처음 그린 크기 그대로입니다. 다시 그릴 때는 `size`대로 그리고 `sharpened`는 그대로 둡니다 (도구를 다시 돌리면 키워집니다).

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
  "producer": "codex | z-image (생략하면 codex)",
  "issue": 12
}
```

`status` 흐름: `requested` → `generated` → (`approved` | `revise`) → `generated` …
