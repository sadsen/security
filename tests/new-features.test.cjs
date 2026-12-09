const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const load = () => { const ctx = vm.createContext({ window: {} }); vm.runInContext(fs.readFileSync(path.join(root, 'public/js/seen-icons.js'), 'utf8'), ctx); return ctx.window.SeenIcons; };

test('required operational icons exist in both variants', () => {
    const I = load();
    const required = ['security-officer', 'traffic-officer', 'security-patrol', 'police-car', 'checkpoint', 'control-center', 'cctv-camera', 'security-gate', 'radio',
        'car', 'suv', 'bus', 'shuttle-bus', 'truck', 'motorcycle', 'traffic-cone', 'plastic-barrier', 'concrete-barrier', 'traffic-light', 'stop-sign', 'no-entry', 'parking', 'pedestrian-crossing', 'detour-sign',
        'ambulance', 'fire-truck', 'fire-extinguisher', 'first-aid-kit', 'assembly-point', 'emergency-exit', 'warning', 'safety-equipment', 'paramedic', 'firefighter',
        'person', 'people-group', 'pedestrians', 'wheelchair', 'building', 'mosque', 'entry-gate', 'info-point', 'map-location', 'entry-exit'];
    for (const id of required) {
        for (const v of ['filled', 'outline']) {
            const svg = I.svg(id, v, '#123456');
            assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'), id + ' ' + v);
            assert.ok(!/NaN|undefined/.test(svg), 'bad geometry in ' + id);
        }
    }
});

test('search works in Arabic and English for new icons', () => {
    const I = load();
    assert.ok(I.search('كاميرا').includes('cctv-camera'));
    assert.ok(I.search('مسجد').includes('mosque'));
    assert.ok(I.search('stop').includes('stop-sign'));
    assert.ok(I.search('غرفة تحكم').includes('control-center'));
    assert.ok(I.search('ينظم الحركة').includes('traffic-officer'));
});

test('route arrow fields are optional and stay off for old routes', () => {
    const src = fs.readFileSync(path.join(root, 'public/js/main.js'), 'utf8');
    assert.match(src, /endArrow: rt\.endArrow === true/);
    assert.match(src, /\.\.\.\(rt\.endArrow === true \? \{ endArrow: true \} : \{\}\)/);
    assert.match(src, /FORWARD_CLOSED_ARROW/);
});

test('translations exist for route arrow keys', () => {
    const ctx = vm.createContext({ window: {} });
    for (const l of ['ar', 'en']) vm.runInContext(fs.readFileSync(path.join(root, 'public/js/i18n', l + '.js'), 'utf8'), ctx);
    for (const k of ['route.endArrow', 'route.endArrowHint', 'route.arrowSize', 'route.arrowSizeAuto'])
        for (const l of ['ar', 'en']) assert.equal(typeof ctx.window.SeenLocales[l][k], 'string', l + ' ' + k);
});

test('free-draw text: placeholder flow and size modes are wired', () => {
    const src = fs.readFileSync(path.join(root, 'public/js/seen-freedraw-plus.js'), 'utf8');
    assert.match(src, /text: '', backgroundStyle: 'white'/);          // new text starts empty
    assert.match(src, /input\.placeholder = String\(I18n\.t\('defaults\.new_text'\)\)/);
    assert.match(src, /function discardDraft/);
    assert.match(src, /if \(z >= ref\) return base;/);                 // adaptive default never exceeds chosen size
    assert.match(src, /'sizeMode', 'refZoom'/);                      // saved with the project
});
