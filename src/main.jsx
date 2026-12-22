import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource-variable/baloo-2';
import '@fontsource/mukta/400.css';
import '@fontsource/mukta/600.css';
import App from './App.jsx';
import { AuthProvider } from './auth.jsx';
import { isChristmas } from './config.js';
import { SharingProvider } from './sharing.jsx';
import './styles.css';

if (isChristmas) document.documentElement.dataset.season = 'christmas';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <SharingProvider>
          <App />
        </SharingProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
