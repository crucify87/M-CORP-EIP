import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';

// Node loads the pure calculation module without requiring the browser/Vite runtime.
const source = readFileSync(new URL('../src/personnel.ts', import.meta.url), 'utf8')
  .replace("'./leaveBalance'", JSON.stringify(new URL('../src/leaveBalance.ts', import.meta.url).href));
const { accruedLeave, hireAnniversary, completedServiceMonths, personnelSummary, validDate } =
  await import('data:text/javascript;base64,' + Buffer.from(stripTypeScriptTypes(source)).toString('base64'));
const profile = { ownerName: '직원', hireDate: '2025-11-23', annualDaysPerYear: 15 };
const record = (date, title = '출근', status = '근무 중', endDate = date, ownerName = '직원') =>
  ({ owner: 'public', ownerName, date, endDate, title, status });
function weekdays(start, end) {
  const rows = [];
  for (let day = Date.parse(start); day < Date.parse(end); day += 86400000) {
    const date = new Date(day);
    if (date.getUTCDay() !== 0 && date.getUTCDay() !== 6) rows.push(record(date.toISOString().slice(0,10)));
  }
  return rows;
}

test('annual leave starts on the anniversary and supports an individual annual rate', () => {
  assert.equal(accruedLeave(profile, '2026-11-22').annual, 0);
  assert.equal(accruedLeave(profile, '2026-11-23').annual, 15);
  assert.equal(accruedLeave(profile, '2027-11-23').annual, 30);
  assert.equal(accruedLeave({ ...profile, annualDaysPerYear: 18 }, '2026-11-23').annual, 18);
});
test('month-end and leap-day anniversaries use the last valid calendar day', () => {
  assert.equal(hireAnniversary('2025-01-31', 1), '2025-02-28');
  assert.equal(hireAnniversary('2025-01-31', 2), '2025-03-31');
  assert.equal(hireAnniversary('2024-02-29', 12), '2025-02-28');
  assert.equal(completedServiceMonths('2025-01-31', '2025-02-27'), 0);
  assert.equal(completedServiceMonths('2025-01-31', '2025-02-28'), 1);
  assert.equal(validDate('2025-02-30'), false);
});
test('monthly accrual requires every weekday in a completed hire-date month', () => {
  const rows = weekdays('2025-11-23', '2025-12-23');
  assert.equal(accruedLeave(profile, '2025-12-22', rows).monthly, 0);
  assert.equal(accruedLeave(profile, '2025-12-23', rows).monthly, 1);
  assert.equal(accruedLeave(profile, '2025-12-23', rows.slice(1)).monthly, 0);
  assert.equal(accruedLeave(profile, '2025-12-23', rows.map(row => ({ ...row, title: '퇴근', status: '퇴근' }))).monthly, 0);
  assert.equal(accruedLeave(profile, '2025-12-23', rows.filter(r => r.date !== '2025-12-22')).monthly, 0);
});
test('approved full-day leave covers a missing day; pending, rejected and half days alone do not', () => {
  const rows = weekdays('2025-11-23', '2025-12-23');
  const missing = rows.shift().date;
  assert.equal(accruedLeave(profile, '2025-12-23', rows, [record(missing, '월차', '승인')]).monthly, 1);
  for (const status of ['대기', '반려']) assert.equal(accruedLeave(profile, '2025-12-23', rows, [record(missing, '월차', status)]).monthly, 0);
  for (const title of ['반차', '조퇴']) assert.equal(accruedLeave(profile, '2025-12-23', rows, [record(missing, title, '승인')]).monthly, 0);
  assert.equal(accruedLeave(profile, '2025-12-23', rows, [record(missing, '연차', '승인', missing, '다른 직원')]).monthly, 0);
});
test('monthly leave stops at eleven completed months and missing historical records do not accrue', () => {
  const rows = weekdays('2025-11-23', '2027-11-23');
  assert.equal(accruedLeave(profile, '2026-11-23', rows).monthly, 11);
  assert.equal(accruedLeave(profile, '2027-11-23', rows).monthly, 11);
  assert.equal(accruedLeave(profile, '2026-11-23').monthly, 0);
});
test('approved usage deducts from accrued quantities; revocation restores balance; legacy grants are excluded', () => {
  const rows = weekdays('2025-11-23', '2026-11-23');
  const vacation = [record('2026-11-23', '연차', '승인'), record('2026-11-24', '반차', '승인'), record('2026-11-25', '월차', '승인')];
  const legacy = [{ ownerName: '직원', annual: 100, monthly: 100, reason: '이전 수동 부여', date: '2026-11-23' }];
  const person = personnelSummary(rows, vacation, legacy, '2026-11-23', [profile])[0];
  assert.equal(person.annual, 15);
  assert.equal(person.annualRemaining, 12.5);
  assert.equal(person.monthlyRemaining, 0);
  assert.equal(person.monthlyExpiredDays, 11);
  assert.equal(personnelSummary(rows, vacation.map(r => ({ ...r, status: '반려' })), legacy, '2026-11-23', [profile])[0].annualRemaining, 15);
  assert.equal(personnelSummary([], [], legacy, '2026-11-23')[0].configured, false);
});

