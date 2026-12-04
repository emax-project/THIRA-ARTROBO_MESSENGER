// 첨부파일 다운로드 후 처리 — 자동 열기 대상 판정
// 명시적으로 허용한 문서·이미지만 연다. 그 밖의 형식은 폴더에서 위치만 보여 준다.
const path = require('path');

const AUTO_OPEN_EXTENSIONS = new Set([
  '.pdf', '.txt', '.csv', '.tsv', '.docx', '.xlsx', '.pptx',
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.tif', '.tiff',
]);

function canAutoOpen(filePath) {
  const ext = path.extname(String(filePath || '')).toLowerCase();
  return AUTO_OPEN_EXTENSIONS.has(ext);
}

module.exports = { canAutoOpen };
