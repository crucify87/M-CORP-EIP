import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { hireAnniversary, type PersonnelRecord, type personnelSummary } from '../personnel';
import { leaveQuotaType } from '../leaveBalance';

type Person = ReturnType<typeof personnelSummary>[number];
const PAGE_SIZE = 10;
const weekdays = ['일', '월', '화', '수', '목', '금', '토'];
const clock = (stamp: number) => new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
}).format(stamp);

export function PersonnelCalendar({ people, attendance, leave, today }: {
  people: Person[]; attendance: PersonnelRecord[]; leave: PersonnelRecord[]; today: string;
}) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const [view, setView] = useState<'week' | 'month'>('week');
  const [week, setWeek] = useState(() => Math.floor((Number(today.slice(8)) - 1) / 7));
  const [page, setPage] = useState(0);
  const [year, monthNumber] = month.split('-').map(Number);
  const days = Array.from({ length: new Date(Date.UTC(year, monthNumber, 0)).getUTCDate() }, (_, index) => {
    const date = `${month}-${String(index + 1).padStart(2, '0')}`;
    const weekday = new Date(date + 'T00:00:00Z').getUTCDay();
    return { date, day: index + 1, weekday };
  });
  const currentWeek = Math.min(week, Math.ceil(days.length / 7) - 1);
  const visibleDays = view === 'month' ? days : days.slice(currentWeek * 7, currentWeek * 7 + 7);
  const pageCount = Math.max(1, Math.ceil(people.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const first = currentPage * PAGE_SIZE;
  const records = new Map<string, PersonnelRecord[]>();
  for (const row of attendance) {
    if (!row.date.startsWith(month)) continue;
    const key = row.ownerName.trim() + '/' + row.date;
    const items = records.get(key) ?? [];
    items.push(row); records.set(key, items);
  }
  const vacations = new Map<string, PersonnelRecord[]>();
  for (const row of leave) {
    if (!['승인', '대기', '팀장 승인', '팀장 반려'].includes(row.status)) continue;
    const name = row.ownerName.trim();
    const items = vacations.get(name) ?? [];
    items.push(row); vacations.set(name, items);
  }
  function moveMonth(delta: number) {
    setMonth(new Date(Date.UTC(year, monthNumber - 1 + delta, 1)).toISOString().slice(0, 7));
    setWeek(0);
  }
  function label(row: PersonnelRecord, person: Person, date: string) {
    const type = leaveQuotaType(row.title);
    if (!person.profile || !type || type === 'half') return row.title;
    return date < hireAnniversary(person.profile.hireDate, 12) ? '월차' : '연차';
  }
  return <div className="mt-4" aria-labelledby="personnel-calendar-heading">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 id="personnel-calendar-heading" className="font-bold">전체 인원 월별 근태 · 휴가 달력</h3>
      <div className="flex flex-wrap items-center gap-1">
        <button type="button" className="icon-button" aria-label="이전 달" disabled={month <= '1900-01'} onClick={() => moveMonth(-1)}><ChevronLeft size={18}/></button>
        <label className="sr-only" htmlFor="personnel-calendar-month">조회 월</label>
        <input id="personnel-calendar-month" className="field mt-0 w-auto" type="month" min="1900-01" max="9998-12" value={month} onChange={event => {
          if (/^\d{4}-\d{2}$/.test(event.target.value) && event.target.value >= '1900-01' && event.target.value <= '9998-12') { setMonth(event.target.value); setWeek(0); }
        }}/>
        <button type="button" className="icon-button" aria-label="다음 달" disabled={month >= '9998-12'} onClick={() => moveMonth(1)}><ChevronRight size={18}/></button>
        <button type="button" className="secondary" onClick={() => { setMonth(today.slice(0, 7)); setWeek(Math.floor((Number(today.slice(8)) - 1) / 7)); }}>오늘로 이동</button>
      </div>
    </div>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <div className="status-tabs" aria-label="달력 날짜 보기 방식">
        <button type="button" aria-pressed={view === 'week'} onClick={() => setView('week')}>1주씩 넓게 보기</button>
        <button type="button" aria-pressed={view === 'month'} onClick={() => setView('month')}>월 전체 한눈에 보기</button>
      </div>
      {view === 'week' && <div className="flex items-center gap-2">
        <button type="button" className="secondary" disabled={currentWeek === 0} onClick={() => setWeek(currentWeek - 1)}>이전 7일</button>
        <span className="text-sm font-semibold tabular-nums" aria-live="polite">{monthNumber}월 {visibleDays[0].day}–{visibleDays[visibleDays.length - 1].day}일</span>
        <button type="button" className="secondary" disabled={(currentWeek + 1) * 7 >= days.length} onClick={() => setWeek(currentWeek + 1)}>다음 7일</button>
      </div>}
    </div>
    <p className="mt-3 text-xs leading-6 text-slate-600">세로 10명 · 가로 날짜. 잔여량은 오늘({today}) 기준입니다. {view === 'week' ? '위쪽의 이전·다음 버튼으로 날짜를 넘길 수 있습니다.' : '한 달을 화면 너비에 맞춰 표시합니다. 출근·퇴근 표시에 마우스를 올리면 시간을 확인할 수 있습니다.'}</p>
    <div className="my-3 flex flex-wrap gap-2 text-xs"><span className="calendar-leave" data-quota="annual">연차</span><span className="calendar-leave" data-quota="monthly">월차</span><span className="calendar-leave" data-quota="half">반차·기타 휴가</span><span className="calendar-leave" data-pending="true">승인 대기 (잔여 미차감)</span></div>
    <div className="overflow-x-auto rounded-xl border border-slate-200" role="region" aria-label={`${year}년 ${monthNumber}월 전체 인원 달력 스크롤 영역`} tabIndex={0}>
      <table className="personnel-calendar text-center text-xs" data-view={view}>
        <caption className="sr-only">{year}년 {monthNumber}월 인원 10행의 출퇴근 및 휴가 달력, 잔여 수량은 {today} 기준</caption>
        <thead><tr><th scope="col" className="personnel-calendar-name">이름 / 연·월차 잔여<span className="mt-1 block font-normal">오늘 기준 · 총 {people.length}명</span></th>
          {visibleDays.map(day => <th key={day.date} scope="col" data-weekend={day.weekday === 0 || day.weekday === 6 || undefined} data-today={day.date === today || undefined}>{day.day}<span className="mt-1 block font-normal">{weekdays[day.weekday]}</span>{day.date === today && <span className="sr-only">오늘</span>}</th>)}
        </tr></thead>
        <tbody>{Array.from({ length: PAGE_SIZE }, (_, index) => {
          const person = people[first + index];
          const entries = person ? vacations.get(person.name) ?? [] : [];
          return <tr key={person?.name ?? `empty-${index}`}>
            <th scope="row" className="personnel-calendar-name">{person ? <><span className="block text-sm font-bold">{person.name}</span><span className="mt-2 flex flex-wrap gap-2 font-normal"><span className={person.annualRemaining < 0 ? 'text-red-700' : 'text-blue-800'}>연차 {person.configured ? person.annualRemaining + '일' : '미설정'}</span><span className={person.monthlyRemaining < 0 ? 'text-red-700' : 'text-slate-700'}>월차 {person.configured ? person.monthlyRemaining + '일' : '미설정'}</span></span>{person.monthlyExpired && <span className="mt-1 block text-[10px] font-normal text-slate-500">첫해 월차 소멸</span>}</> : <span className="font-normal text-slate-400">빈칸 {first + index + 1}</span>}</th>
            {visibleDays.map(day => {
              const daily = person ? [...(records.get(person.name + '/' + day.date) ?? [])].sort((a,b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0)) : [];
              const arrival = [...daily].reverse().find(row => row.title === '출근');
              const departure = daily.find(row => row.status === '퇴근');
              const out = departure?.title === '퇴근' ? departure.createdAt : departure?.updatedAt;
              const leaveOnDay = entries.filter(row => row.date <= day.date && (row.endDate || row.date) >= day.date);
              return <td key={day.date} data-weekend={day.weekday === 0 || day.weekday === 6 || undefined} data-today={day.date === today || undefined}>
                {person && <>
                  {arrival?.createdAt && <span className="block text-blue-800" title={`출근 ${clock(arrival.createdAt.toMillis())}`} aria-label={`출근 ${clock(arrival.createdAt.toMillis())}`}>{view === 'month' ? '출근' : `출 ${clock(arrival.createdAt.toMillis())}`}</span>}
                  {out && <span className="block text-slate-600" title={`퇴근 ${clock(out.toMillis())}`} aria-label={`퇴근 ${clock(out.toMillis())}`}>{view === 'month' ? '퇴근' : `퇴 ${clock(out.toMillis())}`}</span>}
                  {daily.length > 0 && !arrival?.createdAt && !out && <span className="block text-slate-600">{daily[0].status}</span>}
                  {leaveOnDay.map((row, entryIndex) => { const title = label(row, person, day.date); return <span key={entryIndex} className="calendar-leave" data-pending={row.status !== '승인' || undefined} data-quota={title === '연차' ? 'annual' : title === '월차' ? 'monthly' : 'half'} title={`${row.title} · ${row.status}`}>
                    {title}{row.status !== '승인' ? view === 'month' ? '·대기' : ' (대기)' : ''}
                  </span>; })}
                  {!daily.length && !leaveOnDay.length && <span className="text-slate-300">—</span>}
                </>}
              </td>;
            })}
          </tr>;
        })}</tbody>
      </table>
    </div>
    {!people.length && <p className="mt-3 text-sm text-slate-600">표시할 인원이 없습니다. 인원을 추가하거나 이름 검색 조건을 확인해 주세요.</p>}
    <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
      <button type="button" className="secondary" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>이전 10명</button>
      <span className="text-sm tabular-nums" aria-live="polite">{currentPage + 1} / {pageCount} 페이지 · {people.length ? first + 1 : 0}–{Math.min(first + PAGE_SIZE, people.length)} / {people.length}명</span>
      <button type="button" className="secondary" disabled={currentPage >= pageCount - 1} onClick={() => setPage(currentPage + 1)}>다음 10명</button>
    </div>
  </div>;
}
