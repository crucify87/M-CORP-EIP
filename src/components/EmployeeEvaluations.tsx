import { useEffect, useRef, useState, type FormEvent } from 'react';
import { collection, doc, onSnapshot, runTransaction, serverTimestamp, type Firestore, type Timestamp } from 'firebase/firestore';
import { evaluationSections, relationships, validScores, averageScore, type Scores } from '../evaluations';

interface Evaluation {
  id: string; targetId: string; targetName: string; period: string;
  evaluatorUid: string; evaluatorName: string; scores: Scores;
  performance: string; competency: string; attitude: string; overall: string;
  multiRater: boolean; relationship: string; multiComment: string;
  createdAt?: Timestamp; updatedAt?: Timestamp;
}
interface Person { id: string; name: string }

export function EmployeeEvaluations({ db, today, actor }: {
  db: Firestore; today: string; actor?: { uid: string; name: string };
}) {
  const [people, setPeople] = useState<Person[]>([]);
  const [rows, setRows] = useState<Evaluation[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [peopleReady, setPeopleReady] = useState(false);
  const [peopleError, setPeopleError] = useState(false);
  const [editor, setEditor] = useState<Evaluation | 'new' | null>(null);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [message, setMessage] = useState('');
  const [targetFilter, setTargetFilter] = useState('');
  const [periodFilter, setPeriodFilter] = useState('');
  const [mineOnly, setMineOnly] = useState(false);
  const [multiRater, setMultiRater] = useState(false);
  const [leadership, setLeadership] = useState(false);
  const current = editor && editor !== 'new' ? editor : null;

  useEffect(() => {
    if (!actor) return;
    return onSnapshot(collection(db, 'personnelProfiles'), snapshot => {
      setPeople(snapshot.docs.map(item => ({ id: item.id, name: String(item.data().ownerName) })).sort((a,b) => a.name.localeCompare(b.name, 'ko')));
      setPeopleReady(true); setPeopleError(false);
    }, () => { setPeopleReady(false); setPeopleError(true); });
  }, [db, actor?.uid]);
  useEffect(() => {
    if (!actor) return;
    return onSnapshot(collection(db, 'employeeEvaluations'), snapshot => {
      setRows(snapshot.docs.map(item => ({ ...item.data(), id: item.id }) as Evaluation)
        .sort((a,b) => (b.updatedAt?.toMillis() ?? 0) - (a.updatedAt?.toMillis() ?? 0)));
      setReady(true); setError('');
    }, () => { setReady(false); setError('평가를 불러오지 못했습니다. 연결 상태와 직원 계정 권한을 확인해 주세요.'); });
  }, [db, actor?.uid]);
  const filtered = rows.filter(row => (!targetFilter || row.targetName === targetFilter)
    && (!periodFilter || row.period === periodFilter) && (!mineOnly || row.evaluatorUid === actor?.uid));
  function startEdit(row: Evaluation | 'new') {
    setEditor(row); setMultiRater(row !== 'new' && row.multiRater);
    setLeadership(row !== 'new' && row.scores.leadership !== undefined); setMessage('');
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!actor || saving.current) return;
    const form = new FormData(event.currentTarget);
    const target = people.find(person => person.id === form.get('targetId'));
    const period = String(form.get('period') || '').trim();
    const scores: Scores = {};
    for (const section of evaluationSections) for (const [key] of section.items) scores[key] = Number(form.get(key));
    if (leadership) scores.leadership = Number(form.get('leadership'));
    const notes = {
      performance: String(form.get('performance') || '').trim(), competency: String(form.get('competency') || '').trim(),
      attitude: String(form.get('attitude') || '').trim(), overall: String(form.get('overall') || '').trim(),
      multiComment: multiRater ? String(form.get('multiComment') || '').trim() : '',
    };
    const relationship = multiRater ? String(form.get('relationship') || '') : '';
    if (!target || !period || period.length > 80 || !validScores(scores) || !notes.overall
      || Object.values(notes).some(note => note.length > 4000) || (multiRater && !relationships.includes(relationship as typeof relationships[number]))) {
      setMessage('평가 대상·기간·모든 점수와 종합 의견을 확인해 주세요.'); return;
    }
    saving.current = true; setBusy(true); setMessage('');
    try {
      const ref = current ? doc(db, 'employeeEvaluations', current.id) : doc(collection(db, 'employeeEvaluations'));
      await runTransaction(db, async transaction => {
        const snapshot = await transaction.get(ref);
        if (current && (!snapshot.exists() || !current.updatedAt || !snapshot.data()?.updatedAt?.isEqual(current.updatedAt))) throw new Error('Stale evaluation');
        transaction.set(ref, { targetId: target.id, targetName: target.name, period,
          evaluatorUid: actor.uid, evaluatorName: actor.name, scores, ...notes, multiRater, relationship,
          createdAt: current ? snapshot.data()!.createdAt : serverTimestamp(), updatedAt: serverTimestamp() });
      });
      setEditor(null); setMessage('평가를 저장했습니다. 모든 직원이 결과와 상세 의견을 열람할 수 있습니다.');
    } catch { setMessage('저장하지 못했습니다. 연결 상태를 확인해 주세요. 다른 창에서 수정했다면 최신 평가를 다시 열어 주세요.'); }
    finally { saving.current = false; setBusy(false); }
  }
  function scoreField(key: string, label: string) {
    return <label key={key} className="evaluation-score"><span>{label}</span><select className="field" name={key} defaultValue={current?.scores[key] ?? ''} required>
      <option value="" disabled>점수 선택</option>{[1,2,3,4,5].map(value => <option key={value} value={value}>{value}점</option>)}
    </select></label>;
  }
  return <section className="panel mb-6" aria-labelledby="employee-evaluations-heading">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="employee-evaluations-heading" className="text-xl font-bold">인원 평가</h2>
      {actor && <button type="button" className="primary" disabled={busy || !ready || !peopleReady || !people.length} onClick={() => startEdit('new')}>평가 작성</button>}</div>
    <p className="mt-3 text-sm leading-6 text-slate-600">전 직원이 평가에 참여하고 전체 결과와 상세 의견을 열람합니다. 작성자 이름도 공개되며, 본인이 작성한 평가만 수정할 수 있습니다.</p>
    {!actor ? <div className="mt-4 flex flex-wrap items-center gap-4"><p className="text-sm">직원 계정으로 로그인한 후 평가에 참여해 주세요.</p><a href="?login&section=evaluations" className="primary inline-flex items-center">직원 로그인</a></div> : <>
      {peopleError && <p role="alert" className="mt-3 text-red-700">평가 대상 인원을 불러오지 못했습니다.</p>}
      {peopleReady && !people.length && <p className="mt-3 text-sm">인사 화면에서 인원을 먼저 등록해 주세요.</p>}
      {error && <p role="alert" className="mt-3 text-red-700">{error}</p>}
      {!ready && !error && <p role="status" className="mt-3">평가를 불러오는 중…</p>}
      {message && <p role="status" className="mt-4 rounded-lg bg-slate-50 p-3">{message}</p>}
      {editor && <form key={current?.id || 'new'} className="evaluation-form mt-5" onSubmit={submit}>
        <fieldset disabled={busy} className="min-w-0"><legend className="mb-4 text-lg font-bold">{current ? '평가 수정' : '새 평가 작성'}</legend>
          <div className="grid gap-4 sm:grid-cols-2"><label>평가 대상<select className="field" name="targetId" defaultValue={current?.targetId || ''} required disabled={!!current}>
            <option value="" disabled>인원 선택</option>{people.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
          </select>{current && <input type="hidden" name="targetId" value={current.targetId}/>}</label>
          <label>평가 기간<input className="field" name="period" maxLength={80} defaultValue={current?.period || `${today.slice(0,4)}년 ${Number(today.slice(5,7)) <= 6 ? '상반기' : '하반기'}`} placeholder="예: 2026년 하반기" required readOnly={!!current}/></label></div>
          <p className="mt-3 text-sm text-slate-600">작성자: {actor.name} · 1점 매우 미흡 / 2점 미흡 / 3점 보통 / 4점 우수 / 5점 매우 우수</p>
          {evaluationSections.map((section,index) => <fieldset className="evaluation-section" key={section.key}><legend>{index+1}. {section.title}</legend>
            <div className="grid gap-4 md:grid-cols-2">{section.items.map(([key,label]) => scoreField(key,label))}</div>
            {section.key === 'competency' && <div className="mt-5"><label className="flex items-center gap-2"><input type="checkbox" checked={leadership} onChange={event => setLeadership(event.target.checked)}/>리더십 평가 포함 (팀장급 이상)</label>
              {leadership && <div className="mt-3">{scoreField('leadership','리더십 · 팀 관리 · 육성 · 의사결정')}</div>}</div>}
            <label className="mt-4 block">상세 의견 (선택)<textarea className="field" name={section.key} rows={4} maxLength={4000} defaultValue={current?.[section.key] || ''} placeholder="구체적인 업무 사례, 강점과 개선할 점을 적어 주세요."/></label>
          </fieldset>)}
          <fieldset className="evaluation-section"><legend>4. 다면평가 (선택)</legend>
            <label className="flex items-center gap-2"><input type="checkbox" checked={multiRater} onChange={event => setMultiRater(event.target.checked)}/>다면평가 의견 추가</label>
            {multiRater && <div className="mt-4 grid gap-4"><label>평가 대상과의 관계 (작성자 기준)<select className="field" name="relationship" defaultValue={current?.relationship || ''} required><option value="" disabled>관계 선택</option>{relationships.map(value => <option key={value}>{value}</option>)}</select></label>
              <p className="text-sm text-slate-600">예: 작성자가 평가 대상의 상사인 경우 ‘상사’를 선택합니다.</p>
              <label>다면평가 상세 의견<textarea className="field" name="multiComment" rows={4} maxLength={4000} defaultValue={current?.multiComment || ''} placeholder="함께 일하며 관찰한 사례와 피드백을 적어 주세요."/></label></div>}
          </fieldset>
          <label className="mt-5 block font-semibold">종합 의견 (필수)<textarea className="field" name="overall" rows={5} maxLength={4000} defaultValue={current?.overall || ''} placeholder="종합 평가, 잘한 점, 개선 제안과 향후 성장 방향을 작성해 주세요." required/></label>
          <p className="mt-2 text-sm text-slate-500">의견란마다 최대 4,000자까지 작성할 수 있습니다.</p>
          <div className="mt-5 flex gap-3"><button className="primary" type="submit">{busy ? '저장 중…' : '평가 저장'}</button><button className="secondary" type="button" onClick={() => setEditor(null)}>취소</button></div>
        </fieldset>
      </form>}
      <div className="mt-6 grid gap-4 sm:grid-cols-3"><label>평가 대상 조회<select className="field" value={targetFilter} onChange={event => setTargetFilter(event.target.value)}><option value="">전체 인원</option>{[...new Set(rows.map(row => row.targetName))].sort().map(name => <option key={name}>{name}</option>)}</select></label>
        <label>평가 기간 조회<select className="field" value={periodFilter} onChange={event => setPeriodFilter(event.target.value)}><option value="">전체 기간</option>{[...new Set(rows.map(row => row.period))].sort().map(period => <option key={period}>{period}</option>)}</select></label>
        <label className="flex items-center gap-2 self-end pb-3"><input type="checkbox" checked={mineOnly} onChange={event => setMineOnly(event.target.checked)}/>내가 작성한 평가만</label></div>
      <h3 className="mt-5 font-bold">평가 결과 · {filtered.length}건</h3>
      <p className="mt-2 text-sm text-slate-500">표시 점수는 입력된 항목의 단순 평균(5점 만점)이며, 선택하지 않은 리더십은 제외합니다.</p>
      {ready && !filtered.length && <p className="py-5 text-slate-600">조건에 맞는 평가가 없습니다.</p>}
      <div className="mt-3 grid gap-3">{filtered.map(row => <details className="evaluation-result" key={row.id}>
        <summary><span className="min-w-0 break-words"><strong>{row.targetName}</strong><span className="mt-1 block text-sm text-slate-600">{row.period} · 작성자 {row.evaluatorName}{row.multiRater && ` · ${row.relationship} 평가`}</span></span><span className="shrink-0 text-lg font-bold">{averageScore(row.scores)} / 5<span className="block text-xs font-normal text-slate-500">상세 보기</span></span></summary>
        <div className="evaluation-result-body">{evaluationSections.map(section => <div key={section.key} className="mb-5"><h4 className="font-bold">{section.title}</h4><dl className="mt-2 grid gap-2">{section.items.map(([key,label]) => <div key={key} className="flex justify-between gap-4"><dt>{label}</dt><dd className="shrink-0">{row.scores[key]}점</dd></div>)}
          {section.key === 'competency' && <div className="flex justify-between gap-4"><dt>리더십</dt><dd>{row.scores.leadership ? `${row.scores.leadership}점` : '미포함'}</dd></div>}</dl><p className="mt-3 whitespace-pre-wrap break-words leading-7">{row[section.key] || '상세 의견 없음'}</p></div>)}
          {row.multiRater && <div className="mb-5"><h4 className="font-bold">다면평가 · {row.relationship}</h4><p className="mt-2 whitespace-pre-wrap break-words leading-7">{row.multiComment || '상세 의견 없음'}</p></div>}
          <h4 className="font-bold">종합 의견</h4><p className="mt-2 whitespace-pre-wrap break-words leading-7">{row.overall}</p>
          {row.updatedAt && <p className="mt-4 text-sm text-slate-500">최근 저장: {new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',dateStyle:'medium',timeStyle:'short'}).format(row.updatedAt.toDate())}</p>}
          {row.evaluatorUid === actor.uid && <button className="secondary mt-4" type="button" disabled={busy || !peopleReady} onClick={() => startEdit(row)}>내 평가 수정</button>}
        </div>
      </details>)}</div>
    </>}
  </section>;
}
