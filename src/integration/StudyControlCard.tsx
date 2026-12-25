import { useState,type ChangeEvent } from 'react';
import { BookOpen, Brain, Mic, ArrowUpRight, Upload, ShieldCheck } from 'lucide-react';
import { useStudyBridge } from './StudyBridgeProvider';
import { parseSummary,summaryStats,STUDY_ORIGIN,type StudySummary,type StudyMode,type StudyBlock } from './studyBridgeProtocol';
import { useResumo } from '../valente/useResumo';
const items=[
 {mode:'study' as const,block:'reading' as const,mission:'leitura_aprofundada',label:'Leitura',icon:BookOpen},
 {mode:'communication' as const,block:'communication' as const,mission:'comunicacao',label:'Comunicação',icon:Mic},
 {mode:'review' as const,block:'review' as const,mission:'memorizacao',label:'Memorização',icon:Brain}
];
const labels:Record<string,string>={completed:'Concluído',in_progress:'Em andamento',pending:'Pendente',revisao_necessaria:'Revisar'};
export function StudyControlCard({mode}:{mode?:StudyMode}){
  const bridge=useStudyBridge();const r=useResumo();
  const [candidate,setCandidate]=useState<StudySummary|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  if(!bridge)return null;
  const last=bridge.records[0];const s=last?.summary;
  const stats=s?summaryStats(s,r.hoje):null;const d=s?.days.find(x=>x.day===s.currentDay);
  const visible=mode?items.filter(x=>x.mode===mode):items;
  async function choose(e:ChangeEvent<HTMLInputElement>){
    const file=e.target.files?.[0];e.target.value='';setError('');setCandidate(null);
    if(!file)return;
    try{if(file.size>300000)throw new Error('Arquivo muito grande. Exporte apenas o resumo de integração.');setCandidate(parseSummary(JSON.parse(await file.text())))}catch(e){setError(e instanceof Error?e.message:'Arquivo inválido.')}
  }
  async function confirm(){if(!candidate||busy||!bridge)return;setBusy(true);setError('');try{await bridge.importSummary(candidate);setCandidate(null)}catch{setError('Importação não concluída. O arquivo permanece com você.')}finally{setBusy(false)}}
  async function check(mission:string){setError('');try{await r.mudarMissao(mission,'concluir',r.hoje)}catch{setError('Não foi possível confirmar a missão. Tente novamente.')}}
  return <section className="painel-destaque p-4 sm:p-5 space-y-4">
    <div className="flex items-start justify-between gap-3"><div><p className="rotulo text-cyan">Centro de estudos integrado</p><h2 className="text-xl font-semibold mt-1">Alta Performance</h2><p className="text-sm text-mute mt-1">Planeje aqui. Execute no caderno de estudo. Receba o progresso na central.</p></div><ShieldCheck className="text-cyan shrink-0" size={26}/></div>
    {bridge.loading?<p className="text-sm text-mute">Carregando indicadores salvos…</p>:s&&stats&&d?<div className="rounded-lg border border-line p-3 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="font-semibold">{s.book}</p><p className="text-sm text-mute">Ciclo {s.cycleNumber} · Dia {s.currentDay} · páginas {d.startPage}–{d.endPage}</p></div><span className="text-xs text-mute">Última sincronização: {last.savedAt?new Date(last.savedAt).toLocaleString('pt-BR'):'sem data'}</span></div>
      <div className="grid grid-cols-3 gap-2 text-center"><div className="border border-line rounded p-2"><strong className="num text-cyan text-xl">{stats.completed}/{stats.prepared}</strong><p className="text-xs text-mute">dias de estudo</p></div><div className="border border-line rounded p-2"><strong className="num text-cyan text-xl">{stats.pages}</strong><p className="text-xs text-mute">pág. lidas</p></div><div className="border border-line rounded p-2"><strong className="num text-cyan text-xl">{stats.due}</strong><p className="text-xs text-mute">revisões pendentes</p></div></div>
    </div>:<p className="text-sm text-mute">Nenhum resumo sincronizado ainda. Abra uma missão para conectar os dois aplicativos.</p>}
    {visible.map(item=>{const Icon=item.icon,mission=r.missoes.find(m=>m.id===item.mission);const completedToday=stats?.todayBlocks.includes(item.block as StudyBlock);return <div key={item.mode} className="border border-line rounded-lg p-3 flex flex-col gap-2 sm:flex-row sm:items-center"><div className="flex items-center gap-3 flex-1"><Icon className="text-cyan shrink-0" size={20}/><div><p className="font-semibold">{item.label}</p><p className="text-xs text-mute">{mission?mission.inicio&&mission.fim?mission.inicio+'–'+mission.fim+' · agenda de hoje':'Na agenda de hoje':'Fora da agenda de hoje'}{d?' · '+labels[d.blocks[item.block]]:''}{completedToday?' · evidência concluída hoje':''}</p></div></div><div className="flex flex-wrap gap-2"><button onClick={()=>bridge.open(item.mode)} className="gv-pill text-sm"><ArrowUpRight size={15}/> Abrir estudo</button>{mission&&mission.estado!=='feita'&&completedToday&&<button onClick={()=>void check(item.mission)} className="gv-pill text-sm text-ok">Confirmar missão</button>}</div></div>})}
    <p className="text-xs text-mute">O resumo não conclui automaticamente seus treinos de carisma ou memória 40D, nem atribui minutos não medidos. Confirme o check da rotina somente se realizou a sessão prevista.</p>
    <div className="flex flex-wrap items-center gap-3"><label className="gv-pill cursor-pointer text-xs"><Upload size={15}/> Importar resumo JSON<input aria-label="Importar resumo do Alta Performance" className="sr-only" type="file" accept="application/json,.json" onChange={choose}/></label><a className="gv-link text-xs" href={STUDY_ORIGIN} target="_blank" rel="noopener noreferrer">Abrir diretamente ↗</a></div>
    {candidate&&<div className="border border-line rounded-lg p-3 space-y-2"><p className="font-semibold">Confirmar importação</p><p className="text-sm">{candidate.book} · ciclo {candidate.cycleNumber} · dia {candidate.currentDay}</p><button className="gv-pill" disabled={busy} onClick={()=>void confirm()}>{busy?'Salvando…':'Salvar resumo'}</button><button className="gv-link ml-3" onClick={()=>setCandidate(null)}>Cancelar</button></div>}
    {bridge.message&&<p role="status" className="text-sm text-cyan">{bridge.message}</p>}{error&&<p role="alert" className="text-sm text-bad">{error}</p>}
    {!mode&&bridge.records.length>0&&<details><summary className="text-sm text-cyan cursor-pointer">Histórico de sincronizações ({bridge.records.length})</summary><div className="mt-2 max-h-60 overflow-auto space-y-2">{bridge.records.map(rec=><div key={rec.id} className="border-b border-line pb-2 text-sm"><p>Ciclo {rec.summary.cycleNumber} · dia {rec.summary.currentDay} · {rec.summary.book}</p><p className="text-xs text-mute">{rec.savedAt?new Date(rec.savedAt).toLocaleString('pt-BR'):''}</p></div>)}</div></details>}
  </section>
}
