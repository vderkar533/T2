import React from "react";
import { StatCard } from "../common/DataDisplay";

export default function SiteOverviewSection({ currentSite, visibleTickets }) {
  return (
    <section className="site-hero-card">
      <div>
        <p className="hero-kicker">Facility area</p>
        <h3>{currentSite}</h3>
        <p>Summary of services, locations, and ticket volume for {currentSite}.</p>
      </div>
      <div className="site-summary-strip">
        <StatCard variant="admin" label="Tickets" value={visibleTickets.length} icon="layer-group" />
        <StatCard
          variant="admin"
          label="Open"
          value={visibleTickets.filter((item) => item.status === "Open").length}
          icon="circle"
        />
        <StatCard
          variant="admin"
          label="Escalations"
          value={visibleTickets.filter((item) => Number(item.escalationLevel) > 0).length}
          icon="triangle-exclamation"
        />
      </div>
    </section>
  );
}
