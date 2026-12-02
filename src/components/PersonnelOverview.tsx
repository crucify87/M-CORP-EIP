import { useEffect, useState, type FormEvent } from 'react';
import { collection, doc, onSnapshot, runTransaction, serverTimestamp, type Timestamp, type Firestore } from 'firebase/firestore';
import { personnelSummary, leaveUsageByTenure, type LeaveAdjustment, type PersonnelRecord, type PersonnelProfile, validDate } from '../personnel';
import { leaveQuotaType, usedLeaveDays } from '../leaveBalance';
import { PersonnelCalendar } from './PersonnelCalendar';

export function PersonnelOverview({ db, attendance, today }: { db: Firestore; attendance: PersonnelRecord[]; today: string }) {
  const [leave, setLeave] = useState<PersonnelRecord[]>([]);
  const [adjustments, setAdjustments] = useState<(LeaveAdjustment & { id: string })[]>([]);
  const [profiles, setProfiles] = useState<(PersonnelProfile & { updatedAt?: Timestamp })[]>([]);
  const [loaded, setLoaded] = useState({ leave: false, adjustments: false, profiles: false });
  const [errors, setErrors] = useState({ leave: false, adjustments: false, profiles: false });
  const [search, setSearch] = useState('');
  const [view, setView] = useState<'calendar' | 'summary'>('calendar');
  const [selectedPerson, setSelectedPerson] = useState('');
  const [person, setPerson] = useState<string | null>(null);
  const [history, setHistory] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    const stopLeave = onSnapshot(collection(db, 'leave'), snapshot => {
      setLeave(snapshot.docs.map(item => item.data() as PersonnelRecord));
      setLoaded(value => ({ ...value, leave: true }));
      setErrors(value => ({ ...value, leave: false }));
    }, () => setErrors(value => ({ ...value, leave: true })));
    const stopAdjustments = onSnapshot(collection(db, 'leaveAdjustments'), snapshot => {
      setAdjustments(snapshot.docs.map(item => ({ ...item.data(), id: item.id }) as LeaveAdjustment & { id: string }));
      setLoaded(value => ({ ...value, adjustments: true }));
      setErrors(value => ({ ...value, adjustments: false }));
    }, () => setErrors(value => ({ ...value, adjustments: true })));
    const stopProfiles = onSnapshot(collection(db, 'personnelProfiles'), snapshot => {
      setProfiles(snapshot.docs.map(item => item.data() as PersonnelProfile & { updatedAt?: Timestamp }));
      setLoaded(value => ({ ...value, profiles: true }));
      setErrors(value => ({ ...value, profiles: false }));
    }, () => setErrors(value => ({ ...value, profiles: true })));
    return () => { stopLeave(); stopAdjustments(); stopProfiles(); };
  }, [db]);
  const ready = loaded.leave && loaded.adjustments && loaded.profiles && !errors.leave && !errors.adjustments && !errors.profiles;
  const people = personnelSummary(attendance, leave, adjustments, today, profiles);
  const matching = people.filter(row => row.name.includes(search.trim()));
  const selectedRows = people.filter(row => row.name === selectedPerson);
  const editingProfile = profiles.find(row => row.ownerName === person);
  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !ready) return;
    const form = new FormData(event.currentTarget);
    const ownerName = String(form.get('ownerName') || '').trim();
    const hireDate = String(form.get('hireDate') || '');
    const annualDaysPerYear = Number(form.get('annualDaysPerYear'));
    if (!ownerName || !validDate(hireDate) || hireDate < '1900-01-01' || hireDate > today || !Number.isFinite(annualDaysPerYear) || annualDaysPerYear < 0 || annualDaysPerYear > 365 || !Number.isInteger(annualDaysPerYear * 2)) {
      setMessage('이름·입사일과 연차 기준 일수(0.5일 단위)를 확인해 주세요.'); return;
    }
    setSaving(true); setMessage('');
    try {
      const ref = doc(db, 'personnelProfiles', encodeURIComponent(ownerName));
      await runTransaction(db, async transaction => {
        const snapshot = await transaction.get(ref);
        const current = snapshot.data();
        if (snapshot.exists() && (!editingProfile?.updatedAt || !current?.updatedAt?.isEqual(editingProfile.updatedAt))) throw new Error('Profile changed');
        transaction.set(ref, { ownerName, hireDate, annualDaysPerYear, updatedAt: serverTimestamp(), updatedBy: 'public' });
      });
      setPerson(null); setMessage('입사일과 연차 기준을 저장했습니다. 발생·사용·잔여 수량을 자동 계산합니다.');
    } catch { setMessage('저장하지 못했습니다. 최신 인원 정보를 확인하고 다시 시도해 주세요.'); }
    finally { setSaving(false); }
  }
  const signed = (n: number) => `${n > 0 ? '+' : ''}${n}일`;
  const clock = (stamp: number) => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(stamp);
  return <section className="panel mb-6" aria-labelledby="personnel-heading">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 id="personnel-heading" className="text-xl font-bold">인원별 근태 · 휴가 잔여 현황</h2>
      <button className="secondary" disabled={!ready || saving} onClick={() => { setPerson(''); setMessage(''); }}>인원 추가</button>
    </div>
    <p className="mt-3 text-sm text-slate-600">오늘({today}) 기준입니다. 첫해 월차는 만근한 달마다 1일(최대 11일) 발생하며 입사 1주년 전날까지 사용합니다. 입사 1주년부터 미사용 월차는 소멸하고 연차 기준으로 전환됩니다. 월차 잔여량은 연차에 이월하거나 합산하지 않습니다.</p>
    <p className="mt-2 text-xs leading-6 text-slate-600">만근은 입사일 기준 각 월의 모든 평일에 출근 또는 승인된 전일 휴가 기록이 있는지 확인합니다. 기록이 없는 평일은 미충족이며, 공휴일도 평일로 확인합니다. 반차·조퇴만으로는 하루 출근을 인정하지 않습니다. 반차는 연차에서 평일당 0.5일 차감합니다. 승인된 예정 휴가도 차감하고, 반려·삭제 시 자동 복원합니다. 조퇴·기타 휴가는 자동 차감하지 않습니다. 같은 이름은 한 사람으로 집계하므로 동명이인은 이름에 구분자를 붙여 주세요.</p>
    {message && <p role="status" className="mt-3 rounded-lg bg-blue-50 p-3 text-sm">{message}</p>}
    {(errors.leave || errors.adjustments || errors.profiles) && <p role="alert" className="mt-3 text-sm text-red-700">휴가 수량을 불러오지 못했습니다. 연결 상태를 확인해 주세요.</p>}
    {!ready && !errors.leave && !errors.adjustments && !errors.profiles && <p role="status" className="mt-3 text-sm text-slate-600">휴가 현황을 불러오는 중…</p>}
    {person !== null && <form key={person} onSubmit={saveProfile} className="mt-4 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
      <h3 className="font-bold sm:col-span-2">입사일 · 연차 기준 설정</h3>
      <label>이름<input className="field" name="ownerName" defaultValue={person} readOnly={!!person} maxLength={120} required disabled={saving}/></label>
      <label>입사일<input className="field" name="hireDate" type="date" min="1900-01-01" max={today} defaultValue={editingProfile?.hireDate || ''} required disabled={saving}/></label>
      <label>매년 발생하는 연차 (일)<input className="field" name="annualDaysPerYear" type="number" min="0" max="365" step="0.5" defaultValue={editingProfile?.annualDaysPerYear ?? 15} required disabled={saving}/></label>
      <p className="self-center text-xs leading-6 text-slate-600">기본 15일이며 인원별 변경이 가능합니다. 연차는 입사 1주년부터 매년 이 기준으로 발생합니다. 첫해 월차는 입사 1주년에 별도 소멸하며, 소멸 수량은 정산 확인용으로 보존합니다.</p>
      <div className="flex gap-2 sm:col-span-2"><button className="primary" disabled={saving}>{saving ? '저장 중…' : '기준 저장'}</button><button type="button" className="secondary" disabled={saving} onClick={() => setPerson(null)}>취소</button></div>
    </form>}
    {view === 'calendar' && <label className="mt-4 block">인원 검색<input className="field" type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="이름으로 검색"/></label>}
    <div className="status-tabs mt-4" aria-label="인사 현황 보기 방식">
      <button type="button" aria-pressed={view === 'calendar'} onClick={() => setView('calendar')}>전체 인원 달력</button>
      <button type="button" aria-pressed={view === 'summary'} onClick={() => setView('summary')}>상세 현황표</button>
    </div>
    {ready && view === 'calendar' && <PersonnelCalendar people={matching} attendance={attendance} leave={leave} today={today}/>}
    {ready && view === 'summary' && <>
      <label className="mt-4 block sm:max-w-sm">상세 조회 인원<select className="field" value={selectedPerson} onChange={event => {
        setSelectedPerson(event.target.value); setHistory(event.target.value || null); setPerson(null);
      }}>
        <option value="">인원을 선택해 주세요</option>
        {people.map(row => <option key={row.name} value={row.name}>{row.name}</option>)}
      </select></label>
      {selectedRows.length > 0 && <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200" role="region" aria-label="선택 인원 휴가 현황" tabIndex={0}>
        <table className="w-full whitespace-nowrap text-left text-sm">
          <thead className="bg-slate-100"><tr>{['이름 / 입사일', '오늘 출퇴근', '오늘 휴가', '연차 발생', '연차 사용', '연차 잔여', '첫해 월차 발생', '첫해 월차 사용', '월차 잔여', '월차 소멸 / 정산 확인', '관리'].map(label => <th key={label} scope="col" className="px-4 py-3">{label}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-200">{selectedRows.map(row => <tr key={row.name}>
            <th scope="row" className="px-4 py-4">{row.name}<span className="mt-1 block text-xs font-normal text-slate-500">{row.profile?.hireDate || '입사일 미설정'}</span>{row.configured && <span className="mt-1 block text-xs text-blue-700">{row.monthlyExpired ? '연차 기준' : '첫해 월차 기준'}</span>}</th>
            <td className="px-4 py-4">{row.attendance}<span className="mt-1 block text-xs text-slate-600">{row.clockIn !== undefined && `출 ${clock(row.clockIn)}`}{row.clockOut !== undefined && ` · 퇴 ${clock(row.clockOut)}`}</span></td><td className="px-4 py-4">{row.vacation || '—'}</td>
            <td className="px-4 py-4 tabular-nums">{row.configured ? row.annual + '일' : '미설정'}</td>
            <td className="px-4 py-4 tabular-nums">−{row.annualUsed}일</td>
            <td className={`px-4 py-4 font-bold tabular-nums ${row.annualRemaining < 0 ? 'text-red-700' : 'text-blue-800'}`}>{row.configured ? row.annualRemaining + '일' : '미설정'}</td>
            <td className="px-4 py-4 tabular-nums">{row.configured ? row.monthly + '일' : '미설정'}</td>
            <td className="px-4 py-4 tabular-nums">−{row.monthlyUsed}일</td>
            <td className={`px-4 py-4 font-bold tabular-nums ${row.monthlyRemaining < 0 ? 'text-red-700' : 'text-blue-800'}`}>{row.configured ? row.monthlyRemaining + '일' : '미설정'}{row.monthlyExpired && <span className="mt-1 block text-xs font-normal text-slate-500">사용기간 종료</span>}</td>
            <td className="px-4 py-4 tabular-nums">{row.configured ? <>{row.monthlyExpired ? `${row.monthlyExpiredDays}일 소멸` : '소멸 예정'}<span className="mt-1 block text-xs text-slate-500">{row.monthlyExpiry}{row.monthlyExpiredDays > 0 && ' · 정산 확인 필요'}</span></> : '미설정'}</td>
            <td className="px-4 py-3"><div className="flex gap-2"><button className="secondary" disabled={saving} onClick={() => { setPerson(row.name); setMessage(''); }}>입사일·기준</button><button className="secondary" aria-expanded={history === row.name} onClick={() => setHistory(history === row.name ? null : row.name)}>내역</button></div></td>
          </tr>)}</tbody>
        </table>
      </div>}
      {!selectedRows.length && <p className="py-4 text-sm text-slate-600">{people.length ? '인원을 선택하면 해당 인원의 현황과 휴가 사용 내역이 표시됩니다.' : '등록된 인원이 없습니다. 인원 추가로 시작해 주세요.'}</p>}
    </>}
    {ready && view === 'summary' && history === selectedPerson && selectedRows.length > 0 && <div className="mt-4 rounded-xl border border-slate-200 p-4">
      <h3 className="font-bold">{history} 휴가 사용 내역</h3>
      <p className="mt-2 text-xs text-slate-600">입사 1주년 전의 연·월차 및 반차는 첫해 월차에서, 이후 사용분은 연차에서 차감합니다. 소멸 표시가 수당 정산 완료를 뜻하지는 않습니다.</p>
      <ul className="mt-3 divide-y divide-slate-200 text-sm">
        {/* Legacy manual adjustments remain as history and no longer affect automatic balances. */}
        {adjustments.filter(row => row.ownerName.trim() === history).sort((a,b) => b.date.localeCompare(a.date)).map(row => <li key={row.id} className="py-3"><span className="text-slate-500">{row.date}</span> · 이전 수동 이력 (자동 계산에 미반영) · {row.annual !== 0 ? '연차 ' + signed(row.annual) : '월차 ' + signed(row.monthly)}<p className="mt-1 break-words">{row.reason}</p></li>)}
        {leave.filter(row => row.ownerName.trim() === history).sort((a,b) => b.date.localeCompare(a.date)).map((row,index) => {
          const type = leaveQuotaType(row.title);
          const days = type ? usedLeaveDays([row], type) : 0;
          const profile = profiles.find(person => person.ownerName.trim() === history);
          const usage = profile ? leaveUsageByTenure([row], profile) : null;
          const deduction = usage ? [usage.monthlyUsed ? `첫해 월차 −${usage.monthlyUsed}일` : '', usage.annualUsed ? `연차 −${usage.annualUsed}일` : ''].filter(Boolean).join(' / ') : days ? `${type === 'monthly' ? '월차' : '연차'} −${days}일` : '';
          return <li key={'leave-' + index} className="py-3">{row.date}{row.endDate && row.endDate !== row.date ? ' ~ ' + row.endDate : ''} · {row.title} · {row.status}<span className="ml-2 text-xs text-slate-500">{deduction ? `${deduction} (중복 기간은 합산 시 제외)` : '차감 없음'}</span></li>;
        })}
      </ul>
      {!adjustments.some(row => row.ownerName.trim() === history) && !leave.some(row => row.ownerName.trim() === history) && <p className="mt-3 text-sm text-slate-600">휴가 사용 내역이 없습니다.</p>}
    </div>}
  </section>;
}
