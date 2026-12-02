export const companySections = [
  { id:'introduction', label:'회사 소개', english:'ABOUT US', hint:'회사 개요, 주요 사업, 비전과 가치를 입력해 주세요.', fields:[['companyName','회사명'],['ceo','대표자'],['founded','설립일'],['business','주요 사업'],['address','소재지'],['phone','대표 연락처']] },
  { id:'history', label:'회사 연혁', english:'OUR JOURNEY', hint:'연도와 주요 이력을 줄바꿈으로 구분해 입력해 주세요.', fields:[] },
  { id:'organization', label:'조직도', english:'OUR PEOPLE', hint:'부서·직책·담당자와 조직 구성을 입력해 주세요.', fields:[] },
  { id:'finance', label:'재무 현황', english:'FINANCIAL OVERVIEW', hint:'재무자료의 기준과 설명을 입력해 주세요.', fields:[['year','기준 회계연도'],['unit','금액 단위'],['revenue','매출액'],['profit','영업이익'],['assets','총자산'],['liabilities','총부채']] },
] as const;
export type CompanySectionId = typeof companySections[number]['id'];
export const MAX_COMPANY_FILE_SIZE = 5*1024*1024;
export const COMPANY_CHUNK_SIZE = 256*1024;
const mime:Record<string,string>={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',xls:'application/vnd.ms-excel',csv:'text/csv'};
export const companyFileType=(name:string)=>mime[name.split('.').pop()?.toLowerCase()||'']||'';
export function validateCompanyFiles(files:{name:string;size:number}[]) {
  if(files.length>5)return '첨부는 항목마다 최대 5개까지 가능합니다.';
  if(files.some(file=>!companyFileType(file.name)||file.name.length>240))return '이름 240자 이하의 PNG·JPG·WEBP·GIF 또는 XLSX·XLS·CSV 파일을 선택해 주세요.';
  if(files.some(file=>!file.size||file.size>MAX_COMPANY_FILE_SIZE))return '파일은 비어 있지 않아야 하며 개별 크기는 5MB 이하여야 합니다.';
  if(files.reduce((sum,file)=>sum+file.size,0)>10*1024*1024)return '항목별 첨부 합계는 10MB 이하여야 합니다.';
  return '';
}
