import React from "react";
import { MetricRow, StatCard, StatusPill } from "../common/DataDisplay";

export default function OverviewSection({ summary, catalogSites }) {
  return (
    <>
      <section className="hero-panel">
        <div>
          <p className="hero-kicker">Admin overview</p>
          <h3>Facility service operations</h3>
          <p>
            Track ticket flow, monitor escalations, and manage service delivery across all facilities.
          </p>
        </div>
        <div className="hero-stat-grid">
          <StatCard variant="admin" label="Total tickets" value={summary.total} icon="ticket" />
          <StatCard variant="admin" label="Open" value={summary.open} icon="folder-open" />
          <StatCard variant="admin" label="Assigned" value={summary.assigned} icon="user-check" />
          <StatCard variant="admin" label="Escalated" value={summary.escalated} icon="bolt" accent />
        </div>
      </section>

      <section className="analytics-grid">
        <div className="surface-card">
          <div className="section-label">Status overview</div>
          <div className="status-grid">
            <StatusPill compact label="Open" value={summary.open} tone="blue" />
            <StatusPill compact label="Hold" value={summary.hold} tone="amber" />
            <StatusPill compact label="Resolved" value={summary.resolved} tone="green" />
            <StatusPill compact label="Cancelled" value={summary.cancelled} tone="red" />
          </div>
        </div>
        <div className="surface-card">
          <div className="section-label">Site distribution</div>
          <div className="metric-list">
            {catalogSites.map((site) => (
              <MetricRow key={site} label={site} value={summary.sites[site] || 0} total={summary.total || 1} />
            ))}
          </div>
        </div>
      </section>

      <section className="surface-card">
        <div className="section-header">
          <div>
            <p className="section-label">Demand details</p>
            <h3>Top service categories</h3>
          </div>
        </div>
        <div className="metric-list">
          {summary.topServices.map(([label, value]) => (
            <MetricRow key={label} label={label} value={value} total={summary.total || 1} />
          ))}
        </div>
      </section>
    </>
  );
}
