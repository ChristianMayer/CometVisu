/* Tools.js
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
 * Executes the tools that the AI assistant can call. All tools run inside the manager.
 */
qx.Class.define('cv.ui.manager.ai.Tools', {
  type: 'static',

  statics: {
    _inventory: null,

    /**
     * @param inventory {Object|null} normalized inventory from an import
     */
    setInventory(inventory) {
      this._inventory = inventory || null;
    },

    getInventory() {
      return this._inventory || {
        sources: [],
        floors: [],
        rooms: [],
        devices: [],
        capabilities: [],
        actions: [],
        warnings: ['No import has been done yet.']
      };
    },

    async _getSchema(structure) {
      const file = structure === 'tile' ? 'visu_config_tile.xsd' : 'visu_config.xsd';
      return cv.ui.manager.model.Schema.getInstance(file);
    },

    _plainDocumentation(item) {
      if (item && typeof item.getPlainDocumentation === 'function') {
        return item.getPlainDocumentation().join(' ');
      }
      return '';
    },

    _pageTree(content) {
      if (!content) {
        return null;
      }
      const doc = new DOMParser().parseFromString(content, 'text/xml');
      if (doc.getElementsByTagName('parsererror').length > 0) {
        return null;
      }
      const summarize = node => {
        const children = Array.from(node.children || []);
        return children.map(child => ({
          name: child.nodeName,
          label: child.getAttribute('name') || child.getAttribute('id') || child.getAttribute('title') || '',
          children: summarize(child)
        }));
      };
      return summarize(doc.documentElement);
    },

    /**
     * @param name {String} tool name
     * @param args {Object} tool arguments
     * @return {Promise<Object>} JSON-serializable result
     */
    async execute(name, args) {
      args = args || {};
      switch (name) {
        case 'get_config': {
          const config = cv.ui.manager.ai.DocumentAdapter.getConfig();
          const file = cv.ui.manager.ai.DocumentAdapter.getFile();
          return {
            open: !!file,
            file: file ? file.getName() : null,
            structure: cv.ui.manager.ai.DocumentAdapter.getStructure(config),
            config: config || ''
          };
        }

        case 'get_selection':
          return { selection: cv.ui.manager.ai.DocumentAdapter.getSelectionXml() };

        case 'get_page_tree':
          return { tree: this._pageTree(cv.ui.manager.ai.DocumentAdapter.getConfig()) };

        case 'describe_widget': {
          const structure = cv.ui.manager.ai.DocumentAdapter.getStructure();
          let schema = await this._getSchema(structure);
          let element = schema.getElementNode(args.name);
          if (!element) {
            schema = await this._getSchema(structure === 'tile' ? 'pure' : 'tile');
            element = schema.getElementNode(args.name);
          }
          if (!element) {
            return { found: false, message: 'Unknown widget: ' + args.name };
          }
          const attributes = {};
          const allowed = typeof element.getAllowedAttributes === 'function' ? element.getAllowedAttributes() : {};
          Object.keys(allowed).forEach(key => {
            const attribute = allowed[key];
            attributes[key] = {
              documentation: this._plainDocumentation(attribute),
              required: typeof attribute.isRequired === 'function' ? !!attribute.isRequired() : false
            };
          });
          return {
            found: true,
            name: args.name,
            structure: schema.getStructure(),
            documentation: this._plainDocumentation(element),
            attributes,
            children: typeof element.getAllowedElements === 'function' ? Object.keys(element.getAllowedElements()) : [],
            requiredChildren: typeof element.getRequiredElements === 'function' ? element.getRequiredElements() : []
          };
        }

        case 'search_schema': {
          const query = (args.query || '').toLowerCase();
          const results = [];
          for (const structure of ['tile', 'pure']) {
            try {
              const schema = await this._getSchema(structure);
              (schema.getWidgetNames() || []).forEach(widgetName => {
                if (!query || widgetName.toLowerCase().includes(query)) {
                  results.push({ structure, name: widgetName });
                }
              });
            } catch (e) {
              // ignore schema that could not be loaded
            }
          }
          return { results: results.slice(0, 80) };
        }

        case 'list_templates': {
          try {
            const url = cv.ui.manager.editor.visual.Templates.getUrl();
            const doc = await cv.ui.manager.editor.visual.Definitions.load(url);
            const templates = Array.from(doc.querySelectorAll('template')).map(template => ({
              name: template.getAttribute('name') || '',
              label: cv.ui.manager.editor.visual.Definitions.getText(template, 'label')
            }));
            return { templates };
          } catch (e) {
            return { templates: [], message: '' + e };
          }
        }

        case 'get_template': {
          try {
            const url = cv.ui.manager.editor.visual.Templates.getUrl();
            const doc = await cv.ui.manager.editor.visual.Definitions.load(url);
            const template = Array.from(doc.querySelectorAll('template')).find(
              t => t.getAttribute('name') === args.name
            );
            return { found: !!template, template: template ? template.outerHTML : null };
          } catch (e) {
            return { found: false, message: '' + e };
          }
        }

        case 'list_addresses': {
          try {
            const data = await cv.ui.manager.editor.data.Provider.getInstance().getAddresses('dp', { cache: true });
            // the backend returns a grouped map (group name -> entries), other providers return a flat list
            const list = Array.isArray(data) ? data : data && typeof data === 'object' ? Object.values(data).flat() : [];
            const query = (args.query || '').toLowerCase();
            const filtered = query
              ? list.filter(entry => ('' + (entry.label || '') + ' ' + (entry.value || '')).toLowerCase().includes(query))
              : list;
            return { addresses: filtered.slice(0, 200) };
          } catch (e) {
            return { addresses: [], message: '' + e };
          }
        }

        case 'get_inventory':
          return this.getInventory();

        case 'validate_config': {
          const result = await cv.ui.manager.ai.DocumentAdapter.validate(args.xml || '');
          return result === true
            ? { valid: true, errors: [] }
            : { valid: false, errors: Array.isArray(result) ? result : [{ message: '' + result }] };
        }

        case 'apply_config': {
          const hasConfig = !!cv.ui.manager.ai.DocumentAdapter.getFile();
          const errors = hasConfig
            ? await cv.ui.manager.ai.DocumentAdapter.applyConfig(args.xml || '', args.title)
            : await cv.ui.manager.ai.DocumentAdapter.createConfig(args.xml || '', args.name);
          return { applied: errors.length === 0, errors };
        }

        case 'apply_element': {
          const errors = await cv.ui.manager.ai.DocumentAdapter.applyElement(args.xml || '');
          return { applied: errors.length === 0, errors };
        }

        case 'insert_element': {
          const errors = await cv.ui.manager.ai.DocumentAdapter.insertElement(args.xml || '');
          return { applied: errors.length === 0, errors };
        }

        case 'create_config': {
          const errors = await cv.ui.manager.ai.DocumentAdapter.createConfig(args.xml || '', args.name);
          return { applied: errors.length === 0, errors };
        }

        default:
          throw new Error('Unknown tool: ' + name);
      }
    }
  }
});
