/** 앱 전체 강조색 테마. 기본 색상을 포함해 8종을 제공한다.
 * 다크 모드에서는 기존 어두운 화면 색상을 유지한다.
 */
export type OrgThemeId =
  | 'default'
  | 'sage'
  | 'dustblue'
  | 'eucalyptus'
  | 'mauve'
  | 'rose'
  | 'olive'
  | 'peach';

export type OrgTheme = {
  id: OrgThemeId;
  label: string;
  /** 상단 영역(제목·탭) 배경색 */
  headerBg: string;
  /** 선택된 팀/부서 배경색 */
  activeBg: string;
  /** 선택된 팀/부서 텍스트색 */
  activeText: string;
  /** 탭 강조/포인트색 */
  accent: string;
};

export const ORG_THEMES: OrgTheme[] = [
  { id: 'default', label: '기본 파랑', headerBg: '', activeBg: '', activeText: '', accent: '' },
  { id: 'sage', label: '초록', headerBg: '#F0FDF4', activeBg: '#DCFCE7', activeText: '#166534', accent: '#15803D' },
  { id: 'dustblue', label: '하늘색', headerBg: '#F8FAFC', activeBg: '#E0F2FE', activeText: '#0369A1', accent: '#0284C7' },
  { id: 'eucalyptus', label: '민트', headerBg: '#F0FDFA', activeBg: '#CCFBF1', activeText: '#0F766E', accent: '#0D9488' },
  { id: 'mauve', label: '보라', headerBg: '#EEF2FF', activeBg: '#E0E7FF', activeText: '#3730A3', accent: '#4F46E5' },
  { id: 'rose', label: '분홍', headerBg: '#FFF1F2', activeBg: '#FFE4E6', activeText: '#9F1239', accent: '#E11D48' },
  { id: 'olive', label: '연두', headerBg: '#F7FEE7', activeBg: '#ECFCCB', activeText: '#3F6212', accent: '#65A30D' },
  { id: 'peach', label: '주황', headerBg: '#FFFBEB', activeBg: '#FEF3C7', activeText: '#92400E', accent: '#D97706' },
];

/** 삭제된 파랑·회색 계열과 알 수 없는 저장 값은 기본 파랑으로 통합한다. */
export function normalizeOrgThemeId(id: unknown): OrgThemeId {
  return ORG_THEMES.find((theme) => theme.id === id)?.id ?? 'default';
}

export function getOrgTheme(id: string | undefined): OrgTheme {
  return ORG_THEMES.find((theme) => theme.id === normalizeOrgThemeId(id))!;
}

/** "#0D9488" -> "13, 148, 136" (rgba() 안에 그대로 넣을 수 있는 형태) */
export function hexToRgbTriplet(hex: string): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `${r}, ${g}, ${b}`;
}
