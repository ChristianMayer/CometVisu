/* ControllerInput.js (c) 2016-2027 by Christian Mayer and the CometVisu contributors.
 *
 * This program is free software; you can redistribute it and/or modify it
 * under the terms of the GNU General Public License as published by the Free
 * Software Foundation; either version 3 of the License, or (at your option)
 * any later version.
 *
 * This program is distributed in the hope that it will be useful, but WITHOUT
 * ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
 * FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public License for
 * more details.
 *
 * You should have received a copy of the GNU General Public License along
 * with this program; if not, write to the Free Software Foundation, Inc.,
 * 59 Temple Place - Suite 330, Boston, MA  02111-1307, USA
 */
 
/**
 * Displays the current reading and setpoint with an optional configured trend.
 * @asset(plugins/controllerinput/controllerinput.css)
 */
qx.Class.define('cv.plugins.ControllerInput', {
  extend: cv.plugins.diagram.AbstractDiagram,
  include: [cv.ui.common.Update],

  statics: {
    parse(xml, path, flavour, pageType) {
      const data = cv.plugins.diagram.AbstractDiagram.parse(
        xml, path, flavour, pageType, this.getAttributeToPropertyMappings()
      );
      cv.parser.pure.WidgetParser.parseFormat(xml, path);
      cv.parser.pure.WidgetParser.parseAddress(xml, path, (src, transform, mode, variant) => [true, variant]);
      return data;
    },

    getAttributeToPropertyMappings() {
      return {
        min: { default: '0', transform: parseFloat },
        max: { default: '100', transform: parseFloat },
        step: { default: '0.5', transform: parseFloat },
        colorActual: { default: '#0000f0' },
        colorSetpoint: { default: '#f0f000' },
        colorControl: { default: '#f00000' }
      };
    }
  },

  construct(props) {
    super(props);
    this._init = true;
  },

  properties: {
    showGrid: {
      refine: true,
      init: false
    },
    min: { check: 'Number', init: 0 },
    max: { check: 'Number', init: 100 },
    step: { check: 'Number', init: 0.5 },
    colorActual: { check: 'Color', init: '#0000f0' },
    colorSetpoint: { check: 'Color', init: '#f0f000' },
    colorControl: { check: 'Color', init: '#f00000' }
  },

  members: {
    __gauge: null,
    __range: null,
    __appearTopic: null,
    __changeSetpoint: null,
    __boundArcPointerDown: null,
    __boundArcPointerMove: null,
    __boundArcPointerUp: null,
    __boundArcPointerCancel: null,
    __boundRangeInput: null,
    __activePointer: null,
    __previousSetpoint: null,
    __previousRangeValue: null,
    __previousAriaValueText: null,
    __setpoint: null,

    _onDomReady() {
      if (this.$$domReady) {
        return;
      }

      this.setLegendInline(false);
      this.setRestartOnVisible(true);
      this.__gauge = this.getDomElement().querySelector('.controllerinput-gauge');
      this.__range = this.getDomElement().querySelector('.controllerinput-setpoint');
      this.__changeSetpoint = () => this.sendToBackend(
        this.__range.valueAsNumber, address => address.variantInfo === 'setpoint'
      );
      this.__boundArcPointerDown = this.__onArcPointerDown.bind(this);
      this.__boundArcPointerMove = this.__onArcPointerMove.bind(this);
      this.__boundArcPointerUp = this.__onArcPointerUp.bind(this);
      this.__boundArcPointerCancel = this.__onArcPointerCancel.bind(this);
      this.__boundRangeInput = this.__onRangeInput.bind(this);
      this.__gauge.addEventListener('pointerdown', this.__boundArcPointerDown);
      this.__range.addEventListener('input', this.__boundRangeInput);
      this.__range.addEventListener('change', this.__changeSetpoint);
      this.__range.setAttribute(
        'aria-label', this.getDomElement().querySelector('.label')?.textContent || 'Setpoint'
      );
      this.__range.setAttribute('aria-valuetext', this.applyFormat(undefined, this.__range.valueAsNumber));
      this.__appearTopic = 'page.' + this.getParentPage().getPath() + '.appear';
      qx.event.message.Bus.subscribe(this.__appearTopic, this.__draw, this);
      const seriesList = this.getContent().ts;
      for (const series of seriesList) {
        series.color ??= this.__seriesColor(series.variant);
      }
      super._onDomReady();
    },

    // The native range supports touch and keyboard through the same command path.
    initListeners() {},

    _getInnerDomString() {
      const min = this.getMin();
      const max = this.getMax();
      const chart = this.getContent().ts.length ? '<div class="sparkline diagram"></div>' : '';
      return `<div class="actor">
        <div class="controllerinput-gauge">
          <div class="roundbarbox"><div class="roundbarbackground border"></div>
          <div class="roundbarbackground color"></div><div class="roundbarclip"><div class="roundbar"></div></div></div>
          <div class="handler" hidden><div class="handlervalue"></div></div>
          <div class="value">–</div>
          <div class="smallvalue left">${min}</div><div class="smallvalue right">${max}</div>
        </div>${chart}
        </div><input class="controllerinput-setpoint" type="range" min="${min}" max="${max}"
          step="${this.getStep()}">`;
    },

    __draw() {
      if (!this.getActor().offsetWidth) {
        return;
      }

      if (this.getContent().ts.length && this._init) {
        this.initDiagram(false);
      }

      const marker = this.getActor().querySelector('.handler');
      if (this.__setpoint === null) {
        marker.hidden = true;
      } else {
        const angle = this.__fraction(this.__setpoint) * 180 - 90;
        marker.hidden = false;
        marker.style.setProperty('--controllerinput-angle', angle + 'deg');
        marker.querySelector('.handlervalue').textContent = this.applyFormat(undefined, this.__setpoint);
      }
    },

    __onArcPointerDown(event) {
      if (event.button !== 0 || event.isPrimary === false) {
        return;
      }

      event.preventDefault();
      this.__activePointer = event.pointerId;
      this.__previousSetpoint = this.__setpoint;
      this.__previousRangeValue = this.__range.value;
      this.__previousAriaValueText = this.__range.getAttribute('aria-valuetext');
      this.__range.focus({ preventScroll: true });
      document.addEventListener('pointermove', this.__boundArcPointerMove);
      document.addEventListener('pointerup', this.__boundArcPointerUp);
      document.addEventListener('pointercancel', this.__boundArcPointerCancel);
      this.__setpointFromPointer(event);
    },

    __onArcPointerMove(event) {
      if (event.pointerId !== this.__activePointer) {
        return;
      }

      event.preventDefault();
      this.__setpointFromPointer(event);
    },

    __onArcPointerUp(event) {
      if (event.pointerId !== this.__activePointer) {
        return;
      }

      this.__setpointFromPointer(event);
      const changed = this.__range.value !== this.__previousRangeValue;
      this.__clearArcDrag();
      if (changed) {
        this.__range.dispatchEvent(new Event('change', { bubbles: true }));
      }
    },

    __onArcPointerCancel(event) {
      if (event.pointerId !== this.__activePointer) {
        return;
      }

      this.__range.value = this.__previousRangeValue;
      this.__setpoint = this.__previousSetpoint;
      if (this.__previousAriaValueText === null) {
        this.__range.removeAttribute('aria-valuetext');
      } else {
        this.__range.setAttribute('aria-valuetext', this.__previousAriaValueText);
      }
      this.__clearArcDrag();
      this.__draw();
    },

    __onRangeInput() {
      this.__setpoint = this.__range.valueAsNumber;
      this.__range.setAttribute('aria-valuetext', this.applyFormat(undefined, this.__setpoint));
      this.__draw();
    },

    __setpointFromPointer(event) {
      const bounds = this.__gauge.getBoundingClientRect();
      if (!bounds.width || !bounds.height) {
        return;
      }

      const dx = event.clientX - (bounds.left + bounds.width / 2);
      const dy = bounds.bottom - event.clientY;
      const fraction = Math.max(0, Math.min(1, Math.atan2(dx, dy) / Math.PI + 0.5));
      const value = this.getMin() + fraction * (this.getMax() - this.getMin());
      this.__range.value = value;
      this.__onRangeInput();
    },

    __clearArcDrag() {
      document.removeEventListener('pointermove', this.__boundArcPointerMove);
      document.removeEventListener('pointerup', this.__boundArcPointerUp);
      document.removeEventListener('pointercancel', this.__boundArcPointerCancel);
      this.__activePointer = null;
      this.__previousSetpoint = null;
      this.__previousRangeValue = null;
      this.__previousAriaValueText = null;
    },

    __fraction(value) {
      return Math.max(0, Math.min(1, (value - this.getMin()) / (this.getMax() - this.getMin())));
    },

    __seriesColor(variant) {
      return {
        actual: this.getColorActual(),
        setpoint: this.getColorSetpoint(),
        control: this.getColorControl()
      }[variant];
    },

    _update(address, data) {
      const settings = this.getAddress()[address];
      const value = cv.Transform.decode(settings, data);
      if (!Number.isFinite(value)) {
        return;
      }

      const variant = settings.variantInfo;
      if (variant === 'actual') {
        this.getValueElement().textContent = this.applyFormat(address, value);
        this.getActor().querySelector('.roundbar').style.transform =
          'rotate(' + (180 + 180 * this.__fraction(value)) + 'deg)';
      } else if (variant === 'setpoint') {
        this.__setpoint = value;
        this.__range.value = value;
        this.__range.setAttribute('aria-valuetext', this.applyFormat(address, value));
      }

      this.__draw();
    }
  },

  destruct() {
    this.__gauge?.removeEventListener('pointerdown', this.__boundArcPointerDown);
    this.__clearArcDrag();
    this.__range?.removeEventListener('input', this.__boundRangeInput);
    this.__range?.removeEventListener('change', this.__changeSetpoint);
    if (this.__appearTopic) {
      qx.event.message.Bus.unsubscribe(this.__appearTopic, this.__draw, this);
    }
  },

  defer(statics) {
    cv.util.ScriptLoader.getInstance().addStyles('plugins/controllerinput/controllerinput.css');
    cv.parser.pure.WidgetParser.addHandler('controllerinput', statics);
    cv.ui.structure.WidgetFactory.registerClass('controllerinput', statics);
  }
});
