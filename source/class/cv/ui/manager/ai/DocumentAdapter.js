/* DocumentAdapter.js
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
 * Bridges the AI tools to the editor that is currently open in the manager.
 *
 * @ignore(XMLSerializer)
 */
qx.Class.define('cv.ui.manager.ai.DocumentAdapter', {
  type: 'static',

  statics: {
    /**
     * @return {Object} {main, openFile, file, editor} of the active document
     */
    getContext() {
      const main = cv.ui.manager.Main.getInstance();
      const openFile = main.getActiveOpenFile();
      const file = openFile ? openFile.getFile() : null;
      const editor = openFile ? openFile.getEditor() : null;
      return { main, openFile, file, editor };
    },

    /**
     * @return {String|null} the XML of the active configuration
     */
    getConfig() {
      const { editor } = this.getContext();
      if (editor && typeof editor.getCurrentContent === 'function') {
        return editor.getCurrentContent();
      }
      return null;
    },

    /**
     * @return {Object|null} the active config file
     */
    getFile() {
      const { file } = this.getContext();
      return file && file.isConfigFile() ? file : null;
    },

    /**
     * @param content {String?}
     * @return {String} 'tile' or 'pure', guessed from the content or file name
     */
    getStructure(content) {
      const text = content || this.getConfig() || '';
      if (/^\s*(<\?xml[^>]*>\s*)?<config[\s>]/m.test(text) || text.includes('visu_config_tile.xsd')) {
        return 'tile';
      }
      if (/^\s*(<\?xml[^>]*>\s*)?<pages[\s>]/m.test(text)) {
        return 'pure';
      }
      const file = this.getFile();
      if (file && file.getName().includes('tile')) {
        return 'tile';
      }
      return 'pure';
    },

    /**
     * @return {String|null} the XML of the selected element
     */
    getSelectionXml() {
      const { editor } = this.getContext();
      if (editor && typeof editor.getSelected === 'function') {
        const selected = editor.getSelected();
        if (selected && selected.getNode) {
          return new XMLSerializer().serializeToString(selected.getNode());
        }
      }
      return null;
    },

    /**
     * @param xml {String}
     * @return {Promise<Boolean|Map[]>} true if valid or the list of errors
     */
    validate(xml) {
      return cv.ui.manager.editor.Worker.getInstance().validateXmlConfig(xml);
    },

    /**
     * Apply a whole configuration XML to the active editor (or create a new config if none is open).
     * @param xml {String}
     * @param title {String?}
     * @return {Promise<Map[]>} errors, empty if applied
     */
    async applyConfig(xml, title) {
      const { editor, file } = this.getContext();
      if (editor && typeof editor.applyContentSource === 'function' && file && file.isConfigFile()) {
        const errors = await editor.applyContentSource(xml, title);
        return errors || [];
      }
      return this.createConfig(xml, title);
    },

    /**
     * Create a new configuration file from XML.
     * @param xml {String}
     * @param name {String?} suggested file name
     * @return {Promise<Map[]>} errors, empty if created
     */
    async createConfig(xml, name) {
      const structure = this.getStructure(xml);
      const handlerId = structure === 'tile' ? 'cv.ui.manager.editor.Visual' : null;
      const main = cv.ui.manager.Main.getInstance();
      main._onCreate('config', xml, cv.ui.manager.model.FileItem.ROOT, handlerId, name || null);
      return [];
    },

    /**
     * Replace the selected element (visual editor only) with the given XML.
     * @param xml {String}
     * @return {Promise<Map[]>} errors, empty if applied
     */
    async applyElement(xml) {
      const { editor } = this.getContext();
      if (!editor || typeof editor.applyElementSource !== 'function' || typeof editor.getSelected !== 'function') {
        return [
          { line: 1, message: qx.locale.Manager.tr('Element editing is only available in the visual editor.') }
        ];
      }
      const selected = editor.getSelected();
      if (!selected) {
        return [{ line: 1, message: qx.locale.Manager.tr('No element is selected.') }];
      }
      const errors = await editor.applyElementSource(selected, xml);
      return errors || [];
    },

    /**
     * Insert an element into the selected element (visual editor only).
     * @param xml {String}
     * @return {Promise<Map[]>} errors, empty if applied
     */
    async insertElement(xml) {
      const { editor } = this.getContext();
      if (!editor || typeof editor.applyElementSource !== 'function' || typeof editor.getSelected !== 'function') {
        return [
          { line: 1, message: qx.locale.Manager.tr('Element insertion is only available in the visual editor.') }
        ];
      }
      const parent = editor.getSelected();
      if (!parent) {
        return [{ line: 1, message: qx.locale.Manager.tr('No target element is selected.') }];
      }
      const doc = new DOMParser().parseFromString(xml, 'text/xml');
      if (doc.getElementsByTagName('parsererror').length > 0) {
        return [{ line: 1, message: qx.locale.Manager.tr('The inserted XML is not well-formed.') }];
      }
      const parentSource = new XMLSerializer().serializeToString(parent.getNode());
      const parentDoc = new DOMParser().parseFromString(parentSource, 'text/xml');
      parentDoc.documentElement.appendChild(parentDoc.importNode(doc.documentElement, true));
      const newSource = new XMLSerializer().serializeToString(parentDoc.documentElement);
      const errors = await editor.applyElementSource(parent, newSource);
      return errors || [];
    }
  }
});
