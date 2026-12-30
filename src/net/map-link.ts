import { myMapId, readMyMap, MY_MAP_NAME_MAX } from '../rules';
import { homeUrl } from './invite';
import { cleanChat } from './protocol';

/** 내 맵 주소 [제안 2026-12-30]: 게임 주소 + ?map=맵 번호. 맵이 주소 안에 다 들어 있어 서버가 필요 없음 */
export function mapUrl(base: string, id: string): string {
  return `${homeUrl(base)}?map=${encodeURIComponent(id)}`;
}

/** 남이 보낸 맵 번호를 읽음: 이름의 욕설은 채팅처럼 가림. 틀렸으면 null */
export function cleanMapId(id: string): string | null {
  const m = readMyMap(id);
  return m ? myMapId(m.base, m.edits, cleanChat(m.name, MY_MAP_NAME_MAX)) : null;
}

/** 붙여 넣은 글(주소가 든 대화 글)에서 맵 번호를 찾음 */
export function findMapId(textValue: string): string | null {
  const hit = /[?&]map=([^&#\s]+)/.exec(textValue);
  if (!hit) return null;
  try {
    return cleanMapId(decodeURIComponent(hit[1].replace(/\+/g, ' ')));
  } catch {
    return null;
  }
}
