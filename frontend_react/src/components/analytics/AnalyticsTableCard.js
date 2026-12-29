import React from "react";

export default function AnalyticsTableCard({ title, rows }) {
  return (
    <section className="surface-subcard an-table-card">
      <div className="an-panel-head">
        <p className="section-label">Analytics table</p>
        <h4>{title}</h4>
      </div>
      {rows.length ? (
        <div className="analytics-table-wrap">
          <table className="analytics-table">
            <thead>
              <tr>
                <th>Period</th>
                <th>Total</th>
                <th>Open</th>
                <th>Hold</th>
                <th>Resolved</th>
                <th>Cancelled</th>
                <th>Closed</th>
                <th>Escalated</th>
                <th>Assigned</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key}>
                  <td>{row.label}</td>
                  <td><strong>{row.total}</strong></td>
                  <td>{row.open}</td>
                  <td>{row.hold}</td>
                  <td>{row.resolved}</td>
                  <td>{row.cancelled}</td>
                  <td>{row.closed ?? row.resolved + row.cancelled}</td>
                  <td>{row.escalated}</td>
                  <td>{row.assigned}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="catalog-empty-state">No ticket analytics available yet.</div>
      )}
    </section>
  );
}
