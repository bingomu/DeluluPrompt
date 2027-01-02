export interface SiteAdapter {
  id: string;
  name: string;
  matches: (hostname: string) => boolean;
  findInput: () => HTMLElement | null;
  findAssistantMessages: () => HTMLElement[];
  getInputText: () => string;
  setInputText: (text: string) => boolean;
  mountAnchor: () => HTMLElement | null;
  isDarkMode: () => boolean;
  triggerSend: () => boolean;
}

function setTextareaValue(el: HTMLTextAreaElement, text: string): boolean {
  const nativeSetter = Object.getOwnPropertyDescriptor(
    window.HTMLTextAreaElement.prototype,
    'value'
  )?.set;

  el.focus();
  if (nativeSetter) {
    nativeSetter.call(el, text);
  } else {
    el.value = text;
  }

  el.dispatchEvent(
    new InputEvent('input', {
      bubbles: true,
      cancelable: true,
      inputType: 'insertText',
      data: text,
    })
  );
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

/**
 * Safely updates ProseMirror (Claude / ChatGPT), Quill (Gemini), Lexical (Kimi)
 * or generic contenteditable editors while preserving framework internal state.
 */
function setContentEditableValue(el: HTMLElement, text: string): boolean {
  el.focus();

  const selection = window.getSelection();
  if (selection) {
    const range = document.createRange();
    range.selectNodeContents(el);
    selection.removeAllRanges();
    selection.addRange(range);
  }

  // Primary path: execCommand('insertText') notifies ProseMirror / Quill / React cleanly
  let inserted = false;
  try {
    inserted = document.execCommand('insertText', false, text);
  } catch {
    inserted = false;
  }

  const currentText = (el.innerText || el.textContent || '').trim();
  if (inserted && currentText.length > 0) {
    el.dispatchEvent(
      new InputEvent('input', {
        bubbles: true,
        inputType: 'insertText',
        data: text,
      })
    );
    return true;
  }

  // Secondary path: simulate paste event for stubborn ProseMirror/Lexical instances
  try {
    const dt = new DataTransfer();
    dt.setData('text/plain', text);
    const pasteEvent = new ClipboardEvent('paste', {
      bubbles: true,
      cancelable: true,
      clipboardData: dt,
    });
    el.dispatchEvent(pasteEvent);
    if ((el.innerText || el.textContent || '').trim().includes(text.slice(0, 12))) {
      return true;
    }
  } catch {
    // Fall through to DOM paragraph construction
  }

  // Tertiary fallback: build clean paragraph nodes + input event
  el.innerHTML = '';
  const lines = text.split('\n');
  for (const line of lines) {
    const p = document.createElement('p');
    if (line.length === 0) {
      p.appendChild(document.createElement('br'));
    } else {
      p.textContent = line;
    }
    el.appendChild(p);
  }
  el.dispatchEvent(
    new InputEvent('input', {
      bubbles: true,
      inputType: 'insertText',
      data: text,
    })
  );
  return true;
}

function readElementText(el: HTMLElement | null): string {
  if (!el) return '';
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
    return el.value;
  }
  return el.innerText || el.textContent || '';
}

function writeElementText(el: HTMLElement | null, text: string): boolean {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement) {
    return setTextareaValue(el, text);
  }
  if (el.isContentEditable || el.getAttribute('contenteditable') === 'true') {
    return setContentEditableValue(el, text);
  }
  return false;
}

function detectDarkMode(): boolean {
  const html = document.documentElement;
  if (
    html.classList.contains('dark') ||
    html.getAttribute('data-theme') === 'dark' ||
    html.getAttribute('data-color-scheme') === 'dark' ||
    document.body.classList.contains('dark-theme')
  ) {
    return true;
  }
  const bg = window.getComputedStyle(document.body).backgroundColor;
  const match = bg.match(/\d+/g);
  if (match && match.length >= 3) {
    const [r, g, b] = match.map(Number);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (luminance < 0.45) return true;
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true;
}

function clickFirstVisible(selectors: string[]): boolean {
  for (const sel of selectors) {
    const btn = document.querySelector<HTMLElement>(sel);
    if (btn && !btn.hasAttribute('disabled') && btn.offsetParent !== null) {
      btn.click();
      return true;
    }
  }
  return false;
}

function dispatchEnterToSend(el: HTMLElement | null): boolean {
  if (!el) return false;
  el.focus();
  el.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: 'Enter',
      code: 'Enter',
      keyCode: 13,
      which: 13,
      bubbles: true,
      cancelable: true,
    })
  );
  return true;
}

