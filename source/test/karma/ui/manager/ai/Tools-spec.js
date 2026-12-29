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

describe('testing the AI tools', () => {
  let Tools;
  let Adapter;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    Tools = cv.ui.manager.ai.Tools;
    Adapter = cv.ui.manager.ai.DocumentAdapter;
  });

  afterEach(() => {
    Tools.setInventory(null);
  });

  it('should return an empty inventory with a warning before any import', async () => {
    Tools.setInventory(null);
    const result = await Tools.execute('get_inventory');

    expect(result.devices).toEqual([]);
    expect(result.warnings.length).toBe(1);
  });

  it('should return the imported inventory', async () => {
    Tools.setInventory({ devices: [{ id: 'dev_1', name: 'Lamp' }] });
    const result = await Tools.execute('get_inventory');

    expect(result.devices).toEqual([{ id: 'dev_1', name: 'Lamp' }]);
  });

  it('should return the open configuration', async () => {
    spyOn(Adapter, 'getConfig').and.returnValue('<config version="1"/>');
    spyOn(Adapter, 'getFile').and.returnValue({ getName: () => 'visu_config.xml' });
    spyOn(Adapter, 'getStructure').and.returnValue('tile');
    const result = await Tools.execute('get_config');

    expect(result.open).toBeTrue();
    expect(result.file).toBe('visu_config.xml');
    expect(result.structure).toBe('tile');
    expect(result.config).toBe('<config version="1"/>');
  });

  it('should report a valid configuration', async () => {
    spyOn(Adapter, 'validate').and.resolveTo(true);

    expect(await Tools.execute('validate_config', { xml: '<config/>' })).toEqual({ valid: true, errors: [] });
  });

  it('should report validation errors', async () => {
    spyOn(Adapter, 'validate').and.resolveTo([{ line: 2, message: 'bad' }]);
    const result = await Tools.execute('validate_config', { xml: '<config/>' });

    expect(result.valid).toBeFalse();
    expect(result.errors).toEqual([{ line: 2, message: 'bad' }]);
  });

  it('should apply a configuration to the open document', async () => {
    spyOn(Adapter, 'getFile').and.returnValue({});
    const applyConfig = spyOn(Adapter, 'applyConfig').and.resolveTo([]);
    const result = await Tools.execute('apply_config', { xml: '<config/>', title: 'AI' });

    expect(result).toEqual({ applied: true, errors: [] });
    expect(applyConfig).toHaveBeenCalledWith('<config/>', 'AI');
  });

  it('should create a configuration when none is open', async () => {
    spyOn(Adapter, 'getFile').and.returnValue(null);
    const createConfig = spyOn(Adapter, 'createConfig').and.resolveTo([]);
    const result = await Tools.execute('apply_config', { xml: '<config/>', name: 'demo' });

    expect(result.applied).toBeTrue();
    expect(createConfig).toHaveBeenCalledWith('<config/>', 'demo');
  });

  it('should describe a widget from the schema', async () => {
    spyOn(Adapter, 'getStructure').and.returnValue('tile');
    const element = {
      getPlainDocumentation: () => ['Switches a light.'],
      getAllowedAttributes: () => ({
        mapping: { getPlainDocumentation: () => ['A mapping'], isRequired: () => true }
      }),
      getAllowedElements: () => ({ 'cv-address': {} }),
      getRequiredElements: () => ['cv-address']
    };
    const schema = { getStructure: () => 'tile', getElementNode: name => (name === 'cv-switch' ? element : null) };
    spyOn(cv.ui.manager.model.Schema, 'getInstance').and.resolveTo(schema);
    const result = await Tools.execute('describe_widget', { name: 'cv-switch' });

    expect(result.found).toBeTrue();
    expect(result.documentation).toBe('Switches a light.');
    expect(result.attributes.mapping.required).toBeTrue();
    expect(result.children).toEqual(['cv-address']);
    expect(result.requiredChildren).toEqual(['cv-address']);
  });

  it('should report an unknown widget', async () => {
    spyOn(Adapter, 'getStructure').and.returnValue('tile');
    const schema = { getStructure: () => 'tile', getElementNode: () => null };
    spyOn(cv.ui.manager.model.Schema, 'getInstance').and.resolveTo(schema);
    const result = await Tools.execute('describe_widget', { name: 'cv-unknown' });

    expect(result.found).toBeFalse();
  });

  it('should search the schema widget names', async () => {
    const schema = {
      getStructure: () => 'tile',
      getWidgetNames: () => ['cv-switch', 'cv-dimmer', 'cv-page']
    };
    spyOn(cv.ui.manager.model.Schema, 'getInstance').and.resolveTo(schema);
    const result = await Tools.execute('search_schema', { query: 'swi' });

    expect(result.results.some(entry => entry.name === 'cv-switch')).toBeTrue();
    expect(result.results.some(entry => entry.name === 'cv-page')).toBeFalse();
  });

  it('should reject an unknown tool', async () => {
    await expectAsync(Tools.execute('does_not_exist')).toBeRejectedWithError('Unknown tool: does_not_exist');
  });
});
