// Firebase's rules simulator: no live company information or files are written.
import {readFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const config=JSON.parse(readFileSync(join(homedir(),'.config/configstore/firebase-tools.json'),'utf8'));
const base='/databases/(default)/documents';
const auth={uid:'test',token:{}};
const profile=role=>({function:'get',args:[{exactValue:`${base}/employees/test`}],result:{value:{data:{name:'Test',role,active:true}}}});
const file=(status='published')=>({status,sectionId:'introduction'});
const content={function:'get',args:[{exactValue:`${base}/companyContent/introduction`}],result:{value:{data:{attachments:['file1']}}}};
const cases=[
  {name:'admin can save typed company introduction fields',expectation:'ALLOW',request:{method:'create',path:`${base}/companyContent/introduction`,auth,time:'2026-12-02T05:00:00Z',resource:{data:{body:'Company information',fields:{companyName:'M CORP',ceo:'',founded:'',business:'',address:'',phone:''},attachments:[],updatedAt:'2026-12-02T05:00:00Z',updatedBy:'test'}}},functionMocks:[profile('admin')]},
  {name:'admin can stage a spreadsheet attachment',expectation:'ALLOW',request:{method:'create',path:`${base}/companyFiles/file1`,auth,time:'2026-12-02T05:00:00Z',resource:{data:{name:'finance.xlsx',size:5242880,mime:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',sectionId:'finance',chunkCount:20,status:'staged',createdBy:'test',createdAt:'2026-12-02T05:00:00Z'}}},functionMocks:[profile('admin')]},
  {name:'public can read homepage',expectation:'ALLOW',request:{method:'get',path:`${base}/companyContent/introduction`,auth:null}},
  {name:'public cannot edit homepage',expectation:'DENY',request:{method:'update',path:`${base}/companyContent/introduction`,auth:null,resource:{data:{}}}},
  {name:'ordinary staff cannot edit homepage',expectation:'DENY',request:{method:'update',path:`${base}/companyContent/introduction`,auth,resource:{data:{}}},functionMocks:[profile('employee')]},
  {name:'public can read published referenced attachment',expectation:'ALLOW',request:{method:'get',path:`${base}/companyFiles/file1`,auth:null},resource:{data:file()},functionMocks:[content]},
  {name:'staged attachments are private',expectation:'DENY',request:{method:'get',path:`${base}/companyFiles/file1`,auth:null},resource:{data:file('staged')}},
  {name:'removed attachment is no longer public',expectation:'DENY',request:{method:'get',path:`${base}/companyFiles/removed`,auth:null},resource:{data:file()},functionMocks:[content]},
  {name:'admins can read staged files',expectation:'ALLOW',request:{method:'get',path:`${base}/companyFiles/file1`,auth},resource:{data:file('staged')},functionMocks:[profile('admin')]},
  {name:'ordinary staff cannot upload files',expectation:'DENY',request:{method:'create',path:`${base}/companyFiles/file1`,auth,resource:{data:{}}},functionMocks:[profile('employee')]},
  {name:'public cannot upload chunks',expectation:'DENY',request:{method:'create',path:`${base}/companyFiles/file1/chunks/0`,auth:null,resource:{data:{}}}},
  {name:'public can read chunks of published referenced files',expectation:'ALLOW',request:{method:'list',path:`${base}/companyFiles/file1/chunks/0`,auth:null},functionMocks:[content,{function:'get',args:[{exactValue:`${base}/companyFiles/file1`}],result:{value:{data:file()}}}]},
];
const response=await fetch('https://firebaserules.googleapis.com/v1/projects/m-corp-eip-crucify87:test',{
  method:'POST',headers:{Authorization:`Bearer ${config.tokens.access_token}`,'Content-Type':'application/json'},
  body:JSON.stringify({source:{files:[{name:'firestore.rules',content:readFileSync(new URL('../firestore.rules',import.meta.url),'utf8')}]},testSuite:{testCases:cases.map(({name,...value})=>value)}}),
});
const result=await response.json();if(!response.ok)throw new Error(JSON.stringify(result.error));
assert.equal(result.testResults?.length,cases.length);
result.testResults.forEach((test,index)=>{console.log(`${test.state}: ${cases[index].name}`);if(test.state!=='SUCCESS')console.log(JSON.stringify(test));assert.equal(test.state,'SUCCESS');});
