import { leaveQuotaType, usedLeaveDays, type ApprovedLeave } from './leaveBalance';

export interface PersonnelRecord extends ApprovedLeave {
  ownerName: string;
  createdAt?: { toMillis(): number };
  updatedAt?: { toMillis(): number };
}
export interface LeaveAdjustment {
  ownerName: string;
  annual: number;
  monthly: number;
  reason: string;
  date: string;
}

export function personnelSummary(attendance: PersonnelRecord[], leave: PersonnelRecord[], adjustments: LeaveAdjustment[], today: string, profiles: PersonnelProfile[] = []) {
  const names = [...new Set([...attendance, ...leave, ...adjustments, ...profiles].map(row => row.ownerName.trim()).filter(Boolean))];
  return names.sort((a, b) => a.localeCompare(b, 'ko')).map(name => {
    const profile = profiles.find(row => row.ownerName.trim() === name);
    const accrued = profile ? accruedLeave(profile, today, attendance.filter(row => row.ownerName.trim() === name), leave.filter(row => row.ownerName.trim() === name)) : { annual: 0, monthly: 0 };
    const vacations = leave.filter(row => row.ownerName.trim() === name && (!profile || (row.endDate || row.date) >= profile.hireDate))
      .map(row => profile && row.date < profile.hireDate ? { ...row, date: profile.hireDate } : row);
    const { annual, monthly } = accrued;
    const { annualUsed, monthlyUsed } = profile ? leaveUsageByTenure(vacations, profile) : {
      annualUsed: usedLeaveDays(vacations, 'annual') + usedLeaveDays(vacations, 'half'),
      monthlyUsed: usedLeaveDays(vacations, 'monthly'),
    };
    const monthlyExpiry = profile ? hireAnniversary(profile.hireDate, 12) : '';
    const monthlyExpired = !!profile && today >= monthlyExpiry;
    const monthlyExpiredDays = monthlyExpired ? Math.max(0, monthly - monthlyUsed) : 0;
    const daily = attendance.filter(row => row.ownerName.trim() === name && row.date === today)
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
    const latest = daily[0];
    const clockIn = [...daily].reverse().find(row => row.title === '출근')?.createdAt?.toMillis();
    const departure = daily.find(row => row.status === '퇴근');
    const clockOut = (departure?.title === '퇴근' ? departure.createdAt : departure?.updatedAt)?.toMillis();
    const onLeave = vacations.filter(row => row.status === '승인' && row.date <= today && (row.endDate || row.date) >= today);
    return { name, annual, monthly, annualUsed, monthlyUsed, annualRemaining: annual - annualUsed,
      monthlyRemaining: monthlyExpired ? 0 : monthly - monthlyUsed, monthlyExpiry, monthlyExpired, monthlyExpiredDays,
      configured: !!profile, profile,
      attendance: latest?.status ?? '출근 기록 없음', clockIn, clockOut, vacation: onLeave.map(row => row.title).join(', ') };
  });
}

export interface PersonnelProfile {
  ownerName: string;
  hireDate: string;
  annualDaysPerYear: number;
}

// Keep original records intact; allocate approved paid leave by its actual usage date.
// The first-year balance expires instead of being transferred to the annual balance.
export function leaveUsageByTenure(leave: PersonnelRecord[], profile: PersonnelProfile) {
  const anniversary = hireAnniversary(profile.hireDate, 12);
  const lastMonthlyDay = new Date(Date.parse(anniversary) - 86_400_000).toISOString().slice(0, 10);
  function usage(start: string, end: string | undefined, quota: 'annual' | 'monthly') {
    const clipped = leave.filter(row => row.ownerName.trim() === profile.ownerName.trim() && leaveQuotaType(row.title))
      .map(row => ({ ...row, date: row.date < start ? start : row.date,
        endDate: end && (row.endDate || row.date) > end ? end : (row.endDate || row.date),
        title: leaveQuotaType(row.title) === 'half' ? '반차' : quota === 'monthly' ? '월차' : '연차',
      })).filter(row => row.date <= row.endDate);
    return usedLeaveDays(clipped, quota) + usedLeaveDays(clipped, 'half');
  }
  return { monthlyUsed: usage(profile.hireDate, lastMonthlyDay, 'monthly'), annualUsed: usage(anniversary, undefined, 'annual') };
}

export function validDate(value: string) {
  const stamp = Date.parse(value);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, 10) === value;
}

// Month-end hires keep their original day, clamped to the last day of each month.
export function hireAnniversary(hireDate: string, months: number) {
  const [year, month, day] = hireDate.split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target.toISOString().slice(0, 10);
}

export function completedServiceMonths(hireDate: string, today: string) {
  if (!validDate(hireDate) || !validDate(today) || hireDate > today) return 0;
  const [hy, hm] = hireDate.split('-').map(Number);
  const [ty, tm] = today.split('-').map(Number);
  let months = (ty - hy) * 12 + tm - hm;
  if (months > 0 && hireAnniversary(hireDate, months) > today) months--;
  return months;
}

export function monthlyAccrualDates(profile: PersonnelProfile, today: string) {
  const months = completedServiceMonths(profile.hireDate, today);
  const count = Math.min(11, months);
  return Array.from({ length: count }, (_, index) => hireAnniversary(profile.hireDate, index + 1));
}

export function accruedLeave(profile: PersonnelProfile, today: string, attendance: PersonnelRecord[] = [], leave: PersonnelRecord[] = []) {
  const years = Math.floor(completedServiceMonths(profile.hireDate, today) / 12);
  const attended = new Set(attendance.filter(row => row.ownerName.trim() === profile.ownerName.trim() && row.title === '출근' && (row.status === '근무 중' || row.status === '퇴근')).map(row => row.date));
  const approved = leave.filter(row => row.ownerName.trim() === profile.ownerName.trim() && row.status === '승인');
  const dates = monthlyAccrualDates(profile, today);
  const earned = dates.filter((date, index) => {
    const start = hireAnniversary(profile.hireDate, index);
    for (let stamp = Date.parse(start); stamp < Date.parse(date); stamp += 86_400_000) {
      const day = new Date(stamp);
      if (day.getUTCDay() === 0 || day.getUTCDay() === 6) continue;
      const iso = day.toISOString().slice(0, 10);
      const vacation = approved.some(row => row.date <= iso && (row.endDate || row.date) >= iso && leaveQuotaType(row.title) !== 'half' && row.title !== '조퇴');
      if (!attended.has(iso) && !vacation) return false;
    }
    return true;
  });
  return { annual: years * profile.annualDaysPerYear, monthly: earned.length, eligibleMonths: dates.length };
}
