/**
 * 쪽지 수신자/조회 시점 판정의 순수 로직. 라우트(memos.js)와 분리해 DB 없이 단위 테스트한다.
 */

/**
 * 쪽지 수신자 id 정규화: 문자열화 → 중복 제거 → 빈 값 제거.
 * '내게 쓰기'를 지원하므로 발신자 본인 id도 더 이상 걸러내지 않는다(호출부가 그대로 넘긴다).
 */
export function normalizeRecipientIds(recipientIds) {
  const arr = Array.isArray(recipientIds) ? recipientIds : [];
  // 실제 nullish 값은 먼저 거른다(String(null)='null' 같은 가짜 id가 생기지 않도록) → 문자열화 → 중복 제거 → 빈 문자열 제거.
  return [...new Set(arr.filter((id) => id != null).map(String))].filter(Boolean);
}

/**
 * 조회 맥락에서 '발신자 시점'인지 여부.
 * 받은 쪽지함(recipientRow가 주어짐)에서는 본인이 보낸 쪽지라도 수신자 시점으로 봐야
 * 읽음 여부/수신자 레코드가 올바로 계산된다('내게 쓰기'로 본인이 수신자에 포함된 경우).
 */
export function isSenderView(memo, viewerId, recipientRow) {
  return !recipientRow && memo.senderId === viewerId;
}
