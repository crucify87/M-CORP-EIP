import { useEffect, useRef, useState, type FormEvent } from 'react';
import { collection, doc, getDoc, onSnapshot, runTransaction, serverTimestamp, type Firestore, type Timestamp } from 'firebase/firestore';
import { companySections, validateCompanyFiles } from '../companyContent';
import { stageCompanyFile, discardStagedFile, loadCompanyFile, type CompanyFile } from '../companyFiles';

interface Content { body:string; fields:Record<string,string>; attachments:string[]; updatedAt:Timestamp; updatedBy:string }
interface Props { db:Firestore; section:typeof companySections[number]; content?:Content; ready:boolean; canEdit:boolean; uid:string }

export function CompanyHome({db, uid='', canEdit=false}: {db?:Firestore|null;uid?:string;canEdit?:boolean}) {
  const [content,setContent]=useState<Record<string,Content>>({});
  const [ready,setReady]=useState(false),[error,setError]=useState(false);
  useEffect(()=>{
    if(!db)return;
    return onSnapshot(collection(db,'companyContent'),snapshot=>{
      setContent(Object.fromEntries(snapshot.docs.map(item=>[item.id,item.data() as Content])));setReady(true);setError(false);
    },()=>{setError(true);setReady(false);});
  },[db]);
  return <main className="portal-content company-home">
    <section className="dashboard-hero company-hero" aria-labelledby="company-heading"><span className="company-eyebrow">M CORP · COMPANY</span><h1 id="company-heading">우리를 소개합니다.</h1><p className="hero-description">회사의 시작부터 조직과 재무까지,<br/>M CORP를 한눈에 만나보세요.</p></section>
    <nav className="company-shortcuts" aria-label="회사 정보 바로가기">{companySections.map(section=><a key={section.id} href={`#${section.id}`}><span><strong>{section.label}</strong><small>{section.english}</small></span></a>)}</nav>
    {!canEdit&&<p className="mt-5 text-sm text-slate-600">회사 정보는 관리자 계정에서 입력·수정할 수 있습니다. <a className="underline" href="?login&section=company">관리자 로그인</a></p>}
    {error&&<p role="alert" className="mt-4 text-red-700">회사 정보를 불러오지 못했습니다. 연결 상태를 확인해 주세요.</p>}
    {db&&!ready&&!error&&<p role="status" className="mt-4">회사 정보를 불러오는 중…</p>}
    {companySections.map(section=>db?<CompanySection key={section.id} db={db} section={section} content={content[section.id]} ready={ready} canEdit={canEdit} uid={uid}/>:<section key={section.id} className="company-section" id={section.id}><h2 className="text-2xl font-bold">{section.label}</h2><p className="mt-4">등록된 내용이 없습니다.</p></section>)}
  </main>;
}

