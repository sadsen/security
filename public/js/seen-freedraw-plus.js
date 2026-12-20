/*
============================================================
   SEEN Free-Draw Plus — تحسينات الرسم الحر
   • مكتبة أيقونات بأسلوب PowerPoint (Filled + Outline) عبر SeenIcons
   • تحديد العناصر، نسخ/قص/لصق/تكرار/حذف بالاختصارات والقائمة اليمنى
   • تدوير الأيقونات والنصوص (مقبض تدوير بأسلوب PowerPoint + إدخال رقمي)، شفافية النص ومحاذاته
   • توافق كامل مع ملفات الخرائط القديمة: الحقول الجديدة اختيارية،
     وحقل iconName القديم يبقى كما هو (أيقونات Google Material تعمل كما كانت)
   يعتمد على: FREE_DRAW, MAP, UI, bus (من main.js) و window.SeenIcons
============================================================
*/
(function () {
    'use strict';

    if (typeof FREE_DRAW === 'undefined' || typeof bus === 'undefined' || !window.SeenIcons) {
        console.warn('SEEN free-draw plus: dependencies missing, skipped.');
        return;
    }

    const FD = FREE_DRAW;
    const Icons = window.SeenIcons;
    const proto = Object.getPrototypeOf(FD);
    const L = (ar, en) => (window.I18n && I18n.language === 'en') ? en : ar;
    const dir = () => (window.I18n ? I18n.dir : 'rtl');
    const toast = (ar, en) => bus.emit('toast', window.I18n ? I18n.live(() => L(ar, en)) : ar);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    const DEFAULT_SEEN_COLOR = '#1f2937';
    const SEEN_BASE_SIZE = 32;
    const EXTRA_FIELDS = { icon: ['rotation', 'bg', 'opacity', 'customSvg'], text: ['opacity', 'align', 'rotation', 'sizeMode', 'refZoom'] };
    const canEdit = () => !MAP.shareMode && MAP.editMode;

    /* ---------------- عرض الأيقونات ---------------- */
    // يدعم نسختي main.js: الأحدث (renderIconContent + تحجيم حسب التكبير + خلفية دائرية)
    // والأقدم (أيقونة Material ثابتة الحجم).
    const HAS_RENDER = typeof proto.renderIconContent === 'function';

    function seenSize(item) {
        if (HAS_RENDER && typeof FD.iconPixelSize === 'function') {
            return Math.max(8, Math.round(FD.iconPixelSize(item) * SEEN_BASE_SIZE / 24));
        }
        return Math.round(SEEN_BASE_SIZE * (Number(item.scale) || 1));
    }

    function renderSeenIcon(item, element) {
        const ref = Icons.parse(item.iconName);
        const size = seenSize(item);
        const circle = item.iconBackgroundEnabled === true && typeof FD.iconBackground === 'function' ? FD.iconBackground(item) : null;
        const plate = !circle && item.bg !== false && size >= 14;
        const label = Icons.icons[ref.id][window.I18n && I18n.language === 'en' ? 'en' : 'ar'];
        element.style.cssText = 'position:relative;display:flex;align-items:center;justify-content:center;line-height:0;';
        element.innerHTML =
            (circle ? `<span class="free-draw-icon-background" aria-hidden="true" style="position:absolute;inset:-12%;border-radius:50%;pointer-events:none;background-color:${circle.iconBackgroundColor};opacity:${circle.iconBackgroundOpacity}"></span>` : '') +
            `<div class="seen-map-icon${plate ? ' seen-map-icon--plate' : ''}" style="position:relative;width:${size}px;height:${size}px">` +
            `<img src="${Icons.dataUri(ref.id, ref.variant, item.color)}" width="${size}" height="${size}" alt="${esc(label)}" draggable="false"></div>`;
    }

    function iconOpacity(item) {
        const op = Number(item.opacity);
        return Number.isFinite(op) && op > 0 && op < 1 ? String(op) : '';
    }
    // أيقونة مستوردة يحملها العنصر نفسه (تعمل في روابط المشاركة وعلى أجهزة أخرى)
    function ensureCustom(item) {
        const m = /^seen:(u-[a-z0-9]+):/.exec(String(item.iconName || ''));
        if (m && !Icons.icons[m[1]] && typeof item.customSvg === 'string') CustomIcons.registerSvg(m[1], item.customSvg);
    }
    // أيقونة من حزمة Fluent لم تُحمَّل بعد: عنصر نائب ثم إعادة الرسم بعد التحميل
    let packWaiting = false;
    function renderPending(item, element) {
        const size = seenSize(item);
        element.style.cssText = 'position:relative;display:flex;align-items:center;justify-content:center;line-height:0;';
        element.innerHTML = `<div class="seen-map-icon" style="position:relative;width:${size}px;height:${size}px"></div>`;
        if (packWaiting) return;
        packWaiting = true;
        Icons.loadPack().then(ok => {
            packWaiting = false;
            if (ok) FD.items.forEach(i => { if (i.type === 'icon' && i.marker && Icons.parse(i.iconName) && /^seen:fl-/.test(i.iconName)) decorateIcon(i); });
        });
    }

    function finishIcon(item, el) {
        if (!el) return;
        el.style.opacity = iconOpacity(item);
        applyRotation(item, el);
        el.dataset.freeId = item.id;
        el.classList.toggle('seen-fd-selected', selected === item);
        syncHandle(item, el);
    }

    function decorateIcon(item) {
        const el = item.marker && item.marker.content;
        if (!el) return;
        ensureCustom(item);
        if (HAS_RENDER) FD.renderIconContent(item, el);
        else if (Icons.parse(item.iconName)) renderSeenIcon(item, el);
        else if (Icons.isPackRef(item.iconName)) renderPending(item, el);
        finishIcon(item, el);
    }

    function decorateText(item, el) {
        el = el || (item.marker && item.marker.content);
        if (!el) return;
        const op = Number(item.opacity);
        el.style.opacity = Number.isFinite(op) && op > 0 && op < 1 ? String(op) : '';
        el.style.textAlign = ['right', 'center', 'left'].includes(item.align) ? item.align : '';
        applyRotation(item, el);
        el.dataset.freeId = item.id;
        el.classList.toggle('seen-fd-selected', selected === item);
        syncHandle(item, el);
    }

    /* ---------------- التدوير (أيقونات ونصوص) ---------------- */
    // الزاوية تُحفظ بالدرجات 0–359. التدوير بـ CSS حول مركز العنصر، فلا يتغير موضعه على الخريطة
    // ولا تنعكس الحروف العربية أو الإنجليزية؛ وhtml2canvas يدعم التحويل نفسه في التصدير.
    function normRotation(value) {
        const v = Math.round(Number(value) || 0) % 360;
        return v < 0 ? v + 360 : v;
    }

    function applyRotation(item, el) {
        const rot = normRotation(item.rotation);
        el.style.transform = rot ? `rotate(${rot}deg)` : '';
        el.style.transformOrigin = '50% 50%';
        if (!el.style.position) el.style.position = 'relative';
    }

    function setRotation(item, value) {
        const rot = normRotation(value);
        if (rot) item.rotation = rot; else delete item.rotation;
        return rot;
    }

    let rotating = null;
    function syncHandle(item, el) {
        el = el || (item.marker && item.marker.content);
        if (!el) return;
        const want = selected === item && canEdit();
        let handle = el.querySelector(':scope > .seen-rot-handle');
        if (!want) { if (handle && rotating?.item !== item) handle.remove(); return; }
        if (handle) return;
        handle = document.createElement('span');
        handle.className = 'seen-rot-handle';
        handle.setAttribute('role', 'slider');
        handle.setAttribute('aria-label', L('مقبض التدوير', 'Rotation handle'));
        handle.title = L('اسحب للتدوير — Shift للقفز كل 15°', 'Drag to rotate — hold Shift to snap by 15°');
        handle.innerHTML = '<span class="seen-rot-angle" dir="ltr"></span>';
        const marker = item.marker;
        const lockDrag = () => { if (marker) marker.gmpDraggable = false; };
        const unlockDrag = () => { if (marker && !rotating) marker.gmpDraggable = canEdit(); };
        handle.addEventListener('pointerover', lockDrag);
        handle.addEventListener('pointerout', unlockDrag);
        handle.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); });
        handle.addEventListener('dblclick', e => { e.preventDefault(); e.stopPropagation(); });
        handle.addEventListener('pointerdown', e => {
            if (!canEdit()) return;
            e.preventDefault(); e.stopPropagation();
            lockDrag();
            const host = item.marker && item.marker.content;
            if (!host) return;
            const r = host.getBoundingClientRect();
            rotating = { item, host, cx: r.left + r.width / 2, cy: r.top + r.height / 2, before: normRotation(item.rotation), id: e.pointerId };
            host.classList.add('seen-rotating');
            try { handle.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
        });
        handle.addEventListener('pointermove', e => {
            if (!rotating || rotating.item !== item || e.pointerId !== rotating.id) return;
            e.preventDefault(); e.stopPropagation();
            let deg = Math.atan2(e.clientX - rotating.cx, -(e.clientY - rotating.cy)) * 180 / Math.PI;
            deg = normRotation(deg);
            if (e.shiftKey) deg = normRotation(Math.round(deg / 15) * 15);
            else { const near = Math.round(deg / 90) * 90; if (Math.abs(deg - near) <= 3) deg = normRotation(near); }
            setRotation(item, deg);
            applyRotation(item, rotating.host);
            handle.querySelector('.seen-rot-angle').textContent = deg + '°';
        });
        const end = e => {
            if (!rotating || rotating.item !== item) return;
            e.preventDefault(); e.stopPropagation();
            const changed = normRotation(item.rotation) !== rotating.before;
            rotating.host.classList.remove('seen-rotating');
            try { handle.releasePointerCapture(rotating.id); } catch (_) { /* ignore */ }
            rotating = null;
            unlockDrag();
            if (changed) bus.emit('persist'); // خطوة تراجع واحدة لكل عملية تدوير
        };
        handle.addEventListener('pointerup', end);
        handle.addEventListener('pointercancel', end);
        el.appendChild(handle);
    }

    /* ---------------- الحقول الإضافية (حفظ/تحميل) ---------------- */
    let pending = null; // id → بيانات العنصر أثناء applyState
    function takeExtras(item) {
        const data = pending && pending.get(item.id);
        if (!data) return;
        (EXTRA_FIELDS[item.type] || []).forEach(k => { if (data[k] !== undefined) item[k] = data[k]; });
    }

    const orig = {
        renderIconContent: proto.renderIconContent,
        createIconMarker: proto.createIconMarker,
        updateIconMarker: proto.updateIconMarker,
        createTextMarker: proto.createTextMarker,
        applyTextBackgroundStyle: proto.applyTextBackgroundStyle,
        exportState: proto.exportState,
        applyState: proto.applyState,
        attachEditCardEvents: proto.attachEditCardEvents,
        deleteItem: proto.deleteItem
    };

    // ينشئ العلامة مع ربط مستمع السحب دائمًا، ثم يضبط قابلية السحب حسب وضع التحرير الحالي،
    // حتى تبقى العناصر (ومنها المنسوخة) قابلة للنقل عند تفعيل التحرير بعد تحميل الخريطة.
    function createWithDrag(fn, item) {
        const previous = FD.editMode;
        FD.editMode = true;
        try { fn.call(FD, item); } finally { FD.editMode = previous; }
        if (item.marker) item.marker.gmpDraggable = canEdit();
    }
    bus.on('editMode:change', on => {
        FD.editMode = !!on;
        FD.items.forEach(i => { if (i.marker) i.marker.gmpDraggable = !!on && !MAP.shareMode; });
        if (!on) { hideMenu(); clearSelection(); }
    });

    if (HAS_RENDER) {
        FD.renderIconContent = function (item, element) {
            ensureCustom(item);
            if (Icons.parse(item.iconName)) renderSeenIcon(item, element);
            else if (Icons.isPackRef(item.iconName)) renderPending(item, element);
            else orig.renderIconContent.call(this, item, element);
            finishIcon(item, element);
        };
    }

    FD.createIconMarker = function (item) {
        takeExtras(item);
        createWithDrag(orig.createIconMarker, item);
        decorateIcon(item);
        wireItem(item);
    };
    FD.updateIconMarker = function (item) {
        orig.updateIconMarker.call(this, item);
        decorateIcon(item);
    };
    FD.createTextMarker = function (item) {
        takeExtras(item);
        createWithDrag(orig.createTextMarker, item);
        decorateText(item);
        wireItem(item);
    };
    if (typeof proto.updateTextMarker === 'function') {
        const origUpdateText = proto.updateTextMarker;
        FD.updateTextMarker = function (item) {
            origUpdateText.call(this, item);
            decorateText(item);
        };
    }
    FD.applyTextBackgroundStyle = function (element, item) {
        orig.applyTextBackgroundStyle.call(this, element, item);
        applyTextSize(item, element);
        decorateText(item, element);
    };

    /* ---------------- حجم النص ---------------- */
    // النص يُعرض داخل AdvancedMarkerElement، أي بوحدة بكسل الشاشة (CSS px) وليس بوحدات الخريطة؛
    // Google ترسم العلامة مواجهة للشاشة دائمًا، فلا يتأثر حجمها أو شكلها بالتكبير أو الميل (Tilt) أو الاتجاه (Heading).
    // الوضع الثابت (الافتراضي): حجم ثابت = fontSize بالبكسل.
    // الوضع المتناسب: fontSize هو الحجم عند مستوى التكبير refZoom الذي حُدِّد عنده، ويتضاعف/ينتصف مع كل مستوى
    // كما تتضاعف الخريطة نفسها (2^Δzoom)، ضمن حدود تمنع اختفاءه أو تضخمه. يُحسب مرة واحدة من القيم المحفوظة
    // (لا تراكم لمعاملات تكبير).
    const TEXT_MIN_PX = 8;
    const TEXT_MAX_FACTOR = 4;
    const TEXT_MAX_PX = 120;
    function currentZoom() {
        const map = FD.map || MAP.map;
        const z = map && map.getZoom ? Number(map.getZoom()) : NaN;
        return Number.isFinite(z) ? z : null;
    }
    // الأوضاع: (بدون sizeMode) = يصغر عند التصغير فقط [الافتراضي]، 'fixed' = ثابت على الشاشة، 'map' = متناسب مع الخريطة.
    // الوضع الافتراضي يستخدم منحنى تصغير الأيقونات نفسه (2^(0.65·Δzoom)) لتصغر النصوص والأيقونات بتناسق واحد،
    // ولا يتجاوز النص أبدًا الحجم الذي حدده المستخدم عند التكبير.
    const ICON_ZOOM_CURVE = 0.65; // نفس الأس في FREE_DRAW.iconPixelSize
    const TEXT_MIN_ADAPTIVE_PX = 10;
    let viewRefZoom = null; // مستوى التكبير المحفوظ مع المشروع/الرابط: مرجع النصوص القديمة التي لا تحمل refZoom
    function textRefZoom(item) {
        const ref = Number(item.refZoom);
        if (Number.isFinite(ref)) return ref;
        if (Number.isFinite(viewRefZoom)) return viewRefZoom;
        if (!Number.isFinite(item._autoRef)) { const z = currentZoom(); if (z !== null) item._autoRef = z; }
        return item._autoRef;
    }
    function textDisplayPx(item) {
        const base = Number(item.fontSize) || 16;
        if (item.sizeMode === 'fixed') return base;
        const z = currentZoom(), ref = textRefZoom(item);
        if (z === null || !Number.isFinite(ref)) return base;
        if (item.sizeMode === 'map') {
            const px = base * Math.pow(2, z - ref);
            return Math.max(Math.min(TEXT_MIN_PX, base), Math.min(px, Math.min(base * TEXT_MAX_FACTOR, TEXT_MAX_PX)));
        }
        if (z >= ref) return base;
        return Math.max(Math.min(TEXT_MIN_ADAPTIVE_PX, base), base * Math.pow(2, (z - ref) * ICON_ZOOM_CURVE));
    }
    const scalePx = (value, r) => String(value || '').replace(/(-?\d*\.?\d+)px/g, (m, v) => (Math.round(parseFloat(v) * r * 100) / 100) + 'px');
    function applyTextSize(item, el) {
        // منع تضخيم النص تلقائيًا في متصفحات الجوال (Text autosizing / text-size-adjust)
        el.style.webkitTextSizeAdjust = '100%';
        el.style.textSizeAdjust = '100%';
        const base = Number(item.fontSize) || 16;
        const px = textDisplayPx(item);
        el.dataset.seenTextSize = item.sizeMode === 'map' || item.sizeMode === 'fixed' ? item.sizeMode : 'adaptive';
        if (px === base) return;
        const r = px / base;
        // تُطبَّق النسبة على القيم الأصلية التي أعادت ضبطها applyTextBackgroundStyle للتو، فلا تتراكم
        el.style.fontSize = (Math.round(px * 100) / 100) + 'px';
        ['padding', 'borderRadius', 'maxWidth', 'borderWidth'].forEach(k => { if (el.style[k]) el.style[k] = scalePx(el.style[k], r); });
    }
    function refreshMapSizedTexts() {
        FD.items.forEach(i => { if (i.type === 'text' && i.sizeMode !== 'fixed' && i.marker && i.marker.content) FD.applyTextBackgroundStyle(i.marker.content, i); });
    }
    bus.on('map:zoom', refreshMapSizedTexts);
    if (typeof STATE !== 'undefined' && typeof STATE.applyState === 'function') {
        const origApplyState = STATE.applyState;
        STATE.applyState = function (state) {
            const z = Number(state && state.map && state.map.z);
            if (Number.isFinite(z)) viewRefZoom = z; // لقطات التراجع لا تحمل map فيبقى المرجع كما هو
            return origApplyState.apply(this, arguments);
        };
    }
    FD.exportState = function () {
        const result = orig.exportState.call(this);
        (result.freeDraw || []).forEach((data, i) => {
            const item = this.items[i];
            if (!item || item.id !== data.id) return;
            (EXTRA_FIELDS[item.type] || []).forEach(k => { if (item[k] !== undefined) data[k] = item[k]; });
            // نص بلا مرجع تكبير (من مشروع قديم): يُحفظ المرجع الفعلي المستخدم في العرض حتى يظهر
            // بالحجم نفسه في الرابط المشترك والمشروع المحفوظ مهما كان مستوى التكبير عند المشاركة
            if (item.type === 'text' && item.sizeMode !== 'fixed' && data.refZoom === undefined) {
                const ref = textRefZoom(item);
                if (Number.isFinite(ref)) data.refZoom = Math.round(ref * 100) / 100;
            }
        });
        return result;
    };
    FD.applyState = function (state) {
        const selectedId = selected && selected.id;
        pending = state && Array.isArray(state.freeDraw) ? new Map(state.freeDraw.map(d => [d.id, d])) : null;
        try { orig.applyState.call(this, state); } finally { pending = null; }
        selected = null;
        const again = selectedId && this.items.find(i => i.id === selectedId);
        if (again) select(again);
        hideMenu();
    };
    FD.deleteItem = function (item) {
        if (selected === item) selected = null;
        orig.deleteItem.call(this, item);
    };
    // إدراج أيقونة: نفس سلوك الإصدار السابق، مع لون داكن افتراضي لأيقونات سِين
    FD.addIcon = function (latLng) {
        this.iconPicker.show(iconName => {
            const seen = !!Icons.parse(iconName);
            const item = { id: newId(), type: 'icon', position: latLng, iconName, color: seen ? DEFAULT_SEEN_COLOR : '#4285f4', scale: 1 };
            if (seen) item.bg = true;
            const cm = /^seen:(u-[a-z0-9]+):/.exec(iconName);
            if (cm && Icons.icons[cm[1]]) { item.customSvg = Icons.icons[cm[1]].custom; item.bg = false; }
            this.createIconMarker(item);
            this.items.push(item);
            bus.emit('persist');
            bus.emit('toast', I18n.live(() => I18n.msg('ui_82c042ce1f', null, '', '')));
            MAP.modeFreeDraw = false;
            UI.setActiveMode('default');
            select(item);
        });
    };

    // إضافة نص: «نص جديد» عبارة إرشادية فقط (placeholder) وليست محتوى. العنصر يبقى مسودة غير محفوظة
    // حتى يُحفظ بمحتوى فعلي؛ الإلغاء أو الإغلاق أو الحفظ دون محتوى لا يضيف أي عنصر إلى الخريطة أو المشروع.
    FD.addText = function (latLng) {
        const item = { id: newId(), type: 'text', position: latLng, text: '', backgroundStyle: 'white', textColor: '#000000', fontSize: 16, _draft: true };
        this.createTextMarker(item);
        MAP.modeFreeDraw = false;
        UI.setActiveMode('default');
        if (canEdit()) this.openEditCard(item);
        else discardDraft(item);
    };
    function discardDraft(item) {
        if (!item || !item._draft) return;
        if (item.marker) item.marker.map = null;
        FD.items = FD.items.filter(i => i !== item);
        if (selected === item) selected = null;
    }

    /* ---------------- التحديد ---------------- */
    let selected = null;
    function select(item) {
        const previous = selected;
        if (selected && selected !== item) selected.marker?.content?.classList.remove('seen-fd-selected');
        selected = item || null;
        if (selected) selected.marker?.content?.classList.add('seen-fd-selected');
        if (previous && previous !== selected) syncHandle(previous);
        if (selected) syncHandle(selected);
    }
    function clearSelection() { select(null); }

    function wireItem(item) {
        const el = item.marker && item.marker.content;
        if (!el || el.dataset.seenWired) return;
        el.dataset.seenWired = '1';
        el.addEventListener('pointerdown', () => { if (canEdit()) select(item); });
        el.addEventListener('contextmenu', e => {
            if (!canEdit()) return;
            e.preventDefault();
            e.stopPropagation();
            const current = FD.items.find(i => i.marker && i.marker.content === el) || item;
            select(current);
            showMenu(e.clientX, e.clientY, current, null);
        });
    }

    /* ---------------- الحافظة ---------------- */
    const CLIP_KEY = 'seen.freedraw.clipboard.v1';
    let clip = null;
    let pasteCount = 0;

    function newId() { return 'free' + Date.now() + Math.random().toString(36).slice(2, 7); }

    function serialize(item) {
        const index = FD.items.indexOf(item);
        const data = FD.exportState().freeDraw[index];
        return data ? JSON.parse(JSON.stringify(data)) : null;
    }

    function readClip() {
        if (clip) return clip;
        try {
            const stored = JSON.parse(localStorage.getItem(CLIP_KEY) || 'null');
            if (stored && (stored.type === 'icon' || stored.type === 'text')) return stored;
        } catch (_) { /* ignore */ }
        return null;
    }

    function copy(item, silent) {
        const data = serialize(item);
        if (!data) return false;
        clip = data;
        pasteCount = 0;
        try { localStorage.setItem(CLIP_KEY, JSON.stringify(data)); } catch (_) { /* ignore */ }
        if (data.type === 'text' && navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(data.text || '').catch(() => {});
        }
        if (!silent) toast(data.type === 'text' ? 'تم نسخ النص' : 'تم نسخ الأيقونة', data.type === 'text' ? 'Text copied' : 'Icon copied');
        return true;
    }

    function cut(item) {
        if (!copy(item, true)) return;
        pasteCount = -1; // أول لصق بعد القص يعود لنفس الموضع
        FD.deleteItem(item);
        toast('تم القص — استخدم Ctrl+V للصق', 'Cut — press Ctrl+V to paste');
    }

    function offsetLatLng(lat, lng, px) {
        const map = FD.map || MAP.map;
        const proj = map && map.getProjection && map.getProjection();
        if (!proj || !px) return new google.maps.LatLng(lat, lng);
        const scale = Math.pow(2, map.getZoom() || 0);
        const p = proj.fromLatLngToPoint(new google.maps.LatLng(lat, lng));
        return proj.fromPointToLatLng(new google.maps.Point(p.x + px / scale, p.y + px / scale));
    }

    function insert(data, position) {
        // ينسخ كل خصائص العنصر المحفوظة (ومنها أي خصائص أضافتها إصدارات أخرى مثل خلفية الأيقونة)
        const item = Object.assign({}, JSON.parse(JSON.stringify(data)), { id: newId(), type: data.type, position });
        delete item.lat; delete item.lng;
        if (data.type === 'icon') {
            item.color = data.color || '#4285f4';
            item.scale = data.scale || 1;
        } else {
            item.backgroundStyle = data.backgroundStyle || 'white';
            item.textColor = data.textColor || '#000000';
            item.fontSize = data.fontSize || 16;
        }
        if (data.type === 'icon') FD.createIconMarker(item); else FD.createTextMarker(item);
        FD.items.push(item);
        bus.emit('persist');
        select(item);
        return item;
    }

    function paste(atLatLng) {
        const data = readClip();
        if (!data) { toast('لا يوجد عنصر منسوخ', 'Nothing to paste'); return null; }
        let position;
        if (atLatLng) position = atLatLng;
        else {
            pasteCount += 1;
            position = offsetLatLng(data.lat, data.lng, 22 * pasteCount);
        }
        const item = insert(data, position);
        toast('تم اللصق', 'Pasted');
        return item;
    }

    function duplicate(item) {
        const data = serialize(item);
        if (!data) return null;
        const created = insert(data, offsetLatLng(data.lat, data.lng, 22));
        toast('تم التكرار', 'Duplicated');
        return created;
    }

    function removeItem(item) {
        FD.deleteItem(item);
    }

    /* ---------------- الاختصارات ---------------- */
    const TEXT_INPUTS = ['text', 'search', 'email', 'url', 'tel', 'password', 'number', 'date', 'time', 'datetime-local', 'month', 'week', ''];
    function isTyping(el) {
        if (!el || !el.closest) return false;
        const editor = el.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="textbox"]');
        if (!editor) return false;
        if (editor.matches('input')) return TEXT_INPUTS.includes((editor.getAttribute('type') || '').toLowerCase());
        return true;
    }

    function onKeyDown(e) {
        if (!FD.map || !canEdit() || e.altKey) return;
        if (isTyping(e.target) || isTyping(document.activeElement)) return;
        if (pickerOpen()) return;
        const mod = e.ctrlKey || e.metaKey;
        const code = e.code || '';
        const key = (e.key || '').toLowerCase();
        const is = (letter) => code === 'Key' + letter.toUpperCase() || key === letter;
        const pageSelection = String(window.getSelection ? window.getSelection() : '').trim();

        if (mod && !e.shiftKey && is('c')) {
            if (!selected || pageSelection) return;
            e.preventDefault(); e.stopImmediatePropagation(); copy(selected);
        } else if (mod && !e.shiftKey && is('x')) {
            if (!selected || pageSelection) return;
            e.preventDefault(); e.stopImmediatePropagation(); cut(selected);
        } else if (mod && !e.shiftKey && is('v')) {
            if (!readClip()) return;
            e.preventDefault(); e.stopImmediatePropagation(); paste(null);
        } else if (mod && !e.shiftKey && is('d')) {
            if (!selected) return;
            e.preventDefault(); e.stopImmediatePropagation(); duplicate(selected);
        } else if (!mod && (key === 'delete' || code === 'Delete')) {
            if (!selected) return;
            e.preventDefault(); e.stopImmediatePropagation(); removeItem(selected);
        } else if (key === 'escape') {
            hideMenu(); clearSelection();
        }
    }
    window.addEventListener('keydown', onKeyDown, true);

    /* ---------------- القائمة اليمنى ---------------- */
    let menu = null;
    function hideMenu() { if (menu) { menu.remove(); menu = null; } }

    function showMenu(x, y, item, latLng) {
        hideMenu();
        const hasClip = !!readClip();
        const entries = item ? [
            ['edit', 'edit', 'تحرير', 'Edit', '', () => FD.openEditCard(item)],
            ['copy', 'content_copy', 'نسخ', 'Copy', 'Ctrl+C', () => copy(item)],
            ['cut', 'content_cut', 'قص', 'Cut', 'Ctrl+X', () => cut(item)],
            ['paste', 'content_paste', 'لصق', 'Paste', 'Ctrl+V', () => paste(null), !hasClip],
            ['duplicate', 'library_add', 'تكرار', 'Duplicate', 'Ctrl+D', () => duplicate(item)],
            ['sep'],
            ['delete', 'delete', 'حذف', 'Delete', 'Del', () => removeItem(item), false, true]
        ] : [
            ['paste-here', 'content_paste', 'لصق هنا', 'Paste here', 'Ctrl+V', () => paste(latLng), !hasClip]
        ];
        menu = document.createElement('div');
        menu.className = 'seen-fd-menu';
        menu.setAttribute('role', 'menu');
        menu.dir = dir();
        entries.forEach(([id, icon, ar, en, shortcut, action, disabled, danger]) => {
            if (id === 'sep') { menu.appendChild(Object.assign(document.createElement('div'), { className: 'seen-fd-menu-sep' })); return; }
            const b = document.createElement('button');
            b.type = 'button';
            b.setAttribute('role', 'menuitem');
            b.dataset.action = id;
            b.className = 'seen-fd-menu-item' + (danger ? ' is-danger' : '');
            b.disabled = !!disabled;
            b.innerHTML = `<span class="material-icons" aria-hidden="true">${icon}</span><span class="seen-fd-menu-label">${esc(L(ar, en))}</span>` +
                (shortcut ? `<kbd dir="ltr">${shortcut}</kbd>` : '');
            b.addEventListener('click', ev => { ev.stopPropagation(); hideMenu(); action(); });
            menu.appendChild(b);
        });
        document.body.appendChild(menu);
        const r = menu.getBoundingClientRect();
        menu.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + 'px';
        menu.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + 'px';
        menu.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
    }
    document.addEventListener('pointerdown', e => { if (menu && !menu.contains(e.target)) hideMenu(); }, true);
    window.addEventListener('resize', hideMenu);
    window.addEventListener('blur', hideMenu);
    // لا تظهر علامة التحديد داخل الصور المصدّرة
    document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#map-export-capture')) { hideMenu(); clearSelection(); } }, true);

    bus.on('map:ready', map => {
        map.addListener('click', () => { hideMenu(); clearSelection(); });
        map.addListener('dragstart', hideMenu);
        map.addListener('contextmenu', e => {
            if (!canEdit() || !readClip()) return;
            if (MAP.modeAdd || MAP.modeRouteAdd || MAP.modePolygonAdd || (typeof POLYGONS !== 'undefined' && POLYGONS.isEditing) || (typeof MEASURE !== 'undefined' && MEASURE.isActive)) return;
            const ev = e.domEvent;
            if (!ev || ev.clientX === undefined) return;
            ev.preventDefault && ev.preventDefault();
            showMenu(ev.clientX, ev.clientY, null, e.latLng);
        });
    });

    /* ---------------- بطاقة التحرير: خيارات إضافية ---------------- */
    FD.attachEditCardEvents = function (item) {
        orig.attachEditCardEvents.call(this, item);
        try { enhanceCard(item); } catch (error) { console.error('SEEN edit card enhancement failed', error); }
    };

    function prepareTextInput(card, item) {
        const input = card.querySelector('#text-content');
        if (!input) return;
        input.placeholder = String(I18n.t('defaults.new_text'));
        input.setAttribute('aria-label', input.placeholder);
        input.dir = 'auto';
        if (item._draft) {
            input.value = '';
            const saveBtn = card.querySelector('#save-btn');
            const content = item.marker && item.marker.content;
            const sync = () => {
                const has = !!input.value.trim();
                if (saveBtn) { saveBtn.disabled = !has; saveBtn.style.opacity = has ? '' : '.55'; }
                // معاينة مباشرة على الخريطة، ولا يظهر مربع فارغ قبل الكتابة
                if (content) { I18n.render(content, FD.formatTextDisplay(input.value)); content.style.visibility = has ? '' : 'hidden'; }
            };
            input.addEventListener('input', sync);
            sync();
            // يُنفَّذ قبل زر الحفظ الأصلي: إضافة العنصر للمشروع فقط إذا كان له محتوى
            card.addEventListener('click', e => {
                if (!e.target.closest) return;
                if (e.target.closest('#save-btn')) {
                    if (!input.value.trim()) { e.preventDefault(); e.stopImmediatePropagation(); input.focus(); return; }
                    delete item._draft;
                    if (item.marker && item.marker.content) item.marker.content.style.visibility = '';
                    if (!FD.items.includes(item)) FD.items.push(item);
                    setTimeout(() => select(item), 0);
                } else if (e.target.closest('#delete-btn') || e.target.closest('#cancel-btn')) {
                    e.preventDefault(); e.stopImmediatePropagation();
                    discardDraft(item);
                    UI.forceCloseSharedInfoCard();
                }
            }, true);
            const observer = new MutationObserver(() => {
                if (card.isConnected) return;
                observer.disconnect();
                discardDraft(item); // أُغلقت البطاقة دون حفظ
            });
            observer.observe(document.body, { childList: true, subtree: true });
        }
        setTimeout(() => { try { input.focus({ preventScroll: true }); const n = input.value.length; input.setSelectionRange(n, n); } catch (_) { /* ignore */ } }, 30);
    }

    // حقل الدوران: شريط + إدخال رقمي دقيق + زر إعادة إلى 0°، مع معاينة مباشرة على الخريطة
    function rotationFieldHTML(prefix, item) {
        const rot = normRotation(item.rotation);
        return `<div class="seen-fd-field seen-fd-rot"><label for="seen-${prefix}-rot-num">${esc(L('زاوية الدوران', 'Rotation angle'))}</label>
                  <div class="seen-fd-rot-row">
                    <input id="seen-${prefix}-rot" type="range" min="0" max="359" step="1" value="${rot}" aria-label="${esc(L('زاوية الدوران', 'Rotation angle'))}">
                    <span class="seen-fd-rot-num" dir="ltr"><input id="seen-${prefix}-rot-num" type="number" min="-360" max="360" step="1" value="${rot}" inputmode="numeric">°</span>
                    <button type="button" id="seen-${prefix}-rot-reset" title="${esc(L('إعادة إلى 0°', 'Reset to 0°'))}"><span class="material-icons" aria-hidden="true">restart_alt</span><span dir="ltr">0°</span></button>
                  </div></div>`;
    }

    function wireRotationField(box, prefix, item) {
        const range = box.querySelector(`#seen-${prefix}-rot`);
        const num = box.querySelector(`#seen-${prefix}-rot-num`);
        const reset = box.querySelector(`#seen-${prefix}-rot-reset`);
        if (!range || !num) return null;
        const original = normRotation(item.rotation);
        let value = original;
        let saved = false;
        const preview = () => {
            const host = item.marker && item.marker.content;
            if (host) applyRotation({ rotation: value }, host);
        };
        const set = (v, from) => {
            value = normRotation(v);
            if (from !== range) range.value = value;
            if (from !== num) num.value = value;
            preview();
        };
        range.addEventListener('input', () => set(range.value, range));
        num.addEventListener('input', () => { if (num.value !== '' && Number.isFinite(Number(num.value))) set(num.value, num); });
        num.addEventListener('change', () => set(num.value, null));
        reset?.addEventListener('click', () => set(0, null));
        // إذا أُغلقت البطاقة دون حفظ، تعود الزاوية المعروضة إلى المحفوظة
        const card = box.closest('.free-draw-edit-card');
        card?.addEventListener('click', e => { if (e.target.closest && e.target.closest('#save-btn')) saved = true; }, true);
        const observer = new MutationObserver(() => {
            if (box.isConnected) return;
            observer.disconnect();
            if (!saved) { const host = item.marker && item.marker.content; if (host) applyRotation(item, host); }
        });
        observer.observe(document.body, { childList: true, subtree: true });
        return () => value;
    }

    function enhanceCard(item) {
        const card = document.querySelector('.free-draw-edit-card');
        if (!card || card.dataset.seenEnhanced) return;
        card.dataset.seenEnhanced = '1';
        const body = card.children[1];
        if (!body) return;
        if (item.type === 'text') prepareTextInput(card, item);
        const box = document.createElement('div');
        box.className = 'seen-fd-card-extra';
        const ref = item.type === 'icon' ? Icons.parse(item.iconName) : null;
        let variant = ref ? ref.variant : null;

        const iconOp = Math.round((Number(item.opacity) > 0 && Number(item.opacity) < 1 ? Number(item.opacity) : 1) * 100);
        if (item.type === 'icon') {
            if (ref) {
                const preview = body.querySelector('i.material-icons');
                if (preview) {
                    const holder = document.createElement('span');
                    holder.className = 'seen-fd-card-preview';
                    holder.innerHTML = Icons.svg(ref.id, ref.variant, item.color, 40);
                    preview.replaceWith(holder);
                }
            }
            box.innerHTML =
                (ref && !Icons.icons[ref.id].custom ? `<div class="seen-fd-field"><label>${esc(L('نمط الأيقونة', 'Icon style'))}</label>
                    <div class="seen-fd-seg" role="radiogroup">
                      <button type="button" data-variant="filled" role="radio">${Icons.svg(ref.id, 'filled', '#1f2937', 26)}<span>${esc(L('ممتلئة', 'Filled'))}</span></button>
                      <button type="button" data-variant="outline" role="radio">${Icons.svg(ref.id, 'outline', '#1f2937', 26)}<span>${esc(L('مفرغة', 'Outline'))}</span></button>
                    </div></div>
                  <div class="seen-fd-field"><label class="seen-fd-check"><input type="checkbox" id="seen-icon-bg" ${item.bg !== false ? 'checked' : ''}> ${esc(L('خلفية مربعة فاتحة', 'Light square background'))}</label></div>` : '') +
                `<div class="seen-fd-field"><label>${esc(L('الشفافية', 'Opacity'))} <span id="seen-icon-op-val" dir="ltr">${iconOp}%</span></label>
                   <input id="seen-icon-op" type="range" min="10" max="100" step="5" value="${iconOp}"></div>` +
                rotationFieldHTML('icon', item);
            const opIn = box.querySelector('#seen-icon-op');
            opIn.addEventListener('input', () => {
                box.querySelector('#seen-icon-op-val').textContent = opIn.value + '%';
                const el = item.marker && item.marker.content;
                if (el) el.style.opacity = opIn.value < 100 ? String(opIn.value / 100) : '';
            });
            // إغلاق البطاقة دون حفظ يعيد الشفافية المحفوظة
            const opObserver = new MutationObserver(() => {
                if (card.isConnected) return;
                opObserver.disconnect();
                const el = item.marker && item.marker.content;
                if (el) el.style.opacity = iconOpacity(item);
            });
            opObserver.observe(document.body, { childList: true, subtree: true });
            const seg = box.querySelectorAll('[data-variant]');
            const paintSeg = () => seg.forEach(b => { const on = b.dataset.variant === variant; b.classList.toggle('is-on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); });
            seg.forEach(b => b.addEventListener('click', () => { variant = b.dataset.variant; paintSeg(); }));
            paintSeg();
            box._getRotation = wireRotationField(box, 'icon', item);
        } else {
            const op = Math.round((Number(item.opacity) > 0 ? Number(item.opacity) : 1) * 100);
            const al = item.align || '';
            box.innerHTML =
                `<div class="seen-fd-field"><label>${esc(L('الشفافية', 'Opacity'))} <span id="seen-text-op-val" dir="ltr">${op}%</span></label>
                   <input id="seen-text-op" type="range" min="10" max="100" step="5" value="${op}"></div>
                 <div class="seen-fd-field"><label>${esc(L('المحاذاة', 'Alignment'))}</label>
                   <div class="seen-fd-seg seen-fd-seg--align" role="radiogroup">
                     <button type="button" data-align="right" role="radio" title="${esc(L('يمين', 'Right'))}"><span class="material-icons">format_align_right</span></button>
                     <button type="button" data-align="center" role="radio" title="${esc(L('وسط', 'Center'))}"><span class="material-icons">format_align_center</span></button>
                     <button type="button" data-align="left" role="radio" title="${esc(L('يسار', 'Left'))}"><span class="material-icons">format_align_left</span></button>
                   </div></div>` +
                 `<div class="seen-fd-field"><label>${esc(L('حجم النص على الخريطة', 'Text size on the map'))}</label>
                   <div class="seen-fd-seg seen-fd-seg--size" role="radiogroup">
                     <button type="button" data-size-mode="adaptive" role="radio">${esc(L('يصغر عند التصغير', 'Shrinks when zoomed out'))}</button>
                     <button type="button" data-size-mode="fixed" role="radio">${esc(L('ثابت على الشاشة', 'Fixed on screen'))}</button>
                     <button type="button" data-size-mode="map" role="radio">${esc(L('متناسب مع الخريطة', 'Scales with map'))}</button>
                   </div>
                   <div class="seen-fd-hint" data-size-hint></div></div>` + rotationFieldHTML('text', item);
            let align = al;
            const segs = box.querySelectorAll('[data-align]');
            const paint = () => segs.forEach(b => { const on = b.dataset.align === align; b.classList.toggle('is-on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); });
            segs.forEach(b => b.addEventListener('click', () => { align = align === b.dataset.align ? '' : b.dataset.align; paint(); }));
            paint();
            const opIn = box.querySelector('#seen-text-op');
            opIn.addEventListener('input', () => { box.querySelector('#seen-text-op-val').textContent = opIn.value + '%'; });
            box.dataset.alignGetter = '1';
            box._getAlign = () => align;
            box._getRotation = wireRotationField(box, 'text', item);
            let sizeMode = item.sizeMode === 'map' || item.sizeMode === 'fixed' ? item.sizeMode : 'adaptive';
            const sizeSegs = box.querySelectorAll('button[data-size-mode]');
            const hint = box.querySelector('[data-size-hint]');
            const paintSize = () => {
                sizeSegs.forEach(b => { const on = b.dataset.sizeMode === sizeMode; b.classList.toggle('is-on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); });
                hint.textContent = sizeMode === 'map'
                    ? L('يكبر ويصغر مع الخريطة (الحجم المحدد يطابق مستوى التكبير الحالي)', 'Grows and shrinks with the map (the chosen size matches the current zoom)')
                    : sizeMode === 'fixed'
                        ? L('يبقى بنفس الحجم على الشاشة عند التكبير والتصغير', 'Keeps the same on-screen size at any zoom')
                        : L('افتراضي: يصغر تدريجيًا عند التصغير مثل الأيقونات، ولا يتجاوز الحجم المحدد عند التكبير', 'Default: shrinks gradually when zooming out, like icons, and never exceeds the chosen size when zooming in');
            };
            sizeSegs.forEach(b => b.addEventListener('click', () => { sizeMode = b.dataset.sizeMode; paintSize(); }));
            paintSize();
            box._getSizeMode = () => sizeMode;
        }

        const actions = document.createElement('div');
        actions.className = 'seen-fd-card-actions';
        actions.innerHTML =
            `<button type="button" data-act="copy"><span class="material-icons">content_copy</span>${esc(L('نسخ', 'Copy'))}</button>` +
            `<button type="button" data-act="duplicate"><span class="material-icons">library_add</span>${esc(L('تكرار', 'Duplicate'))}</button>`;
        actions.querySelector('[data-act="copy"]').addEventListener('click', () => copy(item));
        actions.querySelector('[data-act="duplicate"]').addEventListener('click', () => { UI.forceCloseSharedInfoCard(); duplicate(item); });
        // الإصدار الأحدث يحتوي زر "نسخ الأيقونة" (نسخة بنقرة على الخريطة) — يبقى كما هو
        if (card.querySelector('#duplicate-icon-btn')) actions.querySelector('[data-act="duplicate"]').remove();
        box.appendChild(actions);
        body.appendChild(box);

        // يُنفَّذ قبل زر الحفظ الأصلي (مرحلة الالتقاط) ليحفظ الحقول الجديدة ضمن نفس خطوة التراجع
        card.addEventListener('click', e => {
            if (!e.target.closest || !e.target.closest('#save-btn')) return;
            if (box._getRotation) setRotation(item, box._getRotation());
            if (item.type === 'icon') {
                const iop = box.querySelector('#seen-icon-op');
                const ov = iop ? parseInt(iop.value, 10) / 100 : 1;
                if (ov < 1) item.opacity = Math.max(.1, ov); else delete item.opacity;
                if (ref) {
                    item.iconName = Icons.ref(ref.id, variant);
                    const bgIn = box.querySelector('#seen-icon-bg');
                    if (bgIn) item.bg = bgIn.checked;
                }
            } else {
                const opIn = box.querySelector('#seen-text-op');
                const op = opIn ? parseInt(opIn.value, 10) / 100 : 1;
                if (op < 1) item.opacity = Math.max(.1, op); else delete item.opacity;
                const align = box._getAlign ? box._getAlign() : '';
                if (align) item.align = align; else delete item.align;
                const mode = box._getSizeMode ? box._getSizeMode() : 'adaptive';
                const sizeIn = card.querySelector('#text-size');
                const newSize = sizeIn ? parseInt(sizeIn.value, 10) : item.fontSize;
                const prevMode = item.sizeMode === 'map' || item.sizeMode === 'fixed' ? item.sizeMode : 'adaptive';
                if (mode === 'fixed') { item.sizeMode = 'fixed'; delete item.refZoom; }
                else {
                    const z = currentZoom();
                    // الحجم المحدد يُعتمد عند مستوى التكبير الحالي عند تغيير الوضع أو الحجم، أو إذا لم يكن له مرجع بعد
                    if (prevMode !== mode || newSize !== Number(item.fontSize) || !Number.isFinite(Number(item.refZoom))) {
                        if (z !== null) item.refZoom = Math.round(z * 100) / 100;
                    }
                    if (mode === 'map') item.sizeMode = 'map'; else delete item.sizeMode;
                }
            }
        }, true);
    }

    /* ---------------- أيقوناتي: استيراد SVG مخصص ---------------- */
    // تنقية صارمة: عناصر وسمات رسم فقط، بلا نصوص برمجية أو روابط خارجية أو أنماط CSS
    const CustomIcons = (() => {
        const LIB_KEY = 'seen:customIcons';
        const MAX_IN = 300 * 1024, MAX_OUT = 24 * 1024;
        const TAGS = new Set(['svg', 'g', 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon', 'defs', 'lineargradient', 'radialgradient', 'stop', 'clippath', 'mask']);
        const ATTRS = new Set(['d', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'fx', 'fy', 'width', 'height', 'points', 'fill', 'stroke', 'stroke-width',
            'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'stroke-dasharray', 'stroke-dashoffset', 'fill-rule', 'clip-rule', 'opacity', 'fill-opacity', 'stroke-opacity',
            'transform', 'viewbox', 'id', 'offset', 'stop-color', 'stop-opacity', 'gradientunits', 'gradienttransform', 'clip-path', 'mask', 'maskunits', 'clippathunits', 'spreadmethod']);
        const PAINT = ['fill', 'stroke', 'stop-color'];
        const okValue = v => !/[<>]|javascript:|data:|expression|@import/i.test(v) && (!/url\(/i.test(v) || /^url\(#[\w.-]+\)$/.test(v.trim()));
        function sanitize(text) {
            if (!text || text.length > MAX_IN) throw new Error('size');
            const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
            const src = doc.documentElement;
            if (!src || src.nodeName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) throw new Error('svg');
            const colors = new Set();
            const out = document.implementation.createDocument('http://www.w3.org/2000/svg', 'svg', null);
            function copyNode(from, to) {
                const tag = from.localName.toLowerCase();
                // سمات style تتحول إلى سمات عادية مسموحة
                const attrs = {};
                for (const a of Array.from(from.attributes)) attrs[a.localName.toLowerCase()] = a.value;
                if (attrs.style) attrs.style.split(';').forEach(decl => {
                    const i = decl.indexOf(':'); if (i < 0) return;
                    const k = decl.slice(0, i).trim().toLowerCase(), v = decl.slice(i + 1).trim();
                    if (ATTRS.has(k) && attrs[k] === undefined) attrs[k] = v;
                });
                for (const [k, v] of Object.entries(attrs)) {
                    if (!ATTRS.has(k) || !okValue(v)) continue;
                    if (tag === 'svg' && (k === 'width' || k === 'height' || k === 'x' || k === 'y')) continue;
                    const name = k === 'viewbox' ? 'viewBox' : k === 'gradientunits' ? 'gradientUnits' : k === 'gradienttransform' ? 'gradientTransform' : k === 'clippathunits' ? 'clipPathUnits' : k === 'maskunits' ? 'maskUnits' : k === 'spreadmethod' ? 'spreadMethod' : k;
                    if (PAINT.includes(k) && !/^(none|transparent|url\()/i.test(v) && k !== 'stop-color') colors.add(v.trim().toLowerCase());
                    if (k === 'stop-color') colors.add('gradient');
                    to.setAttribute(name, v);
                }
                for (const child of Array.from(from.children)) {
                    const ct = child.localName.toLowerCase();
                    if (!TAGS.has(ct)) continue;
                    const el = out.createElementNS('http://www.w3.org/2000/svg', child.localName === 'linearGradient' || child.localName === 'radialGradient' || child.localName === 'clipPath' ? child.localName : ct);
                    to.appendChild(el);
                    copyNode(child, el);
                }
            }
            const root = out.documentElement;
            copyNode(src, root);
            if (!root.getAttribute('viewBox')) {
                const w = parseFloat(src.getAttribute('width')) || 24, h = parseFloat(src.getAttribute('height')) || 24;
                root.setAttribute('viewBox', `0 0 ${w} ${h}`);
            }
            if (!root.querySelector('path,circle,ellipse,rect,line,polyline,polygon')) throw new Error('empty');
            // أيقونة أحادية اللون: يمكن تلوينها من أداة اللون
            const mono = colors.size <= 1 && !colors.has('gradient');
            if (mono) {
                const only = [...colors][0];
                root.querySelectorAll('*').forEach(el => PAINT.forEach(k => { const v = el.getAttribute(k); if (v && v.trim().toLowerCase() === only) el.setAttribute(k, '#C0C0C1'); }));
                if (!root.getAttribute('fill') || root.getAttribute('fill').toLowerCase() === (only || '')) root.setAttribute('fill', root.getAttribute('fill') === 'none' ? 'none' : '#C0C0C1');
            }
            root.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
            const markup = new XMLSerializer().serializeToString(root).replace(/\s+/g, ' ');
            if (markup.length > MAX_OUT) throw new Error('big');
            return { markup, mono };
        }
        const hash = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
        // يُسجَّل في المكتبة مع تلوين الأيقونات أحادية اللون عبر العلامة #C0C0C1
        function registerSvg(id, markup, name) {
            if (!/^<svg\b/.test(markup)) return;
            const label = name || L('أيقونة مستوردة', 'Imported icon');
            Icons.register({ id, ar: label, en: label, keywords: label + ' custom imported مخصص مستوردة', categories: ['mine'], custom: markup });
        }
        function readLib() { try { const v = JSON.parse(localStorage.getItem(LIB_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (_) { return []; } }
        function writeLib(list) { try { localStorage.setItem(LIB_KEY, JSON.stringify(list)); return true; } catch (_) { return false; } }
        function loadLib() {
            readLib().forEach(e => {
                if (!e || typeof e.svg !== 'string' || !/^u-[a-z0-9]+$/.test(e.id)) return;
                try { const clean = sanitize(e.svg).markup; registerSvg(e.id, clean, e.name); } catch (_) { /* تُتجاهل */ }
            });
        }
        function add(text, name) {
            const { markup } = sanitize(text);
            const id = 'u-' + hash(markup);
            const list = readLib().filter(e => e.id !== id);
            list.push({ id, name: String(name || '').slice(0, 60), svg: markup });
            if (!writeLib(list)) throw new Error('storage');
            Icons.unregister(id);
            registerSvg(id, markup, name);
            return id;
        }
        function remove(id) {
            writeLib(readLib().filter(e => e.id !== id));
            // الأيقونات الموجودة على الخريطة تبقى، لأن العنصر يحمل نسخته من الرسم
            if (!FD.items.some(i => String(i.iconName || '').startsWith('seen:' + id + ':'))) Icons.unregister(id);
            else { const ic = Icons.icons[id]; if (ic) ic.categories = []; }
        }
        loadLib();
        return { sanitize, registerSvg, add, remove };
    })();

    /* ---------------- مكتبة الأيقونات (واجهة PowerPoint) ---------------- */
    class SeenIconPicker {
        constructor(legacy) {
            this.legacy = legacy;
            this.cb = null;
            this.category = 'all';
            this.selection = null;
            this.root = null;
        }

        build() {
            const root = document.createElement('div');
            root.className = 'seen-ip-overlay';
            root.hidden = true;
            root.innerHTML = `
              <div class="seen-ip-dialog" role="dialog" aria-modal="true" aria-labelledby="seen-ip-title">
                <div class="seen-ip-head">
                  <h2 id="seen-ip-title"></h2>
                  <button type="button" class="seen-ip-close" data-close><span class="material-icons" aria-hidden="true">close</span></button>
                </div>
                <div class="seen-ip-search"><span class="material-icons" aria-hidden="true">search</span><input type="search" autocomplete="off" spellcheck="false"></div>
                <div class="seen-ip-tabs" role="tablist"></div>
                <div class="seen-ip-body" tabindex="-1"></div>
                <div class="seen-ip-foot">
                  <div class="seen-ip-preview" aria-hidden="true"></div>
                  <div class="seen-ip-status" aria-live="polite"></div>
                  <button type="button" class="seen-ip-legacy"></button>
                  <button type="button" class="seen-ip-legacy seen-ip-import"></button>
                  <button type="button" class="seen-ip-legacy seen-ip-remove" hidden></button>
                  <input type="file" class="seen-ip-file" accept=".svg,image/svg+xml" hidden>
                  <button type="button" class="seen-ip-btn" data-close></button>
                  <button type="button" class="seen-ip-btn seen-ip-insert" disabled></button>
                </div>
              </div>`;
            document.body.appendChild(root);
            this.root = root;
            this.dialog = root.querySelector('.seen-ip-dialog');
            this.search = root.querySelector('input');
            this.tabs = root.querySelector('.seen-ip-tabs');
            this.body = root.querySelector('.seen-ip-body');
            this.status = root.querySelector('.seen-ip-status');
            this.preview = root.querySelector('.seen-ip-preview');
            this.insertBtn = root.querySelector('.seen-ip-insert');
            this.legacyBtn = root.querySelector('.seen-ip-legacy');
            this.importBtn = root.querySelector('.seen-ip-import');
            this.removeBtn = root.querySelector('.seen-ip-remove');
            this.fileIn = root.querySelector('.seen-ip-file');
            this.importBtn.addEventListener('click', () => this.fileIn.click());
            this.fileIn.addEventListener('change', () => this.importFile(this.fileIn.files && this.fileIn.files[0]));
            this.removeBtn.addEventListener('click', () => {
                if (!this.selection || !/^u-/.test(this.selection.id)) return;
                if (!confirm(L('حذف هذه الأيقونة من «أيقوناتي»؟ لن تتأثر الأيقونات الموجودة على الخريطة.', 'Remove this icon from “My Icons”? Icons already on the map are not affected.'))) return;
                CustomIcons.remove(this.selection.id);
                this.selection = null; this.paintInsert(); this.renderGrid();
            });

            root.addEventListener('click', e => { if (e.target === root || e.target.closest('[data-close]')) this.hide(); });
            let timer = null;
            this.search.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => this.renderGrid(), 90); });
            this.insertBtn.addEventListener('click', () => this.commit());
            this.legacyBtn.addEventListener('click', () => {
                const cb = this.cb;
                this.hide();
                if (this.legacy && cb) this.legacy.show(cb);
            });
            this.body.addEventListener('click', e => {
                const tile = e.target.closest('.seen-ip-tile');
                if (tile) this.pick(tile.dataset.id, tile.dataset.variant);
            });
            this.body.addEventListener('dblclick', e => {
                const tile = e.target.closest('.seen-ip-tile');
                if (tile) { this.pick(tile.dataset.id, tile.dataset.variant); this.commit(); }
            });
            this.body.addEventListener('pointerover', e => {
                const tile = e.target.closest('.seen-ip-tile');
                if (tile) this.describe(tile.dataset.id, tile.dataset.variant);
                else if (this.selection) this.describe(this.selection.id, this.selection.variant);
            });
            root.addEventListener('keydown', e => {
                if (e.key === 'Escape') { e.preventDefault(); this.hide(); }
                else if (e.key === 'Enter' && this.selection && e.target !== this.search && !e.target.closest('.seen-ip-tile')) { e.preventDefault(); this.commit(); }
                else if (e.key === 'Enter' && e.target.closest && e.target.closest('.seen-ip-tile')) {
                    e.preventDefault();
                    const t = e.target.closest('.seen-ip-tile');
                    this.pick(t.dataset.id, t.dataset.variant); this.commit();
                }
            });
        }

        texts() {
            this.root.dir = dir();
            this.root.querySelector('#seen-ip-title').textContent = L('إدراج أيقونات', 'Insert Icons');
            this.search.placeholder = L('ابحث عن أيقونة (عربي أو English)', 'Search icons (English or Arabic)');
            this.search.setAttribute('aria-label', this.search.placeholder);
            this.root.querySelector('.seen-ip-close').setAttribute('aria-label', L('إغلاق', 'Close'));
            this.root.querySelector('.seen-ip-foot [data-close]').textContent = L('إلغاء', 'Cancel');
            this.legacyBtn.textContent = L('الأيقونات السابقة', 'Previous icons');
            this.legacyBtn.title = L('فتح مكتبة أيقونات Google السابقة', 'Open the previous Google icon library');
            this.importBtn.textContent = L('استيراد SVG', 'Import SVG');
            this.importBtn.title = L('أضف أيقونة SVG تملك حق استخدامها إلى «أيقوناتي»', 'Add an SVG icon you have the rights to use to “My Icons”');
            this.removeBtn.textContent = L('حذف من أيقوناتي', 'Remove from My Icons');
            this.tabs.innerHTML = '';
            const cats = [{ id: 'all', ar: 'الكل', en: 'All' }, ...Icons.categories];
            cats.forEach(c => {
                const b = document.createElement('button');
                b.type = 'button';
                b.setAttribute('role', 'tab');
                b.dataset.cat = c.id;
                b.textContent = L(c.ar, c.en);
                b.addEventListener('click', () => { this.category = c.id; this.paintTabs(); this.renderGrid(); this.body.scrollTop = 0; });
                this.tabs.appendChild(b);
            });
            this.paintTabs();
            this.paintInsert();
        }

        paintTabs() {
            this.tabs.querySelectorAll('[data-cat]').forEach(b => {
                const on = b.dataset.cat === this.category;
                b.classList.toggle('is-on', on);
                b.setAttribute('aria-selected', on ? 'true' : 'false');
            });
        }

        paintInsert() {
            this.insertBtn.disabled = !this.selection;
            this.insertBtn.textContent = L('إدراج', 'Insert');
            if (this.removeBtn) this.removeBtn.hidden = !(this.selection && /^u-/.test(this.selection.id) && Icons.icons[this.selection.id]);
        }

        tileHTML(id, variant) {
            const icon = Icons.icons[id];
            const name = L(icon.ar, icon.en) + (icon.custom ? '' : ' — ' + (variant === 'outline' ? L('مفرغة', 'Outline') : L('ممتلئة', 'Filled')));
            const on = this.selection && this.selection.id === id && this.selection.variant === variant;
            return `<button type="button" class="seen-ip-tile${on ? ' is-on' : ''}" data-id="${id}" data-variant="${variant}" title="${esc(name)}" aria-label="${esc(name)}" aria-pressed="${on}">` +
                Icons.svg(id, variant, '#1f2937', 44) + '<span class="seen-ip-check material-icons" aria-hidden="true">check</span></button>';
        }

        importFile(file) {
            this.fileIn.value = '';
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => {
                try {
                    const name = String(file.name || '').replace(/\.svg$/i, '');
                    const id = CustomIcons.add(String(reader.result || ''), name);
                    this.category = 'mine'; this.search.value = '';
                    this.paintTabs(); this.renderGrid();
                    this.pick(id, 'filled');
                } catch (e) {
                    const msg = e && e.message === 'storage' ? L('تعذر الحفظ: مساحة التخزين في المتصفح ممتلئة', 'Could not save: browser storage is full')
                        : e && (e.message === 'big' || e.message === 'size') ? L('ملف SVG كبير جدًا (الحد 24 كيلوبايت بعد التنقية)', 'SVG file is too large (24 KB limit after cleaning)')
                            : L('الملف ليس أيقونة SVG صالحة', 'The file is not a valid SVG icon');
                    this.status.textContent = msg;
                    bus.emit('toast', msg);
                }
            };
            reader.readAsText(file);
        }

        pairHTML(id) {
            const icon = Icons.icons[id];
            if (icon.custom) return `<div class="seen-ip-pair seen-ip-pair--single" data-id="${id}">${this.tileHTML(id, 'filled')}` +
                `<div class="seen-ip-name">${esc(L(icon.ar, icon.en))}</div></div>`;
            return `<div class="seen-ip-pair" data-id="${id}">${this.tileHTML(id, 'filled')}${this.tileHTML(id, 'outline')}` +
                `<div class="seen-ip-name">${esc(L(icon.ar, icon.en))}</div></div>`;
        }

        renderGrid() {
            const q = this.search.value;
            let html = '';
            if (this.category === 'all' && !q.trim()) {
                Icons.categories.forEach(c => {
                    const ids = Icons.search('', c.id);
                    if (!ids.length) return;
                    html += `<section class="seen-ip-section"><h3>${esc(L(c.ar, c.en))} <small dir="ltr">${ids.length}</small></h3><div class="seen-ip-grid">${ids.map(id => this.pairHTML(id)).join('')}</div></section>`;
                });
            } else {
                const ids = Icons.search(q, this.category);
                html = ids.length
                    ? `<div class="seen-ip-grid">${ids.map(id => this.pairHTML(id)).join('')}</div>`
                    : this.category === 'mine' && !q.trim()
                        ? `<div class="seen-ip-empty"><span class="material-icons" aria-hidden="true">upload_file</span>${esc(L('لا توجد أيقونات بعد. استخدم «استيراد SVG» لإضافة أيقونة تملك حق استخدامها.', 'No icons yet. Use “Import SVG” to add an icon you have the rights to use.'))}</div>`
                        : `<div class="seen-ip-empty"><span class="material-icons" aria-hidden="true">search_off</span>${esc(L('لا توجد نتائج مطابقة', 'No matching icons'))}</div>`;
            }
            if (this.packState === 'loading') html += `<div class="seen-ip-empty seen-ip-loading">${esc(L('جارٍ تحميل بقية الأيقونات…', 'Loading more icons…'))}</div>`;
            this.body.innerHTML = html;
            if (this.selection) this.describe(this.selection.id, this.selection.variant);
            else { this.status.textContent = ''; if (this.preview) this.preview.innerHTML = ''; }
        }

        describe(id, variant) {
            const icon = Icons.icons[id];
            if (!icon) return;
            this.status.textContent = L(icon.ar, icon.en) + (icon.custom ? '' : ' · ' + (variant === 'outline' ? L('مفرغة', 'Outline') : L('ممتلئة', 'Filled')));
            if (this.preview) this.preview.innerHTML = Icons.svg(id, variant, '#1f2937', 44);
        }

        pick(id, variant) {
            this.selection = { id, variant };
            this.body.querySelectorAll('.seen-ip-tile.is-on').forEach(t => { t.classList.remove('is-on'); t.setAttribute('aria-pressed', 'false'); });
            const t = this.body.querySelector(`.seen-ip-tile[data-id="${id}"][data-variant="${variant}"]`);
            if (t) { t.classList.add('is-on'); t.setAttribute('aria-pressed', 'true'); }
            this.describe(id, variant);
            this.paintInsert();
        }

        commit() {
            if (!this.selection) return;
            const cb = this.cb;
            const ref = Icons.ref(this.selection.id, this.selection.variant);
            this.hide();
            if (cb) cb(ref);
        }

        show(cb) {
            if (!this.root) this.build();
            this.cb = cb;
            this.selection = null;
            this.search.value = '';
            this.category = 'all';
            this.texts();
            // حزمة Fluent تُحمَّل عند أول فتح فقط
            if (this.packState !== 'ready') {
                this.packState = 'loading';
                Icons.loadPack().then(ok => { this.packState = ok ? 'ready' : 'failed'; if (this.isOpen) this.renderGrid(); });
            }
            this.renderGrid();
            this.root.hidden = false;
            this.previousFocus = document.activeElement;
            setTimeout(() => this.search.focus({ preventScroll: true }), 30);
        }

        hide() {
            if (!this.root || this.root.hidden) return;
            this.root.hidden = true;
            this.cb = null;
            if (this.previousFocus && this.previousFocus.focus) { try { this.previousFocus.focus({ preventScroll: true }); } catch (_) { /* ignore */ } }
        }

        get isOpen() { return !!this.root && !this.root.hidden; }
    }

    const picker = new SeenIconPicker(FD.iconPicker);
    FD.legacyIconPicker = FD.iconPicker;
    FD.iconPicker = picker;
    function pickerOpen() {
        return picker.isOpen || (FD.legacyIconPicker && FD.legacyIconPicker.modal && FD.legacyIconPicker.modal.style.display === 'flex');
    }

    // تحديث أسماء الأيقونات عند تبديل اللغة
    document.addEventListener('seen:languagechange', () => {
        FD.items.forEach(i => { if (i.type === 'icon' && Icons.parse(i.iconName)) decorateIcon(i); });
        if (picker.isOpen) { picker.texts(); picker.renderGrid(); }
        hideMenu();
    });

    // واجهة برمجية للاختبار والتكامل
    window.SeenFreeDraw = {
        select, clearSelection, copy, cut, paste, duplicate, remove: removeItem,
        get selected() { return selected; },
        get clipboard() { return readClip(); },
        picker
    };
})();
