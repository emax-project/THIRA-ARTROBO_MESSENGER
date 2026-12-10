// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import {afterEach, beforeAll, describe, expect, it, vi} from 'vitest';
import {cleanup, fireEvent, render, screen} from '@testing-library/react';
import SettingsPanel from './SettingsPanel';
import type {SettingsPanelProps} from './SettingsContent';
vi.mock('./SettingsContent', () => ({default: ({section}: {section: string}) => <div>personal:{section}</div>}));
vi.mock('./AuditSection', () => ({default: () => <div>existing-audit</div>}));
vi.mock('./AdminSection', () => ({default: ({category}: {category: string}) => <div>admin:{category}</div>}));
vi.mock('../../../components/UserAvatar', () => ({default: () => <span>avatar</span>}));
beforeAll(() => {HTMLDialogElement.prototype.show = function(){this.setAttribute('open','');}; HTMLDialogElement.prototype.showModal = function(){this.setAttribute('open','');};});
afterEach(() => {cleanup(); delete window.electronAPI;});
const props = {user:{id:'me',name:'사용자',email:'sample@example.com',isAdmin:true},isDark:false,appVersion:'1.4.5'} as SettingsPanelProps;
describe('settings workspace', () => {
 it('keeps admin forms off the home and opens only the selected category', () => {
  render(<SettingsPanel {...props}/>);
  expect(screen.queryByText('admin:company')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:/관리자 설정/}));
  expect(screen.getByRole('dialog')).toHaveAttribute('open');
  expect(screen.getByText('admin:company')).toBeVisible();
  fireEvent.click(screen.getByRole('button',{name:'업무 연동'}));
  expect(screen.getByText('admin:integrations')).toBeVisible();
  expect(screen.queryByText('admin:company')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'설정 창 닫기'}));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
 });
 it('reserves the Windows title bar above the standalone settings window', () => {
  window.electronAPI = {platform:'win32'} as unknown as typeof window.electronAPI;
  const show = vi.spyOn(HTMLDialogElement.prototype, 'show').mockImplementation(function(this: HTMLDialogElement){this.setAttribute('open','');});
  render(<SettingsPanel {...props} standalone/>);
  expect(show).toHaveBeenCalledOnce();
  expect(screen.getByRole('dialog')).toHaveStyle({top:'38px', height:'calc(100dvh - 38px)'});
  show.mockRestore();
 });
 it('hides administrator entry for ordinary accounts', () => {
  render(<SettingsPanel {...props} user={{id:'me',isAdmin:false}}/>);
  expect(screen.queryByRole('button',{name:/관리자 설정/})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'프로필'}));
  expect(screen.getByText('personal:account')).toBeVisible();
 });
 it('preserves the existing audit entry only for auditors', () => {
  render(<SettingsPanel {...props} user={{id:'auditor',isAdmin:false,isAuditor:true}}/>);
  fireEvent.click(screen.getByRole('button',{name:'감사 조회'}));
  expect(screen.getByText('existing-audit')).toBeVisible();
 });
 it('requests the native singleton window when Electron supports it', () => {
  const openPreferencesWindow=vi.fn().mockResolvedValue(undefined);
  window.electronAPI={openPreferencesWindow} as unknown as typeof window.electronAPI;
  render(<SettingsPanel {...props}/>);
  fireEvent.click(screen.getByRole('button',{name:'알림'}));
  expect(openPreferencesWindow).toHaveBeenCalledWith('personal','notifications');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
 });
});
