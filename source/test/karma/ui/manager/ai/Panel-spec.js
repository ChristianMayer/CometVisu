/*
 * Copyright (c) 2026, Christian Mayer and the CometVisu contributors.
 *
 * This program is free software; you can redistribute it and/or modify it
 * under the terms of the GNU General Public License as published by the Free
 * Software Foundation; either version 3 of the License, or (at your option)
 * any later version.
 *
 * This program is distributed in the hope that it will be useful, but WITHOUT
 * ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
 * FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License for
 * more details.
 *
 * You should have received a copy of the GNU General Public License along
 * with this program; if not, write to the Free Software Foundation, Inc.,
 * 59 Temple Place - Suite 330, Boston, MA  02111-1307, USA
 */

describe('testing the AI assistant panel', () => {
  let Gateway;
  let Tools;
  let Adapter;
  let Assistant;
  let Panel;
  let appRoot;
  let assistant;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    spyOn(qx.bom.webfonts.Validator.prototype, 'validate');
    qx.theme.manager.Meta.getInstance().setTheme(cv.theme.Dark);
    Gateway = cv.ui.manager.ai.Gateway;
    Tools = cv.ui.manager.ai.Tools;
    Adapter = cv.ui.manager.ai.DocumentAdapter;
    Assistant = cv.ui.manager.ai.Assistant;
    Panel = cv.ui.manager.ai.Panel;
  });

  beforeEach(function () {
    appRoot = this.createManagerRoot();
    spyOn(qx.core.Init.getApplication(), 'getRoot').and.returnValue(appRoot);
    assistant = this.createSingleton(Assistant);
    spyOn(Assistant, 'getInstance').and.returnValue(assistant);
  });

  afterEach(function () {
    appRoot.destroy();
    this.flushDisposeQueue();
  });

  const walk = (widget, visitor) => {
    if (!widget) {
      return;
    }
    visitor(widget);
    if (widget instanceof qx.ui.container.Scroll) {
      // the content of a scroll container is a child control, not a normal child
      walk(widget.getChildControl('pane'), visitor);
    }
    if (typeof widget.getChildren === 'function') {
      widget.getChildren().forEach(child => walk(child, visitor));
    }
  };

  const getTexts = panel => {
    const texts = [];
    walk(panel, widget => {
      if (widget instanceof qx.ui.basic.Label && typeof widget.getValue() === 'string') {
        texts.push(widget.getValue());
      }
    });
    return texts;
  };

  const getInput = panel => {
    let input = null;
    walk(panel, widget => {
      if (!input && widget instanceof qx.ui.form.TextArea) {
        input = widget;
      }
    });
    return input;
  };

  const getButtons = panel => {
    const buttons = [];
    walk(panel, widget => {
      if (widget instanceof qx.ui.form.Button) {
        buttons.push(widget);
      }
    });
    return buttons;
  };

  it('should show the model status when configured', async function () {
    spyOn(Gateway, 'status').and.resolveTo({
      enabled: true,
      configured: true,
      uri: 'https://example.org/v1',
      model: 'model-a',
      capabilities: { tools: true }
    });
    const panel = this.createSingleton(Panel);

    await panel._onAppear();

    expect(getTexts(panel).some(text => text.includes('model-a'))).toBeTrue();
    expect(assistant.getCapabilities()).toEqual({ tools: true });
    panel.destroy();
  });

  it('should ask for the settings when the assistant is not configured', async function () {
    spyOn(Gateway, 'status').and.resolveTo({ enabled: false, configured: false });
    const panel = this.createSingleton(Panel);
    const openSettings = spyOn(panel, '_openSettings');

    await panel._refreshStatus(true);

    expect(openSettings).toHaveBeenCalled();
    panel.destroy();
  });

  it('should send the input text to the assistant in wizard mode without a config', async function () {
    const panel = this.createSingleton(Panel);
    const send = spyOn(assistant, 'send').and.resolveTo();
    spyOn(assistant, 'isBusy').and.returnValue(false);
    spyOn(assistant, 'setMode');
    spyOn(Adapter, 'getFile').and.returnValue(null);
    getInput(panel).setValue('Create a config');

    await panel._send();

    expect(assistant.setMode).toHaveBeenCalledWith('wizard');
    expect(send).toHaveBeenCalledWith('Create a config', { images: [] });
    expect(getInput(panel).getValue()).toBe('');
    panel.destroy();
  });

  it('should use chat mode when a config is open', async function () {
    const panel = this.createSingleton(Panel);
    spyOn(assistant, 'send').and.resolveTo();
    spyOn(assistant, 'isBusy').and.returnValue(false);
    const setMode = spyOn(assistant, 'setMode');
    spyOn(Adapter, 'getFile').and.returnValue({ isConfigFile: () => true });
    getInput(panel).setValue('Add a lamp');

    await panel._send();

    expect(setMode).toHaveBeenCalledWith('chat');
    panel.destroy();
  });

  it('should import a file and store the inventory', async function () {
    const panel = this.createSingleton(Panel);
    const inventory = {
      rooms: [{}],
      devices: [{}, {}],
      capabilities: [{}],
      warnings: ['Something was skipped']
    };
    const importFile = spyOn(Gateway, 'importFile').and.resolveTo(inventory);
    const setInventory = spyOn(Tools, 'setInventory');

    await panel._handleImport({ type: 'application/xml', name: 'ets.xml' });

    expect(importFile).toHaveBeenCalled();
    expect(setInventory).toHaveBeenCalledWith(inventory);
    expect(getTexts(panel).some(text => text.includes('Something was skipped'))).toBeTrue();
    panel.destroy();
  });

  it('should render streamed and completed assistant messages', function () {
    const panel = this.createSingleton(Panel);
    const append = spyOn(panel, '_append').and.callThrough();

    assistant.fireDataEvent('delta', 'Hel');
    assistant.fireDataEvent('delta', 'lo');
    assistant.fireDataEvent('message', { role: 'assistant', content: 'Hello' });
    assistant.fireDataEvent('tool', { name: 'get_config', result: { open: false } });
    assistant.fireDataEvent('error', 'boom');

    expect(append).toHaveBeenCalledWith('assistant', '');
    expect(append).toHaveBeenCalledWith('tool', 'get_config', false);
    expect(append).toHaveBeenCalledWith('error', 'boom', true);
    // the streamed text ends up in the message bubble
    const streamingLabel = append.calls.all()[0].returnValue;

    expect(streamingLabel.getValue()).toContain('Hello');
    panel.destroy();
  });

  it('should disable sending while the assistant is busy', function () {
    const panel = this.createSingleton(Panel);
    // the send button is the last button in the panel
    const buttons = getButtons(panel);
    const sendButton = buttons[buttons.length - 1];

    expect(sendButton).toBeTruthy();
    assistant.fireDataEvent('changeBusy', true);

    expect(sendButton.isEnabled()).toBeFalse();
    assistant.fireDataEvent('changeBusy', false);

    expect(sendButton.isEnabled()).toBeTrue();
    panel.destroy();
  });

  it('should start a new wizard session', function () {
    const panel = this.createSingleton(Panel);
    const reset = spyOn(assistant, 'reset');
    const setMode = spyOn(assistant, 'setMode');
    const setInventory = spyOn(Tools, 'setInventory');
    panel._append('user', 'old message');

    panel.startNewSession();

    expect(reset).toHaveBeenCalled();
    expect(setMode).toHaveBeenCalledWith('wizard');
    expect(setInventory).toHaveBeenCalledWith(null);
    expect(getTexts(panel).join(' ')).not.toContain('old message');
    panel.destroy();
  });

  it('should provide inline documentation through tooltips', function () {
    const panel = this.createSingleton(Panel);
    const buttons = getButtons(panel);

    expect(buttons.length).toBeGreaterThan(0);
    buttons.forEach(button => expect(button.getToolTipText()).toBeTruthy());
    expect(getInput(panel).getToolTipText()).toBeTruthy();
    panel.destroy();
  });
});
