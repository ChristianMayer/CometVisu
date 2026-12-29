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

describe('testing the AI settings dialog', () => {
  let Gateway;
  let Settings;
  let appRoot;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    spyOn(qx.bom.webfonts.Validator.prototype, 'validate');
    qx.theme.manager.Meta.getInstance().setTheme(cv.theme.Dark);
    Gateway = cv.ui.manager.ai.Gateway;
    Settings = cv.ui.manager.ai.Settings;
  });

  beforeEach(() => {
    // the dialog is a window, it needs an application root
    appRoot = new qx.ui.root.Inline(document.body.appendChild(document.createElement('div')));
    spyOn(qx.core.Init.getApplication(), 'getRoot').and.returnValue(appRoot);
  });

  const walk = (widget, visitor) => {
    if (!widget) {
      return;
    }
    visitor(widget);
    if (typeof widget.getChildren === 'function') {
      widget.getChildren().forEach(child => walk(child, visitor));
    }
  };

  const findWidget = (dialog, check) => {
    let found = null;
    walk(dialog, widget => {
      if (!found && check(widget)) {
        found = widget;
      }
    });
    return found;
  };

  const getSelectBox = dialog => findWidget(dialog, widget => widget instanceof qx.ui.form.SelectBox);

  const getUriField = dialog =>
    findWidget(
      dialog,
      widget => widget instanceof qx.ui.form.TextField && !(widget instanceof qx.ui.form.PasswordField)
    );

  const getCheckBoxes = dialog => {
    const boxes = [];
    walk(dialog, widget => {
      if (widget instanceof qx.ui.form.CheckBox) {
        boxes.push(widget);
      }
    });
    return boxes;
  };

  const getLabels = dialog => {
    const labels = [];
    walk(dialog, widget => {
      if (widget instanceof qx.ui.basic.Label) {
        labels.push(widget.getValue());
      }
    });
    return labels;
  };

  const createDialog = () => new Settings();

  afterEach(function () {
    const node = appRoot.getContentElement().getDomElement();
    appRoot.destroy();
    this.flushDisposeQueue();
    qx.html.Element.flush();
    node.remove();
  });

  it('should load the stored status and select the stored model without errors', async () => {
    spyOn(Gateway, 'status').and.resolveTo({
      enabled: true,
      configured: true,
      uri: 'https://example.org/v1',
      model: 'model-a',
      capabilities: { tools: true, streaming: true, vision: false }
    });
    spyOn(Gateway, 'probe').and.resolveTo({ tools: true, streaming: true, vision: false });
    const dialog = createDialog();
    await dialog._load();

    const select = getSelectBox(dialog);

    expect(select).toBeTruthy();
    const selection = select.getSelection();

    expect(selection.length).toBe(1);
    expect(selection[0].getModel()).toBe('model-a');
    expect(getUriField(dialog).getValue()).toBe('https://example.org/v1');
    dialog.destroy();
  });

  it('should load the models of the endpoint into the dropdown', async () => {
    spyOn(Gateway, 'status').and.resolveTo({ enabled: false, configured: false, uri: '', model: null });
    const modelsSpy = spyOn(Gateway, 'models').and.resolveTo([{ id: 'model-a' }, { id: 'model-b' }]);
    spyOn(Gateway, 'probe').and.resolveTo({});
    const dialog = createDialog();
    await dialog._load();
    getUriField(dialog).setValue('https://example.org/v1');

    await dialog._loadModelsFromEndpoint();

    expect(modelsSpy).toHaveBeenCalled();
    const select = getSelectBox(dialog);
    const ids = select.getChildren().map(item => item.getModel());

    expect(ids).toEqual(['model-a', 'model-b']);
    dialog.destroy();
  });

  it('should probe the selected model and show the capabilities', async () => {
    spyOn(Gateway, 'status').and.resolveTo({ enabled: false, configured: false, uri: '', model: null });
    spyOn(Gateway, 'probe').and.resolveTo({ tools: true, streaming: false, vision: true });
    const dialog = createDialog();
    await dialog._load();
    const select = getSelectBox(dialog);
    const item = dialog._addModel('model-a');
    select.setSelection([item]);

    await dialog._onModelChanged();

    const capabilityLabel = findWidget(
      dialog,
      widget =>
        widget instanceof qx.ui.basic.Label &&
        typeof widget.getValue() === 'string' &&
        widget.getValue().includes('&#10004;')
    );

    expect(capabilityLabel).toBeTruthy();
    expect(capabilityLabel.getValue()).toContain('&#10008;');
    // the explanation must be set as a text tooltip (not as a ToolTip instance)
    expect(capabilityLabel.getToolTipText()).toContain('Tools');
    dialog.destroy();
  });

  it('should save the settings and emit the status', async () => {
    spyOn(Gateway, 'status').and.resolveTo({ enabled: false, configured: false, uri: '', model: null });
    const saveSpy = spyOn(Gateway, 'saveSettings').and.resolveTo({ enabled: true, configured: true });
    spyOn(Gateway, 'probe').and.resolveTo({});
    const dialog = createDialog();
    await dialog._load();
    const enabledCheckBox = getCheckBoxes(dialog)[0];
    enabledCheckBox.setValue(true);
    getUriField(dialog).setValue('https://example.org/v1');
    const select = getSelectBox(dialog);
    select.setSelection([dialog._addModel('model-a')]);
    const saved = [];
    dialog.addListener('saved', ev => saved.push(ev.getData()));

    await dialog._save();

    expect(saveSpy).toHaveBeenCalled();
    const payload = saveSpy.calls.mostRecent().args[0];

    expect(payload.enabled).toBeTrue();
    expect(payload.uri).toBe('https://example.org/v1');
    expect(payload.model).toBe('model-a');
    // an empty key field must not overwrite a stored key
    expect(payload.key).toBeUndefined();
    expect(saved.length).toBe(1);
    dialog.destroy();
  });

  it('should not save when enabled without endpoint or model', async () => {
    spyOn(Gateway, 'status').and.resolveTo({ enabled: false, configured: false, uri: '', model: null });
    const saveSpy = spyOn(Gateway, 'saveSettings').and.resolveTo({});
    const dialog = createDialog();
    await dialog._load();
    getCheckBoxes(dialog)[0].setValue(true);

    await dialog._save();

    expect(saveSpy).not.toHaveBeenCalled();
    const expectedMessage = qx.locale.Manager.tr('An endpoint URL and a model are required to enable the assistant.');

    expect(getLabels(dialog)).toContain(expectedMessage);
    dialog.destroy();
  });

  it('should show the error message when loading the models fails', async () => {
    spyOn(Gateway, 'status').and.resolveTo({ enabled: false, configured: false, uri: '', model: null });
    spyOn(Gateway, 'models').and.rejectWith(new Error('Unauthorized'));
    const dialog = createDialog();
    await dialog._load();
    getUriField(dialog).setValue('https://example.org/v1');

    await dialog._loadModelsFromEndpoint();

    expect(getLabels(dialog).some(text => typeof text === 'string' && text.includes('Unauthorized'))).toBeTrue();
    dialog.destroy();
  });
});
