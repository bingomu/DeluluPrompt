import ReactDOM from 'react-dom/client';
import '../assets/style.css';
import { DeluluOverlay } from '../components/DeluluOverlay';
import { resolveSiteAdapter } from '../lib/adapters';

export default defineContentScript({
  matches: [
    'https://chatgpt.com/*',
    'https://chat.openai.com/*',
    'https://claude.ai/*',
    'https://gemini.google.com/*',
    'https://chat.deepseek.com/*',
    'https://kimi.moonshot.cn/*',
    'https://kimi.com/*',
    'https://www.kimi.com/*',
    'https://www.doubao.com/*',
    'https://doubao.com/*',
  ],
  cssInjectionMode: 'ui',

  async main(ctx) {
    const adapter = resolveSiteAdapter();

    const ui = await createShadowRootUi(ctx, {
      name: 'deluluprompt-ui',
      position: 'inline',
      anchor: 'body',
      onMount: (container) => {
        const app = document.createElement('div');
        container.append(app);
        const root = ReactDOM.createRoot(app);
        root.render(<DeluluOverlay adapter={adapter} />);
        return root;
      },
      onRemove: (root) => {
        root?.unmount();
      },
    });

    ui.mount();
  },
});
