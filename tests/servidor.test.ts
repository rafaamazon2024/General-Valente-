import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
const m = vi.hoisted(() => ({ docs: new Map<string, any>(), push: vi.fn(), google: vi.fn() }));
const ref = (path: string) => ({
  path,
  get: async () => ({ data: () => m.docs.get(path) }),
  set: async (v: any) => { m.docs.set(path, v); },
  create: async (v: any) => { if (m.docs.has(path)) throw Object.assign(new Error('existe'), { code: 6 }); m.docs.set(path, v); },
  update: async () => undefined,
  delete: async () => { m.docs.delete(path); },
});
const consulta = (col: string, campo: string, valor: unknown) => ({ get: async () => ({ docs: [...m.docs].filter(([k, v]) => k.startsWith(col + '/') && v[campo] === valor).map(([k, v]) => ({ id: k.split('/')[1], data: () => v, ref: ref(k) })) }) });
vi.mock('../api/_lib/db', () => ({ getDb: () => ({ doc: ref, collection: (c: string) => ({ doc: (id: string) => ref(`${c}/${id}`), where: (f: string, _: string, v: unknown) => consulta(c, f, v) }) }) }));
vi.mock('../api/_lib/admin', () => ({ getAdminApp: () => ({}), getServiceAccount: () => ({ client_email: 'app@teste.iam', private_key: 'x' }) }));
vi.mock('firebase-admin/auth', () => ({ getAuth: () => ({ verifyIdToken: async (t: string) => { if (!t.startsWith('sessao-')) throw new Error(); return { uid: t.slice(7) }; } }) }));
vi.mock('firebase-admin/messaging', () => ({ getMessaging: () => ({ sendEachForMulticast: m.push }) }));
vi.mock('google-auth-library', () => ({ JWT: class { request = m.google; } }));
import reminders from '../api/reminders';
import fechamento from '../api/send-daily-reminders';
import sheets from '../api/sheets';
import studyLink from '../api/study-link';
import studySync from '../api/study-sync';
import { agoraEmManaus, blocosParaAvisar, fechamentoDoDia } from '../api/_lib/lembretes';
import { ROTINA } from '../src/config/rotinaSeed';
import { missoesDoDia } from '../src/valente/areas';
import { idDaPlanilha } from '../src/valente/links';

async function chamar(h: any, token = '', body: any = {}, method = 'POST') {
  const r: any = { code: 0, body: null, headers: {} };
  const res: any = { setHeader: (k: string, v: string) => { r.headers[k] = v; }, status: (c: number) => { r.code = c; return res; }, json: (b: any) => { r.body = b; return res; }, end: () => res };
  await h({ method, headers: token ? { authorization: `Bearer ${token}` } : {}, body }, res);
  return r;
}
const PLANILHA = 'https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/edit?gid=0#gid=0';
beforeEach(() => {
  m.docs.clear();
  m.push.mockReset().mockImplementation(async ({ tokens }) => ({ successCount: tokens.length, responses: tokens.map(() => ({ success: true })) }));
  m.google.mockReset();
  vi.stubEnv('CRON_SECRET', 'segredo'); vi.stubEnv('FIREBASE_SERVICE_ACCOUNT_BASE64', 'x'); vi.stubEnv('SHEETS_ALLOWED_UIDS', 'rafa');
  vi.useRealTimers();
});

describe('avisos', () => {
  it('usa o relógio de Manaus', () => {
    expect(agoraEmManaus(new Date('2026-12-28T02:00:00Z'))).toEqual({ data: '2026-12-27', dia: 'SU', minuto: 22 * 60 });
    expect(agoraEmManaus(new Date('2026-12-28T04:00:00Z'))).toEqual({ data: '2026-12-28', dia: 'MO', minuto: 0 });
  });
  it('avisa só o bloco que está começando e ainda não foi feito', () => {
    const ids = (min: number, feitos: string[] = []) => blocosParaAvisar(ROTINA, 'MO', min, feitos).map((b) => b.id);
    expect(ids(4 * 60 + 55)).toEqual(['ritual_manha']);
    expect(ids(5 * 60 + 9)).toEqual(['ritual_manha']);
    expect(ids(5 * 60 + 10)).toEqual([]);
    expect(ids(5 * 60, ['ritual_manha'])).toEqual([]);
  });
  it('conta as mesmas missões do painel Hoje', () => {
    for (const dia of ['MO', 'TU', 'SA', 'SU'] as const) expect(fechamentoDoDia(ROTINA, dia, []).total).toBe(missoesDoDia(dia, ROTINA).length);
  });
  it('não repete o mesmo bloco e manda só data', async () => {
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-28T09:00:00Z')); // segunda, 05:00
    m.docs.set('users/rafa', { alerts_enabled: true, fcmTokens: ['a'] });
    expect((await chamar(reminders, 'segredo')).body.enviados).toBe(1);
    expect((await chamar(reminders, 'segredo')).body.enviados).toBe(0);
    expect(m.push).toHaveBeenCalledTimes(1);
    expect(m.push.mock.calls[0][0].notification).toBeUndefined();
    expect(m.push.mock.calls[0][0].data.title).toBe('05:00 · Ritual da manhã');
  });
  it('recusa agendador sem segredo, inclusive quando ele não está configurado', async () => {
    expect((await chamar(fechamento, 'errado')).code).toBe(401);
    vi.stubEnv('CRON_SECRET', '');
    expect((await chamar(fechamento, 'undefined')).code).toBe(401);
    expect(m.push).not.toHaveBeenCalled();
  });
  it('teste vai só para os aparelhos da própria conta', async () => {
    m.docs.set('users/rafa', { fcmTokens: ['meu'] }); m.docs.set('users/outro', { fcmTokens: ['dele'] });
    expect((await chamar(reminders, 'sessao-rafa')).code).toBe(200);
    expect(m.push.mock.calls[0][0].tokens).toEqual(['meu']);
    expect((await chamar(reminders, 'invalido')).code).toBe(401);
  });
});

