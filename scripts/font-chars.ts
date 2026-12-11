/**
 * 게임 화면에 나오는 글자 목록을 만든다: src/ 안 코드에 쓰인 한글·기호를 모아 src/game/fontChars.ts로.
 * 게임은 글자를 캔버스에 그리므로 Pretendard의 해당 글자 묶음을 시작할 때 미리 받아 둔다 (fonts.ts).
 *   npm run font-chars   (화면 글을 바꾼 뒤. tests/font-chars.test.ts가 빠진 글자를 알려 줌)
 */
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { collectChars } from './lib/font-chars';

const root = resolve(import.meta.dirname, '..');
const chars = collectChars(join(root, 'src'));
writeFileSync(
  join(root, 'src/game/fontChars.ts'),
  `// npm run font-chars 가 만든 파일 (직접 고치지 않음): 화면 글에 쓰이는 글자 ${chars.length}자\nexport const FONT_CHARS = ${JSON.stringify(chars)};\n`,
);
console.log(`글자 ${chars.length}자 → src/game/fontChars.ts`);
