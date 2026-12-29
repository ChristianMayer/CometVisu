/* Assistant.js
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
 * Orchestrates a conversation with the AI model: keeps the message history, forwards tool definitions and executes
 * the returned tool calls inside the manager.
 */
qx.Class.define('cv.ui.manager.ai.Assistant', {
  extend: qx.core.Object,
  type: 'singleton',

  construct() {
    super();
    this._messages = [];
  },

  events: {
    /** data: the assistant message that was added to the conversation */
    message: 'qx.event.type.Data',

    /** data: streamed text chunk */
    delta: 'qx.event.type.Data',

    /** data: {name, args, result} of a tool call */
    tool: 'qx.event.type.Data',

    /** data: error message */
    error: 'qx.event.type.Data',

    /** data: {mode} when a turn finished */
    finished: 'qx.event.type.Data'
  },

  properties: {
    busy: {
      check: 'Boolean',
      init: false,
      event: 'changeBusy'
    },

    mode: {
      check: ['wizard', 'chat'],
      init: 'chat',
      event: 'changeMode'
    },

    capabilities: {
      check: 'Object',
      nullable: true,
      init: null
    }
  },

  members: {
    _messages: null,
    _systemPrompt: null,
    MAX_TOOL_ROUNDS: 8,

    reset() {
      this._messages = [];
      this._systemPrompt = null;
    },

    /**
     * @param message {Object} OpenAI-compatible message
     */
    appendMessage(message) {
      this._messages.push(message);
      this.fireDataEvent('message', message);
    },

    getMessages() {
      return this._messages;
    },

    async _getSystemPrompt() {
      const file = cv.ui.manager.ai.DocumentAdapter.getFile();
      return cv.ui.manager.ai.Knowledge.getSystemPrompt({
        structure: cv.ui.manager.ai.DocumentAdapter.getStructure(),
        language: qx.locale.Manager.getInstance().getLanguage(),
        capabilities: this.getCapabilities(),
        mode: this.getMode(),
        hasConfig: !!file,
        fileName: file ? file.getName() : null
      });
    },

    /**
     * @param text {String} user message
     * @param options {Object?} {images: [{url, mime}], structure}
     */
    async send(text, options) {
      if (this.isBusy()) {
        return;
      }
      options = options || {};
      this.setBusy(true);
      try {
        const capabilities = this.getCapabilities();
        const useTools = !capabilities || capabilities.tools !== false;
        const tools = useTools ? await cv.ui.manager.ai.Knowledge.getToolDefinitions() : null;
        let content = text || '';
        const images = (options.images || []).filter(
          image => !capabilities || capabilities.vision !== false
        );
        if (images.length > 0) {
          const parts = [{ type: 'text', text: content }];
          images.forEach(image => parts.push({ type: 'image_url', image_url: { url: image.url } }));
          content = parts;
        }
        this.appendMessage({ role: 'user', content });
        await this._loop(tools);
      } catch (e) {
        this.fireDataEvent('error', e && e.message ? e.message : '' + e);
      } finally {
        this.setBusy(false);
        this.fireDataEvent('finished', { mode: this.getMode() });
      }
    },

    async _loop(tools) {
      const systemPrompt = await this._getSystemPrompt();
      for (let round = 0; round < this.MAX_TOOL_ROUNDS; round++) {
        const messages = [{ role: 'system', content: systemPrompt }].concat(this._messages);
        const payload = { messages };
        if (tools && tools.length > 0) {
          payload.tools = tools;
        }
        const result = await cv.ui.manager.ai.Gateway.chat(payload, {
          onDelta: chunk => this.fireDataEvent('delta', chunk)
        });
        const message = result.message;
        this.appendMessage(message);
        if (!message.tool_calls || message.tool_calls.length === 0) {
          if (!message.content) {
            this.fireDataEvent('error', qx.locale.Manager.tr('The model returned an empty response.'));
          }
          return;
        }
        for (const toolCall of message.tool_calls) {
          let args = {};
          try {
            args = JSON.parse(toolCall.function.arguments || '{}');
          } catch (e) {
            args = {};
          }
          let toolResult;
          try {
            toolResult = await cv.ui.manager.ai.Tools.execute(toolCall.function.name, args);
          } catch (e) {
            toolResult = { error: e && e.message ? e.message : '' + e };
          }
          this.appendMessage({
            role: 'tool',
            tool_call_id: toolCall.id,
            name: toolCall.function.name,
            content: JSON.stringify(toolResult)
          });
          this.fireDataEvent('tool', { name: toolCall.function.name, args, result: toolResult });
        }
      }
      this.fireDataEvent('error', qx.locale.Manager.tr('The assistant stopped after too many tool calls.'));
    }
  }
});
