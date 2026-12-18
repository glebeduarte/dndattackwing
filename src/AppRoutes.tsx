import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes, useLocation } from './ui/router';
import { StoreProvider } from './store';
import { routePath as P } from './i18n/t';

const Builder = lazy(() => import('./pages/Builder').then((m) => ({ default: m.Builder })));
const RulesPage = lazy(() => import('./pages/rules/Rules').then((m) => ({ default: m.RulesPage })));
const TutorialPage = lazy(() => import('./pages/rules/Tutorial').then((m) => ({ default: m.TutorialPage })));
const Generator = lazy(() => import('./pages/Generator').then((m) => ({ default: m.Generator })));
const AdventurePage = lazy(() => import('./pages/Adventures').then((m) => ({ default: m.AdventurePage })));
const OpPage = lazy(() => import('./pages/OrganizedPlay').then((m) => ({ default: m.OpPage })));
const AdventuresPage = lazy(() => import('./pages/Adventures').then((m) => ({ default: m.AdventuresPage })));
const CardPage = lazy(() => import('./pages/Other').then((m) => ({ default: m.CardPage })));
const LinkRoute = lazy(() => import('./pages/Other').then((m) => ({ default: m.LinkRoute })));
const SavedPage = lazy(() => import('./pages/Other').then((m) => ({ default: m.SavedPage })));
const ArenaPage = lazy(() => import('./pages/Game').then((m) => ({ default: () => <m.GamePage arena /> })));
const CollectionsPage = lazy(() => import('./pages/Collections').then((m) => ({ default: m.CollectionsPage })));
const AccountPage = lazy(() => import('./pages/Account').then((m) => ({ default: m.AccountPage })));
const ResetPasswordPage = lazy(() => import('./pages/Account').then((m) => ({ default: m.ResetPasswordPage })));
const HistoryPage = lazy(() => import('./pages/Account').then((m) => ({ default: m.HistoryPage })));
const DamagePage = lazy(() => import('./pages/Damage').then((m) => ({ default: m.DamagePage })));

/** O jogo contra a IA mora na Arena; /jogar segue funcionando para links antigos. */
/** O tutorial morava em /regras/tutorial; o endereço antigo leva para /aprender, mantendo o passo. */
function ToLearn() {
  const { hash } = useLocation();
  return <Navigate to={`/aprender${hash}`} replace />;
}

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
          <Route path={P("/construtor")} element={<Builder />} />
          <Route path={P("/creatures")} element={<Builder />} />
          <Route path={P("/upgrades")} element={<Builder />} />
          <Route path={P("/gerador")} element={<Generator />} />
          {/* Leitor de cartas fora do ar até haver banco de dados. */}
          <Route path={P("/leitor")} element={<Navigate to="/" replace />} />
          <Route path={P("/colecoes")} element={<CollectionsPage />} />
          <Route path={P("/jogar")} element={<ToArena />} />
          <Route path={P("/arena")} element={<ArenaPage />} />
          <Route path={P("/dano")} element={<DamagePage />} />
          <Route path={P("/regras")} element={<RulesPage />} />
          <Route path={P("/regras/tutorial")} element={<ToLearn />} />
          <Route path={P("/aprender")} element={<TutorialPage />} />
          <Route path={P("/aventuras")} element={<AdventuresPage />} />
          <Route path={P("/aventuras/op/:slug")} element={<OpPage />} />
          <Route path={P("/aventuras/:slug")} element={<AdventurePage />} />
          <Route path={P("/legioes")} element={<SavedPage />} />
          <Route path={P("/conta")} element={<AccountPage />} />
          <Route path={P("/redefinir-senha")} element={<ResetPasswordPage />} />
          <Route path={P("/historico")} element={<HistoryPage />} />
          <Route path={P("/link/:code")} element={<LinkRoute />} />
          <Route path={P("/card/creature/:id")} element={<CardPage kind="creature" />} />
          <Route path={P("/card/upgrade/:id")} element={<CardPage kind="upgrade" />} />
          <Route path={P("/creature/:id")} element={<CardPage kind="creature" />} />
          <Route path={P("/upgrade/:id")} element={<CardPage kind="upgrade" />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
    </StoreProvider>
  );
}
