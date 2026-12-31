// El perfil listo para usar: carga los datos, pinta la tarjeta y abre el editor y el tutorial.
// Lo usan «Mi cuenta» (/cuenta) y la ventanita del panel de control. `ancho` (2.9.25): la versión a
// lo ancho de /cuenta en el PC, con el visor de widgets (PerfilAncho); si no, la estrecha.
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Loader2, AlertTriangle } from 'lucide-react';
import usePerfil from './usePerfil';
import TarjetaPerfil from './TarjetaPerfil';
import PerfilAncho from './PerfilAncho';
import EditorPerfil from './EditorPerfil';
import TutorialPerfil from './TutorialPerfil';
import './perfil.css';

// `api`: el de usePerfil si quien lo usa ya lo tiene (la ventanita del panel, que pinta la foto en su botón).
// `ctx` y `onGrande`: los del visor (solo `ancho`). `onFoto`: la foto lleva a la página entera (ventanita).
export default function PerfilCompleto({ portalFetch, api: apiFuera, resumen, onWidget, onDaily, onElegirServidor, avisar, avisos, compacto = false, ancho = false, ctx, onGrande, onFoto }) {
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
      {ancho ? (
        <PerfilAncho
          datos={datos} resumen={resumen} avisos={avisos} ctx={ctx} onGrande={onGrande}
          onEditar={(tab) => setEditor(tab || 'fotos')} onDaily={onDaily} onElegirServidor={onElegirServidor}
          onTutorial={() => setTutorial(true)}
        />
      ) : (
        <TarjetaPerfil
          datos={datos} resumen={resumen} compacto={compacto} avisos={avisos} onFoto={onFoto}
          onEditar={(tab) => setEditor(tab || 'fotos')} onWidget={onWidget} onDaily={onDaily} onElegirServidor={onElegirServidor}
          onTutorial={() => setTutorial(true)}
        />
      )}
      {/* En el <body>: dentro de la ventanita del panel (que se mueve con transform) un «fixed» quedaría atrapado. */}
      {editor && createPortal(
        <EditorPerfil datos={datos} pestanaInicial={editor} perfil={api} portalFetch={portalFetch} avisar={avisar} onCerrar={() => setEditor(null)} />,
        document.body,
      )}
      {verTutorial && !editor && createPortal(<TutorialPerfil raiz={raiz} onTerminar={terminarTutorial} />, document.body)}
    </div>
  );
}
