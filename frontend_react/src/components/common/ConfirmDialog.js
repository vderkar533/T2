import React, { useEffect } from "react";
import { MDBIcon, MDBSpinner } from "mdb-react-ui-kit";

export default function ConfirmDialog({
  open,
  title = "Confirm action",
  message = "Are you sure you want to continue?",
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "danger",
  busy = false,
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    if (!open) return undefined;
    function onKeyDown(e) {
      if (e.key === "Escape" && !busy && typeof onCancel === "function") {
        onCancel();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, busy, onCancel]);

  if (!open) return null;

  const isDanger = tone === "danger";

  return (
    <div
      className="ui-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ui-confirm-title"
      onClick={() => {
        if (!busy && typeof onCancel === "function") onCancel();
      }}
    >
      <div
        className="ui-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ui-modal-head">
          <div className={`ui-modal-icon ${isDanger ? "danger" : "info"}`} aria-hidden="true">
            <MDBIcon fas icon={isDanger ? "triangle-exclamation" : "circle-question"} />
          </div>
          <div className="ui-modal-copy">
            <h4 id="ui-confirm-title">{title}</h4>
            <p>{message}</p>
          </div>
          <button
            type="button"
            className="ui-modal-x"
            onClick={onCancel}
            disabled={busy}
            aria-label="Close dialog"
          >
            <MDBIcon fas icon="xmark" />
          </button>
        </div>

        <div className="ui-modal-actions">
          <button
            type="button"
            className="ui-modal-btn cancel"
            onClick={onCancel}
            disabled={busy}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`ui-modal-btn ${isDanger ? "danger" : "primary"}`}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? (
              <span className="button-inline-loader">
                <MDBSpinner size="sm" />
                Processing...
              </span>
            ) : (
              confirmLabel
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