describe('planilhas', () => {
  it('reconhece só links do Google Sheets', () => {
    expect(idDaPlanilha(PLANILHA)).toBe('1AbCdEfGhIjKlMnOpQrStUvWxYz012345');
    for (const ruim of ['', 'https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345', 'https://docs.google.com.golpe.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/edit']) expect(idDaPlanilha(ruim)).toBeNull();
  });
  it('lê a aba escolhida', async () => {
    m.google.mockResolvedValueOnce({ data: { properties: { title: 'Treinos' }, sheets: [{ properties: { title: 'Jan' } }, { properties: { title: "D'agua" } }, { properties: { title: 'x', hidden: true } }] } }).mockResolvedValueOnce({ data: { values: [['Dia'], ['1']] } });
    const r = await chamar(sheets, 'sessao-rafa', { url: PLANILHA, aba: "D'agua" });
    expect(r.body).toEqual({ titulo: 'Treinos', abas: ['Jan', "D'agua"], aba: "D'agua", linhas: [['Dia'], ['1']], cortada: false });
    expect(decodeURIComponent(m.google.mock.calls[1][0].url)).toContain("'D''agua'!A1:Z201");
  });
  it('bloqueia conta não liberada e explica como compartilhar', async () => {
    expect((await chamar(sheets, 'sessao-outro', { url: PLANILHA })).code).toBe(403);
    expect(m.google).not.toHaveBeenCalled();
    m.google.mockRejectedValueOnce({ response: { status: 403, data: {} } });
    expect((await chamar(sheets, 'sessao-rafa', { url: PLANILHA })).body.error).toContain('app@teste.iam');
  });
});

describe('Alta Performance direto', () => {
  const resumo = { version: 1, cycleId: 'cycle-t', cycleNumber: 2, currentDay: 1, book: 'Livro', days: [{ day: 1, startPage: 1, endPage: 9, read: true, blocks: { reading: 'pending', communication: 'pending', review: 'pending' }, completedOn: {}, cardsReviewed: 0, recallAnswered: 0, reviews: [] }] };
  it('guarda só o hash da chave e grava na conta certa, sem duplicar', async () => {
    const { chave } = (await chamar(studyLink, 'sessao-rafa')).body;
    expect(JSON.stringify([...m.docs])).not.toContain(chave);
    expect(m.docs.get(`study_links/${createHash('sha256').update(chave).digest('hex')}`).uid).toBe('rafa');
    expect((await chamar(studySync, chave, { ...resumo, uid: 'outro' })).code).toBe(200);
    expect((await chamar(studySync, chave, resumo)).code).toBe(200);
    const regs = [...m.docs].filter(([k]) => k.startsWith('records/'));
    expect(regs).toHaveLength(1);
    expect(regs[0][1]).toMatchObject({ uid: 'rafa', type: 'gv_ap_sync', data: { summary: resumo } });
  });
  it('recusa chave desconhecida e resumo inválido', async () => {
    expect((await chamar(studySync, 'a'.repeat(64), resumo)).code).toBe(401);
    expect((await chamar(studySync, 'a'.repeat(64), { version: 1 })).code).toBe(400);
    expect((await chamar(studySync, '', {}, 'OPTIONS')).code).toBe(204);
  });
  it('mantém no máximo 5 aparelhos conectados', async () => {
    for (let i = 0; i < 7; i++) await chamar(studyLink, 'sessao-rafa');
    expect([...m.docs.keys()].filter((k) => k.startsWith('study_links/'))).toHaveLength(5);
  });
});
