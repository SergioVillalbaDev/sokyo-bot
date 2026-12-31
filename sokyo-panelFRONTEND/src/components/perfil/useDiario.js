// Recompensa diaria del perfil: si se puede reclamar ya, cuánto falta y el «reclamando…».
// Lo usan la tarjeta estrecha (móvil y ventanita) y la ancha (PC).
import { useEffect, useState } from 'react';

export default function useDiario(resumen, onDaily) {
  const [reclamando, setReclamando] = useState(false);
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setAhora(Date.now()), 30000); return () => clearInterval(id); }, []);
  const daily = resumen?.daily || {};
  const espera = daily.proximo ? new Date(daily.proximo).getTime() - ahora : 0;
  const disponible = !!daily.disponible || espera <= 0;
  const reclamar = async () => { setReclamando(true); try { await onDaily?.(); } finally { setReclamando(false); } };
  const bloqueado = !resumen || !disponible || reclamando || !resumen.servidorOro;
  return { espera, disponible, reclamando, reclamar, bloqueado };
}
