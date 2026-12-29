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

describe('testing the AI knowledge resources', () => {
  let Knowledge;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    Knowledge = cv.ui.manager.ai.Knowledge;
  });

  beforeEach(() => {
    Knowledge._cache = {};
  });

  it('should load the tool definitions from the resource', async () => {
    spyOn(window, 'fetch').and.callFake(async () => new Response(JSON.stringify({ tools: [{ type: 'function', function: { name: 'get_config' } }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      }));
    const tools = await Knowledge.getToolDefinitions();

    expect(tools.length).toBe(1);
    expect(tools[0].function.name).toBe('get_config');
  });

  it('should return an empty tool list when the resource cannot be loaded', async () => {
    spyOn(window, 'fetch').and.resolveTo(new Response('', { status: 404 }));
    const tools = await Knowledge.getToolDefinitions();

    expect(tools).toEqual([]);
  });

  it('should compose the system prompt with the session context', async () => {
    spyOn(window, 'fetch').and.callFake(async () => new Response('rule text', { status: 200 }));
    const prompt = await Knowledge.getSystemPrompt({
      structure: 'tile',
      language: 'de',
      capabilities: { tools: true, streaming: false, vision: false }
    });

    expect(prompt).toContain('rule text');
    expect(prompt).toContain('Target structure: tile');
    expect(prompt).toContain('User language: de');
    expect(prompt).toContain('Available model capabilities: tools');
    expect(prompt).toContain('cannot read images');
  });

  it('should omit the session section without context', async () => {
    spyOn(window, 'fetch').and.callFake(async () => new Response('instruction', { status: 200 }));
    const prompt = await Knowledge.getSystemPrompt();

    expect(prompt).not.toContain('## Current session');
  });
});
