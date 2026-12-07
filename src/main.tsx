import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { isEn } from './i18n/t';

if (isEn) document.documentElement.lang = 'en';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Analytics } from '@vercel/analytics/react';
import { Home } from './pages/Home';
import './styles.css';
import './arena-mobile.css';

const AppRoutes = lazy(() => import('./AppRoutes'));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter basename={isEn ? '/en' : undefined}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="*" element={<Suspense fallback={<div className="route-loading" aria-busy="true" />}><AppRoutes /></Suspense>} />
      </Routes>
      <Analytics />
    </BrowserRouter>
  </StrictMode>,
);

// Menus suspensos feitos com <details> (como o "Mais" do construtor): fecham ao escolher
// um item, ao clicar fora ou com Esc.
document.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  document.querySelectorAll<HTMLDetailsElement>('details.file-menu[open]').forEach((d) => {
    if (!d.contains(t) || (t.closest('.file-menu-pop') && t.closest('button, a'))) d.open = false;
  });
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') document.querySelectorAll<HTMLDetailsElement>('details.file-menu[open]').forEach((d) => { d.open = false; });
});
