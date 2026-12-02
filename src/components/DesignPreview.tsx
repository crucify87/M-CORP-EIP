import { PortalNavigation } from './PortalNavigation';
import { useState } from 'react';
import { LogIn } from 'lucide-react';
import { CompanyHome } from './CompanyHome';
import { moduleKeys, moduleIcons, modules } from '../records';

const values = {
  approvals: [['승인 대기', '3건'], ['승인 완료', '12'], ['반려', '0']],
  attendance: [['오늘 근태 기록', '24'], ['근무 중', '21']],
  leave: [['오늘 승인된 휴가', '2건'], ['결재 대기', '1']],
  accounting: [['이번 달 비용 청구', '₩2,480,000'], ['정산 대기', '4건']],
  sales: [['누적 수주액', '₩48,000,000'], ['진행 중인 파이프라인', '₩12,000,000']],
  inventory: [['총 보유 품목 (SKU)', '128'], ['총 재고 수량', '2,450'], ['재고 없음', '3품목']],
};

export default function DesignPreview() {
  const [selected, setSelected] = useState<import('./PortalNavigation').PortalPage>('home');
  const [openNotice, setOpenNotice] = useState(false);
  const cards = selected === 'dashboard' ? moduleKeys : moduleKeys.filter(key => key === selected);
  function card(key: typeof moduleKeys[number]) {
    const Icon = moduleIcons[key];
    return <section key={key} className={`panel category-card ${key === 'approvals' ? 'dashboard-approvals' : ''}`}>
      <h2><button type="button" className="dashboard-link" aria-label={`${modules[key].label} 화면으로 이동`} onClick={() => { setSelected(key); window.scrollTo(0, 0); }}><span className="dashboard-icon"><Icon size={22} aria-hidden /></span>{key === 'approvals' ? '결재 대기함' : key === 'attendance' ? '오늘의 근태' : key === 'leave' ? '휴가 현황' : modules[key].label}</button></h2>
      <dl className="mt-4">{values[key].map(([label,value],i) => <div key={label} className={i === 0 ? 'dashboard-key-metric' : 'dashboard-detail'}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    </section>;
  }
  return <div className="portal workspace-shell">
    <header className="portal-header"><span className="flex items-center gap-2 font-bold"><button type="button" className="workspace-brand" aria-label="페이지 새로고침" title="페이지 새로고침" onClick={() => window.location.reload()}><img src="/mce-app-icon.png" alt="" width="60" height="60" /></button>M CORP<span className="brand-divider">/</span><span className="brand-subtitle">EIP</span></span><div className="flex items-center gap-3"><span className="preview-badge text-lg text-slate-500">테스트 모드 · 예시 데이터</span><a href="?login" className="icon-button" aria-label="직원 로그인"><LogIn size={24}/></a></div></header>
    <p className="demo-banner" role="status">둘러보기 모드 · 예시 데이터로 제공되며 실제 업무 기록은 저장되지 않습니다.</p>
    <PortalNavigation current={selected} visibleModules={moduleKeys} navigate={page => { setSelected(page); window.scrollTo(0, 0); }}/>
    {selected === 'home' ? <CompanyHome /> : <main className="portal-content dashboard-page">
      <div className="dashboard-hero"><time>11월 18일 수요일</time><h1>{selected === 'dashboard' ? '오늘의 업무' : modules[selected as typeof moduleKeys[number]].label}</h1><p className="hero-description">더 간결하게 연결되는, 우리의 일상.</p><div className="hero-art" aria-hidden="true"><span/><span/><span/></div></div>
      <div className="section-heading"><h2>나의 업무 한눈에</h2><span>MY WORKSPACE</span></div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[1.22fr_1fr_1fr]">{cards.slice(0,3).map(card)}</div>
      <section className="panel mt-6" aria-labelledby="company-notices-heading"><div className="section-heading"><h2 id="company-notices-heading">회사 공지사항</h2><span>NOTICE</span></div><button className="flex w-full items-center justify-between gap-3 border-t border-slate-100 py-4 text-left text-sm" aria-expanded={openNotice} onClick={() => setOpenNotice(!openNotice)}><span>새로운 업무 포털을 만나보세요 <span className="ml-2 text-xs text-blue-700">예시</span></span><span className="text-xs text-slate-500">2026. 11. 18. ﹀</span></button>{openNotice && <p className="pb-4 text-sm text-slate-600">이 화면의 이름, 수치, 공지사항은 디자인 확인을 위한 예시입니다.</p>}</section>
      {cards.length > 3 && <section className="mt-9"><div className="section-heading"><h2>업무 현황</h2><span>BUSINESS OVERVIEW</span></div><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{cards.slice(3).map(card)}</div></section>}
    </main>}
  </div>;
}
