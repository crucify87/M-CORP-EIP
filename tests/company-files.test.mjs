// Exercises binary round trips without writing to the live database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
const uri = text => 'data:text/javascript;base64,' + Buffer.from(text).toString('base64');
const fakeUri = uri(`
export const store=new Map();let sequence=0;
export class Bytes{constructor(value){this.value=value} static fromUint8Array(value){return new Bytes(value)} toUint8Array(){return this.value}}
export function collection(parent,...parts){return {path:[parent.path,...parts].filter(Boolean).join('/')}}
export function doc(parent,...parts){const path=[parent.path,...(parts.length?parts:[String(++sequence)])].filter(Boolean).join('/');return {path,id:path.split('/').pop()}}
const snapshot=ref=>({id:ref.path.split('/').pop(),ref,exists:()=>store.has(ref.path),data:()=>store.get(ref.path)});
export async function getDoc(ref){return snapshot(ref)}
export async function getDocs(ref){return {docs:[...store.keys()].filter(key=>key.startsWith(ref.path+'/')&&key.slice(ref.path.length+1).indexOf('/')===-1).map(path=>snapshot({path}))}}
export const serverTimestamp=()=>new Date();
export function writeBatch(){const pending=[];return{set:(ref,data)=>pending.push(()=>store.set(ref.path,data)),delete:ref=>pending.push(()=>store.delete(ref.path)),commit:async()=>pending.forEach(apply=>apply())}}
`);
const modelUri = uri(stripTypeScriptTypes(readFileSync(new URL('../src/companyContent.ts',import.meta.url),'utf8')));
const source=readFileSync(new URL('../src/companyFiles.ts',import.meta.url),'utf8').replace("'firebase/firestore'",JSON.stringify(fakeUri)).replace("'./companyContent'",JSON.stringify(modelUri));
const {stageCompanyFile,loadCompanyFile,discardStagedFile}=await import(uri(stripTypeScriptTypes(source)));
const {store}=await import(fakeUri);

test('binary image and Excel originals survive multi-document upload and download',async()=>{
  for(const [size,name] of [[3,'a.png'],[262145,'finance.xlsx'],[5*1024*1024,'organization.png']]){
    const original=Uint8Array.from({length:size},(_,index)=>(index*17)%256);
    const file=await stageCompanyFile({},new File([original],name),'introduction','admin-test');
    const url=await loadCompanyFile({},file);
    try{assert.deepEqual(new Uint8Array(await (await fetch(url)).arrayBuffer()),original);}finally{URL.revokeObjectURL(url);}
    await discardStagedFile({},file);
    assert.equal([...store.keys()].some(key=>key.startsWith('companyFiles/'+file.id)),false);
  }
});
test('incomplete uploads are rejected instead of downloading corrupt files',async()=>{
  const file=await stageCompanyFile({},new File([new Uint8Array(262145)],'finance.xlsx'),'finance','admin-test');
  store.delete('companyFiles/'+file.id+'/chunks/1');
  await assert.rejects(()=>loadCompanyFile({},file),/Incomplete file/);
  await discardStagedFile({},file);
});
