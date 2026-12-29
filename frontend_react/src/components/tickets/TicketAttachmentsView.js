import React, { useEffect, useState } from "react";
import { MDBIcon } from "mdb-react-ui-kit";
import { fetchAttachmentBlob } from "../../api/client";
import { formatDate } from "../../utils/formatters";

function formatFileSize(bytes) {
  const num = Number(bytes) || 0;
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

function uploaderRoleLabel(role) {
  const normalized = String(role || "").toLowerCase();
  if (normalized === "service_person") return "Service Person";
  if (normalized === "admin_user" || normalized === "admin") return "Admin";
  if (normalized === "super_admin") return "Super Admin";
  return "User";
}

function AttachmentThumb({ attachment, onPreview }) {
  const [objectUrl, setObjectUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let active = true;
    let createdUrl = "";

    setLoading(true);
    setLoadError(false);

    fetchAttachmentBlob(attachment.url)
      .then((blob) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setObjectUrl(createdUrl);
      })
      .catch((err) => {
        console.error("[attachment:load-error]", attachment.url, err?.status || "", err?.message || err);
        if (active) setLoadError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [attachment.url]);

  const roleText = uploaderRoleLabel(attachment.uploadedByRole);
  const isService = String(attachment.uploadedByRole || "").toLowerCase() === "service_person";

  return (
    <div className={`att-item ${isService ? "is-service" : "is-user"}`}>
      <button
        type="button"
        className="att-thumb-btn"
        onClick={() => objectUrl && onPreview({ attachment, objectUrl })}
        disabled={!objectUrl}
        title="Click to view full image"
      >
        {loading ? (
          <div className="att-thumb-state">
            <MDBIcon fas icon="spinner" spin />
          </div>
        ) : loadError ? (
          <div className="att-thumb-state error">
            <MDBIcon fas icon="image" />
            <span>Unavailable</span>
          </div>
        ) : (
          <img src={objectUrl} alt={attachment.originalName || "Ticket attachment"} className="att-thumb-img" />
        )}
      </button>

      <div className="att-item-meta">
        <span className={`att-role-badge ${isService ? "service" : "user"}`}>{roleText}</span>
        <strong className="att-item-name" title={attachment.originalName}>
          {attachment.uploadedByName || roleText}
        </strong>
        <small className="att-item-sub">
          {formatFileSize(attachment.fileSizeBytes)} · {formatDate(attachment.createdAt)}
        </small>
      </div>
    </div>
  );
}

export default function TicketAttachmentsView({ attachments = [], title = "Attached Images" }) {
  const [lightbox, setLightbox] = useState(null);

  useEffect(() => {
    if (!lightbox) return undefined;
    function handleKey(event) {
      if (event.key === "Escape") setLightbox(null);
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [lightbox]);

  if (!Array.isArray(attachments) || !attachments.length) return null;

  return (
    <div className="att-section">
      <div className="att-section-head">
        <span className="att-section-title">
          <MDBIcon fas icon="images" />
          <span>{title}</span>
        </span>
        <span className="att-count-pill">{attachments.length}</span>
      </div>

      <div className="att-grid">
        {attachments.map((attachment) => (
          <AttachmentThumb
            key={attachment.id}
            attachment={attachment}
            onPreview={setLightbox}
          />
        ))}
      </div>

      {lightbox ? (
        <div
          className="att-lightbox-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Image preview"
          onClick={() => setLightbox(null)}
        >
          <div className="att-lightbox-card" onClick={(e) => e.stopPropagation()}>
            <div className="att-lightbox-head">
              <div>
                <strong>{lightbox.attachment.originalName || "Attached Image"}</strong>
                <small>
                  Uploaded by {lightbox.attachment.uploadedByName || uploaderRoleLabel(lightbox.attachment.uploadedByRole)} ({uploaderRoleLabel(lightbox.attachment.uploadedByRole)}) · {formatDate(lightbox.attachment.createdAt)} · {formatFileSize(lightbox.attachment.fileSizeBytes)}
                </small>
              </div>
              <div className="att-lightbox-actions">
                <a
                  href={lightbox.objectUrl}
                  download={lightbox.attachment.originalName || "attachment.jpg"}
                  className="gov-btn-sm"
                >
                  <MDBIcon fas icon="download" />
                  <span>Download</span>
                </a>
                <button
                  type="button"
                  className="ticket-panel-close"
                  onClick={() => setLightbox(null)}
                  aria-label="Close preview"
                >
                  <MDBIcon fas icon="xmark" />
                </button>
              </div>
            </div>
            <div className="att-lightbox-body">
              <img
                src={lightbox.objectUrl}
                alt={lightbox.attachment.originalName || "Full preview"}
                className="att-lightbox-img"
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
