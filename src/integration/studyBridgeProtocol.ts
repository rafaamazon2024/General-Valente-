// Versioned, summary-only contract. Never put answers, audio, auth tokens or raw history here.
export const GENERAL_ORIGIN = 'https://general-valente.vercel.app';
export const STUDY_ORIGIN = 'https://alta-performance-peach.vercel.app';
export const BRIDGE_VERSION = 1;
export type StudyMode = 'study' | 'communication' | 'review';
export type StudyBlock = 'reading' | 'communication' | 'review';
export type StudyStatus = 'pending' | 'in_progress' | 'completed' | 'revisao_necessaria';
export const BLOCKS: StudyBlock[] = ['reading','communication','review'];
export type DaySummary = {
  day: number; startPage: number; endPage: number; read: boolean;
  blocks: Record<StudyBlock, StudyStatus>;
  completedOn: Partial<Record<StudyBlock,string>>;
  cardsReviewed: number; recallAnswered: number; reviews: { due: string; done: boolean }[];
};
export type StudySummary = {
  version: 1; cycleId: string; cycleNumber: number; book: string; currentDay: number; days: DaySummary[];
};
const obj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const integer = (x: unknown, min: number, max: number): x is number => typeof x === 'number' && Number.isInteger(x) && x >= min && x <= max;
const date = (x: unknown): x is string => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(Date.parse(x)) && new Date(x).toISOString().slice(0,10) === x;
const status = (x: unknown): x is StudyStatus => ['pending','in_progress','completed','revisao_necessaria'].includes(x as string);
export function validSession(x: unknown): x is string { return typeof x === 'string' && /^[a-f0-9-]{36}$/i.test(x); }
export function isStudyMode(x: unknown): x is StudyMode {return x==='study'||x==='communication'||x==='review';}
// Canonicalize and whitelist fields before writing; don't persist arbitrary incoming properties.
export function parseSummary(raw: unknown): StudySummary {
  if (!obj(raw) || raw.version!==1 || typeof raw.cycleId!=='string' || !/^cycle-[A-Za-z0-9:._-]{1,95}$/.test(raw.cycleId) ||
      !integer(raw.cycleNumber,1,100000) || typeof raw.book!=='string' || !raw.book.trim() || raw.book.length>180 ||
      !integer(raw.currentDay,1,366) || !Array.isArray(raw.days) || raw.days.length<1 || raw.days.length>366) throw new Error('Resumo de estudo inválido.');
  const seen=new Set<number>();
  const days=raw.days.map((d:unknown):DaySummary=>{
    if(!obj(d)||!integer(d.day,1,366)||seen.has(d.day)||!integer(d.startPage,1,100000)||!integer(d.endPage,d.startPage,100000)||
       typeof d.read!=='boolean'||!obj(d.blocks)||!obj(d.completedOn)||!integer(d.cardsReviewed,0,10000)||!integer(d.recallAnswered,0,10000)||
       !Array.isArray(d.reviews)||d.reviews.length>10)throw new Error('Dia de estudo inválido.');
    seen.add(d.day);
    const blocks={} as Record<StudyBlock,StudyStatus>, completedOn:Partial<Record<StudyBlock,string>>={};
    for(const b of BLOCKS){const st=d.blocks[b],dt=d.completedOn[b];if(!status(st))throw new Error('Status inválido.');blocks[b]=st;if(dt!==undefined){if(!date(dt)||st!=='completed')throw new Error('Data de conclusão inválida.');completedOn[b]=dt;}}
    const reviews=d.reviews.map((r:unknown)=>{if(!obj(r)||!date(r.due)||typeof r.done!=='boolean')throw new Error('Revisão inválida.');return {due:r.due,done:r.done};});
    return {day:d.day,startPage:d.startPage,endPage:d.endPage,read:d.read,blocks,completedOn,cardsReviewed:d.cardsReviewed,recallAnswered:d.recallAnswered,reviews};
  }).sort((a,b)=>a.day-b.day);
  if(!seen.has(raw.currentDay))throw new Error('Dia atual não encontrado.');
  return {version:1,cycleId:raw.cycleId,cycleNumber:raw.cycleNumber,book:raw.book.trim(),currentDay:raw.currentDay,days};
}
export function summaryStats(s:StudySummary,today:string){
  return {prepared:s.days.length,completed:s.days.filter(d=>BLOCKS.every(b=>d.blocks[b]==='completed')).length,
    pages:s.days.filter(d=>d.read).reduce((n,d)=>n+d.endPage-d.startPage+1,0),
    cards:s.days.reduce((n,d)=>n+d.cardsReviewed,0), due:s.days.flatMap(d=>d.reviews).filter(r=>!r.done&&r.due<=today).length,
    todayBlocks:BLOCKS.filter(b=>s.days.some(d=>d.blocks[b]==='completed'&&d.completedOn[b]===today))};
}
export async function summaryFingerprint(summary:StudySummary) {
  const buffer=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(parseSummary(summary))));
  return Array.from(new Uint8Array(buffer),b=>b.toString(16).padStart(2,'0')).join('');
}

export function trustedBridgeMessage(event:{origin:string;source:unknown;data:unknown},expectedOrigin:string,expectedSource:unknown,nonce:string):boolean{
  return !!expectedSource && event.origin===expectedOrigin && event.source===expectedSource && obj(event.data) && event.data.session===nonce;
}
