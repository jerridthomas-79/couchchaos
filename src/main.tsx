import { render } from 'preact';
import '@fontsource/baloo-2/latin-700.css';
import '@fontsource/baloo-2/latin-800.css';
import '@fontsource/nunito/latin-400.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import './styles/global.css';
import { loadManifest } from './assets';
import { App } from './App';

const root = document.getElementById('app')!;

loadManifest()
  .then(() => render(<App />, root))
  .catch((err) => {
    root.innerHTML = `<div class="fatal"><h1>Couch Chaos couldn't start</h1><p>${String(err.message || err)}</p><p>Check your connection and refresh.</p></div>`;
  });
