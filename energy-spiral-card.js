class EnergySpiralCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._path = []; // [] = Home, [i] = Level 1, [i, j] = Level 2, [i, j, k] = Level 3...
    this._pinnedPath = null;
    this._sortByValue = false;
    this._width = 0;
    this._ro = null;
    this._lastSignature = '';
    this._pinTimer = null;
  }

  static getConfigElement() {
    return document.createElement('energy-spiral-card-editor');
  }

  static getStubConfig() {
    return {
      title: 'Energia Casa (Oggi)',
      root: '',
      root_name: 'Casa',
      root_icon: 'mdi:home-lightning-bolt',
      root_image: '',
      root_color: '#f1c40f',
      pinned_zone: '',
      pin_timeout_min: 2,
      decimals: 2,
      unit: 'kWh',
      price_per_kwh: 0.28,
      currency: '€',
      show_other: true,
      show_pct: true,
      sort_by_value: false,
      speed_min_dur: 0.9,
      speed_max_dur: 4.6,
      sources: [],
      nodes: [
        {
          name: 'Hallway',
          entity: '',
          icon: 'mdi:door',
          image: '',
          color: '#1abc9c',
          expanded: false,
          children: []
        }
      ]
    };
  }

  _storageKey() {
    const viewPath = (typeof window !== 'undefined' && window.location) ? window.location.pathname : 'default';
    const title = (this._config && this._config.title) ? this._config.title : 'energy';
    return `energy-spiral-pin::${viewPath}::${title}`;
  }

  _savePinToStorage(pathArr) {
    try {
      const key = this._storageKey();
      if (Array.isArray(pathArr) && pathArr.length > 0) {
        localStorage.setItem(key, JSON.stringify(pathArr));
      } else {
        localStorage.removeItem(key);
      }
    } catch (_) {}
  }

  _loadPinFromStorage() {
    try {
      const raw = localStorage.getItem(this._storageKey());
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      return null;
    } catch (_) {
      return null;
    }
  }

  _pathsEqual(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b)) return false;
    if (a.length !== b.length) return false;
    return a.every((v, i) => v === b[i]);
  }

  _clearPinTimer() {
    if (this._pinTimer) {
      clearTimeout(this._pinTimer);
      this._pinTimer = null;
    }
  }

  _scheduleReturnToPin() {
    this._clearPinTimer();
    if (!this._pinnedPath || this._pinnedPath.length === 0) return;
    if (this._pathsEqual(this._path, this._pinnedPath)) return;

    const mins = parseFloat(this._config?.pin_timeout_min ?? 2);
    if (!mins || mins <= 0) return;

    this._pinTimer = setTimeout(() => {
      if (this._pinnedPath && !this._pathsEqual(this._path, this._pinnedPath)) {
        this._path = [...this._pinnedPath];
        this._lastSignature = this._computeSignature();
        this._render();
      }
    }, mins * 60 * 1000);
  }

  connectedCallback() {
    if (!this._ro) {
      this._ro = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const w = Math.floor(entry.contentRect.width);
          if (w > 120 && Math.abs(w - this._width) > 4) {
            this._width = w;
            this._lastSignature = '';
            this._render();
          }
        }
      });
    }
    this._ro.observe(this);
    requestAnimationFrame(() => {
      const w = Math.floor(this.getBoundingClientRect().width || this.clientWidth || 0);
      if (w > 120 && w !== this._width) {
        this._width = w;
        this._lastSignature = '';
        this._render();
      }
    });
  }

  disconnectedCallback() {
    if (this._ro) this._ro.disconnect();
    this._clearPinTimer();
  }

  _isValidPath(pathArr) {
    if (!Array.isArray(pathArr) || pathArr.length === 0) return false;
    let list = this._config.nodes || [];
    for (const idx of pathArr) {
      if (!list || !list[idx]) return false;
      list = list[idx].children || [];
    }
    return true;
  }

  _getNodeAtPath(pathArr) {
    if (!Array.isArray(pathArr) || pathArr.length === 0) return null;
    let curr = null;
    let list = this._config.nodes || [];
    for (const idx of pathArr) {
      if (!list || !list[idx]) return null;
      curr = list[idx];
      list = curr.children || [];
    }
    return curr;
  }

  setConfig(config) {
    if (!Array.isArray(config.nodes)) {
      throw new Error('You must define "nodes" in the configuration.');
    }
    this._config = {
      title: config.title || 'Home Energy',
      decimals: config.decimals ?? 2,
      unit: config.unit || 'kWh',
      price_per_kwh: config.price_per_kwh ?? 0,
      currency: config.currency || '€',
      show_other: config.show_other !== false,
      show_pct: config.show_pct !== false,
      sort_by_value: config.sort_by_value === true,
      pinned_zone: config.pinned_zone || '',
      pin_timeout_min: config.pin_timeout_min ?? 2,
      root_name: config.root_name || 'Casa',
      root_icon: config.root_icon || 'mdi:home-lightning-bolt',
      root_image: config.root_image || '',
      root_color: config.root_color || '#f1c40f',
      card_padding: config.card_padding ?? 18,
      speed_min_dur: config.speed_min_dur ?? 0.9,
      speed_max_dur: config.speed_max_dur ?? 4.6,
      sources: Array.isArray(config.sources) ? config.sources : [],
      ...config
    };
    this._sortByValue = this._config.sort_by_value;
    this._clearPinTimer();

    this._pinnedPath = null;
    if (this._config.pinned_zone && this._config.pinned_zone.trim() !== '') {
      const target = this._config.pinned_zone.trim().toLowerCase();
      const found = this._config.nodes.findIndex(
        (n) => (n.name || '').trim().toLowerCase() === target
      );
      if (found >= 0) {
        this._pinnedPath = [found];
      }
    } else {
      const stored = this._loadPinFromStorage();
      if (stored && this._isValidPath(stored)) {
        this._pinnedPath = stored;
      }
    }

    this._path = this._pinnedPath ? [...this._pinnedPath] : [];
    this._lastSignature = '';
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._config) return;
    const sig = this._computeSignature();
    if (sig === this._lastSignature) return;
    this._lastSignature = sig;
    this._render();
  }

  getCardSize() {
    return 7;
  }

  _collectEntities(nodes, out) {
    (nodes || []).forEach((n) => {
      if (n.entity && n.entity.trim() !== '') out.push(n.entity.trim());
      if (Array.isArray(n.children)) this._collectEntities(n.children, out);
    });
  }

  _computeSignature() {
    const ents = [];
    if (this._config.root && this._config.root.trim() !== '') {
      ents.push(this._config.root.trim());
    }
    this._collectEntities(this._config.sources, ents);
    this._collectEntities(this._config.nodes, ents);
    const vals = ents.map((e) => {
      const st = this._hass?.states?.[e];
      return st ? `${e}=${st.state}` : `${e}=?`;
    });
    const pStr = this._path.join('.');
    const pinStr = this._pinnedPath ? this._pinnedPath.join('.') : '';
    return `${pStr}|${pinStr}|${this._sortByValue}|${this._width}|${vals.join(';')}`;
  }

  _val(entityId) {
    if (!this._hass || !entityId) return 0;
    const st = this._hass.states[entityId];
    if (!st || isNaN(parseFloat(st.state))) return 0;
    return parseFloat(st.state);
  }

  _nodeVal(node) {
    if (node.entity && node.entity.trim() !== '') {
      return this._val(node.entity.trim());
    }
    if (Array.isArray(node.children) && node.children.length > 0) {
      return node.children.reduce((acc, child) => acc + this._nodeVal(child), 0);
    }
    return 0;
  }

  _fmt(v) {
    return `${v.toFixed(this._config.decimals)} ${this._config.unit}`;
  }

  _fmtCost(v) {
    const p = parseFloat(this._config.price_per_kwh || 0);
    if (!p || p <= 0) return '';
    return `${(Math.abs(v) * p).toFixed(2)} ${this._config.currency}`;
  }

  _calcDuration(val, maxVal) {
    const absV = Math.abs(val);
    if (absV <= 0 || maxVal <= 0) return this._config.speed_max_dur;
    const ratio = Math.min(1, Math.max(0, absV / maxVal));
    const dur =
      this._config.speed_max_dur -
      ratio * (this._config.speed_max_dur - this._config.speed_min_dur);
    return dur.toFixed(2);
  }

  _renderIconOrImage(icon, image, color) {
    if (image && image.trim() !== '') {
      return `<img class="node-img" src="${image.trim()}" alt="" />`;
    }
    return `<ha-icon icon="${icon}" style="color:${color};"></ha-icon>`;
  }

  _donutSvg(size, pct, color, strokeW, active) {
    const r = (size - strokeW) / 2;
    const c = 2 * Math.PI * r;
    const clamped = Math.max(0, Math.min(100, pct));
    const dashOffset = c * (1 - clamped / 100);
    return `
      <svg class="donut-svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
        <circle
          cx="${size / 2}" cy="${size / 2}" r="${r}"
          fill="none" stroke="${color}" stroke-opacity="${active ? 0.18 : 0.10}" stroke-width="${strokeW}"
        />
        ${
          active
            ? `<circle
                cx="${size / 2}" cy="${size / 2}" r="${r}"
                fill="none" stroke="${color}" stroke-opacity="0.95" stroke-width="${strokeW}"
                stroke-linecap="round"
                stroke-dasharray="${c.toFixed(2)}"
                stroke-dashoffset="${dashOffset.toFixed(2)}"
                transform="rotate(-90 ${size / 2} ${size / 2})"
              />`
            : ''
        }
      </svg>
    `;
  }

  _escapeXml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  _semiArcPath(cx, cy, r, leftSide = false) {
    const yTop = cy - r;
    const yBot = cy + r;
    const sweep = leftSide ? 0 : 1;
    return `M ${cx.toFixed(1)} ${yTop.toFixed(1)} A ${r.toFixed(1)} ${r.toFixed(1)} 0 0 ${sweep} ${cx.toFixed(1)} ${yBot.toFixed(1)}`;
  }

  _buildBridgePath(bx1, by1, bx2, by2, dialCenterX, dialR, wheelNodeSize) {
    const dy = by1 - by2;
    if (Math.abs(dy) < 16) {
      return `M ${bx1.toFixed(1)} ${by1.toFixed(1)} L ${bx2.toFixed(1)} ${by2.toFixed(1)}`;
    }
    const outerX = dialCenterX + dialR + wheelNodeSize / 2 + 28;
    const midX = Math.max(outerX + 18, (bx1 + bx2) / 2);
    const c1x = Math.max(outerX + 12, bx1 + (midX - bx1) * 0.85);
    const c2x = Math.min(bx2 - 24, midX + (bx2 - midX) * 0.35);
    return `M ${bx1.toFixed(1)} ${by1.toFixed(1)} C ${c1x.toFixed(1)} ${by1.toFixed(1)}, ${c2x.toFixed(1)} ${by2.toFixed(1)}, ${bx2.toFixed(1)} ${by2.toFixed(1)}`;
  }

  _organicCurve(sx, sy, ex, ey, idx, reverseText) {
    const midX = (sx + ex) / 2;
    const midY = (sy + ey) / 2;
    const dx = ex - sx;
    const dy = ey - sy;
    const len = Math.hypot(dx, dy) || 1;
    const bend = (idx % 2 === 0 ? 1 : -1) * Math.min(18, len * 0.085);
    const ctrlX = midX - (dy / len) * bend;
    const ctrlY = midY + (dx / len) * bend;
    const pathD = `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)}, ${ex.toFixed(1)} ${ey.toFixed(1)}`;
    const textPathD = reverseText
      ? `M ${ex.toFixed(1)} ${ey.toFixed(1)} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)}, ${sx.toFixed(1)} ${sy.toFixed(1)}`
      : pathD;
    return { pathD, textPathD };
  }

  _buildChildrenList(parentNode, parentVal, isRoot) {
    const rawList = isRoot ? this._config.nodes : (parentNode?.children || []);
    let items = rawList.map((n, origIdx) => ({
      ...n,
      origIdx,
      value: this._nodeVal(n),
      hasChildren: Array.isArray(n.children) && n.children.length > 0
    }));
    const sum = items.reduce((acc, x) => acc + x.value, 0);
    const hasRootEnt = isRoot && Boolean(this._config.root && this._config.root.trim() !== '');
    if (isRoot && this._config.show_other && hasRootEnt && parentVal - sum > 0.001) {
      items.push({
        origIdx: -1,
        name: 'Altro',
        icon: 'mdi:dots-horizontal-circle-outline',
        image: '',
        color: '#95a5a6',
        value: Math.max(0, parentVal - sum),
        hasChildren: false
      });
    }
    if (this._sortByValue) {
      items.sort((a, b) => b.value - a.value);
    }
    return { items, sum };
  }

  _navigateTo(newPath) {
    this._path = [...newPath];
    this._scheduleReturnToPin();
    this._lastSignature = this._computeSignature();
    this._render();
  }

  _render() {
    if (!this._hass || !this._config) return;

    const cfg = this._config;
    const sourcesList = Array.isArray(cfg.sources)
      ? cfg.sources.map((s, idx) => ({
          ...s,
          idx,
          value: this._val((s.entity || '').trim())
        }))
      : [];
    const hasSources = sourcesList.length > 0;
    const netSources = sourcesList.reduce((acc, s) => acc + s.value, 0);

    const hasRootEntity = Boolean(cfg.root && cfg.root.trim() !== '');
    const nodesSum = cfg.nodes.reduce((acc, n) => acc + this._nodeVal(n), 0);
    const homeVal = hasRootEntity
      ? this._val(cfg.root.trim())
      : (hasSources && netSources > 0 ? netSources : nodesSum);

    const isFocused = this._path.length > 0 && this._isValidPath(this._path);
    const depth = isFocused ? this._path.length : 0;
    const isPinned = isFocused && this._pinnedPath && this._pathsEqual(this._path, this._pinnedPath);
    const hasOtherPin = this._pinnedPath && !this._pathsEqual(this._path, this._pinnedPath);
    const pinnedNode = this._pinnedPath ? this._getNodeAtPath(this._pinnedPath) : null;
    const pinnedName = pinnedNode ? pinnedNode.name : '';

    const pad = cfg.card_padding;
    const measuredW = Math.floor(this._width || this.getBoundingClientRect().width || this.clientWidth || 1000);
    const availW = Math.max(280, measuredW - pad * 2);

    const isMobileCompact = availW < 520 && isFocused && depth >= 2;
    const startDialDepth = isMobileCompact ? depth - 1 : 0;
    const visibleDials = isFocused ? (depth - startDialDepth) : 0;

    const dialGap = 350;
    const minDesignW = isFocused
      ? Math.max(isMobileCompact ? 760 : 880, visibleDials * dialGap + 540)
      : (hasSources ? 760 : 600);
    const useNative = availW >= minDesignW;
    const canvasW = useNative ? availW : minDesignW;
    const canvasH = isFocused ? 580 : 560;
    const scale = useNative ? 1 : (availW / minDesignW);
    const scaledH = Math.round(canvasH * scale);

    let svgDefs = '';
    let svgPaths = '';
    let svgTexts = '';
    let nodesHtml = '';

    if (!isFocused) {
      const { items: allZones, sum: sumZones } = this._buildChildrenList(null, homeVal, true);
      const homeBase = Math.max(homeVal, sumZones, 0.0001);
      const maxZoneVal = Math.max(0.01, ...allZones.map((x) => Math.abs(x.value)));

      const cx = hasSources ? Math.round(canvasW * 0.46) : canvasW / 2;
      const cy = canvasH / 2;
      const orbitR = Math.min(canvasW * (hasSources ? 0.34 : 0.39), canvasH * 0.39);
      const rootSize = 98;
      const nodeSize = 56;

      if (hasSources) {
        const srcR = Math.min(orbitR, 215);
        svgPaths += `
          <path d="${this._semiArcPath(cx, cy, srcR, true)}" fill="none" stroke="rgba(255,255,255,0.10)" stroke-width="1.2" stroke-dasharray="4 6"/>
          <path d="${this._semiArcPath(cx, cy, orbitR, false)}" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="1.2" stroke-dasharray="4 6"/>
          <circle class="pulse-ring" cx="${cx}" cy="${cy}" r="${(rootSize / 2 + 12).toFixed(1)}" fill="none" stroke="${cfg.root_color}" stroke-opacity="0.26" stroke-width="1.5"/>
        `;

        const sCount = Math.max(1, sourcesList.length);
        const maxSrcVal = Math.max(0.01, ...sourcesList.map((s) => Math.abs(s.value)));
        const srcTotalAbs = Math.max(0.01, sourcesList.reduce((a, b) => a + Math.max(0, b.value), 0));

        sourcesList.forEach((src, idx) => {
          const t = sCount === 1 ? 0.5 : idx / (sCount - 1);
          const angle = (Math.PI - 1.12) + t * 2.24;
          const sxPos = cx + Math.cos(angle) * srcR;
          const syPos = cy + Math.sin(angle) * srcR;
          const rawVal = src.value;
          const absVal = Math.abs(rawVal);
          const active = absVal > 0.001;
          const isExport = rawVal < -0.001;
          const color = isExport ? '#2ecc71' : (src.color || '#f1c40f');
          const ratio = active ? Math.min(1, absVal / maxSrcVal) : 0;
          const dur = this._calcDuration(rawVal, maxSrcVal);
          const pct = active && rawVal > 0 ? Math.min(100, (rawVal / srcTotalAbs) * 100) : 0;

          const dx = cx - sxPos;
          const dy = cy - syPos;
          const dist = Math.hypot(dx, dy) || 1;
          const pStartX = sxPos + (dx / dist) * (nodeSize / 2);
          const pStartY = syPos + (dy / dist) * (nodeSize / 2);
          const pEndX = cx - (dx / dist) * (rootSize / 2);
          const pEndY = cy - (dy / dist) * (rootSize / 2);

          const { pathD, textPathD } = this._organicCurve(pStartX, pStartY, pEndX, pEndY, idx, false);
          const flowPathD = isExport ? textPathD : pathD;
          const tpId = `et-src-tp-${idx}`;
          svgDefs += `<path id="${tpId}" d="${pathD}" fill="none" />`;

          const lineW = active ? 2.6 + ratio * 3.6 : 1.3;
          if (active && ratio > 0.22) {
            svgPaths += `<path d="${pathD}" stroke="${color}" stroke-opacity="0.16" stroke-width="${(lineW + 4).toFixed(1)}" fill="none" stroke-linecap="butt"/>`;
          }
          svgPaths += `<path d="${pathD}" stroke="${color}" stroke-opacity="${active ? (0.55 + ratio * 0.35).toFixed(2) : '0.24'}" stroke-width="${lineW.toFixed(1)}" fill="none" stroke-linecap="butt"/>`;

          if (active) {
            svgPaths += `
              <circle r="${(3.2 + ratio * 1.4).toFixed(1)}" fill="#ffffff" style="filter: drop-shadow(0 0 5px ${color});">
                <animateMotion dur="${dur}s" repeatCount="indefinite" path="${isExport ? `M ${pEndX.toFixed(1)} ${pEndY.toFixed(1)} L ${pStartX.toFixed(1)} ${pStartY.toFixed(1)}` : flowPathD}" />
              </circle>
            `;
          }

          svgTexts += `
            <text class="line-label" fill="${color}" fill-opacity="${active ? 0.98 : 0.65}" dy="-10">
              <textPath href="#${tpId}" startOffset="50%" text-anchor="middle">${this._escapeXml(src.name)}</textPath>
            </text>
          `;

          const labelAbove = syPos < cy - 10;
          nodesHtml += `
            <div class="orbit-node ${active ? 'active' : 'idle'}" style="left:${sxPos.toFixed(1)}px; top:${syPos.toFixed(1)}px;">
              <div class="circle-wrap" style="width:${nodeSize}px; height:${nodeSize}px;">
                ${this._donutSvg(nodeSize, pct, color, 3.4, active)}
                <div class="circle-inner" style="background: ${active ? `radial-gradient(circle at 35% 30%, ${color}2e, #161618 72%)` : '#161618'}; box-shadow:${active ? `0 0 20px ${color}44` : 'none'};">
                  ${this._renderIconOrImage(src.icon || 'mdi:transmission-tower', src.image, active ? color : '#777')}
                </div>
              </div>
              <div class="node-val-only ${labelAbove ? 'is-top' : 'is-bottom'}" style="color:${active ? color : 'rgba(255,255,255,0.62)'};">
                ${this._fmt(rawVal)}
              </div>
            </div>
          `;
        });
      } else {
        svgPaths += `
          <circle cx="${cx}" cy="${cy}" r="${orbitR}" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="1" stroke-dasharray="4 6"/>
          <circle cx="${cx}" cy="${cy}" r="${(orbitR * 0.56).toFixed(1)}" fill="none" stroke="rgba(255,255,255,0.04)" stroke-width="1"/>
          <circle class="pulse-ring" cx="${cx}" cy="${cy}" r="${(rootSize / 2 + 12).toFixed(1)}" fill="none" stroke="${cfg.root_color}" stroke-opacity="0.26" stroke-width="1.5"/>
        `;
      }

      const count = Math.max(1, allZones.length);
      allZones.forEach((z, idx) => {
        const angle = hasSources
          ? (-1.18 + (count === 1 ? 0.5 : idx / (count - 1)) * 2.36)
          : (-Math.PI / 2 + (idx / count) * Math.PI * 2);
        const nx = cx + Math.cos(angle) * orbitR;
        const ny = cy + Math.sin(angle) * orbitR;
        const color = z.color || '#3498db';
        const active = z.value > 0;
        const pct = active ? Math.min(100, (z.value / homeBase) * 100) : 0;
        const pctRounded = Math.round(pct);
        const ratio = active ? Math.min(1, z.value / maxZoneVal) : 0;
        const dur = this._calcDuration(z.value, maxZoneVal);

        const lineStrokeW = active ? 2.6 + ratio * 3.8 : 1.3;
        const lineOpacity = active ? 0.55 + ratio * 0.35 : 0.24;

        const dx = nx - cx;
        const dy = ny - cy;
        const dist = Math.hypot(dx, dy) || 1;
        const sx = cx + (dx / dist) * (rootSize / 2);
        const sy = cy + (dy / dist) * (rootSize / 2);
        const ex = nx - (dx / dist) * (nodeSize / 2);
        const ey = ny - (dy / dist) * (nodeSize / 2);

        const reverseText = dx < -8 || (Math.abs(dx) <= 8 && dy < 0);
        const { pathD, textPathD } = this._organicCurve(sx, sy, ex, ey, idx, reverseText);
        const textPathId = `et-tp-${idx}`;
        svgDefs += `<path id="${textPathId}" d="${textPathD}" fill="none" />`;

        if (active && ratio > 0.22) {
          svgPaths += `<path d="${pathD}" stroke="${color}" stroke-opacity="0.16" stroke-width="${(lineStrokeW + 4).toFixed(1)}" fill="none" stroke-linecap="butt"/>`;
        }
        svgPaths += `<path d="${pathD}" stroke="${color}" stroke-opacity="${lineOpacity.toFixed(2)}" stroke-width="${lineStrokeW.toFixed(2)}" fill="none" stroke-linecap="butt"/>`;
        if (active) {
          const dotR = 3.2 + ratio * 1.4;
          svgPaths += `
            <circle r="${dotR.toFixed(1)}" fill="#ffffff" style="filter: drop-shadow(0 0 5px ${color});">
              <animateMotion dur="${dur}s" repeatCount="indefinite" path="${pathD}" />
            </circle>
          `;
        }

        svgTexts += `
          <text class="line-label" fill="${color}" fill-opacity="${active ? 0.98 : 0.65}" dy="-10">
            <textPath href="#${textPathId}" startOffset="50%" text-anchor="middle">${this._escapeXml(z.name)}</textPath>
          </text>
        `;

        const pctBadge =
          cfg.show_pct && active && pctRounded > 0
            ? `<span class="pct-badge" style="color:${color}; border-color:${color}66;">${pctRounded}%</span>`
            : '';
        const glow = active
          ? `box-shadow: 0 0 20px ${color}44; background: radial-gradient(circle at 35% 30%, ${color}2e, #161618 72%);`
          : `background: #161618;`;

        const labelAbove = dy < -10;

        nodesHtml += `
          <div class="orbit-node ${active ? 'active' : 'idle'} ${z.origIdx >= 0 ? 'has-kids' : ''}"
               style="left:${nx.toFixed(1)}px; top:${ny.toFixed(1)}px;"
               ${z.origIdx >= 0 ? `data-nav-path="${z.origIdx}"` : ''}>
            <div class="circle-wrap" style="width:${nodeSize}px; height:${nodeSize}px;">
              ${this._donutSvg(nodeSize, pct, color, 3.4, active)}
              <div class="circle-inner" style="${glow}">
                ${this._renderIconOrImage(z.icon || 'mdi:flash', z.image, active ? color : '#777')}
              </div>
              ${pctBadge}
            </div>
            <div class="node-val-only ${labelAbove ? 'is-top' : 'is-bottom'}" style="color:${active ? color : 'rgba(255,255,255,0.62)'};">
              ${this._fmt(z.value)}
            </div>
          </div>
        `;
      });

      const homeCost = this._fmtCost(homeVal);
      nodesHtml += `
        <div class="root-core" style="left:${cx}px; top:${cy}px;">
          <div class="root-circle" style="width:${rootSize}px; height:${rootSize}px; border-color:${cfg.root_color}; background:radial-gradient(circle at 35% 30%, ${cfg.root_color}30, #161618 72%); box-shadow:0 0 28px ${cfg.root_color}44;">
            ${this._renderIconOrImage(cfg.root_icon, cfg.root_image, cfg.root_color)}
            <div class="root-val" style="color:${cfg.root_color};">${this._fmt(homeVal)}</div>
            ${homeCost ? `<div class="root-cost" style="color:${cfg.root_color};">${homeCost}</div>` : ''}
          </div>
        </div>
      `;
    } else {
      const wheelHomeSize = 84;
      const wheelNodeSize = 46;
      const wheelR = Math.min(235, canvasH * 0.41);
      const fRootSize = 102;
      const fNodeSize = 56;
      const centerY = canvasH / 2;

      const startX = Math.max(66, Math.round(canvasW * 0.06));
      const fcx = visibleDials === 1
        ? Math.round(canvasW * 0.68)
        : Math.max(startX + (visibleDials - 1) * dialGap + wheelR + 195, canvasW - 255);
      const fcy = centerY;
      const fOrbitR = Math.min(canvasW - fcx - 76, canvasH * 0.39, 210);

      let prevSelectedInfo = null;

      for (let d = startDialDepth; d < depth; d++) {
        const localIdx = d - startDialDepth;
        const parentPath = this._path.slice(0, d);
        const selectedSiblingIdx = this._path[d];
        const isParentRoot = d === 0;
        const parentNode = isParentRoot ? null : this._getNodeAtPath(parentPath);

        const parentVal = isParentRoot ? homeVal : this._nodeVal(parentNode);
        const parentColor = isParentRoot ? cfg.root_color : (parentNode.color || '#3498db');
        const parentIcon = isParentRoot ? cfg.root_icon : (parentNode.icon || 'mdi:flash');
        const parentImage = isParentRoot ? cfg.root_image : (parentNode.image || '');
        const parentName = isParentRoot ? cfg.root_name : (parentNode.name || '');

        const { items: wheelSiblings, sum: wheelSum } = this._buildChildrenList(parentNode, parentVal, isParentRoot);
        const wheelBase = Math.max(parentVal, wheelSum, 0.0001);

        const wxCenter = startX + localIdx * dialGap;
        const wyCenter = centerY;

        if (prevSelectedInfo) {
          const { x: bx1, y: by1, color: bColor, dialX: prevDialX } = prevSelectedInfo;
          const bx2 = wxCenter - wheelHomeSize / 2;
          const by2 = wyCenter;
          const bridgePath = this._buildBridgePath(bx1, by1, bx2, by2, prevDialX, wheelR, wheelNodeSize);
          svgPaths += `<path d="${bridgePath}" stroke="${bColor}" stroke-opacity="0.22" stroke-width="7.5" fill="none" stroke-linecap="round"/>`;
          svgPaths += `<path d="${bridgePath}" stroke="${bColor}" stroke-opacity="0.92" stroke-width="2.8" fill="none" stroke-linecap="round"/>`;
          if (parentVal > 0) {
            svgPaths += `
              <circle r="3.6" fill="#ffffff" style="filter: drop-shadow(0 0 6px ${bColor});">
                <animateMotion dur="2.0s" repeatCount="indefinite" path="${bridgePath}" />
              </circle>
            `;
          }
        }

        svgPaths += `
          <path d="${this._semiArcPath(wxCenter, wyCenter, wheelR)}" fill="none" stroke="rgba(255,255,255,0.10)" stroke-width="1.2" stroke-dasharray="4 6"/>
          <path d="${this._semiArcPath(wxCenter, wyCenter, wheelR * 0.56)}" fill="none" stroke="rgba(255,255,255,0.05)" stroke-width="1"/>
        `;

        const wCount = Math.max(1, wheelSiblings.length);
        const startDeg = -68 * (Math.PI / 180);
        const endDeg = 68 * (Math.PI / 180);

        let nextSelectedInfo = null;

        wheelSiblings.forEach((sib, idx) => {
          const t = wCount === 1 ? 0.5 : idx / (wCount - 1);
          const angle = startDeg + t * (endDeg - startDeg);
          const wx = wxCenter + Math.cos(angle) * wheelR;
          const wy = wyCenter + Math.sin(angle) * wheelR;

          const isSel = sib.origIdx === selectedSiblingIdx;
          const color = sib.color || parentColor;
          const active = sib.value > 0;
          const pct = active ? Math.min(100, (sib.value / wheelBase) * 100) : 0;

          const wDist = Math.hypot(wx - wxCenter, wy - wyCenter) || 1;
          const wStartX = wxCenter + ((wx - wxCenter) / wDist) * (wheelHomeSize / 2);
          const wStartY = wyCenter + ((wy - wyCenter) / wDist) * (wheelHomeSize / 2);
          const wEndX = wx - ((wx - wxCenter) / wDist) * (wheelNodeSize / 2);
          const wEndY = wy - ((wy - wyCenter) / wDist) * (wheelNodeSize / 2);
          const wPath = `M ${wStartX.toFixed(1)} ${wStartY.toFixed(1)} L ${wEndX.toFixed(1)} ${wEndY.toFixed(1)}`;
          svgPaths += `<path d="${wPath}" stroke="${color}" stroke-opacity="${isSel ? 0.88 : 0.22}" stroke-width="${isSel ? 3.2 : 1.2}" fill="none" stroke-linecap="butt"/>`;

          const wTpId = `et-wtp-${d}-${idx}`;
          svgDefs += `<path id="${wTpId}" d="${wPath}" fill="none" />`;
          svgTexts += `
            <text class="line-label sm" fill="${color}" fill-opacity="${isSel ? 1 : 0.36}" dy="-9">
              <textPath href="#${wTpId}" startOffset="52%" text-anchor="middle">${this._escapeXml(sib.name)}</textPath>
            </text>
          `;

          if (isSel) {
            nextSelectedInfo = { x: wx + wheelNodeSize / 2, y: wy, color, dialX: wxCenter };
          }

          const navPathStr = sib.origIdx >= 0 ? [...parentPath, sib.origIdx].join('.') : '';
          nodesHtml += `
            <div class="wheel-node ${isSel ? 'selected' : 'dimmed'} ${sib.origIdx >= 0 ? 'has-kids' : ''}"
                 style="left:${wx.toFixed(1)}px; top:${wy.toFixed(1)}px;"
                 ${sib.origIdx >= 0 ? `data-nav-path="${navPathStr}"` : ''}
                 title="${this._escapeXml(sib.name)}: ${this._fmt(sib.value)}">
              <div class="circle-wrap" style="width:${wheelNodeSize}px; height:${wheelNodeSize}px;">
                ${this._donutSvg(wheelNodeSize, pct, color, 3.0, active)}
                <div class="circle-inner" style="background: ${isSel ? `radial-gradient(circle at 35% 30%, ${color}35, #161618 75%)` : '#161618'};">
                  ${this._renderIconOrImage(sib.icon || 'mdi:flash', sib.image, isSel ? color : '#777')}
                </div>
              </div>
            </div>
          `;
        });

        const parentPathStr = parentPath.join('.');
        nodesHtml += `
          <div class="root-core home-btn" data-nav-path="${parentPathStr}" style="left:${wxCenter}px; top:${wyCenter}px; cursor:pointer;" title="Torna a ${this._escapeXml(parentName)}">
            <div class="root-circle" style="width:${wheelHomeSize}px; height:${wheelHomeSize}px; border-color:${parentColor}; background:radial-gradient(circle at 35% 30%, ${parentColor}30, #161618 72%); box-shadow:0 0 24px ${parentColor}40;">
              ${this._renderIconOrImage(parentIcon, parentImage, parentColor)}
              <div class="root-val sm" style="color:${parentColor};">${this._fmt(parentVal)}</div>
            </div>
          </div>
        `;

        prevSelectedInfo = nextSelectedInfo;
      }

      const activeNode = this._getNodeAtPath(this._path);
      const zColor = activeNode.color || (prevSelectedInfo ? prevSelectedInfo.color : '#3498db');
      const zVal = this._nodeVal(activeNode);
      const zCost = this._fmtCost(zVal);

      if (prevSelectedInfo) {
        const { x: bx1, y: by1, dialX: prevDialX } = prevSelectedInfo;
        const bx2 = fcx - fRootSize / 2;
        const by2 = fcy;
        const bridgePath = this._buildBridgePath(bx1, by1, bx2, by2, prevDialX, wheelR, wheelNodeSize);
        svgPaths += `<path d="${bridgePath}" stroke="${zColor}" stroke-opacity="0.22" stroke-width="7.5" fill="none" stroke-linecap="round"/>`;
        svgPaths += `<path d="${bridgePath}" stroke="${zColor}" stroke-opacity="0.92" stroke-width="2.8" fill="none" stroke-linecap="round"/>`;
        if (zVal > 0) {
          svgPaths += `
            <circle r="3.8" fill="#ffffff" style="filter: drop-shadow(0 0 6px ${zColor});">
              <animateMotion dur="2.0s" repeatCount="indefinite" path="${bridgePath}" />
            </circle>
          `;
        }
      }

      svgPaths += `
        <circle cx="${fcx}" cy="${fcy}" r="${fOrbitR.toFixed(1)}" fill="none" stroke="${zColor}" stroke-opacity="0.16" stroke-width="1" stroke-dasharray="4 6"/>
        <circle class="pulse-ring" cx="${fcx}" cy="${fcy}" r="${(fRootSize / 2 + 12).toFixed(1)}" fill="none" stroke="${zColor}" stroke-opacity="0.28" stroke-width="1.5"/>
      `;

      const { items: kids, sum: kidSum } = this._buildChildrenList(activeNode, zVal, false);
      const kidTotal = Math.max(zVal, kidSum, 0.0001);
      const maxKidVal = Math.max(0.01, ...kids.map((k) => k.value));
      const kCount = Math.max(1, kids.length);

      kids.forEach((kid, idx) => {
        const angle = -Math.PI / 2 + (idx / kCount) * Math.PI * 2;
        const kx = fcx + Math.cos(angle) * fOrbitR;
        const ky = fcy + Math.sin(angle) * fOrbitR;

        const color = kid.color || zColor;
        const active = kid.value > 0;
        const pct = active ? Math.min(100, (kid.value / kidTotal) * 100) : 0;
        const pctRounded = Math.round(pct);
        const ratio = active ? Math.min(1, kid.value / maxKidVal) : 0;
        const dur = this._calcDuration(kid.value, maxKidVal);

        const kDx = kx - fcx;
        const kDy = ky - fcy;
        const kDist = Math.hypot(kDx, kDy) || 1;
        const kStartX = fcx + (kDx / kDist) * (fRootSize / 2);
        const kStartY = fcy + (kDy / kDist) * (fRootSize / 2);
        const kEndX = kx - (kDx / kDist) * (fNodeSize / 2);
        const kEndY = ky - (kDy / kDist) * (fNodeSize / 2);

        const kRev = kDx < -8 || (Math.abs(kDx) <= 8 && kDy < 0);
        const { pathD: kPath, textPathD: kTpD } = this._organicCurve(kStartX, kStartY, kEndX, kEndY, idx, kRev);
        const lineW = active ? 2.6 + ratio * 3.6 : 1.3;
        if (active && ratio > 0.22) {
          svgPaths += `<path d="${kPath}" stroke="${color}" stroke-opacity="0.16" stroke-width="${(lineW + 4).toFixed(1)}" fill="none" stroke-linecap="butt"/>`;
        }
        svgPaths += `<path d="${kPath}" stroke="${color}" stroke-opacity="${active ? (0.55 + ratio * 0.35).toFixed(2) : '0.24'}" stroke-width="${lineW.toFixed(1)}" fill="none" stroke-linecap="butt"/>`;

        if (active) {
          svgPaths += `
            <circle r="${(3.2 + ratio * 1.3).toFixed(1)}" fill="#ffffff" style="filter: drop-shadow(0 0 5px ${color});">
              <animateMotion dur="${dur}s" repeatCount="indefinite" path="${kPath}" />
            </circle>
          `;
        }

        const kTpId = `et-ktp-${idx}`;
        svgDefs += `<path id="${kTpId}" d="${kTpD}" fill="none" />`;
        svgTexts += `
          <text class="line-label" fill="${color}" fill-opacity="${active ? 0.98 : 0.65}" dy="-10">
            <textPath href="#${kTpId}" startOffset="50%" text-anchor="middle">${this._escapeXml(kid.name)}</textPath>
          </text>
        `;

        const pctBadge =
          cfg.show_pct && active && pctRounded > 0
            ? `<span class="pct-badge" style="color:${color}; border-color:${color}66;">${pctRounded}%</span>`
            : '';

        const kLabelAbove = kDy < -10;
        const kidPathStr = [...this._path, kid.origIdx].join('.');

        nodesHtml += `
          <div class="orbit-node ${active ? 'active' : 'idle'} ${kid.hasChildren ? 'has-kids' : ''}"
               style="left:${kx.toFixed(1)}px; top:${ky.toFixed(1)}px;"
               ${kid.hasChildren ? `data-nav-path="${kidPathStr}" title="Apri ${this._escapeXml(kid.name)}"` : ''}>
            <div class="circle-wrap" style="width:${fNodeSize}px; height:${fNodeSize}px;">
              ${this._donutSvg(fNodeSize, pct, color, 3.4, active)}
              <div class="circle-inner" style="background: ${active ? `radial-gradient(circle at 35% 30%, ${color}2e, #161618 72%)` : '#161618'}; box-shadow:${active ? `0 0 18px ${color}40` : 'none'};">
                ${this._renderIconOrImage(kid.icon || 'mdi:power-plug', kid.image, active ? color : '#777')}
              </div>
              ${pctBadge}
            </div>
            <div class="node-val-only ${kLabelAbove ? 'is-top' : 'is-bottom'}" style="color:${active ? color : 'rgba(255,255,255,0.62)'};">
              ${this._fmt(kid.value)}
            </div>
          </div>
        `;
      });

      nodesHtml += `
        <div class="root-core" style="left:${fcx}px; top:${fcy}px;">
          <div class="root-circle" style="width:${fRootSize}px; height:${fRootSize}px; border-color:${zColor}; background:radial-gradient(circle at 35% 30%, ${zColor}32, #161618 72%); box-shadow:0 0 30px ${zColor}44;">
            ${this._renderIconOrImage(activeNode.icon || 'mdi:flash', activeNode.image, zColor)}
            <div class="root-val" style="color:${zColor};">${this._fmt(zVal)}</div>
            ${zCost ? `<div class="root-cost" style="color:${zColor};">${zCost}</div>` : ''}
          </div>
        </div>
      `;
    }

    let crumbsHtml = '';
    if (isFocused) {
      for (let d = 0; d < this._path.length; d++) {
        const subPath = this._path.slice(0, d + 1);
        const nd = this._getNodeAtPath(subPath);
        if (!nd) break;
        const isLast = d === this._path.length - 1;
        crumbsHtml += `<span class="crumb ${isLast ? 'is-last' : 'is-link'}" ${!isLast ? `data-nav-path="${subPath.join('.')}"` : ''}>› ${this._escapeXml(nd.name)}</span>`;
      }
    }

    this.shadowRoot.innerHTML = `
      <style>
        ha-card {
          padding: ${pad}px;
          background: var(--ha-card-background, var(--card-background-color, #161618));
          border-radius: var(--ha-card-border-radius, 20px);
          color: var(--primary-text-color, #fff);
          font-family: var(--paper-font-body1_-_font-family, sans-serif);
          overflow: hidden;
          box-sizing: border-box;
        }
        .header-bar {
          display: flex;
          flex-wrap: wrap;
          justify-content: space-between;
          align-items: center;
          gap: 10px;
          margin-bottom: 8px;
        }
        .header-title {
          font-size: 18px;
          font-weight: 600;
          opacity: 0.96;
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 6px;
        }
        .crumb {
          font-size: 14px;
          opacity: 0.65;
          font-weight: 400;
        }
        .crumb.is-link {
          cursor: pointer;
        }
        .crumb.is-link:hover {
          opacity: 1;
          text-decoration: underline;
        }
        .crumb.is-last {
          opacity: 0.85;
          font-weight: 500;
        }
        .controls {
          display: inline-flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 6px;
        }
        .ctrl-btn {
          cursor: pointer;
          border: 1px solid rgba(255,255,255,0.18);
          background: rgba(255,255,255,0.06);
          color: var(--primary-text-color, #fff);
          border-radius: 999px;
          padding: 5px 12px;
          font-size: 12px;
          font-weight: 500;
        }
        .ctrl-btn:hover {
          background: rgba(255,255,255,0.15);
        }
        .ctrl-btn.is-on {
          background: rgba(241, 196, 15, 0.18);
          border-color: rgba(241, 196, 15, 0.55);
          color: #f1c40f;
        }
        .ctrl-btn.is-pin {
          background: rgba(46, 204, 113, 0.2);
          border-color: rgba(46, 204, 113, 0.6);
          color: #2ecc71;
        }
        .stage-wrap {
          display: flex;
          justify-content: center;
          align-items: flex-start;
          width: 100%;
          height: ${scaledH}px;
          overflow: hidden;
        }
        .canvas {
          position: relative;
          width: ${canvasW}px;
          height: ${canvasH}px;
          flex-shrink: 0;
          ${useNative ? '' : `transform: scale(${scale.toFixed(4)}); transform-origin: top center;`}
          user-select: none;
        }
        .orbit-svg {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          pointer-events: none;
          overflow: visible;
        }
        .pulse-ring {
          transform-origin: center;
          transform-box: fill-box;
          animation: corePulse 3.2s ease-in-out infinite;
        }
        @keyframes corePulse {
          0%, 100% { opacity: 0.28; transform: scale(1); }
          50% { opacity: 0.06; transform: scale(1.16); }
        }
        .line-label {
          font-size: 14.5px;
          font-weight: 700;
          letter-spacing: 0.4px;
          text-shadow: 0 1px 4px rgba(0, 0, 0, 0.9);
          pointer-events: none;
        }
        .line-label.sm {
          font-size: 12.5px;
        }
        .root-core {
          position: absolute;
          transform: translate(-50%, -50%);
          display: flex;
          flex-direction: column;
          align-items: center;
          z-index: 8;
          transition: transform 0.2s ease;
        }
        .root-core.home-btn:hover {
          transform: translate(-50%, -50%) scale(1.07);
        }
        .root-circle {
          border-radius: 50%;
          border: 3px solid #f1c40f;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          overflow: hidden;
        }
        .root-circle ha-icon {
          --mdc-icon-size: 30px;
        }
        .root-val {
          font-size: 15px;
          font-weight: 700;
          line-height: 1.15;
          margin-top: 2px;
          text-shadow: 0 1px 3px rgba(0, 0, 0, 0.85);
        }
        .root-val.sm {
          font-size: 12.5px;
        }
        .root-cost {
          font-size: 11px;
          opacity: 0.85;
        }
        .orbit-node, .wheel-node {
          position: absolute;
          transform: translate(-50%, -50%);
          z-index: 6;
          transition: opacity 0.2s ease, transform 0.2s ease;
        }
        .orbit-node.has-kids, .wheel-node.has-kids {
          cursor: pointer;
        }
        .orbit-node.has-kids:hover, .wheel-node.has-kids:hover {
          transform: translate(-50%, -50%) scale(1.08);
        }
        .orbit-node.idle {
          opacity: 0.52;
        }
        .wheel-node.dimmed {
          opacity: 0.42;
        }
        .wheel-node.selected {
          opacity: 1;
          z-index: 9;
        }
        .circle-wrap {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .donut-svg {
          position: absolute;
          inset: 0;
          pointer-events: none;
          z-index: 2;
        }
        .circle-inner {
          width: calc(100% - 6px);
          height: calc(100% - 6px);
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
        }
        .circle-inner ha-icon {
          --mdc-icon-size: 24px;
        }
        .wheel-node .circle-inner ha-icon {
          --mdc-icon-size: 20px;
        }
        .node-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .pct-badge {
          position: absolute;
          top: -7px;
          right: -20px;
          font-size: 11.5px;
          font-weight: 700;
          padding: 1px 6px;
          border-radius: 999px;
          background: rgba(16, 16, 20, 0.96);
          border: 1px solid rgba(255,255,255,0.22);
          line-height: 1.3;
          z-index: 14;
          white-space: nowrap;
        }
        .node-val-only {
          position: absolute;
          left: 50%;
          transform: translateX(-50%);
          z-index: 12;
          font-size: 14px;
          font-weight: 700;
          white-space: nowrap;
          text-shadow: 0 1px 4px rgba(0, 0, 0, 0.9);
          pointer-events: none;
        }
        .node-val-only.is-top {
          bottom: calc(100% + 7px);
        }
        .node-val-only.is-bottom {
          top: calc(100% + 7px);
        }
      </style>
      <ha-card>
        <div class="header-bar">
          <div class="header-title">
            ${cfg.title}
            ${crumbsHtml}
          </div>
          <div class="controls">
            ${hasOtherPin ? `<button class="ctrl-btn is-pin" id="goto-pin" title="Torna al nodo pinnato">↩ ${this._escapeXml(pinnedName)}</button>` : ''}
            ${isFocused ? `<button class="ctrl-btn" id="back-home">← Casa</button>` : ''}
            ${isFocused ? `<button class="ctrl-btn ${isPinned ? 'is-pin' : ''}" id="pin-btn" title="${isPinned ? 'Rimuovi pin da questa vista' : 'Salva questo livello come default per questa vista'}">${isPinned ? 'Pinned' : 'Pin'}</button>` : ''}
            ${isFocused ? `<button class="ctrl-btn" id="lv-prev" title="Livello precedente">Lv −</button>` : ''}
            <button class="ctrl-btn ${this._sortByValue ? 'is-on' : ''}" id="sort-toggle">Sort: kWh</button>
          </div>
        </div>
        <div class="stage-wrap">
          <div class="canvas">
            <svg class="orbit-svg" viewBox="0 0 ${canvasW} ${canvasH}">
              <defs>${svgDefs}</defs>
              ${svgPaths}
              ${svgTexts}
            </svg>
            ${nodesHtml}
          </div>
        </div>
      </ha-card>
    `;

    this.shadowRoot.querySelectorAll('[data-nav-path]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const raw = el.getAttribute('data-nav-path');
        const nextPath = raw === '' ? [] : raw.split('.').map(Number);
        this._navigateTo(nextPath);
      });
    });

    const gotoPin = this.shadowRoot.querySelector('#goto-pin');
    if (gotoPin) {
      gotoPin.addEventListener('click', () => {
        this._clearPinTimer();
        this._path = [...this._pinnedPath];
        this._lastSignature = this._computeSignature();
        this._render();
      });
    }

    const backHome = this.shadowRoot.querySelector('#back-home');
    if (backHome) {
      backHome.addEventListener('click', () => {
        this._navigateTo([]);
      });
    }

    const pinBtn = this.shadowRoot.querySelector('#pin-btn');
    if (pinBtn) {
      pinBtn.addEventListener('click', () => {
        if (isPinned) {
          this._pinnedPath = null;
          this._savePinToStorage(null);
          this._clearPinTimer();
        } else {
          this._pinnedPath = [...this._path];
          this._savePinToStorage(this._pinnedPath);
          this._clearPinTimer();
        }
        this._lastSignature = this._computeSignature();
        this._render();
      });
    }

    const lvPrev = this.shadowRoot.querySelector('#lv-prev');
    if (lvPrev) {
      lvPrev.addEventListener('click', () => {
        this._navigateTo(this._path.slice(0, -1));
      });
    }

    const sortBtn = this.shadowRoot.querySelector('#sort-toggle');
    if (sortBtn) {
      sortBtn.addEventListener('click', () => {
        this._sortByValue = !this._sortByValue;
        this._scheduleReturnToPin();
        this._lastSignature = this._computeSignature();
        this._render();
      });
    }
  }
}

class EnergySpiralCardEditor extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._config = {};
    this._hass = null;
    this._openPaths = new Set();
    this._openSources = new Set();
  }

  set hass(hass) {
    this._hass = hass;
    if (!this.shadowRoot.innerHTML) {
      this._render();
    } else {
      this.shadowRoot.querySelectorAll('ha-entity-picker, ha-icon-picker').forEach((el) => {
        el.hass = hass;
      });
    }
  }

  setConfig(config) {
    this._config = JSON.parse(JSON.stringify(config || {}));
    if (!Array.isArray(this._config.nodes)) this._config.nodes = [];
    if (!Array.isArray(this._config.sources)) this._config.sources = [];
    this._render();
  }

  _emit() {
    this.dispatchEvent(
      new CustomEvent('config-changed', {
        detail: { config: JSON.parse(JSON.stringify(this._config)) },
        bubbles: true,
        composed: true
      })
    );
  }

  _getParentAndIndex(pathStr) {
    const parts = pathStr.split('.').map(Number);
    const idx = parts[parts.length - 1];
    let arr = this._config.nodes;
    for (let k = 0; k < parts.length - 1; k++) {
      if (!Array.isArray(arr[parts[k]].children)) arr[parts[k]].children = [];
      arr = arr[parts[k]].children;
    }
    return { arr, idx, prefix: parts.slice(0, -1).join('.') };
  }

  _getNodeByPath(pathStr) {
    const { arr, idx } = this._getParentAndIndex(pathStr);
    return arr[idx];
  }

  _deleteNodeByPath(pathStr) {
    const { arr, idx } = this._getParentAndIndex(pathStr);
    arr.splice(idx, 1);
  }

  _moveNodeByPath(pathStr, dir) {
    const { arr, idx, prefix } = this._getParentAndIndex(pathStr);
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= arr.length) return;

    const tmp = arr[idx];
    arr[idx] = arr[targetIdx];
    arr[targetIdx] = tmp;

    const makePath = (i) => (prefix ? `${prefix}.${i}` : `${i}`);
    const pA = makePath(idx);
    const pB = makePath(targetIdx);
    const nextOpen = new Set();
    this._openPaths.forEach((p) => {
      if (p === pA || p.startsWith(`${pA}.`)) {
        nextOpen.add(pB + p.slice(pA.length));
      } else if (p === pB || p.startsWith(`${pB}.`)) {
        nextOpen.add(pA + p.slice(pB.length));
      } else {
        nextOpen.add(p);
      }
    });
    this._openPaths = nextOpen;

    this._emit();
    this._render();
  }

  _duplicateNodeByPath(pathStr) {
    const { arr, idx, prefix } = this._getParentAndIndex(pathStr);
    const copy = JSON.parse(JSON.stringify(arr[idx]));
    copy.name = `${copy.name || 'Item'} (copy)`;
    arr.splice(idx + 1, 0, copy);
    const newPath = prefix ? `${prefix}.${idx + 1}` : `${idx + 1}`;
    this._openPaths.add(newPath);
    this._emit();
    this._render();
  }

  _expandAllEditorBoxes() {
    const walk = (items, prefix) => {
      items.forEach((item, i) => {
        const p = prefix ? `${prefix}.${i}` : `${i}`;
        this._openPaths.add(p);
        if (Array.isArray(item.children) && item.children.length > 0) {
          walk(item.children, p);
        }
      });
    };
    walk(this._config.nodes || [], '');
    this._render();
  }

  _toggleEditorBox(pathStr) {
    if (this._openPaths.has(pathStr)) {
      this._openPaths.delete(pathStr);
    } else {
      this._openPaths.add(pathStr);
    }
    this._render();
  }

  _renderSourceHtml(src, idx, total) {
    const isOpen = this._openSources.has(idx);
    const disableUp = idx === 0 ? 'disabled' : '';
    const disableDown = idx === total - 1 ? 'disabled' : '';
    return `
      <div class="node-box ${isOpen ? 'is-open' : 'is-closed'}">
        <div class="node-head" data-toggle-src="${idx}">
          <div class="head-left">
            <ha-icon class="ed-chev ${isOpen ? 'open' : ''}" icon="mdi:chevron-right"></ha-icon>
            <span class="color-dot" style="background:${src.color || '#f1c40f'};"></span>
            <strong class="node-title">Source: ${src.name || 'Unnamed'}</strong>
          </div>
          <div class="head-actions">
            <button class="btn-icon" title="Move up" data-src-up="${idx}" ${disableUp}>↑</button>
            <button class="btn-icon" title="Move down" data-src-down="${idx}" ${disableDown}>↓</button>
            <button class="btn-del" data-src-del="${idx}">Remove</button>
          </div>
        </div>
        ${
          isOpen
            ? `
          <div class="node-body">
            <div class="grid-name-col">
              <label>Name
                <input type="text" value="${src.name || ''}" data-src-idx="${idx}" data-src-field="name" />
              </label>
              <label>Color
                <input type="color" value="${src.color || '#f1c40f'}" data-src-idx="${idx}" data-src-field="color" />
              </label>
            </div>
            <div class="row-gap">
              <label>Entity (Grid / Solar / Battery — negative values reverse flow)
                <ha-entity-picker class="picker-src-ent" data-src-idx="${idx}" allow-custom-entity></ha-entity-picker>
              </label>
            </div>
            <div class="grid-2" style="margin-top:6px;">
              <label>MDI Icon
                <ha-icon-picker class="picker-src-ico" data-src-idx="${idx}"></ha-icon-picker>
              </label>
              <label>Or image (URL or /local/...)
                <input type="text" placeholder="/local/icons/solar.png" value="${src.image || ''}" data-src-idx="${idx}" data-src-field="image" />
              </label>
            </div>
          </div>
        `
            : ''
        }
      </div>
    `;
  }

  _renderNodeHtml(node, path, depth, idx, totalSiblings) {
    const kids = Array.isArray(node.children) ? node.children : [];
    const labelPrefix = depth === 0 ? 'Zone' : depth === 1 ? 'Section' : 'Item';
    const addLabel = depth === 0 ? '+ Add section' : '+ Add item';
    const isOpen = this._openPaths.has(path);

    const kidsHtml = isOpen
      ? kids.map((k, i) => this._renderNodeHtml(k, `${path}.${i}`, depth + 1, i, kids.length)).join('')
      : '';

    const countBadge =
      kids.length > 0 ? `<span class="badge">${kids.length}</span>` : '';

    const disableUp = idx === 0 ? 'disabled' : '';
    const disableDown = idx === totalSiblings - 1 ? 'disabled' : '';

    return `
      <div class="node-box depth-${Math.min(depth, 3)} ${isOpen ? 'is-open' : 'is-closed'}">
        <div class="node-head" data-toggle-box="${path}">
          <div class="head-left">
            <ha-icon class="ed-chev ${isOpen ? 'open' : ''}" icon="mdi:chevron-right"></ha-icon>
            <span class="color-dot" style="background:${node.color || '#3498db'};"></span>
            <strong class="node-title">${labelPrefix}: ${node.name || 'Unnamed'}</strong>
            ${countBadge}
          </div>
          <div class="head-actions">
            <button class="btn-icon" title="Move up" data-move-up="${path}" ${disableUp}>↑</button>
            <button class="btn-icon" title="Move down" data-move-down="${path}" ${disableDown}>↓</button>
            <button class="btn-icon" title="Duplicate" data-dup-path="${path}">⧉</button>
            <button class="btn-del" data-del-path="${path}">Remove</button>
          </div>
        </div>
        ${
          isOpen
            ? `
          <div class="node-body">
            <div class="grid-name-col">
              <label>Name
                <input type="text" value="${node.name || ''}" data-p="${path}" data-field="name" />
              </label>
              <label>Color
                <input type="color" value="${node.color || '#3498db'}" data-p="${path}" data-field="color" />
              </label>
            </div>
            <div class="row-gap">
              <label>Entity (leave empty to auto-sum children)
                <ha-entity-picker class="picker-ent" data-p="${path}" allow-custom-entity></ha-entity-picker>
              </label>
            </div>
            <div class="grid-2" style="margin-top:6px;">
              <label>MDI Icon
                <ha-icon-picker class="picker-ico" data-p="${path}"></ha-icon-picker>
              </label>
              <label>Or image (URL or /local/...)
                <input type="text" placeholder="/local/icons/item.png" value="${node.image || ''}" data-p="${path}" data-field="image" />
              </label>
            </div>
            <div class="kids-wrap">
              ${kidsHtml}
              <button class="btn-add-sm" data-add-child="${path}">${addLabel}</button>
            </div>
          </div>
        `
            : ''
        }
      </div>
    `;
  }

  _render() {
    const c = this._config;
    const sources = c.sources || [];
    const nodes = c.nodes || [];
    const sourcesHtml = sources.map((s, i) => this._renderSourceHtml(s, i, sources.length)).join('');
    const nodesHtml = nodes
      .map((n, i) => this._renderNodeHtml(n, `${i}`, 0, i, nodes.length))
      .join('');

    const zoneOptions = [
      `<option value="">— None (default orbit) —</option>`,
      ...nodes.map(
        (n) =>
          `<option value="${n.name || ''}" ${c.pinned_zone === n.name ? 'selected' : ''}>${n.name || 'Unnamed'}</option>`
      )
    ].join('');

    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: block;
          font-family: var(--paper-font-body1_-_font-family, sans-serif);
          color: var(--primary-text-color, #fff);
          font-size: 13px;
        }
        .section {
          border: 1px solid rgba(255,255,255,0.12);
          border-radius: 12px;
          padding: 12px;
          margin-bottom: 12px;
          background: rgba(255,255,255,0.03);
        }
        .sec-title {
          font-weight: 600;
          margin-bottom: 10px;
          font-size: 14px;
        }
        .sec-header-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 10px;
        }
        .sec-actions {
          display: flex;
          gap: 6px;
        }
        .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; align-items: end; }
        .grid-name-col { display: grid; grid-template-columns: 1fr 56px; gap: 8px; align-items: end; }
        .row-gap { margin-top: 8px; }
        label {
          display: flex;
          flex-direction: column;
          gap: 4px;
          font-size: 11.5px;
          opacity: 0.85;
        }
        .chk-label {
          flex-direction: row;
          align-items: center;
          gap: 8px;
          margin-top: 8px;
          cursor: pointer;
          font-size: 12px;
        }
        input[type="text"], input[type="number"], select {
          width: 100%;
          box-sizing: border-box;
          padding: 8px 10px;
          border-radius: 8px;
          border: 1px solid rgba(255,255,255,0.18);
          background: var(--card-background-color, #1e1e1e);
          color: var(--primary-text-color, #fff);
          font-size: 12.5px;
        }
        input[type="color"] {
          width: 100%;
          height: 34px;
          border: none;
          border-radius: 6px;
          background: transparent;
          cursor: pointer;
          padding: 0;
        }
        input[type="checkbox"] {
          width: 16px;
          height: 16px;
          cursor: pointer;
        }
        ha-entity-picker, ha-icon-picker {
          display: block;
          width: 100%;
        }
        .node-box {
          border: 1px solid rgba(255,255,255,0.12);
          border-radius: 10px;
          padding: 8px 10px;
          margin-bottom: 8px;
          background: rgba(0,0,0,0.18);
        }
        .node-box.depth-1 {
          background: rgba(255,255,255,0.02);
          border-color: rgba(255,255,255,0.09);
        }
        .node-box.depth-2, .node-box.depth-3 {
          background: rgba(255,255,255,0.03);
          border-color: rgba(52,152,219,0.22);
        }
        .node-head {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 8px;
          cursor: pointer;
          user-select: none;
        }
        .head-left {
          display: flex;
          align-items: center;
          gap: 6px;
          min-width: 0;
          flex: 1;
        }
        .node-title {
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .head-actions {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          flex-shrink: 0;
        }
        .ed-chev {
          --mdc-icon-size: 18px;
          opacity: 0.7;
          transition: transform 0.15s ease;
          flex-shrink: 0;
        }
        .ed-chev.open {
          transform: rotate(90deg);
        }
        .color-dot {
          width: 10px;
          height: 10px;
          border-radius: 50%;
          flex-shrink: 0;
        }
        .badge {
          font-size: 10.5px;
          padding: 1px 6px;
          border-radius: 999px;
          background: rgba(255,255,255,0.12);
          opacity: 0.85;
          flex-shrink: 0;
        }
        .node-body {
          margin-top: 10px;
          padding-top: 8px;
          border-top: 1px solid rgba(255,255,255,0.08);
        }
        .kids-wrap {
          margin-top: 10px;
          padding-left: 10px;
          border-left: 2px solid rgba(255,255,255,0.15);
        }
        button {
          cursor: pointer;
          border-radius: 8px;
          border: 1px solid rgba(255,255,255,0.2);
          padding: 6px 10px;
          font-size: 12px;
          color: #fff;
          background: rgba(52,152,219,0.25);
        }
        button:hover:not(:disabled) { background: rgba(52,152,219,0.4); }
        button:disabled {
          opacity: 0.3;
          cursor: default;
        }
        .btn-icon {
          padding: 3px 6px;
          font-size: 11px;
          line-height: 1.2;
          background: rgba(255,255,255,0.08);
        }
        .btn-icon:hover:not(:disabled) {
          background: rgba(255,255,255,0.2);
        }
        .btn-xs {
          padding: 3px 8px;
          font-size: 11px;
          background: rgba(255,255,255,0.08);
        }
        .btn-xs:hover { background: rgba(255,255,255,0.16); }
        .btn-del {
          background: rgba(231,76,60,0.22);
          border-color: rgba(231,76,60,0.45);
          padding: 3px 8px;
          font-size: 11px;
        }
        .btn-del:hover { background: rgba(231,76,60,0.4); }
        .btn-add-sm {
          font-size: 11.5px;
          padding: 4px 9px;
          margin-top: 2px;
        }
      </style>

      <div class="section">
        <div class="sec-title">General Settings</div>
        <div class="grid-name-col">
          <label>Card title
            <input type="text" data-g="title" value="${c.title || ''}" />
          </label>
          <label>Color
            <input type="color" data-g="root_color" value="${c.root_color || '#f1c40f'}" />
          </label>
        </div>
        <div class="grid-2" style="margin-top:8px;">
          <label>Pinned Room (YAML default)
            <select data-g="pinned_zone">
              ${zoneOptions}
            </select>
          </label>
          <label>Auto-return timer (min, 0 = off)
            <input type="number" min="0" max="60" step="0.5" data-g="pin_timeout_min" value="${c.pin_timeout_min ?? 2}" />
          </label>
        </div>
        <div class="row-gap">
          <label>Total Entity (leave empty to auto-sum sources/zones)
            <ha-entity-picker id="root-entity" allow-custom-entity></ha-entity-picker>
          </label>
        </div>
        <div class="grid-2" style="margin-top:8px;">
          <label>Root name
            <input type="text" data-g="root_name" value="${c.root_name || 'Casa'}" />
          </label>
          <label>Root icon (MDI)
            <ha-icon-picker id="root-icon"></ha-icon-picker>
          </label>
        </div>
        <div class="grid-2" style="margin-top:8px;">
          <label>Price per kWh (0 to hide cost)
            <input type="number" step="0.01" data-g="price_per_kwh" value="${c.price_per_kwh ?? 0.28}" />
          </label>
          <label>Currency
            <input type="text" data-g="currency" value="${c.currency || '€'}" />
          </label>
        </div>
        <div class="grid-2" style="margin-top:8px;">
          <label>Decimals
            <input type="number" min="0" max="4" step="1" data-g="decimals" value="${c.decimals ?? 2}" />
          </label>
          <label>Unit (kWh, kW, W)
            <input type="text" data-g="unit" value="${c.unit || 'kWh'}" />
          </label>
        </div>
        <div class="row-gap">
          <label>Or root image (URL or /local/...)
            <input type="text" placeholder="/local/icons/home.png" data-g="root_image" value="${c.root_image || ''}" />
          </label>
        </div>
        <label class="chk-label" style="margin-top:10px;">
          <input type="checkbox" data-g-bool="show_pct" ${c.show_pct !== false ? 'checked' : ''} />
          Show percentage badge (%)
        </label>
        <label class="chk-label">
          <input type="checkbox" data-g-bool="show_other" ${c.show_other !== false ? 'checked' : ''} />
          Show "Altro" slice when total exceeds children
        </label>
        <label class="chk-label">
          <input type="checkbox" data-g-bool="sort_by_value" ${c.sort_by_value ? 'checked' : ''} />
          Sort by value on load
        </label>
      </div>

      <div class="section">
        <div class="sec-title">Input Sources (Grid, Solar, Battery — optional)</div>
        ${sourcesHtml}
        <button id="add-source">+ Add source</button>
      </div>

      <div class="section">
        <div class="sec-header-row">
          <div class="sec-title" style="margin-bottom:0;">Zones, Sections & Items</div>
          <div class="sec-actions">
            <button class="btn-xs" id="expand-all-ed">Expand all</button>
            <button class="btn-xs" id="collapse-all-ed">Collapse all</button>
          </div>
        </div>
        ${nodesHtml}
        <button id="add-node">+ Add zone</button>
      </div>
    `;

    this.shadowRoot.querySelectorAll('[data-toggle-src]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        const i = parseInt(el.getAttribute('data-toggle-src'), 10);
        if (this._openSources.has(i)) this._openSources.delete(i);
        else this._openSources.add(i);
        this._render();
      });
    });

    this.shadowRoot.querySelectorAll('[data-src-up]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const i = parseInt(el.getAttribute('data-src-up'), 10);
        if (i <= 0) return;
        const arr = this._config.sources;
        [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
        this._emit();
        this._render();
      });
    });

    this.shadowRoot.querySelectorAll('[data-src-down]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const i = parseInt(el.getAttribute('data-src-down'), 10);
        const arr = this._config.sources;
        if (i >= arr.length - 1) return;
        [arr[i], arr[i + 1]] = [arr[i + 1], arr[i]];
        this._emit();
        this._render();
      });
    });

    this.shadowRoot.querySelectorAll('[data-src-del]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const i = parseInt(el.getAttribute('data-src-del'), 10);
        this._config.sources.splice(i, 1);
        this._openSources.delete(i);
        this._emit();
        this._render();
      });
    });

    this.shadowRoot.querySelectorAll('[data-src-field]').forEach((el) => {
      el.addEventListener('change', (e) => {
        const i = parseInt(e.target.getAttribute('data-src-idx'), 10);
        const f = e.target.getAttribute('data-src-field');
        this._config.sources[i][f] = e.target.value;
        this._emit();
      });
    });

    this.shadowRoot.querySelectorAll('.picker-src-ent').forEach((el) => {
      const i = parseInt(el.getAttribute('data-src-idx'), 10);
      el.hass = this._hass;
      el.value = this._config.sources[i].entity || '';
      el.includeDomains = ['sensor'];
      el.addEventListener('value-changed', (e) => {
        this._config.sources[i].entity = e.detail.value || '';
        this._emit();
      });
    });

    this.shadowRoot.querySelectorAll('.picker-src-ico').forEach((el) => {
      const i = parseInt(el.getAttribute('data-src-idx'), 10);
      el.hass = this._hass;
      el.value = this._config.sources[i].icon || 'mdi:transmission-tower';
      el.addEventListener('value-changed', (e) => {
        this._config.sources[i].icon = e.detail.value || 'mdi:transmission-tower';
        this._emit();
      });
    });

    this.shadowRoot.querySelector('#add-source').addEventListener('click', () => {
      const newIdx = this._config.sources.length;
      this._config.sources.push({
        name: 'Grid',
        entity: '',
        icon: 'mdi:transmission-tower',
        image: '',
        color: '#e74c3c'
      });
      this._openSources.add(newIdx);
      this._emit();
      this._render();
    });

    const expAllBtn = this.shadowRoot.querySelector('#expand-all-ed');
    if (expAllBtn) {
      expAllBtn.addEventListener('click', () => this._expandAllEditorBoxes());
    }

    const colAllBtn = this.shadowRoot.querySelector('#collapse-all-ed');
    if (colAllBtn) {
      colAllBtn.addEventListener('click', () => {
        this._openPaths.clear();
        this._render();
      });
    }

    this.shadowRoot.querySelectorAll('[data-toggle-box]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        this._toggleEditorBox(el.getAttribute('data-toggle-box'));
      });
    });

    this.shadowRoot.querySelectorAll('[data-move-up]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        this._moveNodeByPath(el.getAttribute('data-move-up'), -1);
      });
    });

    this.shadowRoot.querySelectorAll('[data-move-down]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        this._moveNodeByPath(el.getAttribute('data-move-down'), 1);
      });
    });

    this.shadowRoot.querySelectorAll('[data-dup-path]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        this._duplicateNodeByPath(el.getAttribute('data-dup-path'));
      });
    });

    const rootEnt = this.shadowRoot.querySelector('#root-entity');
    if (rootEnt) {
      rootEnt.hass = this._hass;
      rootEnt.value = c.root || '';
      rootEnt.includeDomains = ['sensor'];
      rootEnt.addEventListener('value-changed', (e) => {
        this._config.root = e.detail.value || '';
        this._emit();
      });
    }

    const rootIco = this.shadowRoot.querySelector('#root-icon');
    if (rootIco) {
      rootIco.hass = this._hass;
      rootIco.value = c.root_icon || 'mdi:home-lightning-bolt';
      rootIco.addEventListener('value-changed', (e) => {
        this._config.root_icon = e.detail.value || 'mdi:home-lightning-bolt';
        this._emit();
      });
    }

    this.shadowRoot.querySelectorAll('.picker-ent').forEach((el) => {
      const p = el.getAttribute('data-p');
      const node = this._getNodeByPath(p);
      el.hass = this._hass;
      el.value = node.entity || '';
      el.includeDomains = ['sensor'];
      el.addEventListener('value-changed', (e) => {
        node.entity = e.detail.value || '';
        this._emit();
      });
    });

    this.shadowRoot.querySelectorAll('.picker-ico').forEach((el) => {
      const p = el.getAttribute('data-p');
      const node = this._getNodeByPath(p);
      el.hass = this._hass;
      el.value = node.icon || 'mdi:flash';
      el.addEventListener('value-changed', (e) => {
        node.icon = e.detail.value || 'mdi:flash';
        this._emit();
      });
    });

    this.shadowRoot.querySelectorAll('[data-g-bool]').forEach((el) => {
      el.addEventListener('change', (e) => {
        const key = e.target.getAttribute('data-g-bool');
        this._config[key] = e.target.checked;
        this._emit();
      });
    });

    this.shadowRoot.querySelectorAll('[data-g]').forEach((el) => {
      el.addEventListener('change', (e) => {
        const key = e.target.getAttribute('data-g');
        const val = e.target.type === 'number' ? parseFloat(e.target.value) : e.target.value;
        this._config[key] = val;
        this._emit();
      });
    });

    this.shadowRoot.querySelectorAll('[data-p][data-field]').forEach((el) => {
      el.addEventListener('change', (e) => {
        const p = e.target.getAttribute('data-p');
        const field = e.target.getAttribute('data-field');
        const node = this._getNodeByPath(p);
        node[field] = e.target.value;
        this._emit();
      });
    });

    this.shadowRoot.querySelector('#add-node').addEventListener('click', () => {
      const newIdx = this._config.nodes.length;
      this._config.nodes.push({
        name: 'New Zone',
        entity: '',
        icon: 'mdi:flash',
        image: '',
        color: '#3498db',
        expanded: false,
        children: []
      });
      this._openPaths.add(`${newIdx}`);
      this._emit();
      this._render();
    });

    this.shadowRoot.querySelectorAll('[data-add-child]').forEach((el) => {
      el.addEventListener('click', () => {
        const p = el.getAttribute('data-add-child');
        const node = this._getNodeByPath(p);
        if (!Array.isArray(node.children)) node.children = [];
        const newIdx = node.children.length;
        node.children.push({
          name: 'New Item',
          entity: '',
          icon: 'mdi:power-plug',
          image: '',
          color: '#2ecc71',
          expanded: false,
          children: []
        });
        this._openPaths.add(p);
        this._openPaths.add(`${p}.${newIdx}`);
        this._emit();
        this._render();
      });
    });

    this.shadowRoot.querySelectorAll('[data-del-path]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const p = el.getAttribute('data-del-path');
        this._deleteNodeByPath(p);
        this._openPaths.delete(p);
        this._emit();
        this._render();
      });
    });
  }
}

customElements.define('energy-spiral-card', EnergySpiralCard);
customElements.define('energy-spiral-card-editor', EnergySpiralCardEditor);

window.customCards = window.customCards || [];
window.customCards.push({
  type: 'energy-spiral-card',
  name: 'Energy Spiral Card',
  description: 'Interactive radial & dial energy/power card for Home Assistant (HACS).',
  preview: true
});

