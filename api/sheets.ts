import type { VercelRequest, VercelResponse } from '@vercel/node';
import { JWT } from 'google-auth-library';
import { getServiceAccount } from './_lib/admin.js';
import { uidDaSessao } from './_lib/auth.js';
import { idDaPlanilha } from '../src/valente/links.js';

export const config = { maxDuration: 30 };
const API = 'https://sheets.googleapis.com/v4/spreadsheets';
const LINHAS = 200;

// Leitura de planilhas privadas compartilhadas com o e-mail de serviço do app.
// SHEETS_ALLOWED_UIDS limita quem lê: o cadastro do app é aberto, e sem isso qualquer conta
// que descobrisse o link leria uma planilha compartilhada com o app.
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
  if (!process.env.FIREBASE_SERVICE_ACCOUNT_BASE64) return res.status(503).json({ error: 'A leitura de planilhas ainda não está configurada na Vercel. O link continua abrindo normalmente.' });
  const uid = await uidDaSessao(req);
  if (!uid) return res.status(401).json({ error: 'Sua sessão expirou. Entre novamente.' });
  const liberados = (process.env.SHEETS_ALLOWED_UIDS || '').split(',').map((x) => x.trim()).filter(Boolean);
  if (!liberados.includes(uid)) return res.status(403).json({ error: `Conta ainda não liberada para ler planilhas. Na Vercel, coloque este código em SHEETS_ALLOWED_UIDS: ${uid}` });

  const { url, aba } = req.body || {};
  const id = typeof url === 'string' ? idDaPlanilha(url) : null;
  if (!id || (aba !== undefined && (typeof aba !== 'string' || aba.length > 200))) return res.status(400).json({ error: 'Este link não é de uma planilha do Google Sheets.' });

  let email = '';
  try {
    const conta = getServiceAccount();
    email = conta.client_email;
    const google = new JWT({ email, key: conta.private_key, scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'] });
    const meta = await google.request<any>({ url: `${API}/${id}?fields=properties.title,sheets.properties(title,hidden)` });
    const abas: string[] = (meta.data.sheets || []).filter((s: any) => !s.properties.hidden).map((s: any) => s.properties.title);
    const escolhida = abas.includes(aba) ? aba : abas[0];
    if (!escolhida) return res.status(404).json({ error: 'Esta planilha não tem nenhuma aba visível.' });
    // Uma linha a mais que o limite, só para saber se sobrou conteúdo.
    const faixa = encodeURIComponent(`'${escolhida.replace(/'/g, "''")}'!A1:Z${LINHAS + 1}`);
    const dados = await google.request<any>({ url: `${API}/${id}/values/${faixa}?valueRenderOption=FORMATTED_VALUE` });
    const linhas: string[][] = dados.data.values || [];
    return res.status(200).json({ titulo: meta.data.properties.title, abas, aba: escolhida, linhas: linhas.slice(0, LINHAS), cortada: linhas.length > LINHAS });
  } catch (e: any) {
    const status = Number(e?.response?.status || e?.status);
    if (JSON.stringify(e?.response?.data || '').includes('SERVICE_DISABLED')) return res.status(503).json({ error: 'Ative a Google Sheets API no projeto do Firebase para ler planilhas.' });
    if (status === 403 || status === 404) return res.status(403).json({ error: `Sem acesso a esta planilha. No Google Sheets, toque em Compartilhar e adicione como Leitor: ${email}` });
    console.error('Leitura de planilha falhou:', status || e?.message);
    return res.status(502).json({ error: 'O Google Sheets não respondeu. Tente de novo em instantes.' });
  }
}
