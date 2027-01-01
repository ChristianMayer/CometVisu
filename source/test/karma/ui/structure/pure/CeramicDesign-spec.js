/* CeramicDesign-spec.js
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

describe('Ceramic design', function () {
  let frame;
  let doc;
  const rect = element => element.getBoundingClientRect();

  beforeEach(async function () {
    frame = document.createElement('iframe');
    frame.style.width = '680px';
    document.body.appendChild(frame);
    doc = frame.contentDocument;
    for (const file of ['designglobals.css', 'pure/ceramic/basic.css']) {
      const link = doc.createElement('link');
      link.rel = 'stylesheet';
      link.href = '/base/source/resource/designs/' + file;
      await new Promise((resolve, reject) => {
        link.onload = resolve;
        link.onerror = reject;
        doc.head.appendChild(link);
      });
    }
  });

  afterEach(function () {
    frame.remove();
  });

  /**
   * Builds the same label and state key emitted by a Pure switch.
   * @param {string} label device name
   * @returns {string} widget markup
   */
  function windowSwitch(label) {
    return `<div class="widget_container" data-type="switch"><div class="widget switch">
      <div class="label">${label}</div><div class="actor switchUnpressed"><div class="value">zu</div></div>
      </div></div>`;
  }

  it('ships a Pure demo with a comparison row and local sample values only in test mode', async function () {
    const base = '/base/source/resource/demo/';
    const config = await fetch(base + 'visu_config_demo_ceramic.xml');

    expect(config.ok).toBeTrue();
    if (!config.ok) {
      return;
    }
    const xml = new DOMParser().parseFromString(await config.text(), 'application/xml');

    expect(xml.documentElement.getAttribute('design')).toBe('ceramic');
    expect(xml.querySelectorAll('group[class="comparison"] > switch').length).toBeGreaterThanOrEqual(2);
    expect(new Set([...xml.querySelectorAll('group > *:has(> address)')].map(e => e.tagName)).size)
      .toBeGreaterThanOrEqual(9);

    expect(new Set([...xml.querySelectorAll('group[flavour]')].map(e => e.getAttribute('flavour'))).size)
      .toBeGreaterThanOrEqual(3);
    const controller = xml.querySelector('group > controllerinput');

    expect(xml.querySelector('plugins > plugin[name="controllerinput"]')).not.toBeNull();
    expect(controller).not.toBeNull();
    if (controller) {
      const actualAddress = controller.querySelector('address[variant="actual"]').textContent;
      const setpointAddress = controller.querySelector('address[variant="setpoint"]').textContent;
      const history = [...controller.querySelectorAll('influx')].map(series => [
        series.getAttribute('variant'),
        series.getAttribute('measurement'),
        series.getAttribute('field'),
        series.querySelector('tag')?.getAttribute('value')
      ]);

      expect(history).toEqual([
        ['actual', 'timeseries_db/KNX_LINE27', 'Val', actualAddress],
        ['setpoint', 'timeseries_db/KNX_LINE27', 'Val', setpointAddress]
      ]);

      expect(controller.querySelectorAll('rrd, iobroker').length).toBe(0);
      expect([...xml.querySelectorAll('group > infotrigger > address')]
        .some(slide => slide.textContent === setpointAddress)).toBeTrue();
    }
    const tabletSpan = selector => Number(xml.querySelector(selector).getAttribute('colspan-m'));

    expect(tabletSpan('group[class="temperature-scale"] > layout') +
      tabletSpan('group[class="comparison"] > layout')).toBe(12);
    for (const selector of ['roundbar', 'info']) {
      expect(tabletSpan('group[class="power-scale"] > ' + selector + ' > layout')).toBe(3);
    }
    const script = xml.querySelector('files > file[type="js"]').textContent;
    const values = new Map();
    frame.contentWindow.cv = {
      Config: { testMode: false },
      Transform: { encodeBusAndRaw: (address, value) => ({ raw: value }) },
      data: { Model: { getInstance: () => ({ onUpdate: (key, value) => values.set(key, value) }) } }
    };
    /** Run the demo's own initialization against the iframe's isolated model. */
    async function loadSampleValues() {
      const file = doc.createElement('script');
      file.src = '/base/source/' + script;
      await new Promise((resolve, reject) => {
        file.onload = resolve;
        file.onerror = reject;
        doc.head.appendChild(file);
      });
    }
    await loadSampleValues();

    expect(values.size).toBe(0);
    frame.contentWindow.cv.Config.testMode = true;
    await loadSampleValues();
    const switches = [...xml.querySelectorAll('group[class="comparison"] > switch > address')];

    expect(switches.map(address => values.get(address.textContent))).toEqual([0, 1, 0]);
    for (const address of xml.querySelectorAll('address')) {
      expect(values.has(address.textContent)).withContext(address.textContent).toBeTrue();
    }
  });

  it('joins unequal tiles at the baseline and fills an incomplete row at each breakpoint', function () {
    doc.body.innerHTML = `<div class="page pageActive"><div class="clearfix">
      <div class="widget_container" data-colspan="5"><div class="widget info" style="min-height:110px">A</div></div>
      <div class="widget_container" data-colspan="4"><div class="widget info">B</div></div>
      <div class="widget_container" data-colspan="12"><div class="widget info">C</div></div></div></div>`;
    for (const width of [320, 768, 1280]) {
      frame.style.width = width + 'px';
      const [a, b, c] = [...doc.querySelectorAll('.info')].map(rect);

      expect(a.height).toBeGreaterThanOrEqual(110);
      expect(b.bottom).toBeCloseTo(a.bottom, 0);
      expect(b.right).toBeCloseTo(c.right, 0);
      expect(c.top - b.bottom).toBeLessThanOrEqual(1.1);
    }
  });

  it('honours two choices per line without forcing each button onto its own row', function () {
    frame.style.width = '290px';
    const actor = '<div class="actor"><div class="value">Lesen</div></div>';
    doc.body.innerHTML = `<div class="widget_container"><div class="widget multitrigger"><div class="actor_container">
      ${actor}${actor}<br>${actor}${actor}<br></div></div></div>`;
    const [a, b, c, d] = [...doc.querySelectorAll('.actor')].map(rect);

    expect(a.top).toBe(b.top);
    expect(c.top).toBe(d.top);
    expect(c.top).toBeGreaterThanOrEqual(a.bottom);
    expect(a.width).toBeGreaterThan(100);
  });

  it('omits the relocated navbar placeholder and contains an intrinsic SVG instrument', function () {
    doc.body.innerHTML = `<div class="page pageActive"><div class="clearfix">
      <div class="widget_container" data-type="navbar" data-colspan="6"></div>
      <div class="widget_container" data-colspan="6"><div class="widget roundbar"><div class="actor">
      <svg viewBox="0 0 90 120" width="100%" height="100%"></svg></div></div></div></div></div>`;

    expect(rect(doc.querySelector('[data-type="navbar"]')).width).toBe(0);
    const gauge = rect(doc.querySelector('svg'));

    expect(gauge.height).toBeGreaterThan(40);
    expect(gauge.height).toBeLessThan(140);
  });

  it('scales the solar meter to its live kilowatt reading', function () {
    doc.body.innerHTML = `<div class="widget group custom_power-scale"><div class="group-body">
      <div class="widget_container" data-colspan="12" data-type="info" data-state="1.5">
      <div class="widget info"><div class="actor"><div class="value">1.5 kW</div></div></div></div></div></div>`;
    const cell = doc.querySelector('.widget_container');
    const info = cell.querySelector('.info');
    if (!doc.defaultView.CSS.supports('width', 'calc(1px * attr(data-state type(<number>), 0))')) {
      expect(rect(info.querySelector('.value')).height).toBeGreaterThan(0);
      return;
    }
    const length = () => parseFloat(doc.defaultView.getComputedStyle(info, '::after').width);
    const quarter = length();

    expect(quarter).toBeCloseTo(rect(info).width / 4, 0);
    cell.dataset.state = '4.5';

    expect(length()).toBeCloseTo(quarter * 3, 0);
  });

  it('keeps command feedback inside the last cell at phone width', function () {
    frame.style.width = '320px';
    doc.body.innerHTML = windowSwitch('Leselampe');
    const cell = doc.querySelector('.widget_container');
    cell.dataset.pending = 'true';

    expect(cell.scrollWidth).toBeLessThanOrEqual(cell.clientWidth);
  });

  it('keeps a spanned instrument on its grid and backs the unused tracks with the panel', function () {
    doc.body.innerHTML = `<div class="page pageActive"><div class="clearfix">
      <div class="widget_container" data-colspan="4" data-rowspan="2"><div class="widget info">A</div></div>
      <div class="widget_container" data-colspan="6"><div class="widget info">B</div></div>
      <div class="widget_container" data-colspan="6"><div class="widget info">C</div></div></div></div>`;
    const [a, b, c] = [...doc.querySelectorAll('.info')].map(rect);

    expect(a.height).toBeGreaterThan(b.height);
    expect(a.bottom).toBeCloseTo(c.bottom, 0);
    expect(c.left).toBeCloseTo(b.left, 0);
    const surface = doc.defaultView.getComputedStyle(doc.querySelector('.page > .clearfix'));

    expect(surface.backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
  });

  it('lets each pressed window occupy the lower heading band without moving its peers', function () {
    doc.body.innerHTML = `<div class="widget_container"><div class="widget group custom_comparison">
      <div class="group-body"><h2 class="group-header">Fenster und Balkontüren</h2>
      ${['Küche', 'Balkon', 'Wohnzimmer'].map(windowSwitch).join('')}</div></div></div>`;
    const cells = doc.querySelectorAll('.switch');
    const heading = doc.querySelector('h2');
    const text = doc.createRange();
    text.selectNodeContents(heading);
    const origin = rect(cells[0]);
    const baseline = rect(cells[1]).bottom;
    for (const cell of [cells[1], cells[2]]) {
      cell.querySelector('.actor').classList.replace('switchUnpressed', 'switchPressed');

      expect(rect(cell).top).toBeLessThan(rect(heading).bottom - 6);
      expect(rect(cell).top).toBeGreaterThanOrEqual(text.getBoundingClientRect().bottom);
      expect(rect(cell).bottom).toBeCloseTo(baseline, 0);
    }

    expect(rect(cells[0]).top).toBe(origin.top);
    expect(rect(cells[0]).bottom).toBe(origin.bottom);
    expect(rect(cells[2]).left).toBeGreaterThan(rect(cells[1]).left);
    cells[1].querySelector('.actor').classList.replace('switchPressed', 'switchUnpressed');

    expect(rect(cells[1]).top).toBeCloseTo(origin.top, 0);
    frame.style.width = '195px';

    expect(rect(cells[2]).top).toBeGreaterThanOrEqual(rect(cells[1]).bottom);
  });

  it('shares the mode heading only with a selected single-row segment', function () {
    doc.body.innerHTML = `<div class="widget_container"><div class="widget multitrigger">
      <div class="label">Heizung</div>
      <div class="actor_container"><div class="actor switchUnpressed"><div class="value">Eco</div></div>
      <div class="actor switchPressed"><div class="value">Komfort</div></div></div></div></div>`;
    const [off, on] = doc.querySelectorAll('.actor');
    const label = doc.querySelector('.label');

    expect(rect(on).top).toBeLessThan(rect(label).bottom - 6);
    expect(rect(on).bottom).toBeCloseTo(rect(off).bottom, 0);
    on.insertAdjacentHTML('beforebegin', '<br>');

    expect(rect(on).top).toBeGreaterThanOrEqual(rect(off).bottom);
  });

  it('keeps a switch compact with readable names and a touch-sized key', function () {
    doc.body.innerHTML = windowSwitch('Temperaturüberwachung im Wohnzimmer');
    const label = doc.querySelector('.label');
    const actor = doc.querySelector('.actor');

    expect(rect(label).right).toBeLessThanOrEqual(rect(actor).left);
    expect(parseFloat(doc.defaultView.getComputedStyle(label).fontSize)).toBeGreaterThanOrEqual(14);
    expect(rect(actor).height).toBeGreaterThanOrEqual(44);
  });

  it('fits a full-width child inside a six-column room without implicit tracks', function () {
    doc.body.innerHTML = `<div class="widget_container" data-colspan="6"><div class="widget group">
      <div class="group-body"><h2 class="group-header">Heizung</h2>
      <div class="widget_container" data-colspan="12"><div class="widget slide">Solltemperatur</div></div>
      </div></div></div>`;
    const group = doc.querySelector('.group-body');

    expect(doc.defaultView.getComputedStyle(group).gridTemplateColumns.split(' ').length).toBe(6);
    expect(rect(doc.querySelector('h2')).width).toBeCloseTo(rect(doc.querySelector('.slide')).width, 0);
  });

  it('plots temperature readings on a common scale and leaves an unknown reading empty', function () {
    doc.body.innerHTML = `<div class="widget group custom_temperature-scale"><div class="group-body">
      <h2 class="group-header">Solltemperaturen</h2><div class="widget_container" data-type="info">
      <div class="widget info"><div class="actor"><div class="value">–</div></div></div></div></div></div>`;
    const cell = doc.querySelector('.widget_container');
    const info = cell.querySelector('.info');
    if (!doc.defaultView.CSS.supports('height', 'calc(1px * attr(data-state type(<number>), 0))')) {
      expect(rect(info.querySelector('.value')).height).toBeGreaterThan(0);
      return;
    }
    const plotHeight = () => parseFloat(doc.defaultView.getComputedStyle(info, '::after').height);

    expect(plotHeight()).toBe(0);
    cell.dataset.state = '15';
    const quarter = plotHeight();

    expect(quarter).toBeGreaterThan(0);
    cell.dataset.state = '25';

    expect(plotHeight()).toBeCloseTo(quarter * 3, 0);
    cell.dataset.state = '30';
    const full = plotHeight();
    cell.dataset.state = '35';

    expect(plotHeight()).toBe(full);
    cell.dataset.state = 'unknown';

    expect(plotHeight()).toBe(0);
  });

  it('contains both ends of a formatted Celsius slider at phone width', async function () {
    frame.style.width = '320px';
    doc.body.style.fontSize = '13px';
    doc.body.innerHTML = `<div class="widget_container"><div class="widget slide">
      <div class="label">Solltemperatur</div>
      <div class="actor ui-slider ui-slider-horizontal"><button class="ui-slider-handle">30.0 °C</button>
      </div></div></div>`;
    await doc.fonts.ready;
    const track = rect(doc.querySelector('.ui-slider'));
    const tile = rect(doc.querySelector('.slide'));
    const handle = doc.querySelector('button');
    // Pure positions the handle centre at either end of the measured track.
    for (const distance of [0, track.width]) {
      handle.style.transform = 'translateX(' + (distance - rect(handle).width / 2) + 'px)';

      expect(rect(handle).left).toBeGreaterThanOrEqual(tile.left);
      expect(rect(handle).right).toBeLessThanOrEqual(tile.right);
    }
  });

  it('fits a short destination and its reading on one side-nav row', function () {
    doc.body.innerHTML = `<div id="navbarLeft" style="width: 200px"><div class="navbar">
      <div class="widget pagejump infoaction"><div class="label">⌂</div>
      <div class="actor switchUnpressed"><div class="value">Wohnen</div></div>
      <div class="widget_container widgetinfo"><div class="widget_container"><div class="widget info">
      <div class="actor"><div class="value">16°</div></div></div></div></div></div></div></div>`;
    const name = rect(doc.querySelector('.pagejump > .actor'));
    const badge = rect(doc.querySelector('.widgetinfo'));

    expect(badge.left).toBeGreaterThanOrEqual(name.right);
    expect(badge.top).toBeLessThan(name.bottom);
  });

  it('reserves space for both a navbar destination and its populated value', function () {
    doc.body.innerHTML = `<div id="navbarLeft" style="width: 200px"><div class="navbar">
      <div class="widget pagejump infoaction"><div class="label">Wohnzimmer</div><div class="actor"></div>
      <div class="widget_container widgetinfo"><div class="widget_container"><div class="widget info">
      <div class="actor"><div class="value">21 °C</div></div></div></div></div></div></div></div>`;
    const label = rect(doc.querySelector('.label'));
    const badge = rect(doc.querySelector('.widgetinfo'));

    expect(badge.left >= label.right || badge.top >= label.bottom).toBeTrue();
    expect(badge.right).toBeLessThanOrEqual(rect(doc.querySelector('.navbar')).right);
  });
});
