import type { DateRange } from '../dateRange';

export function DateRangeFilter({ value, onChange }: { value: DateRange; onChange: (value: DateRange) => void }) {
  const invalid = !!(value.start && value.end && value.start > value.end);
  return <fieldset className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
    <legend className="px-1 text-sm font-semibold text-slate-700">기록 조회 기간</legend>
    <div className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
      <label>조회 시작일<input className="field" type="date" value={value.start} max={value.end || undefined} aria-invalid={invalid} onChange={event => onChange({ ...value, start: event.target.value })}/></label>
      <label>조회 종료일<input className="field" type="date" value={value.end} min={value.start || undefined} aria-invalid={invalid} onChange={event => onChange({ ...value, end: event.target.value })}/></label>
      <button type="button" className="secondary" onClick={() => onChange({ start: '', end: '' })}>전체 기간</button>
    </div>
    {invalid ? <p role="alert" className="mt-2 text-sm text-red-700">종료일은 시작일 이후로 지정해 주세요.</p> : <p className="mt-2 text-xs text-slate-600">날짜를 선택하면 기록 목록에 바로 적용됩니다. 휴가는 조회 기간과 겹치는 기록을 포함합니다.</p>}
  </fieldset>;
}
