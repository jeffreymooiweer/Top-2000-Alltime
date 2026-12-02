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

function mount() {
  ReactDOM.createRoot(rootElement!).render(
    <React.StrictMode>
      <App chart={chart} />
    </React.StrictMode>
  );
}

const chartStyles = document.querySelector<HTMLLinkElement>('#chart-styles');
if (chartStyles) {
  // The server-rendered chart stays usable while its interactive theme downloads.
  const showChart = () => {
    if (!chartStyles.sheet?.cssRules.length) return;
    chartStyles.media = 'all';
    mount();
  };
  if (chartStyles.sheet?.cssRules.length) showChart();
  else chartStyles.addEventListener('load', showChart, { once: true });
} else {
  mount();
}
