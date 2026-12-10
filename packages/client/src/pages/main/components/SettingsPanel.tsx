import { memo, useEffect, useRef, useState } from 'react';
import SettingsContent, { type SettingsPanelProps } from './SettingsContent';
import AdminSection from './AdminSection';
import AuditSection from './AuditSection';
import ToastProvider from '../../../components/ui/ToastProvider';
import UserAvatar from '../../../components/UserAvatar';
import { useAccentStyles } from '../../../hooks/useAccentStyles';
import { MAC_TOP_INSET } from '../../../utils/electronChrome';

const personal = [
  ['account', '계정', '프로필과 연락처'], ['security', '보안', '비밀번호와 2차 인증'],
  ['notifications', '알림', '소리와 팝업 알림'], ['display', '화면', '테마와 색상'],
  ['chat', '채팅·상태', '상태 메시지와 내선번호'], ['files', '파일 저장', '다운로드 폴더'], ['about', '앱 정보', '버전과 업데이트'],
] as const;
const admin = [
  ['company', '회사 정보', '로그인 화면 회사명과 로고'], ['integrations', '업무 연동', '그룹웨어·메일·SSO'],
  ['security', '보안 정책', '화면 잠금과 인증 정책'], ['files', '파일·보관', '파일 전송과 보관 기간'],
  ['register', '사용자 등록', '사용자 추가와 CSV 등록'], ['org', '부서·직급', '조직과 표시 순서'], ['users', '사용자 관리', '계정과 권한'],
] as const;
const paths: Record<string, string> = {
 account: 'M20 21v-2a7 7 0 0 0-14 0v2 M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8',
 security: 'M12 3 3 7v5c0 5 9 9 9 9s9-4 9-9V7z M8 12l3 3 5-6',
 notifications: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4',
 display: 'M12 3v2 M12 19v2 M3 12h2 M19 12h2 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2 M16 12a4 4 0 1 0-8 0 4 4 0 0 0 8 0',
 chat: 'M21 11a9 9 0 0 1-9 9H3l2-5a9 9 0 1 1 16-4 M8 10h8 M8 14h5',
 files: 'M3 7V4h7l2 3h9v13H3z', about: 'M12 11v6 M12 7h.01 M21 12a9 9 0 1 0-18 0 9 9 0 0 0 18 0',
 company: 'M4 21V3h16v18 M8 7h1 M15 7h1 M8 11h1 M15 11h1 M10 21v-5h4v5',
 integrations: 'M10 14l4-4 M8 16l-2 2a4 4 0 0 1-6-6l4-4 M16 8l2-2a4 4 0 0 1 6 6l-4 4',
 register: 'M16 21v-2a6 6 0 0 0-12 0v2 M14 7a4 4 0 1 0-8 0 4 4 0 0 0 8 0 M20 8v6 M17 11h6',
 org: 'M9 3h6v5H9z M2 16h6v5H2z M16 16h6v5h-6z M12 8v4 M5 16v-4h14v4',
 logout: 'M10 3H4v18h6 M10 12h12 M18 8l4 4-4 4',
 quit: 'M12 2v10 M6 5a9 9 0 1 0 12 0',
 gear: 'M9 3h6l1 3 3 1 2 5-2 5-3 1-1 3H9l-1-3-3-1-2-5 2-5 3-1z M16 12a4 4 0 1 0-8 0 4 4 0 0 0 8 0',
 users: 'M16 21v-2a6 6 0 0 0-12 0v2 M14 7a4 4 0 1 0-8 0 4 4 0 0 0 8 0 M18 4a4 4 0 0 1 0 8 M19 15a5 5 0 0 1 3 4v2',
};
function Icon({name}: {name: string}) { return <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name] || paths.display}/></svg>; }
function SettingsPanel(props: SettingsPanelProps) {
 const initial = window.location.hash.match(/preferences\/(personal|admin)\/([a-z]+)/);
 const [workspace, setWorkspace] = useState<'personal' | 'admin' | null>(() => props.standalone ? (initial?.[1] === 'admin' ? 'admin' : 'personal') : null);
 const [section, setSection] = useState(() => props.standalone ? (initial?.[2] || 'account') : 'account');
 const dialog = useRef<HTMLDialogElement>(null);
 const entries: ReadonlyArray<readonly [string,string,string]> = workspace === 'admin' ? admin : props.user?.isAuditor ? [...personal, ['audit','감사 조회','대화 조회와 내보내기']] : personal;
 const selected = entries.find(item => item[0] === section) || entries[0];
 const open = (scope: 'personal' | 'admin', key: string) => {
 if (window.electronAPI?.openPreferencesWindow && !props.standalone) {void window.electronAPI.openPreferencesWindow(scope,key); return;}
 setSection(key); setWorkspace(scope);};
 useEffect(() => window.electronAPI?.onPreferencesNavigate?.(({scope,section: key}) => {setWorkspace(scope);setSection(key);}), []);
 useEffect(() => {if(workspace === 'admin' && !props.user?.isAdmin) setWorkspace('personal');}, [workspace,props.user?.isAdmin]);
 useEffect(() => {
   if (!workspace || !dialog.current || dialog.current.open) return;
   if (props.standalone) dialog.current.show();
   else dialog.current.showModal();
 }, [workspace, props.standalone]);
 const titleBarInset = props.standalone && window.electronAPI ? (window.electronAPI.platform === 'darwin' ? MAC_TOP_INSET : 38) : 0;
 const dark = props.isDark;
 const accent = useAccentStyles(dark, props.accentTheme);
 const ink = dark ? '#f1f5f9' : '#20242c';
 const muted = dark ? '#a5b1c2' : '#777e89';
 const surface = dark ? '#202a39' : '#fff';
 return <div className="flex h-full min-h-0 flex-col" style={{color: ink, background: surface}}>
   {!props.standalone && <>
   <div className="more-home overflow-auto flex-1" data-dark={dark} style={{'--more-accent': accent.theme.accent || '#000F9F'} as React.CSSProperties}>
    <header className="more-heading">
      <h2>더보기</h2>
    </header>
    <div className="more-body">
      <button onClick={() => open('personal', 'account')} className="more-profile">
        <UserAvatar userId={props.user?.id || ''} name={props.user?.name || ''} avatarUrlPath={props.user?.avatarUrl} style={{width:60,height:60,borderRadius:21,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0,fontSize:22,fontWeight:700,background:'var(--more-icon-bg)',color:'var(--more-icon-color)'}}/>
        <span className="more-profile-text"><strong>{props.user?.name || '내 프로필'}</strong><span>{props.user?.email}</span></span>
        <span className="more-role">{props.user?.isAdmin ? '관리자' : '내 계정'}<span aria-hidden="true"> ›</span></span>
      </button>
      {props.user?.isAdmin && <div className="more-admin-section"><button onClick={() => open('admin','company')} className="more-admin">
        <span className="more-icon" data-icon="company"><Icon name="company"/></span>
        <span><strong>관리자 설정</strong><small>회사 · 연동 · 보안 · 조직 관리</small></span><span className="more-chevron" aria-hidden="true">›</span>
      </button></div>}
      {props.user?.isAuditor && <button className="more-menu-item" onClick={() => open('personal','audit')}><span className="more-icon"><Icon name="security"/></span><span>감사 조회</span></button>}
      <section className="more-menu-section" aria-label="설정 바로가기">
        <h3>나에게 맞게 설정하기</h3>
        <div className="more-menu-grid">
          {['account','notifications','display','chat','files','security'].map(key => {
            const item = personal.find(item => item[0] === key)!;
            return <button key={key} onClick={() => open('personal',key)} className="more-menu-item">
              <span className="more-icon" data-icon={key}><Icon name={key}/></span>
              <span>{key === 'account' ? '프로필' : item[1]}</span>
            </button>;
          })}
        </div>
      </section>
    </div>
    <footer className="more-footer">
      <button onClick={() => open('personal','about')} className="more-info"><Icon name="about"/><span>앱 정보</span><span className="more-version">ver. {props.appVersion || '웹'}</span></button>
      <div className="more-session-actions">
        <button onClick={props.onLogout} className="more-session-button more-logout"><Icon name="logout"/><span>로그아웃</span></button>
        {props.onQuit && <button onClick={props.onQuit} className="more-session-button"><Icon name="quit"/><span>앱 종료</span></button>}
      </div>
    </footer>
   </div>
   </>}
   {workspace && <dialog ref={dialog} onCancel={() => props.standalone ? window.close() : setWorkspace(null)} onClose={() => {if(!props.standalone) setWorkspace(null);}} className="settings-workspace p-0 border-0 rounded-2xl shadow-2xl backdrop:bg-black/30" style={{width:props.standalone ? '100vw' : 'min(1040px, calc(100vw - 32px))',height:props.standalone ? `calc(100dvh - ${titleBarInset}px)` : 'min(800px, calc(100dvh - 32px))',...(props.standalone ? {position:'fixed',top:titleBarInset,left:0,margin:0,borderRadius:0} as React.CSSProperties : {}),maxWidth:'none',maxHeight:'none',background:surface,color:ink}} aria-labelledby="settings-window-title">
     <div className="h-full flex flex-col">
      <header className="flex items-center border-b border-slate-300/40 px-6 py-4" style={props.standalone ? {WebkitAppRegion: 'drag'} as React.CSSProperties : undefined}><h2 id="settings-window-title" className="m-0 text-lg font-semibold">{workspace === 'admin' ? '관리자 설정' : '환경설정'}</h2><button autoFocus onClick={() => props.standalone ? window.close() : setWorkspace(null)} aria-label="설정 창 닫기" style={{WebkitAppRegion: 'no-drag'} as React.CSSProperties} className="ml-auto rounded-lg px-3 py-1 text-xl hover:bg-slate-400/10">×</button></header>
      <div className="flex flex-1 min-h-0 flex-col sm:flex-row">
       <nav aria-label="설정 분류" className="flex sm:flex-col gap-1 overflow-auto p-3 sm:w-48 sm:shrink-0 border-b sm:border-b-0 sm:border-r border-slate-300/30" style={{background:dark ? '#253142' : '#f6f7f9'}}>
        {entries.map(([key,title]) => <button key={key} aria-current={selected[0]===key ? 'page' : undefined} onClick={() => setSection(key)} className="whitespace-nowrap text-left rounded-lg px-4 py-3 text-sm" style={{background:selected[0]===key ? (dark ? '#344663' : '#e8eefc') : 'transparent',color:selected[0]===key ? (dark ? '#a5c0ff' : '#315bb8') : muted,fontWeight:selected[0]===key ? 600 : 400}}>{title}</button>)}
       </nav>
       <main className="flex-1 min-w-0 overflow-auto p-5 sm:p-8"><h3 className="m-0 text-xl font-semibold">{selected[1]}</h3><p className="mt-2 mb-7 text-sm" style={{color:muted}}>{selected[2]}</p>
        {selected[0] === 'audit' && props.user?.isAuditor ? <AuditSection isDark={dark}/> : workspace === 'admin' && props.user?.isAdmin ? <AdminSection key={selected[0]} isDark={dark} isNarrowLayout={props.isNarrowLayout} currentUserId={props.user.id} category={selected[0] as typeof admin[number][0]}/> : <SettingsContent {...props} section={selected[0]}/>}
       </main>
      </div>
     </div>
     <ToastProvider />
   </dialog>}
 </div>;
}
export default memo(SettingsPanel);
