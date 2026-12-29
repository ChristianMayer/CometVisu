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

describe('testing the AI document adapter', () => {
  let Adapter;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    Adapter = cv.ui.manager.ai.DocumentAdapter;
  });

  it('should detect the tile and pure structure', () => {
    expect(Adapter.getStructure('<config version="1"><main/></config>')).toBe('tile');
    expect(
      Adapter.getStructure(
        '<config xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="../visu_config_tile.xsd"/>'
      )
    ).toBe('tile');

    expect(Adapter.getStructure('<pages lib_version="9"><page name="Start"/></pages>')).toBe('pure');
  });

  it('should return null when no config is open', () => {
    spyOn(Adapter, 'getContext').and.returnValue({ main: null, openFile: null, file: null, editor: null });

    expect(Adapter.getConfig()).toBeNull();
    expect(Adapter.getFile()).toBeNull();
    expect(Adapter.getSelectionXml()).toBeNull();
  });

  it('should read the content of the active editor', () => {
    spyOn(Adapter, 'getContext').and.returnValue({
      file: { isConfigFile: () => true },
      editor: { getCurrentContent: () => '<config/>' }
    });

    expect(Adapter.getConfig()).toBe('<config/>');
    expect(Adapter.getFile()).toBeTruthy();
  });

  it('should return the XML of the selected element', () => {
    const node = new DOMParser().parseFromString('<cv-switch/>', 'text/xml').documentElement;
    spyOn(Adapter, 'getContext').and.returnValue({
      file: { isConfigFile: () => true },
      editor: { getSelected: () => ({ getNode: () => node }) }
    });

    expect(Adapter.getSelectionXml()).toContain('cv-switch');
  });

  it('should apply a whole config through the editor source applier', async () => {
    const applyContentSource = jasmine.createSpy('applyContentSource').and.resolveTo([]);
    spyOn(Adapter, 'getContext').and.returnValue({
      file: { isConfigFile: () => true },
      editor: { applyContentSource }
    });
    const errors = await Adapter.applyConfig('<config/>', 'Undo title');

    expect(errors).toEqual([]);
    expect(applyContentSource).toHaveBeenCalledWith('<config/>', 'Undo title');
  });

  it('should create a new tile config via the manager when no config is open', async () => {
    spyOn(Adapter, 'getContext').and.returnValue({ file: null, editor: null });
    const main = { _onCreate: jasmine.createSpy('_onCreate') };
    spyOn(cv.ui.manager.Main, 'getInstance').and.returnValue(main);
    await Adapter.applyConfig('<config version="1"><main/></config>', 'new');

    expect(main._onCreate).toHaveBeenCalled();
    const args = main._onCreate.calls.mostRecent().args;

    expect(args[0]).toBe('config');
    expect(args[3]).toBe('cv.ui.manager.editor.Visual');
  });

  it('should create a new pure config without a visual handler', async () => {
    spyOn(Adapter, 'getContext').and.returnValue({ file: null, editor: null });
    const main = { _onCreate: jasmine.createSpy('_onCreate') };
    spyOn(cv.ui.manager.Main, 'getInstance').and.returnValue(main);
    await Adapter.createConfig('<pages lib_version="9"/>', 'pure');

    expect(main._onCreate.calls.mostRecent().args[3]).toBeNull();
  });

  it('should replace the selected element via the visual editor', async () => {
    const element = { getNode: () => new DOMParser().parseFromString('<cv-switch/>', 'text/xml').documentElement };
    const applyElementSource = jasmine.createSpy('applyElementSource').and.resolveTo([]);
    spyOn(Adapter, 'getContext').and.returnValue({
      file: { isConfigFile: () => true },
      editor: { applyElementSource, getSelected: () => element }
    });
    const errors = await Adapter.applyElement('<cv-switch slot="x"/>');

    expect(errors).toEqual([]);
    expect(applyElementSource).toHaveBeenCalledWith(element, '<cv-switch slot="x"/>');
  });

  it('should reject element editing outside the visual editor', async () => {
    spyOn(Adapter, 'getContext').and.returnValue({ file: null, editor: null });
    const errors = await Adapter.applyElement('<cv-switch/>');

    expect(errors.length).toBe(1);
    expect(errors[0].message).toContain('visual editor');
  });

  it('should insert an element into the selected element', async () => {
    const parentNode = new DOMParser().parseFromString('<cv-group id="g"/>', 'text/xml').documentElement;
    const parent = { getNode: () => parentNode };
    const applyElementSource = jasmine.createSpy('applyElementSource').and.resolveTo([]);
    spyOn(Adapter, 'getContext').and.returnValue({
      file: { isConfigFile: () => true },
      editor: { applyElementSource, getSelected: () => parent }
    });

    const errors = await Adapter.insertElement('<cv-switch id="s"/>');

    expect(errors).toEqual([]);
    const [element, xml] = applyElementSource.calls.mostRecent().args;

    expect(element).toBe(parent);
    expect(xml).toContain('cv-switch');
    expect(xml).toContain('id="s"');
  });

  it('should reject inserting malformed XML', async () => {
    const parentNode = new DOMParser().parseFromString('<cv-group id="g"/>', 'text/xml').documentElement;
    const parent = { getNode: () => parentNode };
    const applyElementSource = jasmine.createSpy('applyElementSource');
    spyOn(Adapter, 'getContext').and.returnValue({
      file: { isConfigFile: () => true },
      editor: { applyElementSource, getSelected: () => parent }
    });

    const errors = await Adapter.insertElement('<cv-switch>');

    expect(errors.length).toBe(1);
    expect(applyElementSource).not.toHaveBeenCalled();
  });
});
