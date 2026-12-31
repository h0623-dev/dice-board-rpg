// 들어온 신고 보기 [제안 2026-12-31]: npm run complaints
// 클라우드플레어의 비밀 값 OPERATOR_KEY와 같은 글자를 이 컴퓨터의 환경 변수 OPERATOR_KEY에 넣고 부름 (docs/online-server.md).
// 열쇠는 화면에 찍지 않고, 저장소에 올리지 않음.
const server = (process.env.SERVER_URL ?? 'https://dice-board-rpg.steey.workers.dev').replace(/\/$/, '');
const key = process.env.OPERATOR_KEY ?? '';

interface Row {
  at: number;
  where: string;
  target: string;
  client: string;
  reason: string;
  lines: { text: string; at: number }[];
}

const when = (at: number) => new Date(at).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });

if (!key) {
  console.log('환경 변수 OPERATOR_KEY가 없어요. docs/online-server.md의 「신고 보기」를 따라 주세요');
  process.exit(1);
}
const res = await fetch(`${server}/complaints`, { headers: { authorization: `Bearer ${key}` } });
if (res.status === 404) {
  console.log('서버에 운영자 열쇠가 아직 없어요 (클라우드플레어 비밀 값 OPERATOR_KEY, 16자 이상)');
  process.exit(1);
}
if (!res.ok) {
  console.log(`신고를 받지 못했어요 (${res.status}). 열쇠가 서버와 같은지 확인해 주세요`);
  process.exit(1);
}
const { list } = (await res.json()) as { list: Row[] };
console.log(list.length ? `신고 ${list.length}건 (최근 30일)` : '신고가 없어요');
for (const c of list) {
  console.log(`\n■ ${when(c.at)} · ${c.where} · ${c.target} (기기 ${c.client}…) · ${c.reason}`);
  for (const l of c.lines) console.log(`   ${when(l.at)}  ${l.text}`);
}
export {};
