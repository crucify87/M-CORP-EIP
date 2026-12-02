import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
const source=readFileSync(new URL('../src/companyContent.ts',import.meta.url),'utf8');
const {companySections,companyFileType,validateCompanyFiles,COMPANY_CHUNK_SIZE}=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(source)).toString('base64'));
test('four editable sections retain their expected input fields',()=>{
  assert.deepEqual(companySections.map(section=>section.id),['introduction','history','organization','finance']);
  assert.equal(companySections[0].fields.length,6);assert.equal(companySections[3].fields.length,6);
});
test('image and spreadsheet attachment types are case insensitive; executable formats are rejected',()=>{
  for(const name of ['a.PNG','b.jpeg','c.gif','d.webp','budget.XLSX','budget.xls','budget.csv'])assert.ok(companyFileType(name));
  for(const name of ['a.svg','a.html','a.exe','a.xlsx.exe','a'])assert.equal(companyFileType(name),'');
});
test('attachment size and count limits include already saved attachments',()=>{
  const file=(size=1,name='a.png')=>({size,name});
  assert.equal(validateCompanyFiles([]),'');assert.equal(validateCompanyFiles([file(5*1024*1024)]),'');
  assert.ok(validateCompanyFiles([file(0)]));assert.ok(validateCompanyFiles([file(5*1024*1024+1)]));
  assert.equal(validateCompanyFiles([file(5*1024*1024),file(5*1024*1024)]),'');
  assert.ok(validateCompanyFiles([file(5*1024*1024),file(5*1024*1024),file()]));
  assert.ok(validateCompanyFiles(Array.from({length:6},()=>file())));
  assert.ok(validateCompanyFiles([file(1,'a'.repeat(241)+'.png')]));
  assert.ok(COMPANY_CHUNK_SIZE < 1024*1024);
});
