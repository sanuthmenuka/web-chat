import blessed from 'blessed';

interface UIHandlers {
  onSubmit: (value: string) => void;
  onExit: () => void;
  onInputChanged: (value: string) => void;
}

export class TerminalUI {
  private readonly screen: blessed.Widgets.Screen;
  private readonly header: blessed.Widgets.BoxElement;
  private readonly messages: blessed.Widgets.Log;
  private readonly typing: blessed.Widgets.BoxElement;
  private readonly input: blessed.Widgets.TextboxElement;
  private readonly status: blessed.Widgets.BoxElement;

  constructor() {
    this.screen = blessed.screen({
      smartCSR: true,
      title: 'Terminal Chat'
    });

    this.header = blessed.box({
      top: 0,
      left: 0,
      width: '100%',
      height: 2,
      tags: true,
      style: { fg: 'white', bg: 'blue' },
      content: ' room: - | users: 0 '
    });

    this.messages = blessed.log({
      top: 2,
      left: 0,
      width: '100%',
      bottom: 4,
      border: 'line',
      label: ' Messages ',
      scrollable: true,
      alwaysScroll: true,
      scrollbar: {
        ch: ' ',
        inverse: true
      },
      tags: false,
      keys: true,
      vi: true,
      mouse: true
    });

    this.typing = blessed.box({
      left: 0,
      bottom: 3,
      width: '100%',
      height: 1,
      content: '',
      style: { fg: 'yellow' }
    });

    this.input = blessed.textbox({
      left: 0,
      bottom: 1,
      width: '100%',
      height: 3,
      inputOnFocus: true,
      border: 'line',
      label: ' Input ',
      keys: true,
      mouse: true,
      style: {
        border: { fg: 'cyan' }
      }
    });

    this.status = blessed.box({
      left: 0,
      bottom: 0,
      width: '100%',
      height: 1,
      style: { fg: 'black', bg: 'green' },
      content: ' status: booting '
    });

    this.screen.append(this.header);
    this.screen.append(this.messages);
    this.screen.append(this.typing);
    this.screen.append(this.input);
    this.screen.append(this.status);
  }

  start(handlers: UIHandlers): void {
    this.input.focus();

    this.screen.key(['C-c'], () => handlers.onExit());
    this.screen.key(['tab'], () => {
      if (this.screen.focused === this.input) {
        this.messages.focus();
      } else {
        this.input.focus();
      }
      this.screen.render();
    });

    this.screen.key(['C-l'], () => {
      this.clearMessages();
    });

    this.messages.key(['pageup'], () => {
      this.messages.scroll(-5);
      this.screen.render();
    });

    this.messages.key(['pagedown'], () => {
      this.messages.scroll(5);
      this.screen.render();
    });

    this.input.key('enter', () => {
      this.input.submit();
    });

    this.input.on('submit', (value: string) => {
      handlers.onSubmit(value);
      this.input.setValue('');
      this.input.focus();
      this.screen.render();
    });

    this.input.on('keypress', () => {
      handlers.onInputChanged(this.input.getValue());
    });

    this.screen.render();
  }

  appendMessage(line: string): void {
    this.messages.log(line);
    this.screen.render();
  }

  clearMessages(): void {
    this.messages.setContent('');
    this.screen.render();
  }

  setHeader(roomLabel: string, usersCount: number): void {
    this.header.setContent(` room: ${roomLabel} | users: ${usersCount} `);
    this.screen.render();
  }

  setTyping(text: string): void {
    this.typing.setContent(text);
    this.screen.render();
  }

  setStatus(text: string, level: 'ok' | 'warn' | 'error' = 'ok'): void {
    const color = level === 'ok' ? 'green' : level === 'warn' ? 'yellow' : 'red';
    this.status.style.bg = color;
    this.status.setContent(` status: ${text} `);
    this.screen.render();
  }

  destroy(): void {
    this.screen.destroy();
  }
}
