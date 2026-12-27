import { useState } from 'react';
import { useAuth } from '../../components/AuthContext';
import type { useFcm } from '../../hooks/useFcm';
import { Botao, Titulo } from './kit';

export function Avisos({ fcm }: { fcm: ReturnType<typeof useFcm> }) {
  const { user } = useAuth();
  const { suportado, ativo, ativar, desativar } = fcm;
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState('');
  const [erro, setErro] = useState('');
  async function fazer(acao: () => Promise<unknown>, ok: string) {
    setOcupado(true); setErro(''); setMsg('');
    try { await acao(); setMsg(ok); }
    catch (e) { setErro(e instanceof Error && !('code' in e) ? e.message : 'Não foi possível concluir. Verifique a conexão e tente de novo.'); }
    finally { setOcupado(false); }
  }
  async function testar() {
    const r = await fetch('/api/reminders', { method: 'POST', headers: { Authorization: `Bearer ${await user!.getIdToken()}` } });
    const corpo = await r.json().catch(() => null);
    if (!r.ok) throw new Error(corpo?.error || 'O servidor de avisos não respondeu.');
  }
  return <section className="painel p-4 space-y-3">
    <Titulo extra={<span className="text-sm" style={{ color: ativo ? 'var(--color-ok)' : 'var(--color-mute)' }}>{ativo ? 'Ativos' : 'Desativados'}</span>}>Avisos neste aparelho</Titulo>
    <p className="text-sm text-mute">Um aviso no começo de cada bloco da sua agenda e o fechamento do dia por volta das 22h.</p>
    {suportado === false ? <p className="text-sm text-warn">Este navegador não aceita avisos. No celular, abra pelo Chrome.</p>
      : <div className="flex flex-wrap gap-2">
        {ativo ? <>
          <Botao disabled={ocupado} onClick={() => void fazer(testar, 'Aviso de teste enviado.')}>Enviar teste</Botao>
          <Botao disabled={ocupado} onClick={() => void fazer(desativar, 'Avisos desativados neste aparelho.')}>Desativar</Botao>
        </> : <Botao variante="primario" disabled={ocupado || suportado === null} onClick={() => void fazer(ativar, 'Avisos ativados neste aparelho.')}>Ativar avisos</Botao>}
      </div>}
    {msg && <p role="status" className="text-sm text-ok">{msg}</p>}
    {erro && <p role="alert" className="text-sm text-bad">{erro}</p>}
  </section>;
}
