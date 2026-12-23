import React from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { GroupOrderPage } from './components/GroupOrderPage';

const groupMatch = window.location.pathname.match(/^\/group\/([A-Za-z0-9]+)/);

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {groupMatch ? <GroupOrderPage code={groupMatch[1].toUpperCase()} /> : <App />}
  </React.StrictMode>,
);
