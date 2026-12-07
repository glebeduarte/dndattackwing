import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { StoreProvider } from './store';

const Builder = lazy(() => import('./pages/Builder').then((m) => ({ default: m.Builder })));
const CardReaderPage = lazy(() => import('./pages/CardReader').then((m) => ({ default: m.CardReaderPage })));
const RulesPage = lazy(() => import('./pages/rules/Rules').then((m) => ({ default: m.RulesPage })));
const Generator = lazy(() => import('./pages/Generator').then((m) => ({ default: m.Generator })));
const AdventurePage = lazy(() => import('./pages/Adventures').then((m) => ({ default: m.AdventurePage })));
const AdventuresPage = lazy(() => import('./pages/Adventures').then((m) => ({ default: m.AdventuresPage })));
const CardPage = lazy(() => import('./pages/Other').then((m) => ({ default: m.CardPage })));
const LinkRoute = lazy(() => import('./pages/Other').then((m) => ({ default: m.LinkRoute })));
const SavedPage = lazy(() => import('./pages/Other').then((m) => ({ default: m.SavedPage })));
const ArenaPage = lazy(() => import('./pages/Game').then((m) => ({ default: () => <m.GamePage arena /> })));
const CollectionsPage = lazy(() => import('./pages/Collections').then((m) => ({ default: m.CollectionsPage })));
const DamagePage = lazy(() => import('./pages/Damage').then((m) => ({ default: m.DamagePage })));

/** O jogo contra a IA mora na Arena; /jogar segue funcionando para links antigos. */
function ToArena() {
  const { search } = useLocation();
  return <Navigate to={`/arena${search}`} replace />;
}

/* Tudo menos a capa: carrega sob demanda, com o catálogo e o estado da legião. */
export default function AppRoutes() {
  return (
    <StoreProvider>
        <Suspense fallback={<div className="route-loading" aria-busy="true" />}>
        <Routes>
          <Route path="/construtor" element={<Builder />} />
          <Route path="/creatures" element={<Builder />} />
          <Route path="/upgrades" element={<Builder />} />
          <Route path="/gerador" element={<Generator />} />
          <Route path="/leitor" element={<CardReaderPage />} />
          <Route path="/colecoes" element={<CollectionsPage />} />
          <Route path="/jogar" element={<ToArena />} />
          <Route path="/arena" element={<ArenaPage />} />
          <Route path="/dano" element={<DamagePage />} />
          <Route path="/regras" element={<RulesPage />} />
          <Route path="/aventuras" element={<AdventuresPage />} />
          <Route path="/aventuras/:slug" element={<AdventurePage />} />
          <Route path="/legioes" element={<SavedPage />} />
          <Route path="/link/:code" element={<LinkRoute />} />
          <Route path="/card/creature/:id" element={<CardPage kind="creature" />} />
          <Route path="/card/upgrade/:id" element={<CardPage kind="upgrade" />} />
          <Route path="/creature/:id" element={<CardPage kind="creature" />} />
          <Route path="/upgrade/:id" element={<CardPage kind="upgrade" />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
    </StoreProvider>
  );
}
