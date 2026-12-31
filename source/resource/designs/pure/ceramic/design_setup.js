//
//  Design setup for the pure design
//
//   Copyright (C) 2012 by Christian Mayer
//   cometvisu (at) ChristianMayer.de
//
//   This program is free software; you can redistribute it and/or modify
//   it under the terms of the GNU General Public License as published by
//   the Free Software Foundation; either version 2 of the License, or
//   (at your option) any later version.
//
//   This program is distributed in the hope that it will be useful,
//   but WITHOUT ANY WARRANTY; without even the implied warranty of
//   MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
//   GNU General Public License for more details.
//
//   You should have received a copy of the GNU General Public License
//   along with this program; if not, write to the
//   Free Software Foundation, Inc.,
//   59 Temple Place - Suite 330, Boston, MA  02111-1307, USA.
//
//////////////////////////////////////////////////////////////////////////////

qx.event.message.Bus.subscribe('setup.dom.finished.before', function() {
  document.querySelector('#navbarLeft').dataset['columns'] = 6;
  document.querySelector('#navbarRight').dataset['columns'] = 6;

  // The CSS grid uses the same column count as the pure layout engine.
  // Expose it as a custom property so the grid template follows the config.
  const settings = cv.Config.configSettings || {};
  const columns = String(parseFloat(settings.defaultColumns || cv.Config.defaultColumns || 12));
  document.querySelector('#main').dataset['columns'] = columns;
  document.documentElement.style.setProperty('--cv-columns', columns);
});
