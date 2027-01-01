/* ceramic-flat.js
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

// Seed the showcase devices, including the rooms shared with demo_flat. In test mode the mock backend
// echoes subsequent writes, so the real controls can change these values.
if (cv.Config.testMode) {
  const values = [
    ['12/7/10', 'DPT:1.001', 0],
    ['12/7/11', 'DPT:1.001', 1],
    ['12/7/12', 'DPT:1.001', 0],
    ['12/7/13', 'DPT:20.102', 'comfort'],
    ['12/7/15', 'DPT:9', 21],
    ['12/7/25', 'DPT:9', 18.5],
    ['12/7/9', 'DPT:9', 20.5],
    ['12/7/99', 'DPT:9', 22],
    ['12/7/35', 'DPT:9', 22],
    ['12/7/36', 'DPT:9', 20.5],
    ['12/7/37', 'DPT:5.001', 67],
    ['12/7/38', 'DPT:5.001', 30],
    ['12/7/39', 'DPT:5.001', 12],
    ['12/7/14', 'DPT:5.001', 64],
    ['12/7/21', 'DPT:1.001', 1],
    ['12/7/31', 'DPT:5.010', 1],
    ['12/7/32', 'DPT:5.001', 36],
    ['12/7/33', 'DPT:5.001', 48],
    ['12/7/34', 'DPT:5.010', 1],
    ['12/7/60', 'DPT:5.001', 80],
    ['12/7/61', 'DPT:9', 26.5],
    ['12/7/62', 'DPT:9', 8],
    ['12/7/80', 'DPT:5.001', 74],
    ['12/7/81', 'DPT:9', 4.2],
    ['12/7/82', 'DPT:9', 2.4],
    ['12/7/83', 'DPT:9', 1.8]
  ];
  const model = cv.data.Model.getInstance();
  for (const [address, transform, value] of values) {
    model.onUpdate(address, cv.Transform.encodeBusAndRaw({ transform }, value).raw);
  }
}
