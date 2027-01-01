/* controllerinput-spec.js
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
 * 59 Temple Place - Suite 330, Boston, MA 02111-1307, USA
 */

describe('testing the controllerinput plugin', function () {
  let widget;
  let pageWidget;
  let container;

  beforeAll(function (done) {
    cv.util.ScriptLoader.getInstance().setAllQueued(false);
    qx.io.PartLoader.require(
      ['plugin-controllerinput'],
      function () {
        cv.util.ScriptLoader.getInstance().addListenerOnce('finished', () => done());
        qx.event.Timer.once(
          function () {
            cv.util.ScriptLoader.getInstance().setAllQueued(true);
            cv.TemplateEngine.getInstance().setPartsLoaded(true);
          },
          this,
          10
        );
      },
      this
    );
  });

  afterEach(function () {
    container?.remove();
    container = null;
    widget?.dispose();
    widget = null;
    pageWidget?.dispose();
    pageWidget = null;
  });

  /**
   * Parses controller XML and creates the corresponding widget instance.
   * @param {string} xml controller widget markup
   */
  function create(xml) {
    const page = new DOMParser().parseFromString(`<page visible="false">${xml}</page>`, 'application/xml')
      .documentElement;
    const pageData = cv.parser.pure.WidgetParser.parse(page, 'id', null, 'text');
    pageWidget = cv.ui.structure.WidgetFactory.createInstance(pageData.$$type, pageData);
    const data = cv.data.Model.getInstance().getWidgetData(pageData.children[0]);
    widget = cv.ui.structure.WidgetFactory.createInstance(data.$$type, data);
    return widget;
  }

  /**
   * Mounts the widget and runs its DOM-ready setup.
   * @returns {HTMLDivElement} mounted container
   */
  function mount() {
    container = document.createElement('div');
    container.className = 'widget_container';
    container.id = widget.getPath();
    container.style.width = '220px';
    container.innerHTML = widget.getDomString();
    document.body.appendChild(container);
    widget.setParentWidget(pageWidget);
    widget._onDomReady();
    return container;
  }

  it('omits the chart when no history source is configured', function () {
    create(`<controllerinput min="10" max="30">
      <label>Setpoint</label>
      <address transform="DPT:9" variant="actual">1/2/3</address>
      <address transform="DPT:9" variant="setpoint">1/2/4</address>
    </controllerinput>`);

    expect(widget.getContent().ts).toEqual([]);
    expect(widget.getShowGrid()).toBeFalse();
    expect(widget._getInnerDomString()).not.toContain('diagram');
  });

  it('uses all history sources supported by the diagram parser', function () {
    create(`<controllerinput min="10" max="30" series="custom"
                           seriesStart="end-3day" seriesEnd="now" seriesResolution="60">
      <label>Setpoint</label>
      <axis unit=" °C">temperature</axis>
      <address transform="DPT:9" variant="actual">1/2/3</address>
      <address transform="DPT:9" variant="setpoint">1/2/4</address>
      <rrd>room.temperature</rrd>
      <influx measurement="room.temperature" field="value"/>
      <iobroker>knx.0.room.temperature</iobroker>
    </controllerinput>`);

    expect(widget.getContent().ts.map(series => series.tsType)).toEqual(['rrd', 'influx', 'iobroker']);
    expect(widget.getSeriesSettings({}, false)).toEqual({ start: 'end-3day', end: 'now', res: 60 });
    expect(widget._getInnerDomString()).toContain('class="sparkline diagram"');
  });

  it('adjusts the arc with pointer and keyboard input and commits the setpoint', function () {
    create(`<controllerinput min="10" max="30" step="0.5" format="%.1f °C">
      <label>Setpoint</label>
      <address transform="DPT:9" variant="setpoint" mode="readwrite">1/2/4</address>
    </controllerinput>`);
    const root = mount();
    const gauge = root.querySelector('.controllerinput-gauge');
    const range = root.querySelector('.controllerinput-setpoint');
    gauge.style.width = '200px';
    gauge.style.height = '100px';

    expect(range.getAttribute('aria-label')).toBe('Setpoint');
    expect(getComputedStyle(range).clipPath).toBe('inset(50%)');
    spyOn(widget, 'sendToBackend');

    const bounds = gauge.getBoundingClientRect();
    const pointer = (type, clientX) => new PointerEvent(type, {
      bubbles: true,
      pointerId: 3,
      pointerType: 'mouse',
      button: 0,
      isPrimary: true,
      clientX,
      clientY: bounds.bottom
    });

    gauge.dispatchEvent(pointer('pointerdown', bounds.left + 1));
    document.dispatchEvent(pointer('pointermove', bounds.right - 1));
    document.dispatchEvent(pointer('pointerup', bounds.right - 1));

    expect(range.value).toBe('30');
    expect(root.querySelector('.handler').hidden).toBeFalse();
    expect(widget.sendToBackend).toHaveBeenCalledWith(30, jasmine.any(Function));

    gauge.dispatchEvent(pointer('pointerdown', bounds.left + 1));
    document.dispatchEvent(pointer('pointermove', bounds.left + 1));
    document.dispatchEvent(pointer('pointercancel', bounds.left + 1));

    expect(range.value).toBe('30');
    expect(root.querySelector('.handlervalue').textContent).toBe('30.0 °C');
    expect(widget.sendToBackend).toHaveBeenCalledTimes(1);

    range.value = '15';
    range.dispatchEvent(new Event('input', { bubbles: true }));
    range.dispatchEvent(new Event('change', { bubbles: true }));

    expect(root.querySelector('.handlervalue').textContent).toBe('15.0 °C');
    expect(widget.sendToBackend).toHaveBeenCalledWith(15, jasmine.any(Function));
  });
});
