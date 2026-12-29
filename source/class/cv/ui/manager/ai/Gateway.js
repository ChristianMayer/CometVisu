/* Gateway.js
 *
 * copyright (c) 2010-2026, Christian Mayer and the CometVisu contributors.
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

/**
 * Thin client for the AI gateway in the manager REST backend. The gateway holds the credentials and forwards chat
 * requests to the configured OpenAI-compatible endpoint.
 *
 * @ignore(fetch)
 * @ignore(TextDecoder)
 * @ignore(FormData)
 */
qx.Class.define('cv.ui.manager.ai.Gateway', {
  type: 'static',

  statics: {
    _url(path) {
      return cv.io.rest.Client.getBaseUrl() + path;
    },

    /**
     * @return {Object} additional headers needed for the configured REST backend authentication
     */
    _authHeaders() {
      const headers = {};
      if (cv.io.rest.Client.AUTH_REQUIRED && qx.core.Init.getApplication().isServedByOpenhab()) {
        const backend = cv.io.BackendConnections.getClientByType('openhab');
        if (backend && backend.authorize) {
          const request = {
            setRequestHeader(name, value) {
              headers[name] = value;
            }
          };
          backend.authorize(request);
        }
      }
      return headers;
    },

    async _request(path, options) {
      const config = Object.assign({ credentials: 'same-origin' }, options || {});
      config.headers = Object.assign({ Accept: 'application/json' }, this._authHeaders(), config.headers || {});
      const response = await fetch(this._url(path), config);
      if (!response.ok) {
        let message = response.status + ' ' + response.statusText;
        try {
          const data = await response.json();
          if (data && data.message) {
            message = data.message;
          }
        } catch (e) {
          // ignore, not JSON
        }
        const error = new Error(message);
        error.status = response.status;
        throw error;
      }
      return response;
    },

    async _json(path, options) {
      const response = await this._request(path, options);
      return response.json();
    },

    /**
     * @return {Promise<Object>} {enabled, configured, uri, model, capabilities}
     */
    status() {
      return this._json('/ai/status');
    },

    /**
     * @param settings {Object} {uri, key, selfsigned}
     * @return {Promise<Object[]>} list of models
     */
    models(settings) {
      return this._json('/ai/models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings)
      });
    },

    /**
     * @param settings {Object} {uri, key, model, selfsigned}
     * @return {Promise<Object>} capability flags {tools, streaming, vision}
     */
    probe(settings) {
      return this._json('/ai/probe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings)
      });
    },

    /**
     * @param settings {Object} the ai section to store
     * @return {Promise<Object>} status payload
     */
    saveSettings(settings) {
      return this._json('/ai/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings)
      });
    },

    /**
     * @param file {File|Blob}
     * @return {Promise<Object>} normalized inventory
     */
    importFile(file) {
      const formData = new FormData();
      formData.append('file', file, file.name || 'upload');
      return this._json('/ai/import', { method: 'POST', body: formData });
    },

    /**
     * Send a chat request and stream the response.
     * @param payload {Object} {messages, tools, tool_choice, stream}
     * @param handlers {Object?} callbacks: onDelta(String), onDone(Object)
     * @return {Promise<Object>} the assembled assistant message and finish reason
     */
    async chat(payload, handlers) {
      const request = Object.assign({ stream: true }, payload);
      const response = await this._request('/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: JSON.stringify(request)
      });
      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if ((!contentType.includes('event-stream') && !contentType.includes('text/plain')) || !response.body) {
        const data = await response.json();
        const message = (data.choices && data.choices[0] && data.choices[0].message) || { role: 'assistant', content: '' };
        if (handlers && handlers.onDone) {
          handlers.onDone({ message, finishReason: data.choices && data.choices[0] && data.choices[0].finish_reason });
        }
        return { message, finishReason: data.choices && data.choices[0] && data.choices[0].finish_reason };
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let raw = '';
      let content = '';
      const toolCalls = [];
      let finishReason = null;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) {
          break;
        }
        const text = decoder.decode(value, { stream: true });
        raw += text;
        buffer += text;
        let newline;
        while ((newline = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, newline).trim();
          buffer = buffer.slice(newline + 1);
          if (!line.startsWith('data:')) {
            continue;
          }
          const dataString = line.slice(5).trim();
          if (!dataString || dataString === '[DONE]') {
            continue;
          }
          let chunk;
          try {
            chunk = JSON.parse(dataString);
          } catch (e) {
            continue;
          }
          const choice = chunk.choices && chunk.choices[0];
          if (!choice) {
            continue;
          }
          const delta = choice.delta || {};
          if (delta.content) {
            content += delta.content;
            if (handlers && handlers.onDelta) {
              handlers.onDelta(delta.content);
            }
          }
          if (delta.tool_calls) {
            delta.tool_calls.forEach(toolCallDelta => {
              const index = toolCallDelta.index || 0;
              if (!toolCalls[index]) {
                toolCalls[index] = { id: '', type: 'function', function: { name: '', arguments: '' } };
              }
              if (toolCallDelta.id) {
                toolCalls[index].id = toolCallDelta.id;
              }
              if (toolCallDelta.function) {
                if (toolCallDelta.function.name) {
                  toolCalls[index].function.name += toolCallDelta.function.name;
                }
                if (toolCallDelta.function.arguments) {
                  toolCalls[index].function.arguments += toolCallDelta.function.arguments;
                }
              }
            });
          }
          if (choice.finish_reason) {
            finishReason = choice.finish_reason;
          }
        }
      }
      if (content === '' && toolCalls.filter(Boolean).length === 0) {
        // the endpoint answered with a plain JSON body despite the stream request
        let parsed = null;
        try {
          parsed = JSON.parse(raw.trim());
        } catch (e) {
          parsed = null;
        }
        if (parsed && parsed.error) {
          const error = new Error(parsed.error.message || parsed.error || 'Upstream error');
          throw error;
        }
        const choice = parsed && parsed.choices && parsed.choices[0];
        if (choice && choice.message) {
          if (handlers && handlers.onDone) {
            handlers.onDone({ message: choice.message, finishReason: choice.finish_reason });
          }
          return { message: choice.message, finishReason: choice.finish_reason };
        }
      }
      const message = { role: 'assistant', content: content || null };
      const calls = toolCalls.filter(Boolean);
      if (calls.length > 0) {
        message.tool_calls = calls;
      }
      if (handlers && handlers.onDone) {
        handlers.onDone({ message, finishReason });
      }
      return { message, finishReason };
    }
  }
});
