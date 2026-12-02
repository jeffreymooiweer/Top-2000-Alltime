import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const chart = rootElement.dataset.chartYear ? {
  year: rootElement.dataset.chartYear,
  start: Number(rootElement.dataset.chartStart),
  count: Number(rootElement.dataset.chartCount),
} : undefined;

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <App chart={chart} />
  </React.StrictMode>
);
