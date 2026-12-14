import { createRoot } from 'react-dom/client';
import './lib/i18n';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { CurrencyProvider } from './lib/currencyContext.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <CurrencyProvider>
      <App />
    </CurrencyProvider>
  </ErrorBoundary>
);
