import React, { useMemo, useState } from "react";
import { MDBIcon } from "mdb-react-ui-kit";

const KPI_ICONS = {
  neutral: "file-lines",
  blue: "file-lines",
  amber: "clock",
  green: "circle-check",
  gold: "star",
  dark: "box-archive",
  red: "triangle-exclamation",
  indigo: "bolt",
};

const DONUT_COLORS = [
  "#2563eb",
  "#10b981",
  "#f59e0b",
  "#6366f1",
  "#ec4899",
  "#06b6d4",
  "#f97316",
  "#64748b",
];

function computeNiceScale(rawMax) {
  const maxVal = Math.max(Number(rawMax) || 0, 5);
  const stepCandidates = [1, 2, 5, 10, 15, 20, 25, 50, 100, 200, 500, 1000];
  const rawStep = maxVal / 5;
  const step = stepCandidates.find((c) => c >= rawStep) || Math.ceil(rawStep / 100) * 100;
  const max = Math.ceil(maxVal / step) * step;
  const ticks = [];
  for (let v = max; v >= 0; v -= step) ticks.push(v);
  return { max, ticks };
}

export function AnalyticsHeroCard({ label, value, subtitle, tone = "blue", icon }) {
  return (
    <article className={`an-hero-kpi tone-${tone}`}>
      <div className="an-hero-kpi-copy">
        <span className="an-hero-kpi-label">{label}</span>
        <strong className="an-hero-kpi-value">{value}</strong>
        {subtitle ? <small className="an-hero-kpi-sub">{subtitle}</small> : null}
      </div>
      <span className="an-hero-kpi-icon" aria-hidden="true">
        <MDBIcon fas icon={icon || KPI_ICONS[tone] || "chart-simple"} />
      </span>
    </article>
  );
}

export function MiniMetricCard({ label, value, tone = "neutral", subtitle }) {
  return (
    <article className={`an-kpi-card tone-${tone}`}>
      <div className="an-kpi-top">
        <span className="an-kpi-label">{label}</span>
        <span className={`an-kpi-icon tone-${tone}`}>
          <MDBIcon fas icon={KPI_ICONS[tone] || "chart-simple"} />
        </span>
      </div>
      <strong className="an-kpi-value">{value}</strong>
      {subtitle ? <small className="an-kpi-sub">{subtitle}</small> : null}
    </article>
  );
}

