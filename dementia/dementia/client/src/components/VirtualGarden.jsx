import React from 'react';
import { Droplets, Sparkles } from 'lucide-react';

const FLOWER_VISUALS = {
  Marigold: { x: 85, y: 155, petal: '#e99628', center: '#7c3f00' },
  Hibiscus: { x: 170, y: 142, petal: '#d94854', center: '#ffd166' },
  Jasmine: { x: 255, y: 158, petal: '#ffffff', center: '#eab308' },
  Lotus: { x: 345, y: 145, petal: '#ec6f9e', center: '#fde047' },
  Rose: { x: 430, y: 152, petal: '#c83e4d', center: '#5a121b' },
  Sunflower: { x: 515, y: 138, petal: '#f5b700', center: '#4b2e05' }
};

export default function VirtualGarden({ garden, onWater, watering }) {
  if (!garden) return null;
  const flowers = garden.unlocked_flowers || [];
  const decorations = garden.unlocked_decorations || [];

  return (
    <div className="patient-card" style={{ background: 'linear-gradient(180deg, #f3f9f2 0%, #ffffff 100%)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
        <div>
          <span className="pill pill-sage">VIRTUAL GARDEN THERAPY · {garden.stage.toUpperCase()}</span>
          <h2 style={{ margin: '6px 0 2px', fontSize: 26 }}>My Peaceful Courtyard</h2>
          <p style={{ margin: 0, fontSize: 14, color: '#4e5d52' }}>
            Every activity earns water drops to grow flowers at your own pace — missed days never take anything away.
          </p>
        </div>

        <button
          className="btn btn-sage"
          disabled={watering || garden.water_drops < 1}
          onClick={onWater}
          style={{ padding: '12px 20px', fontSize: 15 }}
        >
          <Droplets size={18} /> Water Garden ({garden.water_drops} Drops)
        </button>
      </div>

      {/* Interactive SVG Garden */}
      <svg viewBox="0 0 600 220" style={{ width: '100%', height: 'auto', borderRadius: 14, border: '1px solid #d5e6d8', background: '#dff0ea' }}>
        {/* Sky sun */}
        <circle cx="535" cy="44" r="24" fill="#fde68a" />
        {/* Rolling hills */}
        <path d="M0 165 Q150 130 300 155 T600 150 L600 220 L0 220 Z" fill="#a7d7b8" />
        <path d="M0 180 Q200 165 400 185 T600 175 L600 220 L0 220 Z" fill="#6fb98f" />

        {/* Stone Path decoration */}
        {decorations.includes('Stone Path') && (
          <g fill="#d6d3cd">
            <ellipse cx="290" cy="195" rx="22" ry="7" />
            <ellipse cx="325" cy="206" rx="24" ry="8" />
            <ellipse cx="265" cy="184" rx="18" ry="6" />
          </g>
        )}

        {/* Birdbath decoration */}
        {decorations.includes('Birdbath') && (
          <g transform="translate(38, 128)">
            <rect x="14" y="20" width="8" height="32" fill="#b8b2a6" />
            <ellipse cx="18" cy="20" rx="18" ry="6" fill="#d6d3cd" />
            <ellipse cx="18" cy="19" rx="13" ry="4" fill="#7dd3fc" />
          </g>
        )}

        {/* Wooden Bench decoration */}
        {decorations.includes('Wooden Bench') && (
          <g transform="translate(465, 162)">
            <rect x="0" y="10" width="60" height="8" rx="2" fill="#8b5a2b" />
            <rect x="6" y="18" width="6" height="14" fill="#5c3a1b" />
            <rect x="48" y="18" width="6" height="14" fill="#5c3a1b" />
          </g>
        )}

        {/* Flowers */}
        {flowers.map((name) => {
          const f = FLOWER_VISUALS[name];
          if (!f) return null;
          return (
            <g key={name} transform={`translate(${f.x}, ${f.y})`}>
              <line x1="0" y1="0" x2="0" y2="34" stroke="#2d6a4f" strokeWidth="3" />
              <circle cx="0" cy="-8" r="7" fill={f.petal} />
              <circle cx="8" cy="0" r="7" fill={f.petal} />
              <circle cx="0" cy="8" r="7" fill={f.petal} />
              <circle cx="-8" cy="0" r="7" fill={f.petal} />
              <circle cx="0" cy="0" r="5" fill={f.center} />
              <text x="0" y="48" textAnchor="middle" fontSize="10" fontWeight="600" fill="#1e3a2f">
                {name}
              </text>
            </g>
          );
        })}
      </svg>

      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginTop: 14, fontSize: 13.5 }}>
        <span><Sparkles size={14} style={{ verticalAlign: 'middle' }} /> Growth Points: <strong>{garden.growth_points}</strong></span>
        <span>Active Days: <strong>{garden.active_days}</strong></span>
        <span>Flowers Unlocked: <strong>{flowers.join(', ')}</strong></span>
        <span>Decorations: <strong>{decorations.join(', ')}</strong></span>
      </div>
    </div>
  );
}
