import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App.js';
// Bundled into dist/ui so the app needs no font host and works offline (SOW-0026).
import '@fontsource-variable/manrope';
import './styles.css';

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    {/* `/` for the app; `/demo` for the website demo build (SOW-0067). Without the trailing slash, so `/demo`
        matches too; React Router reads '' as `/`. */}
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '') || '/'}>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
