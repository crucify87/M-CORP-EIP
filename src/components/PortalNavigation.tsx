import type { ModuleKey } from '../records';

export type PortalPage = 'home' | 'dashboard' | ModuleKey;
const labels: Record<ModuleKey, string> = {
  approvals: '결재', attendance: '인사', leave: '휴가',
  accounting: '회계', sales: '영업', inventory: '재고',
};

export function PortalNavigation({ current, visibleModules, navigate }: {
  current: PortalPage; visibleModules: readonly ModuleKey[]; navigate: (page: PortalPage) => void;
}) {
  return <nav className="portal-nav" aria-label="업무 메뉴">
    <button type="button" aria-current={current === 'home' ? 'page' : undefined} onClick={() => navigate('home')}>홈</button>
    <button type="button" aria-current={current === 'dashboard' ? 'page' : undefined} onClick={() => navigate('dashboard')}>대시보드</button>
    {visibleModules.map(page => <button type="button" key={page} aria-current={current === page ? 'page' : undefined} onClick={() => navigate(page)}>{labels[page]}</button>)}
  </nav>;
}
