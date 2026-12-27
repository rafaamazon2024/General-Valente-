import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  db, collection, doc, query, where, onSnapshot, setDoc, arrayUnion, arrayRemove, writeBatch,
  handleFirestoreError, OperationType,
} from '../firebase';
import { useAuth } from '../components/AuthContext';
import { dateStr, todayStr } from '../utils/date';
import { AREAS, missoesDoDia, type AreaId } from './areas';
import { REGRAS, areaDaChave, praticaDaArea, praticasDoDia, vinculos } from './praticas';
import { chaveSemana, ciclosEncerrados, diaDe, execucaoDatas, inicioVigente, semanasDoCiclo } from './calc';
import { mudancaDaEtapa } from './etapas';
import type { Planilha } from './links';
import type { BlocoRotina } from '../config/rotinaSeed';

// ---------- Tipos ----------

export interface LogDia {
  feitos: string[];
  iniciados: string[];
  adiados: string[];
  /** Prática registrada dentro das áreas, de 0 a 1. Calculada, não gravada. */
  pratica?: Partial<Record<AreaId, number>>;
}

export interface Big3Item {
  id: string;
  titulo: string;
  progresso: number; // 0-100
}

export interface Revisao {
  destaques: string;
  deuCerto: string;
  deuErrado: string;
  licoes: string;
  big3Proxima: string[];
  criadaEm: string;
}

export interface Refeicao {
  id: string;
  nome: string;
  kcal: number;
}

export interface MetricasDia {
  valores: Record<string, number | boolean>;
  refeicoes: Refeicao[];
}

export interface CicloEncerrado {
  inicio: string;
  fim: string;
  big3: Record<string, Big3Item[]>;
  revisoes: Record<string, Revisao>;
}

export interface ConfigValente {
  rotina?: BlocoRotina[];
  metaKcal?: number;
  /** Início do ciclo em andamento (já considerando a renovação automática). */
  ciclo_inicio: string;
  /** Primeiro início já usado; mantém o histórico quando a data muda no Perfil. */
  ciclo_primeiro?: string;
  ciclosAnteriores?: CicloEncerrado[];
  /** Link do Spotify por etapa ou missão. */
  musicas?: Record<string, string>;
  planilhas?: Planilha[];
  /** Missões do dia mínimo. */
  essenciais?: string[];
  metas: Partial<Record<AreaId, string>>;
  big3: Record<string, Big3Item[]>;
  revisoes: Record<string, Revisao>;
  livro?: { titulo: string; total: number; atual: number };
  memoria40?: { inicio: string; foco: string };
}

export type EstadoMissao = 'pendente' | 'iniciada' | 'adiada' | 'feita';

function segundaDaSemana(d: Date): string {
  const x = new Date(d);
  const dow = (x.getDay() + 6) % 7; // segunda = 0
  x.setDate(x.getDate() - dow);
  return dateStr(x);
}

// ---------- Contexto ----------

interface ValenteCtx {
  erro: string;
  /** Confirmação curta do que acabou de ser marcado. */
  aviso: string;
  carregando: boolean;
  logs: Record<string, LogDia>;
  metricas: Record<string, MetricasDia>;
  config: ConfigValente;
  hoje: string;
  estadoMissao: (id: string, date?: string) => EstadoMissao;
  mudarMissao: (id: string, acao: 'concluir' | 'iniciar' | 'adiar' | 'reabrir', date?: string) => Promise<void>;
  mudarEtapa: (missaoId: string, etapaIds: string[], etapaId: string) => Promise<void>;
  setMetrica: (date: string, key: string, valor: number | boolean) => Promise<void>;
  addRefeicao: (date: string, nome: string, kcal: number, atuais: Refeicao[]) => Promise<void>;
  removeRefeicao: (date: string, id: string, atuais: Refeicao[]) => Promise<void>;
  salvarConfig: (parcial: Record<string, unknown>) => Promise<void>;
}

