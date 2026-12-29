import React from "react";
import { MDBSpinner } from "mdb-react-ui-kit";

export default function LoadingPanel({ text = "Loading..." }) {
  return (
    <div className="loading-panel">
      <MDBSpinner grow color="danger" />
      <span>{text}</span>
    </div>
  );
}