function CompanySection({db,section,content,ready,canEdit,uid}:Props){
  const [editing,setEditing]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const [files,setFiles]=useState<File[]>([]),[existing,setExisting]=useState<CompanyFile[]>([]),[retained,setRetained]=useState<CompanyFile[]>([]);
  const [filesReady,setFilesReady]=useState(false),[filesError,setFilesError]=useState(false);
  const lock=useRef(false),version=useRef<Content|undefined>(undefined);
  const ids=content?.attachments.join(',')||'';
  useEffect(()=>{
    let live=true;setFilesReady(false);setFilesError(false);setExisting([]);
    Promise.all((content?.attachments||[]).map(async id=>{
      const item=await getDoc(doc(db,'companyFiles',id));if(!item.exists())throw new Error('Missing attachment');
      return {...item.data(),id:item.id} as CompanyFile;
    })).then(items=>{if(live){setExisting(items);setFilesReady(true);}}).catch(()=>{if(live)setFilesError(true);});
    return()=>{live=false;};
  },[db,ids]);
  function edit(){version.current=content;setRetained(existing);setFiles([]);setMessage('');setEditing(true);}
  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(lock.current)return;
    const data=new FormData(event.currentTarget),body=String(data.get('body')||'').trim();
    const fields=Object.fromEntries(section.fields.map(([key])=>[key,String(data.get(key)||'').trim()]));
    const invalid=validateCompanyFiles([...retained,...files]);
    if(invalid||body.length>20000||Object.values(fields).some(value=>value.length>2000)){setMessage(invalid||'입력 가능한 글자 수를 초과했습니다.');return;}
    lock.current=true;setBusy(true);setMessage('첨부파일과 내용을 저장하는 중…');
    const uploaded:CompanyFile[]=[];
    try{
      for(const file of files)uploaded.push(await stageCompanyFile(db,file,section.id,uid));
      const ref=doc(db,'companyContent',section.id);
      await runTransaction(db,async transaction=>{
        const latest=await transaction.get(ref);
        if(latest.exists()!==!!version.current||(latest.exists()&&!latest.data()?.updatedAt?.isEqual(version.current?.updatedAt)))throw new Error('Content changed');
        transaction.set(ref,{body,fields,attachments:[...retained,...uploaded].map(file=>file.id),updatedAt:serverTimestamp(),updatedBy:uid});
        for(const file of uploaded)transaction.update(doc(db,'companyFiles',file.id),{status:'published'});
      });
      setEditing(false);setFiles([]);setMessage('저장했습니다. 홈 화면에 반영되었습니다.');
    }catch{
      await Promise.allSettled(uploaded.map(file=>discardStagedFile(db,file)));
      setMessage('저장하지 못했습니다. 연결 상태를 확인해 주세요. 다른 관리자가 수정했다면 취소 후 다시 열어 주세요.');
    }finally{lock.current=false;setBusy(false);}
  }
  return <section id={section.id} className="company-section" aria-labelledby={`${section.id}-title`}>
    <div className="section-heading"><h2 id={`${section.id}-title`}>{section.label}</h2>{canEdit&&<button className="secondary" type="button" disabled={!ready||!filesReady||busy} onClick={edit}>내용 편집</button>}</div>
    {message&&<p role="status" className="mb-4 rounded-lg bg-slate-50 p-3">{message}</p>}
    {filesError&&<p role="alert" className="my-4 text-red-700">첨부파일 목록을 불러오지 못했습니다. 새로고침 후 다시 확인해 주세요.</p>}
    {editing?<form className="panel company-editor" onSubmit={save}><fieldset disabled={busy} className="min-w-0"><legend className="mb-4 text-lg font-bold">{section.label} 직접 입력</legend>
      {section.fields.length>0&&<div className="grid gap-4 sm:grid-cols-2">{section.fields.map(([key,label])=><label key={key}>{label}<input className="field" name={key} maxLength={2000} defaultValue={content?.fields[key]||''}/></label>)}</div>}
      <label className="mt-5 block">{section.id==='history'?'연혁 내용':section.id==='organization'?'조직 구성':'상세 내용'}<textarea className="field" name="body" rows={8} maxLength={20000} defaultValue={content?.body||''} placeholder={section.hint}/></label>
      <p className="mt-2 text-sm text-slate-500">줄바꿈을 그대로 표시합니다. 최대 20,000자까지 입력할 수 있습니다.</p>
      <label className="mt-5 block">이미지 · 엑셀 첨부 (선택)<input className="field" type="file" multiple accept=".png,.jpg,.jpeg,.webp,.gif,.xlsx,.xls,.csv" onChange={event=>{
        const next=[...files,...Array.from(event.target.files||[])],invalid=validateCompanyFiles([...retained,...next]);
        if(invalid)setMessage(invalid);else{setFiles(next);setMessage('');}event.target.value='';
      }}/></label><p className="mt-2 text-sm text-slate-500">최대 5개 · 파일당 5MB · 전체 10MB. 이미지는 본문에 표시하고 엑셀은 원본 파일로 내려받습니다.</p>
      <ul className="mt-3 space-y-2">{retained.map(file=><li className="flex items-center justify-between gap-3" key={file.id}><span className="break-all">{file.name}</span><button className="secondary" type="button" onClick={()=>setRetained(retained.filter(item=>item.id!==file.id))}>첨부 제외</button></li>)}
        {files.map((file,index)=><li className="flex items-center justify-between gap-3" key={index}><span className="break-all">{file.name} · 추가 예정</span><button className="secondary" type="button" onClick={()=>setFiles(files.filter((_,i)=>i!==index))}>첨부 제외</button></li>)}</ul>
      <div className="mt-5 flex gap-3"><button className="primary" type="submit">{busy?'저장 중…':'저장'}</button><button className="secondary" type="button" onClick={()=>{setEditing(false);setFiles([]);setMessage('');}}>취소</button></div>
    </fieldset></form>:<div className="panel company-content">
      {section.fields.length>0&&<dl className="company-content-fields">{section.fields.map(([key,label])=><div key={key}><dt>{label}</dt><dd>{content?.fields[key]||'미등록'}</dd></div>)}</dl>}
      {content?.body?<p className="company-content-body">{content.body}</p>:<p className="text-slate-500">{ready?'등록된 상세 내용이 없습니다.':'내용을 불러오는 중…'}</p>}
      <div className="company-attachments">{existing.map(file=><CompanyAttachment key={file.id} file={file} db={db}/>)}</div>
      {content?.updatedAt&&<p className="mt-5 text-sm text-slate-500">최근 수정: {new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',dateStyle:'medium',timeStyle:'short'}).format(content.updatedAt.toDate())}</p>}
    </div>}
  </section>;
}

function CompanyAttachment({db,file}:{db:Firestore;file:CompanyFile}){
  const [url,setUrl]=useState(''),[error,setError]=useState(false),[loading,setLoading]=useState(false);
  useEffect(()=>{let live=true;let objectUrl='';
    if(file.mime.startsWith('image/')){setLoading(true);loadCompanyFile(db,file).then(value=>{objectUrl=value;if(live)setUrl(value);else URL.revokeObjectURL(value);}).catch(()=>{if(live)setError(true);}).finally(()=>{if(live)setLoading(false);});}
    return()=>{live=false;if(objectUrl)URL.revokeObjectURL(objectUrl);};
  },[db,file.id]);
  async function download(){setLoading(true);setError(false);try{setUrl(await loadCompanyFile(db,file));}catch{setError(true);}finally{setLoading(false);}}
  useEffect(()=>()=>{if(url)URL.revokeObjectURL(url);},[url]);
  return <figure className="company-attachment">{file.mime.startsWith('image/')&&url&&<a href={url} target="_blank" rel="noreferrer" aria-label={`${file.name} 원본 보기`}><img src={url} alt={file.name}/></a>}
    <figcaption><span className="break-all">{file.name} · {(file.size/1024).toFixed(0)}KB</span>{url?<a className="secondary" href={url} download={file.name}>원본 다운로드</a>:<button className="secondary" type="button" disabled={loading} onClick={download}>{loading?'불러오는 중…':'파일 불러오기'}</button>}</figcaption>
    {error&&<p role="alert" className="text-red-700">파일을 불러오지 못했습니다. 다시 시도해 주세요.</p>}
  </figure>;
}
