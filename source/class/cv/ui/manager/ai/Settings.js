/* Settings.js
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
 * Dialog that collects and validates the AI endpoint settings (endpoint URI, API key, model). The available models
 * are loaded from the endpoint and the selected model is capability-probed. Settings are stored in the hidden
 * configuration through the backend.
 *
 * @since 0.13.0
 */
qx.Class.define('cv.ui.manager.ai.Settings', {
  extend: qx.ui.window.Window,

  construct() {
    super(qx.locale.Manager.tr('AI assistant'));
    this.set({
      layout: new qx.ui.layout.VBox(10),
      modal: true,
      showMinimize: false,
      showMaximize: false,
      allowMinimize: false,
      allowMaximize: false,
      contentPadding: 16,
      width: 520,
      centerOnAppear: true
    });
    this.getChildControl('close-button').set({ icon: cv.theme.dark.Images.getIcon('close', 18), padding: 4 });
    this.__capabilities = null;
    this._build();
    this.addListenerOnce('appear', this._load, this);
  },

  events: {
    /** data: status payload after the settings have been saved */
    saved: 'qx.event.type.Data'
  },

  members: {
    __enabled: null,
    __uri: null,
    __key: null,
    __selfsigned: null,
    __model: null,
    __loadModels: null,
    __capabilityLabel: null,
    __message: null,
    __save: null,
    __capabilities: null,
    __existingKey: false,

    _build() {
      const hint = new qx.ui.basic.Label(
        qx.locale.Manager.tr('The key is stored in the hidden configuration on the server and is not sent to the browser again.')
      );
      hint.set({ rich: true, wrap: true });
      this.add(hint);

      this.__enabled = new qx.ui.form.CheckBox(qx.locale.Manager.tr('Enable AI assistant'));
      this.__enabled.setToolTipText(
        qx.locale.Manager.tr('Enable or disable the AI assistant and the configuration wizard.')
      );
      this.add(this.__enabled);

      const grid = new qx.ui.layout.Grid(8, 6);
      grid.setColumnFlex(1, 1);
      const form = new qx.ui.container.Composite(grid);
      this.add(form);

      this.__uri = new qx.ui.form.TextField();
      this.__uri.setPlaceholder('https://api.example.com/v1');
      this.__uri.setToolTipText(
        qx.locale.Manager.tr(
          'Base URL of an OpenAI-compatible API, for example https://api.openai.com/v1 or http://localhost:11434/v1.'
        )
      );
      form.add(new qx.ui.basic.Label(qx.locale.Manager.tr('Endpoint URL')), { row: 0, column: 0 });
      form.add(this.__uri, { row: 0, column: 1 });

      this.__key = new qx.ui.form.PasswordField();
      this.__key.setPlaceholder(qx.locale.Manager.tr('Leave empty to keep the stored key'));
      this.__key.setToolTipText(qx.locale.Manager.tr('The key is stored on the server in the hidden configuration.'));
      form.add(new qx.ui.basic.Label(qx.locale.Manager.tr('API key')), { row: 1, column: 0 });
      form.add(this.__key, { row: 1, column: 1 });

      this.__selfsigned = new qx.ui.form.CheckBox(qx.locale.Manager.tr('Accept self-signed certificates'));
      this.__selfsigned.setToolTipText(
        qx.locale.Manager.tr('Accept self-signed TLS certificates for this endpoint.')
      );
      form.add(this.__selfsigned, { row: 2, column: 1 });

      this.__loadModels = new qx.ui.form.Button(qx.locale.Manager.tr('Load models'));
      this.__loadModels.setToolTipText(
        qx.locale.Manager.tr('Load the models available at this endpoint. The endpoint URL and a stored or entered key are used.')
      );
      this.__loadModels.addListener('execute', () => this._loadModelsFromEndpoint());
      form.add(this.__loadModels, { row: 3, column: 1 });

      this.__model = new qx.ui.form.SelectBox();
      this.__model.setToolTipText(qx.locale.Manager.tr('The model used for chat and tool calls.'));
      this.__model.addListener('changeSelection', () => this._onModelChanged());
      form.add(new qx.ui.basic.Label(qx.locale.Manager.tr('Model')), { row: 4, column: 0 });
      form.add(this.__model, { row: 4, column: 1 });

      this.__capabilityLabel = new qx.ui.basic.Label('');
      this.__capabilityLabel.set({ rich: true, wrap: true });
      this.add(this.__capabilityLabel);
      const capabilityHint = new qx.ui.basic.Label(
        qx.locale.Manager.tr('Icons: tools = can use the manager tools, streaming = streamed answers, vision = can read images.')
      );
      capabilityHint.set({ rich: true, wrap: true });
      this.add(capabilityHint);

      this.__message = new qx.ui.basic.Label('');
      this.__message.set({ rich: true, wrap: true, textColor: 'invalid-color', visibility: 'excluded' });
      this.add(this.__message);

      const buttons = new qx.ui.container.Composite(new qx.ui.layout.HBox(8).set({ alignX: 'right' }));
      const cancel = new qx.ui.form.Button(qx.locale.Manager.tr('Cancel'));
      cancel.addListener('execute', () => this.close());
      buttons.add(cancel);
      this.__save = new qx.ui.form.Button(qx.locale.Manager.tr('Save'));
      this.__save.addListener('execute', () => this._save());
      buttons.add(this.__save);
      this.add(buttons);
    },

    async _load() {
      try {
        const status = await cv.ui.manager.ai.Gateway.status();
        this.__enabled.setValue(!!status.enabled);
        this.__uri.setValue(status.uri || '');
        this.__existingKey = !!status.configured;
        if (status.model) {
          const item = this._addModel(status.model);
          this.__model.setSelection([item]);
        }
        if (status.capabilities) {
          this.__capabilities = status.capabilities;
          this._showCapabilities();
        }
      } catch (e) {
        this._showMessage(e.message || '' + e);
      }
    },

    _showMessage(text) {
      this.__message.set({ value: text || '', visibility: text ? 'visible' : 'excluded' });
    },

    _addModel(modelId) {
      const item = new qx.ui.form.ListItem(modelId, null, modelId);
      item.setModel(modelId);
      this.__model.add(item);
      return item;
    },

    _getCredentials() {
      return {
        uri: this.__uri.getValue().trim(),
        key: this.__key.getValue(),
        selfsigned: this.__selfsigned.getValue()
      };
    },

    async _loadModelsFromEndpoint() {
      this._showMessage('');
      const credentials = this._getCredentials();
      if (!credentials.uri) {
        this._showMessage(qx.locale.Manager.tr('Please enter the endpoint URL first.'));
        return;
      }
      this.__loadModels.setEnabled(false);
      try {
        const payload = { uri: credentials.uri, selfsigned: credentials.selfsigned };
        if (credentials.key) {
          payload.key = credentials.key;
        }
        const models = await cv.ui.manager.ai.Gateway.models(payload);
        const current = this.__model.getSelection()[0];
        const currentId = current ? current.getModel() : null;
        this.__model.removeAll();
        models.forEach(model => this._addModel(model.id));
        if (currentId) {
          const match = Array.from(this.__model.getChildren()).find(item => item.getModel() === currentId);
          if (match) {
            this.__model.setSelection([match]);
          }
        }
        this._showMessage('');
      } catch (e) {
        this._showMessage(e.message || '' + e);
      } finally {
        this.__loadModels.setEnabled(true);
      }
    },

    async _onModelChanged() {
      const selection = this.__model.getSelection();
      if (!selection || selection.length === 0) {
        return;
      }
      const model = selection[0].getModel();
      const credentials = this._getCredentials();
      const payload = { uri: credentials.uri, model, selfsigned: credentials.selfsigned };
      if (credentials.key) {
        payload.key = credentials.key;
      }
      this.__capabilities = null;
      this._showCapabilities();
      try {
        this.__capabilities = await cv.ui.manager.ai.Gateway.probe(payload);
        this._showCapabilities();
      } catch (e) {
        this._showMessage(e.message || '' + e);
      }
    },

    _showCapabilities() {
      const caps = this.__capabilities;
      if (!caps) {
        this.__capabilityLabel.setValue('');
        this.__capabilityLabel.resetToolTipText();
        return;
      }
      const mark = value => (value ? '&#10004;' : '&#10008;');
      const t = qx.locale.Manager.tr;
      this.__capabilityLabel.setValue(
        t('Tools') + ': ' + mark(caps.tools) + ' &nbsp; ' + t('Streaming') + ': ' + mark(caps.streaming) +
          ' &nbsp; ' + t('Vision') + ': ' + mark(caps.vision)
      );
      const details = caps.details || {};
      const explanation = qx.locale.Manager.tr(
        'Tools: the model can call the manager tools. Streaming: the model streams its answer. Vision: the model can read floor plan images.'
      );
      const tooltip = details.toolsError ? explanation + ' (' + details.toolsError + ')' : explanation;
      this.__capabilityLabel.setToolTipText(tooltip);
    },

    async _save() {
      this._showMessage('');
      const selection = this.__model.getSelection();
      const model = selection && selection.length > 0 ? selection[0].getModel() : null;
      const credentials = this._getCredentials();
      const enabled = this.__enabled.getValue();
      if (enabled && (!credentials.uri || !model)) {
        this._showMessage(qx.locale.Manager.tr('An endpoint URL and a model are required to enable the assistant.'));
        return;
      }
      const payload = {
        enabled,
        uri: credentials.uri,
        model: model || '',
        selfsigned: credentials.selfsigned,
        capabilities: this.__capabilities || undefined
      };
      if (credentials.key) {
        payload.key = credentials.key;
      }
      this.__save.setEnabled(false);
      try {
        const status = await cv.ui.manager.ai.Gateway.saveSettings(payload);
        this.fireDataEvent('saved', status);
        this.close();
      } catch (e) {
        this._showMessage(e.message || '' + e);
      } finally {
        this.__save.setEnabled(true);
      }
    }
  }
});
