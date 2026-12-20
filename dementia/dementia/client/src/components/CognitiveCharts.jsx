import React, { useState } from 'react';
import { COGNITIVE_DOMAINS } from '../api';

export default function CognitiveCharts({ metrics = [], sessions = [] }) {
  const [timeframe, setTimeframe] = useState('weekly'); // 'weekly' | 'monthly'
  const [selectedDomain, setSelectedDomain] = useState('all');

  const cutoffDays = timeframe === 'weekly' ? 7 : 30;
  const cutoffTime = Date.now() - cutoffDays * 86400000;

  const filteredSessions = sessions
    .filter((s) => s.completed === 1 && new Date(s.played_at).getTime() >= cutoffTime)
    .filter((s) => selectedDomain === 'all' || s.cognitive_domain === selectedDomain)
    .slice()
    .sort((a, b) => new Date(a.played_at) - new Date(b.played_at));

  const width = 680;
  const height = 210;
  const padX = 42;
  const padY = 24;

  const points = filteredSessions.map((s, idx) => {
    const x =
      filteredSessions.length === 1
        ? width / 2
        : padX + (idx / (filteredSessions.length - 1)) * (width - padX * 2);
    const y = padY + ((100 - Math.max(0, Math.min(100, s.accuracy))) / 100) * (height - padY * 2);
    return { x, y, session: s };
  });

  const polylineStr = points.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div
        className="pill pill-amber"
        style={{ display: 'block', padding: '10px 14px', borderRadius: 6, fontSize: 12.5 }}
      >
        Important: These metrics are app-based activity performance indicators, not validated clinical cognitive scores or a dementia diagnosis.
      </div>

      {/* 6 Cognitive Domain Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
        {COGNITIVE_DOMAINS.map((dom) => {
          const m = metrics.find((x) => x.domain === dom.key);
          const curr = m ? Math.round(m.current_score) : 0;
          const prev = m ? Math.round(m.previous_score) : 0;
          const delta = curr - prev;
          return (
            <div
              key={dom.key}
              className="card"
              style={{
                padding: 16,
                borderColor: selectedDomain === dom.key ? 'var(--accent-terracotta)' : undefined,
                cursor: 'pointer'
              }}
              onClick={() => setSelectedDomain(selectedDomain === dom.key ? 'all' : dom.key)}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 700, fontSize: 14 }}>{dom.label}</span>
                {m ? (
                  <span className={`pill ${delta >= 0 ? 'pill-sage' : 'pill-red'}`}>
                    {delta >= 0 ? `+${delta}%` : `${delta}%`}
                  </span>
                ) : (
                  <span className="pill pill-stone">No data</span>
                )}
              </div>
              <div className="font-display" style={{ fontSize: 38, lineHeight: 1.05, marginTop: 8 }}>
                {m ? `${curr}%` : '—'}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 4 }}>
                Prev: {m ? `${prev}%` : '—'} · Avg speed: {m ? `${(m.avg_response_ms / 1000).toFixed(1)}s` : '—'} · {m ? m.activities_completed : 0} done
              </div>
              <div style={{ fontSize: 11, color: 'var(--ink-secondary)', marginTop: 6 }}>{dom.desc}</div>
            </div>
          );
        })}
      </div>

      {/* Weekly / Monthly Graph */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h4 style={{ margin: 0, fontSize: 15 }}>Accuracy History Trend ({selectedDomain === 'all' ? 'All Domains' : selectedDomain.replace('_', ' ')})</h4>
            <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>Click any domain card above to filter</span>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              className={`btn btn-sm ${timeframe === 'weekly' ? 'btn-dark' : 'btn-light'}`}
              onClick={() => setTimeframe('weekly')}
            >
              Weekly (7d)
            </button>
            <button
              className={`btn btn-sm ${timeframe === 'monthly' ? 'btn-dark' : 'btn-light'}`}
              onClick={() => setTimeframe('monthly')}
            >
              Monthly (30d)
            </button>
          </div>
        </div>

        {points.length === 0 ? (
          <div style={{ padding: 32, textAlign: 'center', color: 'var(--ink-muted)', fontSize: 13.5 }}>
            No completed sessions recorded in this {timeframe} window.
          </div>
        ) : (
          <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
            {[25, 50, 75, 100].map((val) => {
              const y = padY + ((100 - val) / 100) * (height - padY * 2);
              return (
                <g key={val}>
                  <line x1={padX} y1={y} x2={width - padX} y2={y} stroke="#ebe6dc" strokeDasharray="4 4" />
                  <text x={8} y={y + 4} fontSize="10" fill="#7a7770">{val}%</text>
                </g>
              );
            })}
            {points.length > 1 && (
              <polyline fill="none" stroke="#c84b31" strokeWidth="2.5" points={polylineStr} />
            )}
            {points.map((p, i) => (
              <g key={p.session.id || i}>
                <circle cx={p.x} cy={p.y} r="5" fill="#111214" stroke="#fff" strokeWidth="1.5" />
                <text x={p.x} y={p.y - 10} textAnchor="middle" fontSize="10" fontWeight="600" fill="#111214">
                  {Math.round(p.session.accuracy)}%
                </text>
                <text x={p.x} y={height - 4} textAnchor="middle" fontSize="9.5" fill="#7a7770">
                  {p.session.played_at.slice(5, 10)}
                </text>
              </g>
            ))}
          </svg>
        )}
      </div>
    </div>
  );
}