test('first-year monthly balance expires exactly on the first anniversary without rolling into annual leave', () => {
  const rows = weekdays('2025-11-23', '2026-11-23');
  const vacation = [record('2026-11-20', '월차', '승인'), record('2026-11-19', '반차', '승인')];
  const original = JSON.stringify(vacation);
  const before = personnelSummary(rows, vacation, [], '2026-11-22', [profile])[0];
  assert.equal(before.annual, 0);
  assert.equal(before.annualUsed, 0);
  assert.equal(before.monthlyRemaining, 9.5);
  assert.equal(before.monthlyExpired, false);
  const anniversary = personnelSummary(rows, vacation, [], '2026-11-23', [profile])[0];
  assert.equal(anniversary.monthlyExpiry, '2026-11-23');
  assert.equal(anniversary.monthlyExpired, true);
  assert.equal(anniversary.monthlyRemaining, 0);
  assert.equal(anniversary.monthlyExpiredDays, 9.5);
  assert.equal(anniversary.annualRemaining, 15);
  assert.equal(personnelSummary(rows, vacation, [], '2026-12-23', [profile])[0].monthlyExpiredDays, 9.5);
  assert.equal(JSON.stringify(vacation), original);
});

test('a leave period crossing the anniversary is divided by usage date and preserves half days', () => {
  const vacation = [record('2026-11-20', '월차', '승인', '2026-11-24')];
  const person = personnelSummary([], vacation, [], '2026-11-24', [profile])[0];
  assert.equal(person.monthlyUsed, 1);
  assert.equal(person.annualUsed, 2);
  assert.equal(person.monthlyRemaining, 0);
  assert.equal(person.annualRemaining, 13);
  const half = personnelSummary([], [record('2026-11-20', '반차', '승인'), record('2026-11-23', '반차', '승인')], [], '2026-11-23', [profile])[0];
  assert.equal(half.monthlyUsed, 0.5);
  assert.equal(half.annualUsed, 0.5);
});

test('expired monthly balance stays zero when historical approval is revoked and on leap-day anniversaries', () => {
  const rows = weekdays('2025-11-23', '2026-11-23');
  const person = personnelSummary(rows, [record('2026-11-20', '월차', '반려')], [], '2026-11-23', [profile])[0];
  assert.equal(person.monthlyRemaining, 0);
  assert.equal(person.monthlyExpiredDays, 11);
  const leap = personnelSummary([], [record('2025-02-28', '월차', '승인')], [], '2025-02-28', [{ ...profile, hireDate: '2024-02-29' }])[0];
  assert.equal(leap.monthlyExpired, true);
  assert.equal(leap.monthlyExpiry, '2025-02-28');
  assert.equal(leap.annualRemaining, 14);
});
