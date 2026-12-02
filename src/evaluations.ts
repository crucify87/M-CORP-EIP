export const evaluationSections = [
  { key: 'performance', title: '업적(성과) 평가', items: [
    ['goals', '목표 달성도 (KPI · MBO/OKR 기준)'], ['quality', '업무의 양과 질 · 완성도'], ['efficiency', '기한 준수 · 업무 효율성'],
  ] },
  { key: 'competency', title: '역량 평가', items: [
    ['expertise', '직무 전문성'], ['problemSolving', '문제 해결력'], ['collaboration', '의사소통 · 협업 능력'],
    ['initiative', '주도성'], ['responsibility', '책임감'], ['innovation', '창의 · 혁신성'],
  ] },
  { key: 'attitude', title: '태도(근무 태도) 평가', items: [
    ['discipline', '근태 · 규정 준수'], ['values', '조직 적응력 · 핵심가치 부합도'],
  ] },
] as const;
export const requiredScoreKeys = evaluationSections.flatMap(section => section.items.map(([key]) => key));
export const relationships = ['상사', '동료', '부하', '고객(내부 고객)', '자기평가'] as const;
export type Scores = Record<string, number>;
export function averageScore(scores: Scores) {
  const values = Object.values(scores).filter(value => value >= 1 && value <= 5);
  return values.length ? (values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(2) : '—';
}
export function validScores(scores: Scores) {
  const keys = Object.keys(scores);
  return requiredScoreKeys.every(key => Number.isInteger(scores[key]) && scores[key] >= 1 && scores[key] <= 5)
    && keys.every(key => requiredScoreKeys.includes(key as typeof requiredScoreKeys[number]) || key === 'leadership')
    && (scores.leadership === undefined || (Number.isInteger(scores.leadership) && scores.leadership >= 1 && scores.leadership <= 5));
}
