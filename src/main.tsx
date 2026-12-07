import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { isEn } from './i18n/t';

if (isEn) document.documentElement.lang = 'en';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Analytics } from '@vercel/analytics/react';
import { Home } from './pages/Home';
import './styles.css';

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
