/* Knowledge.js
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
 * Loads the prompt and tool resources of the AI assistant.
 *
 * @asset(manager/ai/*)
 * @ignore(fetch)
 */
qx.Class.define('cv.ui.manager.ai.Knowledge', {
  type: 'static',

  statics: {
    _cache: {},

    async _loadText(name) {
      if (!Object.prototype.hasOwnProperty.call(this._cache, name)) {
        const uri = qx.util.ResourceManager.getInstance().toUri('manager/ai/' + name);
        const response = await fetch(uri);
        this._cache[name] = response.ok ? await response.text() : '';
      }
      return this._cache[name];
    },

    /**
     * @return {Promise<Object[]>} OpenAI-compatible tool definitions
     */
    async getToolDefinitions() {
      if (!this._cache.tools) {
        const uri = qx.util.ResourceManager.getInstance().toUri('manager/ai/tools.json');
        const response = await fetch(uri);
        const data = response.ok ? await response.json() : { tools: [] };
        this._cache.tools = data.tools || [];
      }
      return this._cache.tools;
    },

    /**
     * @param context {Object?} {structure, language, capabilities}
     * @return {Promise<String>} system prompt
     */
    async getSystemPrompt(context) {
      const [instructions, designRules, questionRules] = await Promise.all([
        this._loadText('instructions.md'),
        this._loadText('design-rules.md'),
        this._loadText('question-rules.md')
      ]);
      const parts = [instructions.trim(), designRules.trim(), questionRules.trim()];
      const details = [];
      if (context && context.mode) {
        details.push(
          context.mode === 'wizard'
            ? 'Mode: wizard (creating a new configuration)'
            : 'Mode: chat (modifying the open configuration)'
        );
      }
      if (context && context.hasConfig) {
        details.push(
          'A configuration is open' +
            (context.fileName ? ': ' + context.fileName : '') +
            '. Use get_config to read it and the apply tools to change it.'
        );
      } else if (context && context.mode === 'wizard') {
        details.push(
          'No configuration is open yet. Start by asking the user what you need (see the question rules) before generating XML.'
        );
      }
      if (context && context.structure) {
        details.push('Target structure: ' + context.structure);
      }
      if (context && context.language) {
        details.push('User language: ' + context.language);
      }
      if (context) {
        details.push(
          'KNX group addresses configured in the manager (eibga files) can be listed with list_addresses. Imported files are available with get_inventory.'
        );
      }
      if (context && context.capabilities) {
        const caps = context.capabilities;
        const available = [];
        ['tools', 'streaming', 'vision'].forEach(name => {
          if (caps[name]) {
            available.push(name);
          }
        });
        if (available.length > 0) {
          details.push('Available model capabilities: ' + available.join(', '));
        }
        if (!caps.vision) {
          details.push('This model cannot read images, ask for a text room list instead of a floor plan.');
        }
      }
      if (details.length > 0) {
        parts.push('## Current session\n\n' + details.join('\n'));
      }
      return parts.join('\n\n');
    }
  }
});