export const Ctx = createContext<ValenteCtx | null>(null);
export type { ValenteCtx };

export function useValente(): ValenteCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useValente fora do ValenteProvider');
  return c;
}

export function ValenteProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [logsBrutos, setLogs] = useState<Record<string, LogDia>>({});
  const [erro, setErro] = useState('');
  const [metricasBrutas, setMetricas] = useState<Record<string, MetricasDia>>({});
  const [configRaw, setConfigRaw] = useState<Partial<ConfigValente> | null>(null);
  const [rotina, setRotina] = useState<BlocoRotina[] | undefined>();
  const [prontos, setProntos] = useState({ logs: false, metricas: false, config: false, rotina: false });
  const [hoje, setHoje] = useState(todayStr);
  useEffect(() => { const timer = setInterval(() => setHoje(todayStr()), 30000); return () => clearInterval(timer); }, []);

  useEffect(() => {
    if (!user) return;
    setErro(''); setLogs({}); setMetricas({}); setConfigRaw(null);
    setRotina(undefined); setProntos({ logs: false, metricas: false, config: false, rotina: false });
    const uid = user.uid;
    const marca = (k: 'logs' | 'metricas' | 'config' | 'rotina') => setProntos((p) => ({ ...p, [k]: true }));

    const u1 = onSnapshot(
      query(collection(db, 'rotina_logs'), where('uid', '==', uid)),
      (snap) => {
        const out: Record<string, LogDia> = {};
        snap.docs.forEach((d) => {
          const x = d.data() as any;
          if (!x.date) return;
          out[x.date] = {
            feitos: x.blocos_feitos || [],
            iniciados: x.blocos_iniciados || [],
            adiados: x.blocos_adiados || [],
          };
        });
        setLogs(out);
        marca('logs');
      },
      (err) => { setErro('Não foi possível carregar os checks da rotina. Verifique sua conexão e permissões.'); handleFirestoreError(err, OperationType.LIST, 'rotina_logs'); marca('logs'); },
    );

    const u2 = onSnapshot(
      query(collection(db, 'valente_metricas'), where('uid', '==', uid)),
      (snap) => {
        const out: Record<string, MetricasDia> = {};
        snap.docs.forEach((d) => {
          const x = d.data() as any;
          if (!x.date) return;
          out[x.date] = { valores: x.valores || {}, refeicoes: x.refeicoes || [] };
        });
        setMetricas(out);
        marca('metricas');
      },
      (err) => { setErro('Não foi possível carregar seus indicadores. Verifique sua conexão e permissões.'); handleFirestoreError(err, OperationType.LIST, 'valente_metricas'); marca('metricas'); },
    );

    const u3 = onSnapshot(
      doc(db, 'valente_config', uid),
      (snap) => {
        setConfigRaw(snap.exists() ? (snap.data() as Partial<ConfigValente>) : {});
        marca('config');
      },
      (err) => { setErro('Não foi possível carregar as metas da conta. Recarregue antes de editar.'); handleFirestoreError(err, OperationType.GET, `valente_config/${uid}`); marca('config'); },
    );

    const u4 = onSnapshot(doc(db, 'rotina_config', uid), snap => { const b = snap.data()?.blocos; setRotina(Array.isArray(b) ? b : undefined); marca('rotina'); }, () => { setErro('Não foi possível carregar a agenda personalizada. Recarregue antes de editar.'); marca('rotina'); });
    return () => { u1(); u2(); u3(); u4(); };
  }, [user]);

  // Ler a conta não cria nem substitui um ciclo. O início é salvo explicitamente no Perfil.

  // A renovação após 12 semanas é calculada, não gravada: o histórico continua nas datas originais.
  const config: ConfigValente = useMemo(() => {
    const base = configRaw?.ciclo_inicio || segundaDaSemana(new Date());
    const inicio = inicioVigente(base, hoje);
    const primeiro = configRaw?.ciclo_primeiro || base;
    return {
    rotina,
    ciclo_inicio: inicio,
    ciclo_primeiro: primeiro,
    ciclosAnteriores: [...ciclosEncerrados(primeiro, base), ...ciclosEncerrados(base, inicio)].map((c) => ({
      ...c,
      big3: semanasDoCiclo(configRaw?.big3, c.inicio, primeiro, c.fim),
      revisoes: semanasDoCiclo(configRaw?.revisoes, c.inicio, primeiro, c.fim),
    })),
    musicas: configRaw?.musicas || {},
    planilhas: configRaw?.planilhas || [],
    essenciais: configRaw?.essenciais,
    metas: configRaw?.metas || {},
    big3: semanasDoCiclo(configRaw?.big3, inicio, primeiro),
    revisoes: semanasDoCiclo(configRaw?.revisoes, inicio, primeiro),
    livro: configRaw?.livro,
    memoria40: configRaw?.memoria40,
    metaKcal: configRaw?.metaKcal,
    };
  }, [configRaw, rotina, hoje]);

  // Etapa do ritual e indicador são o mesmo check: concluir um lado aparece no outro.
  const metricas = useMemo(() => {
    const out = { ...metricasBrutas };
    for (const [data, log] of Object.entries(logsBrutos)) {
      if (!log.feitos.length) continue;
      for (const v of vinculos(missoesDoDia(diaDe(data), rotina))) {
        if (!log.feitos.includes(v.missaoId) && !log.feitos.includes(v.etapaId)) continue;
        const dia = out[data] || { valores: {}, refeicoes: [] };
        out[data] = { ...dia, valores: { ...dia.valores, [v.chave]: true } };
      }
    }
    return out;
  }, [metricasBrutas, logsBrutos, rotina]);

  const logs = useMemo(() => {
    const out: Record<string, LogDia> = { ...logsBrutos };
    for (const [data, m] of Object.entries(metricas)) {
      const pratica = praticasDoDia(m);
      if (Object.keys(pratica).length) out[data] = { ...(out[data] || { feitos: [], iniciados: [], adiados: [] }), pratica };
    }
    return out;
  }, [logsBrutos, metricas]);

  // Confirma na tela o efeito de cada marcação: quanto a área andou hoje.
  const [aviso, setAviso] = useState('');
  const acao = useRef('');
  const antes = useRef<Record<string, number | null>>({});
  useEffect(() => {
    const agora = Object.fromEntries(AREAS.map((a) => [a.id, execucaoDatas([hoje], logs, hoje, a.id, rotina).pct]));
    const mudou = AREAS.filter((a) => (agora[a.id] ?? 0) !== (antes.current[a.id] ?? 0));
    antes.current = agora;
    if (!acao.current) return;
    setAviso(mudou.length ? mudou.map((a) => `${a.nome}: ${agora[a.id] ?? 0}% hoje`).join(' · ') : acao.current);
    acao.current = '';
  }, [logs, metricas, hoje, rotina]);
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(''), 3000); return () => clearTimeout(t); }, [aviso]);

  const estadoMissao = useCallback((id: string, date: string = hoje): EstadoMissao => {
    const l = logs[date];
    if (!l) return 'pendente';
    if (l.feitos.includes(id)) return 'feita';
    if (l.iniciados.includes(id)) return 'iniciada';
    if (l.adiados.includes(id)) return 'adiada';
    return 'pendente';
  }, [logs, hoje]);

  const escreverMetricas = useCallback(async (date: string, dados: Record<string, unknown>) => {
    if (!user) return;
    try {
      await setDoc(
        doc(db, 'valente_metricas', `${user.uid}_${date}`),
        { uid: user.uid, date, updated_at: new Date().toISOString(), ...dados },
        { merge: true },
      );
    } catch (e) {
      setErro('Não foi possível salvar o indicador. Tente novamente.');
      handleFirestoreError(e, OperationType.UPDATE, `valente_metricas/${user.uid}_${date}`);
    }
  }, [user]);

  const mudarMissao = useCallback(async (id: string, acaoMissao: 'concluir' | 'iniciar' | 'adiar' | 'reabrir', date: string = hoje) => {
    if (!user) return;
    const campos: Record<string, unknown> = { uid: user.uid, date, updated_at: new Date().toISOString() };
    // Reabrir a missão também limpa as etapas dela (ids "missao:etapa").
    const etapas = acaoMissao === 'reabrir' ? (logs[date]?.feitos || []).filter((f) => f.startsWith(`${id}:`)) : [];
    const feitos = acaoMissao === 'concluir' ? arrayUnion(id) : arrayRemove(id, ...etapas);
    const iniciados = acaoMissao === 'iniciar' ? arrayUnion(id) : arrayRemove(id);
    const adiados = acaoMissao === 'adiar' ? arrayUnion(id) : arrayRemove(id);
    campos.blocos_feitos = feitos;
    campos.blocos_iniciados = iniciados;
    campos.blocos_adiados = adiados;
    if (date === hoje) acao.current = acao.current || 'Salvo';
    try {
      // Reabrir o ritual também desmarca os indicadores ligados às etapas dele.
      const ligados = acaoMissao === 'reabrir' ? vinculos(missoesDoDia(diaDe(date), rotina)).filter((v) => v.missaoId === id) : [];
      if (ligados.length) await escreverMetricas(date, { valores: Object.fromEntries(ligados.map((v) => [v.chave, false])) });
      await setDoc(doc(db, 'rotina_logs', `${user.uid}_${date}`), campos, { merge: true });
    } catch (e) {
      setErro('Não foi possível salvar o check. Tente novamente.');
      handleFirestoreError(e, OperationType.UPDATE, `rotina_logs/${user.uid}_${date}`);
      throw e;
    }
  }, [user, hoje, logs, rotina, escreverMetricas]);

  const mudarEtapa = useCallback(async (missaoId: string, etapaIds: string[], etapaId: string) => {
    if (!user) return;
    const { marcar, desmarcar } = mudancaDaEtapa(logs[hoje]?.feitos || [], missaoId, etapaIds, etapaId);
    const ref = doc(db, 'rotina_logs', `${user.uid}_${hoje}`);
    const base = { uid: user.uid, date: hoje, updated_at: new Date().toISOString() };
    try {
      const lote = writeBatch(db);
      if (marcar.length) lote.set(ref, { ...base, blocos_feitos: arrayUnion(...marcar) }, { merge: true });
      if (desmarcar.length) lote.set(ref, { ...base, blocos_feitos: arrayRemove(...desmarcar) }, { merge: true });
      const ligados = vinculos(missoesDoDia(diaDe(hoje), rotina)).filter((v) => marcar.includes(v.etapaId) || desmarcar.includes(v.etapaId));
      if (ligados.length) lote.set(doc(db, 'valente_metricas', `${user.uid}_${hoje}`), { uid: user.uid, date: hoje, valores: Object.fromEntries(ligados.map((v) => [v.chave, marcar.includes(v.etapaId)])) }, { merge: true });
      acao.current = 'Etapa salva';
      if (marcar.includes(missaoId)) lote.set(ref, { ...base, blocos_iniciados: arrayRemove(missaoId), blocos_adiados: arrayRemove(missaoId) }, { merge: true });
      await lote.commit();
    } catch (e) {
      setErro('Não foi possível salvar a etapa. Tente novamente.');
      handleFirestoreError(e, OperationType.UPDATE, `rotina_logs/${user.uid}_${hoje}`);
    }
  }, [user, hoje, logs, rotina]);

  /** Fecha ou reabre a missão da agenda quando a prática da área enche ou deixa de estar cheia. */
  const acompanharMissao = useCallback(async (date: string, area: AreaId, novo: MetricasDia) => {
    if (date !== hoje) return;
    const cheia = praticaDaArea(area, novo) >= 1;
    if (cheia === praticaDaArea(area, metricas[date]) >= 1) return;
    const previstas = missoesDoDia(diaDe(date), rotina).map((m) => m.id);
    const missao = REGRAS[area].missoes.find((id) => previstas.includes(id));
    if (missao && (logs[date]?.feitos.includes(missao) || false) !== cheia) await mudarMissao(missao, cheia ? 'concluir' : 'reabrir', date);
  }, [hoje, metricas, logs, rotina, mudarMissao]);

  const setMetrica = useCallback(async (date: string, key: string, valor: number | boolean) => {
    const dia = metricas[date] || { valores: {}, refeicoes: [] };
    // Indicador que é etapa do ritual: marca a etapa, que grava os dois lados.
    const v = date === hoje ? vinculos(missoesDoDia(diaDe(date), rotina)).find((x) => x.chave === key) : undefined;
    if (v) {
      const feitos = logs[date]?.feitos || [];
      if ((feitos.includes(v.missaoId) || feitos.includes(v.etapaId)) !== Boolean(valor)) return mudarEtapa(v.missaoId, v.etapaIds, v.etapaId);
    }
    acao.current = 'Salvo';
    await escreverMetricas(date, { valores: { [key]: valor } });
    const area = areaDaChave(key);
    if (area) await acompanharMissao(date, area, { ...dia, valores: { ...dia.valores, [key]: valor } });
  }, [metricas, logs, hoje, rotina, escreverMetricas, mudarEtapa, acompanharMissao]);

  const addRefeicao = useCallback(async (date: string, nome: string, kcal: number, atuais: Refeicao[]) => {
    const nova = { id: crypto.randomUUID(), nome, kcal };
    acao.current = 'Refeição salva';
    await escreverMetricas(date, { refeicoes: arrayUnion(nova) });
    await acompanharMissao(date, 'alimentacao', { valores: metricas[date]?.valores || {}, refeicoes: [...atuais, nova] });
  }, [escreverMetricas, acompanharMissao, metricas]);

  const removeRefeicao = useCallback(async (date: string, id: string, atuais: Refeicao[]) => {
    acao.current = 'Refeição removida';
    await escreverMetricas(date, { refeicoes: arrayRemove(...atuais.filter((r) => r.id === id)) });
    await acompanharMissao(date, 'alimentacao', { valores: metricas[date]?.valores || {}, refeicoes: atuais.filter((r) => r.id !== id) });
  }, [escreverMetricas, acompanharMissao, metricas]);

  const salvarConfig = useCallback(async (parcial: Record<string, unknown>) => {
    if (!user) return;
    if (configRaw === null) { setErro('A configuração ainda não foi carregada. Recarregue antes de editar.'); return; }
    const dados = { ...parcial };
    // As telas falam em semana "1".."12"; no banco cada ciclo tem suas próprias chaves.
    for (const campo of ['big3', 'revisoes']) {
      if (dados[campo]) dados[campo] = Object.fromEntries(Object.entries(dados[campo] as object).map(([n, v]) => [chaveSemana(config.ciclo_inicio, Number(n)), v]));
    }
    if (dados.ciclo_inicio && configRaw.ciclo_inicio && !configRaw.ciclo_primeiro) dados.ciclo_primeiro = configRaw.ciclo_inicio;
    try {
      await setDoc(
        doc(db, 'valente_config', user.uid),
        { uid: user.uid, updated_at: new Date().toISOString(), ...dados },
        { merge: true },
      );
    } catch (e) {
      setErro('Não foi possível salvar suas configurações. Tente novamente.');
      handleFirestoreError(e, OperationType.UPDATE, `valente_config/${user.uid}`);
    }
  }, [user, configRaw, config.ciclo_inicio]);

  const value: ValenteCtx = {
    erro, aviso,
    carregando: !(prontos.logs && prontos.metricas && prontos.config && prontos.rotina),
    logs, metricas, config, hoje,
    estadoMissao, mudarMissao, mudarEtapa, setMetrica, addRefeicao, removeRefeicao, salvarConfig,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
