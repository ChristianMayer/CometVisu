/* Panel.js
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
 * Floating assistant panel that hosts the config wizard and the config chat.
 *
 * @asset(manager/ai/*)
 * @ignore(FileReader)
 * @ignore(document)
 *
 * @since 0.13.0
 */
qx.Class.define('cv.ui.manager.ai.Panel', {
  extend: qx.ui.window.Window,
  type: 'singleton',

  construct() {
    super(qx.locale.Manager.tr('AI assistant'));
    this.set({
      layout: new qx.ui.layout.VBox(8),
      width: 440,
      height: 640,
      contentPadding: 10,
      showMinimize: false,
      resizable: true,
      allowMaximize: false,
      allowClose: true
    });
    this.__pendingImages = [];
    this.__streamingLabel = null;
    this.__streamingBuffer = '';
    this._build();
    this.addListenerOnce('appear', this._onAppear, this);
    const assistant = cv.ui.manager.ai.Assistant.getInstance();
    assistant.addListener('delta', this._onDelta, this);
    assistant.addListener('message', this._onAssistantMessage, this);
    assistant.addListener('tool', this._onTool, this);
    assistant.addListener('error', this._onError, this);
    assistant.addListener('changeBusy', this._onBusyChange, this);
  },

  members: {
    __messages: null,
    __input: null,
    __send: null,
    __import: null,
    __settings: null,
    __statusLabel: null,
    __pendingImages: null,
    __streamingLabel: null,
    __streamingBuffer: '',
    __modelText: null,

    _build() {
      const header = new qx.ui.container.Composite(new qx.ui.layout.HBox(6));
      this.__statusLabel = new qx.ui.basic.Label(qx.locale.Manager.tr('Checking AI configuration...'));
      this.__statusLabel.set({ rich: true, wrap: true });
      header.add(this.__statusLabel, { flex: 1 });
      const info = new qx.ui.form.Button(qx.locale.Manager.tr('?'));
      info.set({ width: 28, toolTipText: qx.locale.Manager.tr('Show help about the AI assistant') });
      info.addListener('execute', this._showHelp, this);
      header.add(info);
      this.add(header);

      const hint = new qx.ui.basic.Label(
        qx.locale.Manager.tr('The assistant can read and change your open configuration; each change is one undo step.')
      );
      hint.set({ rich: true, wrap: true });
      this.add(hint);

      this.__messages = new qx.ui.container.Composite(new qx.ui.layout.VBox(6));
      const scroll = new qx.ui.container.Scroll();
      scroll.add(this.__messages);
      this.add(scroll, { flex: 1 });

      this.__input = new qx.ui.form.TextArea();
      this.__input.set({
        placeholder: qx.locale.Manager.tr('Describe what you want to change or create...'),
        toolTipText: qx.locale.Manager.tr(
          'Write in your language. For example: "I want a new configuration" or "Add a lamp in the living room".'
        ),
        minHeight: 70
      });
      this.add(this.__input);

      const buttons = new qx.ui.container.Composite(new qx.ui.layout.HBox(6));
      const newSession = new qx.ui.form.Button(qx.locale.Manager.tr('New session'));
      newSession.setToolTipText(qx.locale.Manager.tr('Clear the conversation and start a new configuration.'));
      newSession.addListener('execute', this.startNewSession, this);
      buttons.add(newSession);
      this.__import = new qx.ui.form.Button(qx.locale.Manager.tr('Import data...'));
      this.__import.setToolTipText(
        qx.locale.Manager.tr(
          'Import an ETS/KNX export (.knxproj, XML, CSV), openHAB items/JSON or Home Assistant JSON as context for the AI. The files are not saved in your configuration.'
        )
      );
      this.__import.addListener('execute', this._pickFile, this);
      buttons.add(this.__import);
      this.__settings = new qx.ui.form.Button(qx.locale.Manager.tr('Settings'));
      this.__settings.setToolTipText(qx.locale.Manager.tr('Configure the AI endpoint, API key and model.'));
      this.__settings.addListener('execute', this._openSettings, this);
      buttons.add(this.__settings);
      buttons.add(new qx.ui.core.Spacer(), { flex: 1 });
      this.__send = new qx.ui.form.Button(qx.locale.Manager.tr('Send'));
      this.__send.setToolTipText(qx.locale.Manager.tr('Send the message to the AI.'));
      this.__send.addListener('execute', this._send, this);
      buttons.add(this.__send);
      this.add(buttons);
    },

    async _onAppear() {
      await this._refreshStatus(true);
    },

    async _refreshStatus(openSettingsIfNeeded) {
      try {
        const status = await cv.ui.manager.ai.Gateway.status();
        cv.ui.manager.ai.Assistant.getInstance().setCapabilities(status.capabilities || null);
        if (status.configured && status.enabled) {
          this.__modelText =
            qx.locale.Manager.tr('Model: %1', status.model || '') + ' — ' + (status.uri || '');
          this._updateStatusText();
        } else {
          this.__modelText = null;
          this.__statusLabel.setValue(qx.locale.Manager.tr('The AI assistant is not configured yet.'));
          if (openSettingsIfNeeded) {
            this._openSettings();
          }
        }
      } catch (e) {
        this.__statusLabel.setValue(e.message || '' + e);
      }
    },

    _updateStatusText() {
      if (!this.__modelText) {
        return;
      }
      const file = cv.ui.manager.ai.DocumentAdapter.getFile();
      const context = file
        ? qx.locale.Manager.tr('Chat about %1', file.getName())
        : qx.locale.Manager.tr('Wizard: new configuration');
      this.__statusLabel.setValue(this.__modelText + ' — ' + context);
    },

    startNewSession() {
      const assistant = cv.ui.manager.ai.Assistant.getInstance();
      assistant.reset();
      assistant.setMode('wizard');
      cv.ui.manager.ai.Tools.setInventory(null);
      this.__messages.removeAll();
      this.__streamingLabel = null;
      this.__streamingBuffer = '';
      this.__pendingImages = [];
      this._updateStatusText();
    },

    _showHelp() {
      qxl.dialog.Dialog.alert(
        qx.locale.Manager.tr(
          'The assistant talks to the configured AI endpoint. In wizard mode (no configuration open or after "New session") it asks for rooms, tasks and screens and creates a new configuration. With an open configuration it changes it after you ask; every change is one undo step. "Import data..." adds ETS/KNX, openHAB or Home Assistant exports as context for the AI only; the files are not saved in your configuration. KNX group addresses from the eibga files in the media folder are available automatically.'
        )
      );
    },

    _openSettings() {
      const dialog = new cv.ui.manager.ai.Settings();
      dialog.addListener('saved', () => {
        this._refreshStatus(false);
        dialog.destroy();
      });
      dialog.addListener('close', () => dialog.destroy());
      dialog.open();
    },

    _append(role, text, error) {
      const label = new qx.ui.basic.Label();
      label.set({ rich: true, wrap: true, selectable: true });
      const escaped = qx.xml.String.escape(text || '').replace(/\n/g, '<br/>');
      const name =
        {
          user: qx.locale.Manager.tr('You'),
          assistant: qx.locale.Manager.tr('AI'),
          tool: qx.locale.Manager.tr('Tool'),
          error: qx.locale.Manager.tr('Error')
        }[role] || role;
      const color = error ? 'invalid-color' : null;
      label.setValue('<b>' + name + ':</b> ' + escaped);
      if (color) {
        label.setTextColor(color);
      }
      this.__messages.add(label);
      return label;
    },

    _scrollToBottom() {
      try {
        const scroll = this.__messages.getLayoutParent();
        const scrollBar = scroll && scroll.getChildControl ? scroll.getChildControl('scrollbar-y') : null;
        if (scrollBar && typeof scrollBar.scrollToEnd === 'function') {
          scrollBar.scrollToEnd();
        }
      } catch (e) {
        // scrolling is best effort
      }
    },

    _onDelta(ev) {
      const chunk = ev.getData();
      this.__streamingBuffer += chunk;
      if (!this.__streamingLabel) {
        this.__streamingLabel = this._append('assistant', '');
      }
      const escaped = qx.xml.String.escape(this.__streamingBuffer).replace(/\n/g, '<br/>');
      this.__streamingLabel.setValue('<b>AI:</b> ' + escaped);
    },

    _onAssistantMessage(ev) {
      const message = ev.getData();
      if (!message || message.role !== 'assistant') {
        return;
      }
      if (message.content) {
        if (this.__streamingLabel) {
          this.__streamingBuffer = '';
          this.__streamingLabel = null;
        } else {
          this._append('assistant', message.content);
        }
      }
      if (message.tool_calls && message.tool_calls.length > 0) {
        this.__streamingBuffer = '';
        this.__streamingLabel = null;
      }
    },

    _onTool(ev) {
      const { name, result } = ev.getData();
      let summary = '';
      if (result && result.error) {
        summary = ' — ' + result.error;
      } else if (result && result.applied === false && result.errors && result.errors.length > 0) {
        summary = ' — ' + result.errors.map(error => error.message || '').join('; ');
      }
      this._append('tool', name + summary, !!(result && result.error));
    },

    _onError(ev) {
      this._append('error', ev.getData(), true);
    },

    _onBusyChange(ev) {
      this.__send.setEnabled(!ev.getData());
      this.__import.setEnabled(!ev.getData());
    },

    async _send() {
      const assistant = cv.ui.manager.ai.Assistant.getInstance();
      if (assistant.isBusy()) {
        return;
      }
      const text = this.__input.getValue().trim();
      if (!text && this.__pendingImages.length === 0) {
        return;
      }
      this._append('user', text || qx.locale.Manager.tr('(floor plan attached)'));
      this.__input.setValue('');
      const mode = cv.ui.manager.ai.DocumentAdapter.getFile() ? 'chat' : 'wizard';
      assistant.setMode(mode);
      this._updateStatusText();
      const images = this.__pendingImages.slice();
      this.__pendingImages = [];
      await assistant.send(text, { images });
      this._scrollToBottom();
    },

    _pickFile() {
      const input = document.createElement('input');
      input.type = 'file';
      input.addEventListener('change', () => {
        const file = input.files && input.files[0];
        if (file) {
          this._handleImport(file);
        }
      });
      input.click();
    },

    async _handleImport(file) {
      if (file.type && file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = () => {
          this.__pendingImages.push({ url: reader.result, name: file.name });
          this._append('tool', qx.locale.Manager.tr('Image attached: %1', file.name));
        };
        reader.readAsDataURL(file);
        return;
      }
      this._append('tool', qx.locale.Manager.tr('Importing %1...', file.name));
      try {
        const inventory = await cv.ui.manager.ai.Gateway.importFile(file);
        cv.ui.manager.ai.Tools.setInventory(inventory);
        const counts = qx.locale.Manager.tr(
          '%1 rooms, %2 devices, %3 capabilities',
          (inventory.rooms || []).length,
          (inventory.devices || []).length,
          (inventory.capabilities || []).length
        );
        this._append('tool', counts);
        (inventory.warnings || []).forEach(warning => this._append('tool', warning, true));
      } catch (e) {
        this._append('error', e.message || '' + e, true);
      }
    }
  }
});
