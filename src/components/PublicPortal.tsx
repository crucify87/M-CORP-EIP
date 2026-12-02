import { PortalNavigation } from './PortalNavigation';
import { EmployeeEvaluations } from './EmployeeEvaluations';
import { DateRangeFilter } from './DateRangeFilter';
import { PersonnelOverview } from './PersonnelOverview';
import { matchesDateRange } from '../dateRange';
import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Search } from 'lucide-react';
import { addDoc, collection, doc, getFirestore, onSnapshot, runTransaction, serverTimestamp, type Timestamp } from 'firebase/firestore';
import { auth } from '../firebase';
import { CompanyHome } from './CompanyHome';
import { Dashboard } from './Dashboard';
import { LeaveCalendar } from './LeaveCalendar';
import { getModuleMetrics, leaveTypes, localDate, moduleKeys, modules, type ModuleKey, type RecordFields } from '../records';

type Page = 'home' | 'dashboard' | ModuleKey;
interface PublicRow extends RecordFields { id: string; owner: string; ownerName: string; createdAt?: Timestamp; updatedAt?: Timestamp }

export default function PublicPortal() {
  const [page, setPage] = useState<Page>('home');
  const db = auth ? getFirestore(auth.app) : null;
  function navigate(next: Page) { setPage(next); window.scrollTo(0, 0); }
  return <div className="portal workspace-shell">
    <header className="portal-header"><div className="flex items-center gap-2 font-bold"><button type="button" className="workspace-brand" aria-label="페이지 새로고침" title="페이지 새로고침" onClick={() => window.location.reload()}><img src="/mce-app-icon.png" alt="" width="60" height="60" /></button>M CORP<span className="brand-divider">/</span><span className="brand-subtitle">EIP</span></div><span className="whitespace-nowrap text-lg text-slate-500">회사 포털</span></header>
    <PortalNavigation current={page} visibleModules={moduleKeys} navigate={navigate}/>
    {page === 'home' ? <CompanyHome db={db}/> : !db ? <main className="portal-content"><p role="alert">데이터 연결 설정을 확인해 주세요.</p></main> : page === 'dashboard'
      ? <Dashboard db={db} uid="public" role="admin" categories={[...moduleKeys]} navigate={navigate}/>
      : <PublicRecords key={page} module={page} db={db}/>}
  </div>;
}

