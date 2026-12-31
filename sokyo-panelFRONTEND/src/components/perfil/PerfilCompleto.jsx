// El perfil listo para usar: carga los datos, pinta la tarjeta y abre el editor y el tutorial.
// Lo usan «Mi cuenta» (/cuenta, página propia en el móvil) y la ventanita del panel de control (PC).
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Loader2, AlertTriangle } from 'lucide-react';
import usePerfil from './usePerfil';
import TarjetaPerfil from './TarjetaPerfil';
import EditorPerfil from './EditorPerfil';
import TutorialPerfil from './TutorialPerfil';
import './perfil.css';

// `api`: el de usePerfil si quien lo usa ya lo tiene (la ventanita del panel, que pinta la foto en su botón).
export default function PerfilCompleto({ portalFetch, api: apiFuera, resumen, onWidget, onDaily, onElegirServidor, avisar, avisos, compacto = false }) {
  const { t } = useTranslation();
  const propio = usePerfil(apiFuera ? null : portalFetch);
  const api = apiFuera || propio;
  const [editor, setEditor] = useState(null); // pestaña abierta o null
  const [tutorial, setTutorial] = useState(null); // null: lo decide el perfil (la primera vez)
  const raiz = useRef(null);
  const { datos } = api;

  if (!datos) {
    return (
      <div className="pf pf-hoja grid min-h-[320px] place-items-center p-6 text-center">
        {api.error ? (
          <div className="flex flex-col items-center gap-2 text-[#3d355e]">
            <AlertTriangle size={22} />
            <p className="text-sm">{t('perfil.errorCargar')}</p>
            <button type="button" onClick={api.recargar} className="pf-boton pf-foco">{t('portal.login.retry')}</button>
          </div>
        ) : <Loader2 size={26} className="animate-spin text-[#9b87e0]" aria-label={t('perfil.cargando')} />}
      </div>
    );
  }

  const verTutorial = tutorial ?? !datos.perfil.tutorialVisto;
  const terminarTutorial = () => {
    setTutorial(false);
    if (!datos.perfil.tutorialVisto) api.guardar({ tutorialVisto: true });
  };

  return (
    <div ref={raiz}>
      <TarjetaPerfil
        datos={datos} resumen={resumen} compacto={compacto} avisos={avisos}
        onEditar={(tab) => setEditor(tab || 'fotos')} onWidget={onWidget} onDaily={onDaily} onElegirServidor={onElegirServidor}
        onTutorial={() => setTutorial(true)}
      />
      {/* En el <body>: dentro de la ventanita del panel (que se mueve con transform) un «fixed» quedaría atrapado. */}
      {editor && createPortal(
        <EditorPerfil datos={datos} pestanaInicial={editor} perfil={api} portalFetch={portalFetch} avisar={avisar} onCerrar={() => setEditor(null)} />,
        document.body,
      )}
      {verTutorial && !editor && createPortal(<TutorialPerfil raiz={raiz} onTerminar={terminarTutorial} />, document.body)}
    </div>
  );
}
