/**
 * 조직도/수신자 선택용 트리에서 '숨긴 부서'를 가지치기하는 순수 함수.
 * 라우트(org.js)와 분리해 DB 없이 단위 테스트할 수 있게 둔다(mailWatchUtil.js와 같은 취지).
 */

/**
 * 숨긴 부서는 하위 부서까지 통째로 트리에서 제거한다(제자리 변형 후 같은 배열 반환).
 * 각 node는 { hidden?, children? } 모양이면 된다 — 살아남는 node에서는 hidden 필드를 지워
 * 클라이언트로 내려가는 응답에 내부 플래그가 새지 않게 한다.
 *
 * 부서 관리 화면은 이 트리가 아니라 /org/departments(플랫 목록)를 쓰므로 영향받지 않는다.
 */
export function pruneHiddenDepartments(nodes) {
  if (!Array.isArray(nodes)) return nodes;
  for (let i = nodes.length - 1; i >= 0; i -= 1) {
    const node = nodes[i];
    if (node.hidden) {
      nodes.splice(i, 1);
      continue;
    }
    delete node.hidden;
    if (node.children) pruneHiddenDepartments(node.children);
  }
  return nodes;
}
