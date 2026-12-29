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

describe('testing the AI assistant orchestrator', () => {
  let assistant;
  let Knowledge;
  let Gateway;
  let Tools;
  let Adapter;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    Knowledge = cv.ui.manager.ai.Knowledge;
    Gateway = cv.ui.manager.ai.Gateway;
    Tools = cv.ui.manager.ai.Tools;
    Adapter = cv.ui.manager.ai.DocumentAdapter;
  });

  beforeEach(function () {
    assistant = this.createSingleton(cv.ui.manager.ai.Assistant);
    spyOn(Knowledge, 'getSystemPrompt').and.resolveTo('SYS');
    spyOn(Knowledge, 'getToolDefinitions').and.resolveTo([
      { type: 'function', function: { name: 'get_config' } }
    ]);
    spyOn(Adapter, 'getStructure').and.returnValue('tile');
  });

  afterEach(function () {
    assistant.dispose();
  });

  it('should execute a tool call and continue the conversation', async () => {
    const payloads = [];
    spyOn(Gateway, 'chat').and.callFake(async payload => {
      payloads.push(payload);
      if (payloads.length === 1) {
        return {
          message: {
            role: 'assistant',
            content: null,
            tool_calls: [{ id: 'call_1', type: 'function', function: { name: 'get_config', arguments: '{}' } }]
          }
        };
      }
      return { message: { role: 'assistant', content: 'Done' } };
    });
    const execute = spyOn(Tools, 'execute').and.resolveTo({ config: '<config/>' });
    const added = [];
    const toolEvents = [];
    assistant.addListener('message', ev => added.push(ev.getData()));
    assistant.addListener('tool', ev => toolEvents.push(ev.getData()));

    await assistant.send('Hello');

    expect(execute).toHaveBeenCalledWith('get_config', {});
    expect(payloads.length).toBe(2);
    expect(payloads[0].messages[0]).toEqual({ role: 'system', content: 'SYS' });
    expect(payloads[0].messages[1]).toEqual({ role: 'user', content: 'Hello' });
    expect(payloads[0].tools.length).toBe(1);
    const toolMessage = payloads[1].messages.find(message => message.role === 'tool');

    expect(toolMessage.name).toBe('get_config');
    expect(toolMessage.tool_call_id).toBe('call_1');
    expect(JSON.parse(toolMessage.content)).toEqual({ config: '<config/>' });
    expect(added.map(message => message.role)).toEqual(['user', 'assistant', 'tool', 'assistant']);
    expect(toolEvents.length).toBe(1);
    expect(toolEvents[0].name).toBe('get_config');
    expect(assistant.isBusy()).toBeFalse();
  });

  it('should not send tools when the model does not support them', async () => {
    assistant.setCapabilities({ tools: false });
    const payloads = [];
    spyOn(Gateway, 'chat').and.callFake(async payload => {
      payloads.push(payload);
      return { message: { role: 'assistant', content: 'Answer' } };
    });
    await assistant.send('Hello');

    expect(Knowledge.getToolDefinitions).not.toHaveBeenCalled();
    expect(payloads[0].tools).toBeUndefined();
  });

  it('should include an image when vision is supported', async () => {
    assistant.setCapabilities({ tools: true, vision: true });
    const payloads = [];
    spyOn(Gateway, 'chat').and.callFake(async payload => {
      payloads.push(payload);
      return { message: { role: 'assistant', content: 'seen' } };
    });
    await assistant.send('Look', { images: [{ url: 'data:image/png;base64,AAA' }] });
    const content = payloads[0].messages[1].content;

    expect(Array.isArray(content)).toBeTrue();
    expect(content.some(part => part.type === 'image_url')).toBeTrue();
  });

  it('should ignore images when vision is not supported', async () => {
    assistant.setCapabilities({ tools: true, vision: false });
    const payloads = [];
    spyOn(Gateway, 'chat').and.callFake(async payload => {
      payloads.push(payload);
      return { message: { role: 'assistant', content: 'seen' } };
    });
    await assistant.send('Look', { images: [{ url: 'data:image/png;base64,AAA' }] });

    expect(payloads[0].messages[1].content).toBe('Look');
  });

  it('should report an error and stop being busy', async () => {
    spyOn(Gateway, 'chat').and.callFake(async () => {
      throw new Error('boom');
    });
    const errors = [];
    assistant.addListener('error', ev => errors.push(ev.getData()));
    await assistant.send('Hello');

    expect(errors).toEqual(['boom']);
    expect(assistant.isBusy()).toBeFalse();
  });

  it('should clear the conversation on reset', async () => {
    spyOn(Gateway, 'chat').and.resolveTo({ message: { role: 'assistant', content: 'Answer' } });
    await assistant.send('Hello');

    expect(assistant.getMessages().length).toBe(2);
    assistant.reset();

    expect(assistant.getMessages().length).toBe(0);
  });
});
