import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'DeluluPrompt 妄想提示',
    description:
      '一键把你的大白话，升级为带百倍目标、安全底线与实证验收标准的顶级妄想式提示词。',
    version: '1.1.1',
    icons: {
      16: 'icon/16.png',
      32: 'icon/32.png',
      48: 'icon/48.png',
      96: 'icon/96.png',
      128: 'icon/128.png',
    },
    action: {
      default_icon: {
        16: 'icon/16.png',
        32: 'icon/32.png',
        48: 'icon/48.png',
        128: 'icon/128.png',
      },
    },
    permissions: ['storage', 'activeTab', 'scripting'],
    host_permissions: [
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
      'http://localhost:4817/*',
      'https://delulu.kitseed.app/*',
      'https://deluluprompt.com/*',
      'https://*.deluluprompt.com/*',
      'https://api.deepseek.com/*',
      'https://api.openai.com/*',
      'https://api.anthropic.com/*',
      'https://generativelanguage.googleapis.com/*',
      'https://api.moonshot.cn/*',
      'https://openrouter.ai/*',
    ],
    optional_host_permissions: ['https://*/*'],
  },
});