function createAdapter(config: {
  id: string;
  name: string;
  hosts: string[];
  inputSelectors: string[];
  sendSelectors: string[];
  assistantSelectors: string[];
}): SiteAdapter {
  const findInput = (): HTMLElement | null => {
    for (const sel of config.inputSelectors) {
      const el = document.querySelector<HTMLElement>(sel);
      if (el) return el;
    }
    return null;
  };

  const findAssistantMessages = (): HTMLElement[] => {
    for (const sel of config.assistantSelectors) {
      const nodes = Array.from(document.querySelectorAll<HTMLElement>(sel));
      if (nodes.length > 0) return nodes;
    }
    return [];
  };

  return {
    id: config.id,
    name: config.name,
    matches: (hostname) => config.hosts.some((h) => hostname.includes(h)),
    findInput,
    findAssistantMessages,
    getInputText: () => readElementText(findInput()),
    setInputText: (text) => writeElementText(findInput(), text),
    mountAnchor: () => {
      const input = findInput();
      return input?.closest('form') || input?.parentElement || document.body;
    },
    isDarkMode: detectDarkMode,
    triggerSend: () => {
      if (clickFirstVisible(config.sendSelectors)) return true;
      return dispatchEnterToSend(findInput());
    },
  };
}

export const SITE_ADAPTERS: SiteAdapter[] = [
  createAdapter({
    id: 'chatgpt',
    name: 'ChatGPT',
    hosts: ['chatgpt.com', 'chat.openai.com'],
    inputSelectors: [
      '#prompt-textarea',
      'div.ProseMirror[contenteditable="true"]',
      'textarea[data-id="root"]',
    ],
    sendSelectors: [
      'button[data-testid="send-button"]',
      'button[aria-label*="Send"]',
      'button[aria-label*="发送"]',
    ],
    assistantSelectors: [
      '[data-message-author-role="assistant"]',
      'article .markdown',
    ],
  }),
  createAdapter({
    id: 'claude',
    name: 'Claude',
    hosts: ['claude.ai'],
    inputSelectors: [
      'div.ProseMirror[contenteditable="true"]',
      'div[contenteditable="true"][data-placeholder]',
    ],
    sendSelectors: [
      'button[aria-label="Send message"]',
      'button[aria-label="Send Message"]',
      'button[aria-label*="Send"]',
    ],
    assistantSelectors: [
      '.font-claude-message',
      '[data-testid="assistant-message"]',
    ],
  }),
  createAdapter({
    id: 'gemini',
    name: 'Gemini',
    hosts: ['gemini.google.com'],
    inputSelectors: [
      'div.ql-editor[contenteditable="true"]',
      'rich-textarea div[contenteditable="true"]',
      'div[role="textbox"][contenteditable="true"]',
    ],
    sendSelectors: [
      'button.send-button',
      'button[aria-label*="Send"]',
      'button[aria-label*="发送"]',
    ],
    assistantSelectors: [
      'model-response .markdown',
      'message-content',
    ],
  }),
  createAdapter({
    id: 'deepseek',
    name: 'DeepSeek',
    hosts: ['chat.deepseek.com'],
    inputSelectors: [
      'textarea#chat-input',
      'textarea[placeholder]',
      'div[contenteditable="true"]',
    ],
    sendSelectors: [
      'button[data-testid="send-button"]',
      'button[aria-label*="Send"]',
      'button[aria-label*="发送"]',
      'div[role="button"][aria-label*="Send"][aria-disabled="false"]',
      'div[role="button"][aria-label*="发送"][aria-disabled="false"]',
    ],
    assistantSelectors: [
      '.ds-markdown',
      '[class*="assistant"]',
    ],
  }),
  createAdapter({
    id: 'kimi',
    name: 'Kimi',
    hosts: ['kimi.moonshot.cn', 'kimi.com'],
    inputSelectors: [
      'div[contenteditable="true"][data-lexical-editor="true"]',
      'div[role="textbox"][contenteditable="true"]',
      'textarea',
    ],
    sendSelectors: [
      'button[data-testid="send-button"]',
      'button[aria-label*="发送"]',
    ],
    assistantSelectors: [
      '[class*="segment-assistant"]',
      '.markdown-body',
    ],
  }),
  createAdapter({
    id: 'doubao',
    name: '豆包',
    hosts: ['doubao.com'],
    inputSelectors: [
      'textarea[data-testid="chat_input_input"]',
      'textarea',
      'div[contenteditable="true"]',
    ],
    sendSelectors: [
      'button[data-testid="chat_input_send_button"]',
      'button[aria-label*="发送"]',
    ],
    assistantSelectors: [
      '[data-testid="receive_message"]',
      '.markdown-body',
    ],
  }),
];

export function resolveSiteAdapter(hostname = window.location.hostname): SiteAdapter {
  const matched = SITE_ADAPTERS.find((a) => a.matches(hostname));
  if (matched) return matched;
  return createAdapter({
    id: 'generic',
    name: 'AI Chat',
    hosts: [hostname],
    inputSelectors: ['textarea', 'div[contenteditable="true"]'],
    sendSelectors: ['button[type="submit"]'],
    assistantSelectors: ['.markdown', 'article'],
  });
}
