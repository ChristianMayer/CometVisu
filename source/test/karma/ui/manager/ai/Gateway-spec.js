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

describe('testing the AI gateway client', () => {
  let Gateway;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    Gateway = cv.ui.manager.ai.Gateway;
  });

  const jsonResponse = (data, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json' }
    });

  it('should call the status endpoint and return the payload', async () => {
    const fetchSpy = spyOn(window, 'fetch').and.resolveTo(jsonResponse({ enabled: true, configured: true }));
    const status = await Gateway.status();

    expect(status.enabled).toBeTrue();
    expect(fetchSpy.calls.mostRecent().args[0]).toContain('/ai/status');
    expect(fetchSpy.calls.mostRecent().args[1].method).toBeUndefined();
  });

  it('should reject with the message of an error response', async () => {
    spyOn(window, 'fetch').and.resolveTo(jsonResponse({ message: 'AI is disabled' }, 403));
    await expectAsync(Gateway.status()).toBeRejectedWithError('AI is disabled');
  });

  it('should post the settings when loading models and probing', async () => {
    const fetchSpy = spyOn(window, 'fetch').and.resolveTo(jsonResponse([{ id: 'model-a' }]));
    await Gateway.models({ uri: 'https://example.org/v1', key: 'secret' });

    expect(fetchSpy.calls.mostRecent().args[0]).toContain('/ai/models');
    expect(JSON.parse(fetchSpy.calls.mostRecent().args[1].body)).toEqual({
      uri: 'https://example.org/v1',
      key: 'secret'
    });

    fetchSpy.and.resolveTo(jsonResponse({ tools: true, streaming: true, vision: false }));
    const capabilities = await Gateway.probe({ uri: 'https://example.org/v1', model: 'model-a' });

    expect(capabilities).toEqual({ tools: true, streaming: true, vision: false });
  });

  it('should send settings with PUT', async () => {
    const fetchSpy = spyOn(window, 'fetch').and.resolveTo(jsonResponse({ enabled: true }));
    await Gateway.saveSettings({ enabled: true, uri: 'https://example.org/v1', model: 'model-a' });

    expect(fetchSpy.calls.mostRecent().args[0]).toContain('/ai/settings');
    expect(fetchSpy.calls.mostRecent().args[1].method).toBe('PUT');
  });

  it('should upload a file for import as form data', async () => {
    const fetchSpy = spyOn(window, 'fetch').and.resolveTo(jsonResponse({ devices: [] }));
    const file = new File(['<xml/>'], 'ets.xml', { type: 'application/xml' });
    const inventory = await Gateway.importFile(file);

    expect(inventory).toEqual({ devices: [] });
    expect(fetchSpy.calls.mostRecent().args[0]).toContain('/ai/import');
    expect(fetchSpy.calls.mostRecent().args[1].body instanceof FormData).toBeTrue();
  });

  it('should handle a non-streaming chat response', async () => {
    spyOn(window, 'fetch').and.resolveTo(
      jsonResponse({ choices: [{ message: { role: 'assistant', content: 'hello' }, finish_reason: 'stop' }] })
    );
    const result = await Gateway.chat({ messages: [{ role: 'user', content: 'hi' }] });

    expect(result.message.content).toBe('hello');
    expect(result.finishReason).toBe('stop');
  });

  it('should assemble streamed text deltas', async () => {
    const sse =
      'data: {"choices":[{"delta":{"content":"Hel"}}]}\n\n' +
      'data: {"choices":[{"delta":{"content":"lo"},"finish_reason":"stop"}]}\n\n' +
      'data: [DONE]\n\n';
    spyOn(window, 'fetch').and.resolveTo(
      new Response(sse, { status: 200, headers: { 'Content-Type': 'text/event-stream' } })
    );
    const deltas = [];
    const result = await Gateway.chat(
      { messages: [{ role: 'user', content: 'hi' }] },
      { onDelta: chunk => deltas.push(chunk) }
    );

    expect(deltas.join('')).toBe('Hello');
    expect(result.message).toEqual({ role: 'assistant', content: 'Hello' });
  });

  it('should assemble streamed tool calls', async () => {
    const sse =
      'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_1","function":{"name":"get_config","arguments":"{}"}}]}}]}\n\n' +
      'data: [DONE]\n\n';
    spyOn(window, 'fetch').and.resolveTo(
      new Response(sse, { status: 200, headers: { 'Content-Type': 'text/event-stream' } })
    );
    const result = await Gateway.chat({ messages: [{ role: 'user', content: 'hi' }] });

    expect(result.message.tool_calls.length).toBe(1);
    expect(result.message.tool_calls[0].id).toBe('call_1');
    expect(result.message.tool_calls[0].function.name).toBe('get_config');
    expect(result.message.tool_calls[0].function.arguments).toBe('{}');
  });
});
