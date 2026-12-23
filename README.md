# energy-spiral-card
Interactive radial & dial energy/power card for Home Assistant (HACS) with optional bidirectional Grid, Solar & Battery flows.

## Screenshots

### Home Orbit
![Home Orbit](home_v2.png)

### Level 2 Drill-down
![Level 2 Drill-down](level_2_v2.png)

### Level 3.1 Detail
![Level 3.1 Detail](level_3.1_v2.png)

### Level 3.2 Detail
![Level 3.2 Detail](level_3.2_v2.png)




# Energy Spiral Card

A custom Lovelace card for **Home Assistant** that visualizes energy (`kWh`) and power (`W` / `kW`) consumption in an interactive, radial **spiral / dial tree** layout.

Features animated flow lines, multi-level drill-down with 180° side-by-side dials, optional bidirectional input sources (**Grid, Solar, Battery**), a **mobile compact mode**, and a **full visual editor**.

## Features

- **Organic Radial & Dial Navigation:** Start from the Home orbit and drill down into rooms, sections, and individual devices with smooth S-curve bridges.
- **Unlimited Nesting:** Supports Level 0 (Home) → Level 1 (Zones) → Level 2 (Sections) → Level 3+ (Items).
- **Bidirectional Input Sources (optional):** Display **Grid**, **Solar**, and **Battery** on a mirrored 180° arc feeding into Home. Negative values automatically reverse animation direction (export/charging).
- **Energy & Power Ready:** Works with `kWh`, `kW`, or `W` simply by changing `unit` and `decimals`.
- **Responsive Design:** Full dial chain on desktop & tablets (8–11"); automatic compact view on phones (`< 520px`) keeping deep levels readable.
- **Pin & Auto-return:** Pin your favorite view per dashboard with an optional auto-return timer.
- **Full Visual Editor:** Add, edit, reorder (`↑` / `↓`), duplicate, and nest sources and zones without writing YAML.

## Installation

### Via HACS (Custom Repository)

1. Open **HACS** in Home Assistant.
2. Click the three dots (`⋮`) in the top right → **Custom repositories**.
3. Paste the URL of this repository: `https://github.com/CoffeeK24/energy-spiral-card`
4. Select category **Dashboard** (or **Lovelace**) and click **Add**.
5. Search for **Energy Spiral Card** and click **Download**.

### Manual Installation

1. Download `energy-spiral-card.js` from the latest release.
2. Copy it to `/config/www/community/energy-spiral-card.js`.
3. Add it to **Settings → Dashboards → `⋮` → Resources**:
   - URL: `/local/community/energy-spiral-card.js`
   - Type: `JavaScript Module`

## Basic YAML Example

```yaml
type: custom:energy-spiral-card
title: Home Energy (Today)
root: sensor.home_energy_today
root_name: Home
root_icon: mdi:home-lightning-bolt
root_color: "#f1c40f"
unit: kWh
decimals: 2
show_pct: true
show_other: true
sources:
  - name: Grid
    entity: sensor.grid_power
    icon: mdi:transmission-tower
    color: "#e74c3c"
  - name: Solar
    entity: sensor.solar_power
    icon: mdi:solar-power
    color: "#f1c40f"
nodes:
  - name: Living Room
    color: "#e67e22"
    icon: mdi:sofa
    children:
      - name: TV
        entity: sensor.tv_energy
        icon: mdi:television
        color: "#2ecc71"
```

## Support
If you find **Energy Spiral Card** useful, you can buy me a coffee:
<a href="https://buymeacoffee.com/CoffeeK24" target="_blank" rel="noopener">
  <img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me A Coffee" height="44">
</a>



[Buy Me a Coffee](https://www.buymeacoffee.com/CoffeeK24)

## License

MIT License
