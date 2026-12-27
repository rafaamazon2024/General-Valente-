import { createContext,useContext,useEffect,useMemo,useRef,useState,type ReactNode } from 'react';
import { useAuth } from '../components/AuthContext';
import { auth, db, doc, setDoc } from '../firebase';
import { useWorkspace, type Entry } from '../valente/workspace';
import { STUDY_ORIGIN,GENERAL_ORIGIN,parseSummary,summaryFingerprint,isStudyMode,type StudyMode,type StudySummary, trustedBridgeMessage } from './studyBridgeProtocol';

export const SYNC_TYPE='gv_ap_sync';
type SharedRecord={summary:StudySummary;savedAt:string;id:string};
export function sharedRecords(entries:Entry[]):SharedRecord[]{
  return entries.filter(e=>e.type===SYNC_TYPE).flatMap(e=>{try{return [{summary:parseSummary(e.data.summary),savedAt:e.created_at||e.updated_at||'',id:e.id}]}catch{return []}}).sort((a,b)=>b.savedAt.localeCompare(a.savedAt));
}
interface Bridge { records:SharedRecord[];loading:boolean;message:string;open:(mode:StudyMode)=>void;importSummary:(value:unknown)=>Promise<void> }
const Ctx=createContext<Bridge|null>(null);
export const useStudyBridge=()=>useContext(Ctx);
export function StudyBridgeProvider({children}:{children:ReactNode}){
  const {user}=useAuth();const {entries,loading,error}=useWorkspace();
  const [message,setMessage]=useState('');
  const session=useRef<{nonce:string;child:Window;mode:StudyMode}|null>(null);
  const linked=useRef('');
  const existing=useRef(new Set<string>());
  const inFlight=useRef(new Map<string,Promise<void>>());
  const uid=user?.uid;
  const owner=useRef(uid);
  if(owner.current!==uid){owner.current=uid;existing.current.clear();inFlight.current.clear();}
  for(const e of entries)if(e.type===SYNC_TYPE&&e.id.startsWith('ap-sync-'+uid+'-'))existing.current.add(e.id);
  const records=useMemo(()=>sharedRecords(entries),[entries]);
  async function save(raw:unknown,claimed?:string){
    if(!uid||auth.currentUser?.uid!==uid)throw new Error('Entre na sua conta do General.');
    const summary=parseSummary(raw),fingerprint=await summaryFingerprint(summary);
    if(claimed!==undefined&&fingerprint!==claimed)throw new Error('Resumo não confere.');
    const id='ap-sync-'+uid+'-'+fingerprint;
    if(existing.current.has(id))return;
    const prior=inFlight.current.get(id);if(prior)return prior;
    // One deterministic document per distinct summary, never touches existing plans, habits, or old records.
    if(auth.currentUser?.uid!==uid)throw new Error('A conta mudou. Tente novamente.');
    const now=new Date().toISOString();
    const promise=setDoc(doc(db,'records',id),{uid,area_id:'leitura',type:SYNC_TYPE,created_at:now,updated_at:now,
      data:{titulo:'Alta Performance · ciclo '+summary.cycleNumber,source:'alta-performance',summary}})
      .then(()=>{existing.current.add(id)}).finally(()=>{inFlight.current.delete(id)});
    inFlight.current.set(id,promise);await promise;
  }
  // Entrega uma vez por aparelho a chave de envio automático. Sem servidor configurado, a ponte normal continua.
  async function sendLink(link:{nonce:string;child:Window}){
    if(linked.current===link.nonce)return;linked.current=link.nonce;
    try{
      const token=await auth.currentUser?.getIdToken();if(!token)return;
      const res=await fetch('/api/study-link',{method:'POST',headers:{Authorization:'Bearer '+token}});
      const body=res.ok?await res.json():null;
      if(body?.chave&&session.current?.nonce===link.nonce)link.child.postMessage({type:'GV_LINK',session:link.nonce,key:body.chave},STUDY_ORIGIN);
    }catch{/* tenta de novo na próxima abertura */}
  }
  const saveRef=useRef(save);saveRef.current=save;
  useEffect(()=>{
    if(!uid)return;
    const listen=(e:MessageEvent)=>{
      const link=session.current,d=e.data;
      if(!link||!trustedBridgeMessage(e,STUDY_ORIGIN,link.child,link.nonce))return;
      if(d.type==='AP_READY'){link.child.postMessage({type:'GV_SESSION',session:link.nonce,mode:link.mode},STUDY_ORIGIN);setMessage('Alta Performance conectado. Aguardando indicadores.');if(d.needsLink===true)void sendLink(link);return;}
      if(d.type==='AP_SUMMARY'&&typeof d.fingerprint==='string'&&/^[a-f0-9]{64}$/.test(d.fingerprint)){
        void saveRef.current(d.summary,d.fingerprint).then(()=>{
          if(session.current===link){link.child.postMessage({type:'GV_ACK',session:link.nonce,fingerprint:d.fingerprint},STUDY_ORIGIN);setMessage('Resumo salvo na sua conta. Nenhum registro anterior foi substituído.');}
        }).catch(()=>{if(session.current===link){link.child.postMessage({type:'GV_ERROR',session:link.nonce},STUDY_ORIGIN);setMessage('Não foi possível salvar. Seus dados continuam no Alta Performance.');}});
      }
    };
    window.addEventListener('message',listen);
    return()=>{window.removeEventListener('message',listen);session.current=null};
  },[uid]);
  function open(mode:StudyMode){
    if(!uid||!isStudyMode(mode))return;
    const nonce=crypto.randomUUID();
    if(location.origin!==GENERAL_ORIGIN){window.open(STUDY_ORIGIN,'_blank','noopener');setMessage('Para sincronizar automaticamente, use o endereço principal do General.');return;}
    const child=window.open(STUDY_ORIGIN+'/?from=general&session='+encodeURIComponent(nonce),'_blank');
    if(!child){setMessage('O navegador bloqueou a nova aba. Abra o Alta Performance e importe o resumo.');return;}
    session.current={nonce,child,mode};setMessage('Abrindo missão de estudo. Mantenha a central aberta.');
  }
  async function importSummary(value:unknown){await saveRef.current(value);setMessage('Resumo importado e salvo na sua conta.');}
  return <Ctx.Provider value={{records,loading,message:error||message,open,importSummary}}>{children}</Ctx.Provider>;
}