function PublicRecords({module, db}: {module: ModuleKey; db: NonNullable<ReturnType<typeof getFirestore>>}) {
  const [rows,setRows] = useState<PublicRow[]>([]);
  const [state,setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [search,setSearch] = useState('');
  const [dateRange, setDateRange] = useState({ start: '', end: '' });
  const [filter,setFilter] = useState('');
  const [day,setDay] = useState(localDate);
  const [editor,setEditor] = useState<PublicRow | 'new' | null>(null);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const [today, setToday] = useState(localDate);
  useEffect(() => {
    const timer = window.setInterval(() => setToday(localDate()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const definition = modules[module];
  useEffect(() => onSnapshot(collection(db,module), snapshot => {
    setRows(snapshot.docs.map(item => ({...item.data(),id:item.id}) as PublicRow).sort((a,b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0)));
    setState('ready');
  }, () => {setRows([]);setState('error');}),[db,module]);
  const matching = rows.filter(row => matchesDateRange(row, dateRange) && (!filter || row.status === filter) && `${row.title} ${row.ownerName} ${row.details} ${row.date}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  const metrics = getModuleMetrics(module,rows,today);
  const time = (stamp?: Timestamp) => stamp ? new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',dateStyle:'short',timeStyle:'short'}).format(stamp.toDate()) : '—';
  async function save(action: () => Promise<unknown>, success: string) {
    if (busy) return false;
    setBusy(true); setMessage('');
    try { await action(); setMessage(success); return true; }
    catch { setMessage('저장하지 못했습니다. 연결 상태를 확인하거나 최신 기록을 다시 확인해 주세요.'); return false; }
    finally { setBusy(false); }
  }
  function change(row: PublicRow, fields: Partial<RecordFields> & {ownerName?: string}, remove = false) {
    return runTransaction(db, async transaction => {
      const ref = doc(db,module,row.id), snapshot = await transaction.get(ref);
      const current = snapshot.data();
      if (!snapshot.exists() || !current?.updatedAt || !row.updatedAt || !(current.updatedAt as Timestamp).isEqual(row.updatedAt)) throw new Error('Record changed');
      if (remove) transaction.delete(ref);
      else transaction.update(ref,{...fields,updatedAt:serverTimestamp(),updatedBy:'public'});
    });
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const fields = {title:String(data.get('title')).trim(),ownerName:String(data.get('ownerName')).trim(),details:String(data.get('details')).trim(),date:String(data.get('date')),endDate:String(data.get('endDate') || ''),value:Number(data.get('value') || 0)};
    if (module === 'attendance' && !['출근', '퇴근'].includes(fields.title)) {setMessage('출근 또는 퇴근을 선택해 주세요.');return;}
    const attendanceStatus = module === 'attendance' ? {status: fields.title === '퇴근' ? '퇴근' : '근무 중'} : {};
    if (module === 'inventory') fields.title = fields.title.toUpperCase();
    if (module === 'inventory' && !/^[A-Z0-9_-]{1,64}$/.test(fields.title)) {setMessage('품목 코드는 영문 대문자·숫자·밑줄·하이픈으로 입력해 주세요.');return;}
    if (!fields.title || !fields.ownerName || (fields.endDate && fields.endDate < fields.date)) {setMessage('제목·이름·날짜 범위를 확인해 주세요.');return;}
    if (editor && editor !== 'new') {
      if (await save(() => change(editor,{...fields,...attendanceStatus}),'수정했습니다.')) setEditor(null);
    } else {
      const row = {...fields,status:definition.states[0],...attendanceStatus,owner:'public',updatedBy:'public',createdAt:serverTimestamp(),updatedAt:serverTimestamp()};
      if (await save(() => module === 'inventory' ? runTransaction(db,async transaction => {const ref = doc(db,module,fields.title); if ((await transaction.get(ref)).exists()) throw new Error('Duplicate SKU');transaction.set(ref,row);}) : addDoc(collection(db,module),row),'등록했습니다.')) {setEditor(null);setFilter('');setSearch('');}
    }
  }
  const editing = editor && editor !== 'new' ? editor : null;
  const approval = module === 'approvals' || module === 'leave' || module === 'accounting';
  function transition(row: PublicRow,status: string) {
    if (!window.confirm('“' + row.title + '” 기록을 ' + status + ' 처리하시겠습니까?')) return;
    void save(() => change(row,{status}),status + ' 처리했습니다.');
  }
  return <main className="portal-content">
    <div className="section-heading"><h1 className="text-3xl font-bold">{module === 'attendance' ? '인사·근태' : definition.label}</h1><button className="primary inline-flex items-center gap-2" disabled={busy || state !== 'ready'} onClick={() => {setEditor('new');setMessage('');}}><Plus size={16} aria-hidden/>등록</button></div>
    {message && <p role="status" className="mb-5 rounded-xl bg-blue-50 p-4 text-sm">{message}</p>}
    {editor && <section className="panel mb-6"><h2 className="mb-4 font-bold">{editing ? '기록 수정' : '새 기록 등록'}</h2><form key={editing?.id || 'new'} onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      {module === 'attendance' ? <label>출퇴근 구분<select className="field" name="title" defaultValue={editing?.status === '퇴근' ? '퇴근' : '출근'} required disabled={busy}>
        <option value="출근">출근</option>
        <option value="퇴근">퇴근</option>
      </select></label> : module === 'leave' ? <label>휴가 유형<select className="field" name="title" defaultValue={editing?.title || ''} required disabled={busy}>
        <option value="" disabled>휴가 유형을 선택해 주세요</option>
        {editing?.title && !leaveTypes.includes(editing.title) && <option value={editing.title}>{editing.title} (기존 유형)</option>}
        {leaveTypes.map(type => <option key={type} value={type}>{type}</option>)}
      </select></label> : <label>{definition.title || '기록 제목'}<input className="field" name="title" defaultValue={editing?.title || ''} maxLength={120} required disabled={busy} readOnly={module === 'inventory' && !!editing}/></label>}
      <label>신청자 / 담당자 이름<input className="field" name="ownerName" defaultValue={editing?.ownerName || ''} maxLength={120} required disabled={busy}/></label>
      <label>기준일<input className="field" type="date" name="date" defaultValue={editing?.date || today} required disabled={busy}/></label>
      {module === 'leave' && <label>종료일<input className="field" type="date" name="endDate" defaultValue={editing?.endDate || today} required disabled={busy}/></label>}
      {definition.value && <label>{definition.value}<input className="field" type="number" name="value" defaultValue={editing?.value || 0} min={0} max={1000000000000} step={1} required disabled={busy}/></label>}
      <label className="sm:col-span-2">{definition.details || '내용'}<textarea className="field" name="details" defaultValue={editing?.details || ''} maxLength={4000} rows={3} disabled={busy}/></label>
      <div className="flex gap-2 sm:col-span-2"><button className="primary" disabled={busy}>{busy ? '저장 중…' : '저장'}</button><button type="button" className="secondary" disabled={busy} onClick={() => setEditor(null)}>취소</button></div>
    </form></section>}
    {module === 'attendance' && <EmployeeEvaluations db={db} today={today}/>}
    {module === 'attendance' && state === 'ready' && <PersonnelOverview db={db} attendance={rows} today={today}/>}
    <div className="metric-grid mb-6">{metrics.map(([label,value]) => <div key={label} className="panel"><p className="text-xs text-slate-600">{label}</p><p className="mt-3 break-words text-2xl font-bold">{state === 'ready' ? value : '—'}</p></div>)}</div>
    {state === 'error' && <p className="panel mb-4 text-sm text-red-700" role="alert">기록을 불러오지 못했습니다. 연결 상태와 공개 조회 설정을 확인해 주세요.</p>}
    {module === 'attendance' && <button className="secondary mb-5" onClick={() => {setFilter('');setSearch('');setDateRange({start:today,end:today});}}>오늘 근태 보기</button>}
    {module === 'leave' && <LeaveCalendar today={today} start={day} end={day} entries={rows} onSelect={setDay}/>}
    <section className="panel approval-list"><h2 className="mb-4 font-bold">{definition.label} 기록 <span className="ml-2 text-xs font-normal text-slate-500">{state === 'ready' ? `총 ${matching.length}건` : ''}</span></h2>
      <DateRangeFilter value={dateRange} onChange={setDateRange}/>
      <label className="search-field mb-4"><Search size={17} aria-hidden/><input type="search" aria-label="기록 검색" placeholder="제목·이름·내용 검색" value={search} onChange={event => setSearch(event.target.value)}/></label>
      <div className="status-tabs mb-4" aria-label="상태 필터">{['',...definition.states].map(status => <button key={status} aria-pressed={filter === status} onClick={() => setFilter(status)}>{status || '전체'}</button>)}</div>
      {state === 'loading' && <p role="status" className="py-6 text-sm text-slate-500">불러오는 중…</p>}
      {state === 'ready' && matching.length === 0 && <p className="py-6 text-sm text-slate-500">{search || filter || dateRange.start || dateRange.end ? '조건에 맞는 기록이 없습니다.' : '등록된 기록이 없습니다.'}</p>}
      <ul className="divide-y divide-slate-200">{matching.map(row => <li key={row.id} className="py-5"><div className="flex flex-wrap items-center justify-between gap-3"><h3 className="break-words font-semibold">{row.title}</h3><span className="status-chip">{row.status}</span></div><p className="mt-2 text-xs text-slate-500">{row.ownerName} · {row.date}{row.endDate && row.endDate !== row.date ? ` ~ ${row.endDate}` : ''}</p><p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6">{row.details}</p>{definition.value && <p className="mt-3 font-bold">{definition.value}: {row.value.toLocaleString('ko-KR')}</p>}{module === 'attendance' && <p className="mt-3 text-xs text-slate-600">출근 {time(row.createdAt)}{row.status === '퇴근' ? ` · 퇴근 ${time(row.updatedAt)}` : ''}</p>}<div className="mt-4 flex flex-wrap gap-2">
        <button className="secondary" disabled={busy} onClick={() => {setEditor(row);setMessage('');window.scrollTo(0,0);}}>수정</button>
        <button className="secondary text-red-700" disabled={busy} onClick={() => {if(window.confirm('“' + row.title + '” 기록을 삭제하시겠습니까? 삭제 후 복구할 수 없습니다.')) void save(() => change(row,{},true),'삭제했습니다.');}}>삭제</button>
        {approval && (row.status === definition.states[0] || row.status === '팀장 승인' || row.status === '팀장 반려') && <><button className="primary" disabled={busy} onClick={() => transition(row,module === 'accounting' ? '정산 완료' : '승인')}>승인</button><button className="secondary" disabled={busy} onClick={() => transition(row,'반려')}>반려</button></>}
        {module === 'attendance' && row.status === '근무 중' && <button className="primary" disabled={busy} onClick={() => transition(row,'퇴근')}>퇴근 처리</button>}
        {module === 'sales' && row.status !== '종료' && <button className="primary" disabled={busy} onClick={() => transition(row,definition.states[Math.min(definition.states.indexOf(row.status as never)+1,definition.states.length-1)])}>다음 단계</button>}
      </div></li>)}</ul>
    </section>
  </main>;
}