export function CategoryDonutCard({ items, total }) {
  const [hoveredIdx, setHoveredIdx] = useState(-1);

  const slices = useMemo(() => {
    const safeTotal = Math.max(total || 0, 1);
    const radius = 58;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;

    return items.map((item, idx) => {
      const ratio = item.count / safeTotal;
      const length = ratio * circumference;
      const slice = {
        ...item,
        color: DONUT_COLORS[idx % DONUT_COLORS.length],
        pct: total ? Math.round((item.count / total) * 100) : 0,
        dashArray: `${Math.max(length - (items.length > 1 ? 2 : 0), 0)} ${circumference}`,
        dashOffset: -offset,
      };
      offset += length;
      return slice;
    });
  }, [items, total]);

  const activeSlice = hoveredIdx >= 0 ? slices[hoveredIdx] : null;

  return (
    <div className="an-insight-card">
      <div className="an-card-head">
        <div className="an-card-title-group">
          <span className="an-card-title-icon blue">
            <MDBIcon fas icon="chart-pie" />
          </span>
          <div>
            <h4>Category Distribution</h4>
            <p>Tickets by service type</p>
          </div>
        </div>
        <span className="an-badge-pill crimson">{total} Total</span>
      </div>

      {items.length ? (
        <div className="an-donut-layout">
          <div className="an-donut-svg-wrap">
            <svg viewBox="0 0 156 156" className="an-donut-svg" role="img" aria-label="Category distribution donut chart">
              <circle
                cx="78"
                cy="78"
                r="58"
                fill="none"
                stroke="#f1f5f9"
                strokeWidth="22"
              />
              {slices.map((slice, idx) => (
                <circle
                  key={slice.label}
                  cx="78"
                  cy="78"
                  r="58"
                  fill="none"
                  stroke={slice.color}
                  strokeWidth={hoveredIdx === idx ? 26 : 22}
                  strokeDasharray={slice.dashArray}
                  strokeDashoffset={slice.dashOffset}
                  transform="rotate(-90 78 78)"
                  className="an-donut-slice"
                  opacity={hoveredIdx === -1 || hoveredIdx === idx ? 1 : 0.45}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(-1)}
                >
                  <title>{`${slice.label}: ${slice.count} (${slice.pct}%)`}</title>
                </circle>
              ))}
            </svg>
            <div className="an-donut-center">
              <strong>{activeSlice ? activeSlice.count : total}</strong>
              <span>{activeSlice ? `${activeSlice.pct}%` : "Total"}</span>
            </div>
          </div>

          <div className="an-donut-legend">
            {slices.slice(0, 7).map((slice, idx) => (
              <div
                key={slice.label}
                className={`an-donut-leg-row ${hoveredIdx === idx ? "active" : ""}`}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(-1)}
              >
                <span className="an-donut-leg-name">
                  <i style={{ background: slice.color }} />
                  <span title={slice.label}>{slice.label}</span>
                </span>
                <span className="an-donut-leg-num">
                  <strong>{slice.count}</strong>
                  <small>{slice.pct}%</small>
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="an-empty-box">No category data in this period.</div>
      )}
    </div>
  );
}

export function ResolutionHealthCard({ summary }) {
  const total = summary.total || 0;
  const safeTotal = Math.max(total, 1);
  const resolvedRate = total ? ((summary.resolved / safeTotal) * 100).toFixed(1) : "0.0";

  const rows = [
    { label: "Resolved", value: summary.resolved || 0, color: "#10b981" },
    { label: "Open", value: summary.open || 0, color: "#2563eb" },
    { label: "Hold", value: summary.hold || 0, color: "#f59e0b" },
    { label: "Cancelled", value: summary.cancelled || 0, color: "#94a3b8" },
    { label: "Escalated", value: summary.escalated || 0, color: "#ef4444" },
  ];

  return (
    <div className="an-insight-card">
      <div className="an-card-head">
        <div className="an-card-title-group">
          <span className="an-card-title-icon gold">
            <MDBIcon fas icon="shield-heart" />
          </span>
          <div>
            <h4>Resolution Health</h4>
            <p>Outcome breakdown snapshot</p>
          </div>
        </div>
        <span className="an-badge-pill subtle">{total} {total === 1 ? "ticket" : "tickets"}</span>
      </div>

      <div className="an-health-body">
        <div className="an-health-score-box">
          <strong>{resolvedRate}%</strong>
          <span>Resolved rate</span>
        </div>

        <div className="an-health-bars">
          {rows.map((row) => {
            const pct = total ? Math.round((row.value / safeTotal) * 100) : 0;
            return (
              <div key={row.label} className="an-health-row" title={`${row.label}: ${row.value} (${pct}%)`}>
                <span className="an-health-lbl">{row.label}</span>
                <div className="an-health-track">
                  <div
                    className="an-health-fill"
                    style={{
                      width: `${row.value > 0 ? Math.max(4, pct) : 0}%`,
                      background: row.color,
                    }}
                  />
                </div>
                <strong className="an-health-num">{row.value}</strong>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function EscalationDistributionCard({ levels, total }) {
  const safeTotal = Math.max(total || 0, 1);

  return (
    <div className="an-insight-card">
      <div className="an-card-head">
        <div className="an-card-title-group">
          <span className="an-card-title-icon amber">
            <MDBIcon fas icon="arrow-trend-up" />
          </span>
          <div>
            <h4>Escalation Distribution</h4>
            <p>Tickets by SLA escalation level</p>
          </div>
        </div>
        <span className="an-badge-pill subtle">{total} total</span>
      </div>

      <div className="an-priority-list">
        {levels.map((item) => {
          const pct = total ? Math.round((item.count / safeTotal) * 100) : 0;
          return (
            <div key={item.key} className="an-priority-row">
              <div className="an-priority-head">
                <div className="an-priority-left">
                  <span className={`an-priority-pill ${item.tone}`}>{item.badge}</span>
                  <span className="an-priority-count">
                    <strong>{item.count}</strong> {item.count === 1 ? "ticket" : "tickets"}
                  </span>
                </div>
                <span className="an-priority-pct">{pct}%</span>
              </div>
              <div className="an-priority-track">
                <div
                  className={`an-priority-fill ${item.tone}`}
                  style={{ width: `${item.count > 0 ? Math.max(4, pct) : 0}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function GroupedTrendBarCard({ title, subtitle, badgeLabel, rows }) {
  const rawMax = Math.max(
    ...rows.map((r) => Math.max(r.total || 0, (r.open || 0) + (r.hold || 0), r.resolved || 0)),
    0
  );
  const { max, ticks } = computeNiceScale(rawMax);

  return (
    <div className="an-chart-card">
      <div className="an-card-head">
        <div className="an-card-title-group">
          <span className="an-card-title-icon blue">
            <MDBIcon fas icon="calendar-days" />
          </span>
          <div>
            <h4>{title}</h4>
            <p>{subtitle}</p>
          </div>
        </div>
        <span className="an-badge-pill subtle">{badgeLabel}</span>
      </div>

      <div className="an-grouped-legend">
        <span><i className="leg-total" />Total</span>
        <span><i className="leg-pending" />Pending</span>
        <span><i className="leg-resolved" />Resolved</span>
      </div>

      {rows.length ? (
        <div className="an-grouped-chart">
          <div className="an-y-axis">
            {ticks.map((tick) => (
              <span key={tick}>{tick}</span>
            ))}
          </div>

          <div className="an-grouped-plot">
            <div className="an-gridlines" aria-hidden="true">
              {ticks.map((tick) => (
                <div key={tick} className="an-gridline" />
              ))}
            </div>

            <div className="an-grouped-bars">
              {rows.map((row) => {
                const pending = (row.open || 0) + (row.hold || 0);
                const resolved = row.resolved || 0;
                const totalVal = row.total || 0;
                const hTotal = totalVal > 0 ? Math.max(3, (totalVal / max) * 100) : 0;
                const hPending = pending > 0 ? Math.max(3, (pending / max) * 100) : 0;
                const hResolved = resolved > 0 ? Math.max(3, (resolved / max) * 100) : 0;

                return (
                  <div
                    key={row.key}
                    className="an-gcol"
                    title={`${row.label} — Total: ${totalVal}, Pending: ${pending}, Resolved: ${resolved}`}
                  >
                    <div className="an-gcol-bars">
                      <span className="an-gbar total" style={{ height: `${hTotal}%` }} />
                      <span className="an-gbar pending" style={{ height: `${hPending}%` }} />
                      <span className="an-gbar resolved" style={{ height: `${hResolved}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="an-x-axis">
              {rows.map((row) => (
                <span key={row.key} title={row.fullLabel || row.label}>{row.shortLabel || row.label}</span>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="an-empty-box">No trend data available in this period.</div>
      )}
    </div>
  );
}

export function StatusAnalyticsBarCard({ total, pending, resolved }) {
  const { max, ticks } = computeNiceScale(Math.max(total, pending, resolved, 0));
  const bars = [
    { key: "total", label: "Total Tickets", value: total, tone: "total" },
    { key: "pending", label: "Pending", value: pending, tone: "pending" },
    { key: "resolved", label: "Resolved", value: resolved, tone: "resolved" },
  ];

  return (
    <div className="an-chart-card">
      <div className="an-card-head">
        <div className="an-card-title-group">
          <span className="an-card-title-icon green">
            <MDBIcon fas icon="layer-group" />
          </span>
          <div>
            <h4>Status Analytics</h4>
            <p>Total vs pending vs resolved</p>
          </div>
        </div>
        <span className="an-badge-pill subtle">{total} {total === 1 ? "ticket" : "tickets"}</span>
      </div>

      <div className="an-grouped-chart an-status-chart">
        <div className="an-y-axis">
          {ticks.map((tick) => (
            <span key={tick}>{tick}</span>
          ))}
        </div>

        <div className="an-grouped-plot">
          <div className="an-gridlines" aria-hidden="true">
            {ticks.map((tick) => (
              <div key={tick} className="an-gridline" />
            ))}
          </div>

          <div className="an-status-bars">
            {bars.map((bar) => {
              const height = bar.value > 0 ? Math.max(3, (bar.value / max) * 100) : 0;
              return (
                <div
                  key={bar.key}
                  className="an-scol"
                  title={`${bar.label}: ${bar.value}`}
                >
                  <div className="an-scol-track">
                    <span className={`an-sbar ${bar.tone}`} style={{ height: `${height}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="an-x-axis an-status-x">
            {bars.map((bar) => (
              <span key={bar.key}>{bar.label}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function AreaAnalyticsRow({ row, maxValue }) {
  const width = `${row.total ? Math.max(6, Math.round((row.total / (maxValue || 1)) * 100)) : 0}%`;

  return (
    <div className="an-area-item">
      <div className="an-area-top">
        <strong>{row.area}</strong>
        <span className="an-area-total">{row.total} ticket{row.total === 1 ? "" : "s"}</span>
      </div>
      <div className="an-bar-track">
        <div className="an-bar-fill" style={{ width }} />
      </div>
      <div className="an-area-tags">
        <span className="an-tag blue">Open {row.open}</span>
        <span className="an-tag amber">Hold {row.hold}</span>
        <span className="an-tag green">Resolved {row.resolved}</span>
        <span className="an-tag red">Esc {row.escalated}</span>
      </div>
    </div>
  );
}

export function CompactTrendChart({ rows }) {
  const maxValue = Math.max(...rows.map((row) => row.total), 1);

  if (!rows.length) {
    return <div className="catalog-empty-state">No trend data available yet.</div>;
  }

  return (
    <div className="an-trend-wrap">
      <div className="an-legend">
        <span><i className="dot-blue" />Open</span>
        <span><i className="dot-amber" />Hold</span>
        <span><i className="dot-green" />Resolved</span>
        <span><i className="dot-slate" />Cancelled</span>
        <span><i className="dot-red" />Escalated</span>
      </div>
      <div className="an-trend-bars">
        {rows.map((row) => {
          const totalHeight = Math.max(12, Math.round((row.total / maxValue) * 100));
          const openPct = row.total ? Math.round(((row.open || 0) / row.total) * 100) : 0;
          const holdPct = row.total ? Math.round(((row.hold || 0) / row.total) * 100) : 0;
          const resPct = row.total ? Math.round(((row.resolved || 0) / row.total) * 100) : 0;
          const canPct = row.total ? Math.max(0, 100 - openPct - holdPct - resPct) : 0;

          return (
            <div key={row.key} className="an-trend-col">
              <strong className="an-trend-val">{row.total}</strong>
              <div
                className="an-trend-track"
                title={`${row.label}: Total ${row.total}, Open ${row.open}, Hold ${row.hold}, Resolved ${row.resolved}, Cancelled ${row.cancelled}, Escalated ${row.escalated}`}
              >
                <div className="an-trend-stack" style={{ height: `${totalHeight}%` }}>
                  {row.cancelled > 0 ? <div className="seg-slate" style={{ flex: canPct || 1 }} /> : null}
                  {row.resolved > 0 ? <div className="seg-green" style={{ flex: resPct || 1 }} /> : null}
                  {row.hold > 0 ? <div className="seg-amber" style={{ flex: holdPct || 1 }} /> : null}
                  {row.open > 0 ? <div className="seg-blue" style={{ flex: openPct || 1 }} /> : null}
                </div>
              </div>
              <span className="an-trend-lbl">{row.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function StatusDistributionChart({ summary }) {
  const totalBase = Math.max(summary.total || 0, 1);
  const rows = [
    ["Open", summary.open, "blue"],
    ["Hold", summary.hold, "amber"],
    ["Resolved", summary.resolved, "green"],
    ["Closed", summary.closed, "dark"],
    ["Escalated", summary.escalated, "red"],
  ];

  return (
    <div className="an-dist-list">
      {rows.map(([label, value, tone]) => {
        const pct = summary.total ? Math.round((value / totalBase) * 100) : 0;
        return (
          <div key={label} className="an-dist-row">
            <div className="an-dist-head">
              <span className="an-dist-lbl">{label}</span>
              <span className="an-dist-num">
                <strong>{value}</strong> <small>({pct}%)</small>
              </span>
            </div>
            <div className="an-dist-track">
              <div
                className={`an-dist-fill tone-${tone}`}
                style={{ width: `${value > 0 ? Math.max(6, pct) : 0}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
