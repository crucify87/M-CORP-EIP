import { Bytes,collection,doc,getDoc,getDocs,serverTimestamp,writeBatch,type Firestore } from 'firebase/firestore';
import { COMPANY_CHUNK_SIZE,MAX_COMPANY_FILE_SIZE,companyFileType,type CompanySectionId } from './companyContent';
export interface CompanyFile {id:string;name:string;size:number;mime:string}
export async function stageCompanyFile(db:Firestore,file:File,sectionId:CompanySectionId,uid:string):Promise<CompanyFile>{
  if(!file.size||file.size>MAX_COMPANY_FILE_SIZE||!companyFileType(file.name))throw new Error('Invalid file');
  const ref=doc(collection(db,'companyFiles')), bytes=new Uint8Array(await file.arrayBuffer());
  const chunkCount=Math.ceil(bytes.length/COMPANY_CHUNK_SIZE),batch=writeBatch(db),mime=companyFileType(file.name);
  batch.set(ref,{name:file.name,size:file.size,mime,sectionId,chunkCount,status:'staged',createdBy:uid,createdAt:serverTimestamp()});
  for(let index=0;index<chunkCount;index++)batch.set(doc(ref,'chunks',String(index)),{index,data:Bytes.fromUint8Array(bytes.slice(index*COMPANY_CHUNK_SIZE,(index+1)*COMPANY_CHUNK_SIZE))});
  await batch.commit();return {id:ref.id,name:file.name,size:file.size,mime};
}
export async function discardStagedFile(db:Firestore,file:CompanyFile){
  const ref=doc(db,'companyFiles',file.id),meta=await getDoc(ref);
  if(!meta.exists()||meta.data().status!=='staged')return;
  const chunks=await getDocs(collection(ref,'chunks')),batch=writeBatch(db);
  chunks.docs.forEach(chunk=>batch.delete(chunk.ref));batch.delete(ref);await batch.commit();
}
export async function loadCompanyFile(db:Firestore,file:CompanyFile){
  const ref=doc(db,'companyFiles',file.id),snapshot=await getDoc(ref);
  if(!snapshot.exists())throw new Error('File not found');
  const meta=snapshot.data();
  if(meta.size>MAX_COMPANY_FILE_SIZE||meta.size!==file.size||meta.mime!==file.mime)throw new Error('Invalid file metadata');
  const chunks=(await getDocs(collection(ref,'chunks'))).docs.map(chunk=>chunk.data()).sort((a,b)=>a.index-b.index);
  if(chunks.length!==meta.chunkCount||chunks.some((chunk,index)=>chunk.index!==index||!(chunk.data instanceof Bytes)))throw new Error('Incomplete file');
  const data=new Uint8Array(file.size);let offset=0;
  for(const chunk of chunks){const bytes=chunk.data.toUint8Array();data.set(bytes,offset);offset+=bytes.length;}
  if(offset!==file.size)throw new Error('Incomplete file');
  return URL.createObjectURL(new Blob([data],{type:file.mime}));
}
