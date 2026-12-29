import React, { useEffect, useState } from "react";
import { MDBIcon } from "mdb-react-ui-kit";

function ToastCard({ type, text, onClose }) {
  const isError = type === "error";
  return (
    <div
      className={`ui-toast ${isError ? "is-error" : "is-success"}`}
      role={isError ? "alert" : "status"}
    >
      <div className="ui-toast-icon" aria-hidden="true">
        <MDBIcon fas icon={isError ? "circle-exclamation" : "circle-check"} />
      </div>
      <div className="ui-toast-content">
        <strong>{isError ? "Error" : "Success"}</strong>
        <p>{text}</p>
      </div>
      <button
        type="button"
        className="ui-toast-close"
        onClick={onClose}
        aria-label="Dismiss notification"
      >
        <MDBIcon fas icon="xmark" />
      </button>
      <span className="ui-toast-progress" aria-hidden="true" />
    </div>
  );
}

export default function AlertStack({ error, message, onClearError, onClearMessage }) {
  const [hiddenError, setHiddenError] = useState("");
  const [hiddenMessage, setHiddenMessage] = useState("");

  useEffect(() => {
    setHiddenError("");
  }, [error]);

  useEffect(() => {
    setHiddenMessage("");
  }, [message]);

  const showError = Boolean(error && error !== hiddenError);
  const showMessage = Boolean(message && message !== hiddenMessage);

  if (!showError && !showMessage) return null;

  return (
    <div className="ui-toast-stack" aria-live="polite" aria-atomic="true">
      {showError ? (
        <ToastCard
          type="error"
          text={error}
          onClose={() => {
            if (typeof onClearError === "function") onClearError();
            else setHiddenError(error);
          }}
        />
      ) : null}
      {showMessage ? (
        <ToastCard
          type="success"
          text={message}
          onClose={() => {
            if (typeof onClearMessage === "function") onClearMessage();
            else setHiddenMessage(message);
          }}
        />
      ) : null}
    </div>
  );
}
