import { createRoot } from 'react-dom/client';
import { App } from './App';
import { initializeGermanLocale } from './i18n';
import './styles.css';

initializeGermanLocale();

createRoot(document.getElementById('root')!).render(
  <App />,
);
