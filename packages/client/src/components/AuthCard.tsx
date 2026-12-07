import type { ReactNode } from 'react';
import { cn } from '../utils/cn';

type Props = {
  children: ReactNode;
  title: string;
  subtext?: ReactNode;
  className?: string;
  /** 'flush'는 팝업 카드처럼 보이지 않도록 모서리 둥글림·그림자·여백 없이 창 전체를 채운다 */
  variant?: 'card' | 'flush';
  /** 서버 지정 로고가 없으면 공식 THIRA-ARTROBO 로고 사용 */
  logoUrl?: string;
  /** 멀티테넌트: 입력한 서버 주소가 지정한 회사명 (로고 아래 작게 표시) */
  brandName?: string;
};

export function AuthCard({ children, title, subtext, className, variant = 'card', logoUrl, brandName }: Props) {
  return (
    <div
      className={cn(
        'flex flex-col overflow-hidden w-full max-w-full bg-white',
        variant === 'card' ? 'rounded-[24px] shadow-2xl' : 'h-full justify-center',
        className,
      )}
    >
      <div className="flex flex-col justify-center px-6 py-10 sm:px-8">
        <div className="flex flex-col items-center text-center mb-8">
          <img
            src={logoUrl || `${import.meta.env.BASE_URL}thira-logo.png`}
            alt={brandName || 'THIRA-ARTROBO'}
            className="mb-2 h-auto w-[280px] max-w-full object-contain"
            draggable={false}
          />
          {logoUrl && brandName ? <p className="mb-3 text-[12px] font-medium text-[#64748b]">{brandName}</p> : <div className="mb-3" />}
          <h1 className="brand-title text-xl font-bold text-black">{title}</h1>
          {subtext ? <p className="mt-2 text-sm text-[#334155]">{subtext}</p> : null}
        </div>
        {children}
      </div>
    </div>
  );
}
