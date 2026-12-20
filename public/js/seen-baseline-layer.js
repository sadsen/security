/*
============================================================
   SEEN — طبقة «سجل الأصول الأساسي» (Baseline Register)
   إضافة لمرة واحدة: مواقع ملف Baseline Register.xlsx بأيقونة نقطة المعلومات
   • البيانات من /data/baseline-register.json (الإحداثيات مستخرجة من روابط عمود Location)
   • بطاقة عند التمرير، وتثبيت عند الضغط حتى الإغلاق أو الضغط خارجها
   • مفتاح إظهار/إخفاء ضمن «طبقات إضافية»، ويُحفظ مع المسودة والمشروع ورابط المشاركة
   • لا تجميع للعلامات؛ كل موقع بأيقونته المستقلة. لا تعديل على main.js.
   يعتمد على: MAP, UI, STATE, FREE_DRAW, bus, I18n (من main.js)
============================================================
*/
(function () {
    'use strict';

    if (typeof MAP === 'undefined' || typeof STATE === 'undefined' || typeof bus === 'undefined') return;

    const DATA_URL = '/data/baseline-register.json';
    const STATE_KEY = 'baselineRegister';
    // نفس إعدادات الأيقونة المختارة في محرر الأيقونات (نقطة معلومات، أحمر، 2x، خلفية دائرية بيضاء 29%)
    const ICON = {
        type: 'icon', iconName: 'seen:info-point:filled', color: '#ff0000', scale: 2,
        iconBackgroundEnabled: true, iconBackgroundColor: '#ffffff', iconBackgroundOpacity: 0.29, bg: true
    };

    const L = (ar, en) => (window.I18n && I18n.language === 'en') ? en : ar;
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    const layer = {
        sites: [], markers: [], visible: null, openId: null, ready: false, loading: false,

        // مخفية افتراضيًا: لا تظهر ولا تُحمَّل بياناتها في مساحة العمل الرئيسية،
        // وتظهر فقط في رابط المشاركة الذي حُفظت فيه ظاهرة، أو عند تفعيلها يدويًا.
        defaultVisible() { return false; },

        async load() {
            if (this.loading || this.ready) return;
            this.loading = true;
            try {
                const res = await fetch(DATA_URL, { cache: 'no-cache' });
                if (!res.ok) throw new Error(res.status);
                this.sites = (await res.json()).sites || [];
            } catch (e) { console.warn('Baseline layer: data not loaded', e); this.sites = []; }
            this.build();
        },

        renderIcon(el) {
            const item = Object.assign({ id: 'baseline-icon' }, ICON);
            if (typeof FREE_DRAW !== 'undefined' && typeof FREE_DRAW.renderIconContent === 'function') {
                FREE_DRAW.renderIconContent(item, el);
                delete el.dataset.freeId;
            } else {
                el.innerHTML = '<i class="material-icons" style="color:#ff0000;font-size:32px">info</i>';
            }
            el.style.cursor = 'pointer';
        },

        build() {
            if (!MAP.map || !google.maps.marker) return;
            for (const site of this.sites) {
                const el = document.createElement('div');
                el.className = 'seen-baseline-icon';
                this.renderIcon(el);
                const title = site.records.map(r => r.name).join(' / ');
                el.title = title;
                const marker = new google.maps.marker.AdvancedMarkerElement({
                    position: { lat: site.lat, lng: site.lng }, map: null, content: el,
                    title, gmpClickable: true, gmpDraggable: false, zIndex: 150
                });
                el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && !UI.infoWindowPinned) this.open(site, true); });
                el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !UI.infoWindowPinned && this.openId === site.id) this.close(); });
                marker.addListener('click', () => this.open(site, false));
                this.markers.push({ site, marker, el });
            }
            this.ready = true;
            this.apply();
            bus.on('map:zoom', () => this.markers.forEach(m => this.renderIcon(m.el)));
        },

        apply() {
            if (this.visible === null) this.visible = this.defaultVisible();
            if (!this.ready) { if (this.visible) this.load(); return; }
            this.markers.forEach(m => { m.marker.map = this.visible ? MAP.map : null; });
            if (!this.visible && this.openId) this.close();
            const cb = document.getElementById('layer-baseline-register');
            if (cb) cb.checked = this.visible;
        },

        setVisible(on) { this.visible = !!on; this.apply(); bus.emit('persist'); },

        cardHTML(site, pinned) {
            const dup = site.records.length > 1;
            const head = site.records.map(r => esc(r.name)).join('<br>');
            const fieldRows = rec => rec.fields.map(([k, v]) => {
                const val = /^https?:\/\/\S+$/.test(v)
                    ? `<a href="${esc(v)}" target="_blank" rel="noopener noreferrer" dir="ltr" style="color:#1a56db;word-break:break-all">${esc(v)}</a>`
                    : esc(v);
                return `<div style="padding:8px 0;border-bottom:1px solid rgba(15,23,42,.08)">
                    <div dir="auto" style="font-size:12px;font-weight:700;color:#475569;margin-bottom:3px;text-align:start;unicode-bidi:plaintext">${esc(k)}</div>
                    <div dir="auto" style="font-size:14px;line-height:1.6;color:#111827;text-align:start;white-space:pre-wrap;overflow-wrap:anywhere;unicode-bidi:plaintext">${val}</div>
                </div>`;
            }).join('');
            const body = site.records.map(rec => `
                <section style="margin-bottom:${dup ? '14px' : '0'}">
                    ${dup ? `<div dir="auto" style="font-weight:800;font-size:14px;padding:6px 10px;border-radius:8px;background:rgba(255,0,0,.08);color:#991b1b">${esc(rec.name)} <span style="font-weight:500;color:#6b7280">· ${esc(L('صف', 'Row'))} ${rec.row}</span></div>` : ''}
                    ${fieldRows(rec)}
                </section>`).join('');
            const note = dup ? `<div style="font-size:12px;color:#6b7280;margin-top:4px">${esc(L('سجلان في الملف بالرابط نفسه للموقع', 'Two records in the file share this location link'))}</div>` : '';
            return `<div class="glass-card-content seen-baseline-card" dir="${L('rtl', 'ltr')}" style="font-family:'Tajawal','Cairo',sans-serif;background:rgba(255,255,255,.92);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border-radius:20px;box-shadow:0 8px 32px rgba(31,38,135,.15);color:#333;width:360px;max-width:92vw;max-height:${pinned ? 'min(60vh,560px)' : 'min(42vh,380px)'};overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;pointer-events:auto">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:12px 16px;background:rgba(255,255,255,.96);border-bottom:1px solid rgba(15,23,42,.08);position:sticky;top:0;z-index:2">
                    <div style="display:flex;align-items:center;gap:8px;min-width:0">
                        <img src="/img/seen-logo.png" alt="" style="width:30px;height:30px;border-radius:50%;flex:none">
                        <div style="min-width:0"><h3 dir="auto" style="margin:0;font-size:16px;font-weight:800;line-height:1.4">${head}</h3>
                        <div style="font-size:11px;color:#6b7280">${esc(L('سجل الأصول الأساسي', 'Baseline Register'))}</div>${note}</div>
                    </div>
                    ${pinned ? `<button type="button" class="seen-baseline-close" aria-label="${esc(L('إغلاق', 'Close'))}" title="${esc(L('إغلاق', 'Close'))}" style="flex:none;width:34px;height:34px;border:1px solid #ddd;border-radius:10px;background:#fff;color:#333;font-size:22px;line-height:1;cursor:pointer">×</button>` : ''}
                </div>
                <div style="padding:4px 16px 14px">${body}</div>
            </div>`;
        },

        open(site, hoverOnly) {
            const wrap = document.createElement('div');
            wrap.innerHTML = this.cardHTML(site, !hoverOnly);
            const card = wrap.firstElementChild;
            card.querySelector('.seen-baseline-close')?.addEventListener('click', () => this.close());
            // لا تمرير للخريطة أثناء التمرير داخل البطاقة
            card.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
            const iw = UI.sharedInfoWindow;
            // التمرير بالمؤشر لا يحرّك الخريطة؛ الضغط يحرّكها لإظهار البطاقة كاملة
            iw.setOptions({ disableAutoPan: !!hoverOnly });
            google.maps.event.addListenerOnce(iw, 'domready', () => {
                const active = document.activeElement;
                if (hoverOnly && active && active.closest && active.closest('.gm-style-iw')) active.blur();
            });
            UI.openSharedInfoCard(card, { lat: site.lat, lng: site.lng }, !hoverOnly);
            iw.setOptions({ disableAutoPan: false });
            this.openId = site.id;
        },

        close() { UI.forceCloseSharedInfoCard(); this.openId = null; },

        addToggle() {
            if (MAP.shareMode) return; // وضع القراءة فقط: لا لوحة طبقات
            const group = [...document.querySelectorAll('#layers-panel .layer-group')]
                .find(g => g.querySelector('#layer-traffic'));
            if (!group || document.getElementById('layer-baseline-register')) return;
            const label = document.createElement('label');
            const cb = document.createElement('input');
            cb.type = 'checkbox'; cb.id = 'layer-baseline-register';
            cb.checked = this.visible ?? this.defaultVisible();
            cb.addEventListener('change', () => this.setVisible(cb.checked));
            const text = document.createElement('span');
            const paint = () => { text.textContent = ' ' + L('سجل الأصول الأساسي (Baseline Register)', 'Baseline Register'); };
            paint();
            document.addEventListener('seen:languagechange', paint);
            label.append(cb, text);
            group.appendChild(label);
        }
    };

    // حفظ حالة الطبقة ضمن حالة الخريطة (المسودة، ملف المشروع، رابط المشاركة)
    const origBuild = STATE.buildState.bind(STATE);
    STATE.buildState = function () {
        const st = origBuild();
        if (st) st.layers = Object.assign({}, st.layers, { [STATE_KEY]: (layer.visible ?? layer.defaultVisible()) ? 1 : 0 });
        return st;
    };
    const origApply = STATE.applyState.bind(STATE);
    STATE.applyState = function (state) {
        origApply(state);
        const v = state && state.layers && state.layers[STATE_KEY];
        // رابط المشاركة يحدد ظهور الطبقة؛ مسودة مساحة العمل أو ملف المشروع لا يُظهرانها تلقائيًا
        if (MAP.shareMode) layer.visible = !!v;
        else if (layer.visible === null) layer.visible = layer.defaultVisible();
        layer.apply();
    };

    bus.on('map:ready', () => {
        layer.addToggle();
        if (layer.visible === null) layer.visible = layer.defaultVisible();
        const cb = document.getElementById('layer-baseline-register');
        if (cb) cb.checked = layer.visible;
        MAP.map.addListener('click', () => { if (layer.openId) layer.close(); });
        layer.apply();
    });

    window.SEEN_BASELINE_LAYER = layer;
})();
