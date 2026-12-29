import React, { useCallback, useEffect, useState } from "react";
import { MDBIcon, MDBSpinner } from "mdb-react-ui-kit";
import { getImageSettings, updateImageSettings } from "../../../api/client";
import { formatDate } from "../../../utils/formatters";

export default function ImageSettingsTab({ setError, setMessage }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    imageUploadEnabled: true,
    imageRequiredForService: false,
    imageMaxSizeMb: 10,
  });
  const [updatedAt, setUpdatedAt] = useState(null);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getImageSettings();
      const s = res?.settings || {};
      setForm({
        imageUploadEnabled: s.imageUploadEnabled !== false,
        imageRequiredForService: Boolean(s.imageRequiredForService),
        imageMaxSizeMb: Number(s.imageMaxSizeMb) || 10,
      });
      setUpdatedAt(s.updatedAt || null);
    } catch (err) {
      setError(err.message || "Unable to load image attachment settings.");
    } finally {
      setLoading(false);
    }
  }, [setError]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  async function handleSave(event) {
    event.preventDefault();
    setError("");
    setMessage("");

    const sizeNum = Number(form.imageMaxSizeMb);
    if (!Number.isFinite(sizeNum) || sizeNum < 1 || sizeNum > 50) {
      setError("Maximum image size must be between 1 MB and 50 MB.");
      return;
    }

    setSaving(true);
    try {
      const res = await updateImageSettings({
        imageUploadEnabled: Boolean(form.imageUploadEnabled),
        imageRequiredForService: form.imageUploadEnabled ? Boolean(form.imageRequiredForService) : false,
        imageMaxSizeMb: sizeNum,
      });
      const s = res?.settings || form;
      setForm({
        imageUploadEnabled: Boolean(s.imageUploadEnabled),
        imageRequiredForService: Boolean(s.imageRequiredForService),
        imageMaxSizeMb: Number(s.imageMaxSizeMb) || 10,
      });
      setUpdatedAt(s.updatedAt || null);
      setMessage(res?.message || "Image attachment settings updated.");
    } catch (err) {
      setError(err.message || "Unable to save image attachment settings.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="catalog-empty-state" style={{ padding: "28px" }}>
        Loading image attachment settings...
      </div>
    );
  }

  return (
    <div className="gov-workspace">
      <form className="sg-form-panel img-settings-panel" onSubmit={handleSave}>
        <div className="img-settings-head">
          <div>
            <p className="section-label" style={{ margin: "0 0 2px" }}>Attachment Policy</p>
            <strong>Manage image uploads for tickets and service updates</strong>
          </div>
          {updatedAt ? (
            <span className="img-settings-updated">
              Last updated: {formatDate(updatedAt)}
            </span>
          ) : null}
        </div>

        <div className="img-settings-toggles">
          <label className={`img-toggle-card ${form.imageUploadEnabled ? "is-on" : ""}`}>
            <input
              type="checkbox"
              checked={form.imageUploadEnabled}
              onChange={(e) => {
                const checked = e.target.checked;
                setForm((prev) => ({
                  ...prev,
                  imageUploadEnabled: checked,
                  imageRequiredForService: checked ? prev.imageRequiredForService : false,
                }));
              }}
            />
            <div className="img-toggle-copy">
              <strong>
                <MDBIcon fas icon="image" className="me-2" />
                Enable Image Options
              </strong>
              <p>
                When ticked, image attachment functionality is active for users raising tickets and service persons updating tickets (with Camera &amp; Select Files options).
              </p>
            </div>
            <span className={`img-state-pill ${form.imageUploadEnabled ? "on" : "off"}`}>
              {form.imageUploadEnabled ? "Active" : "Disabled"}
            </span>
          </label>

          <label
            className={`img-toggle-card ${form.imageRequiredForService && form.imageUploadEnabled ? "is-on" : ""} ${!form.imageUploadEnabled ? "is-disabled" : ""}`}
          >
            <input
              type="checkbox"
              checked={form.imageUploadEnabled && form.imageRequiredForService}
              disabled={!form.imageUploadEnabled}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, imageRequiredForService: e.target.checked }))
              }
            />
            <div className="img-toggle-copy">
              <strong>
                <MDBIcon fas icon="circle-exclamation" className="me-2" />
                Image Compulsory (Service Person Only)
              </strong>
              <p>
                When ticked, attaching an image remains <strong>optional for users</strong> raising a ticket, and becomes <strong>compulsory for service persons</strong> when sending a ticket update.
              </p>
            </div>
            <span
              className={`img-state-pill ${form.imageUploadEnabled && form.imageRequiredForService ? "warn" : "off"}`}
            >
              {form.imageUploadEnabled && form.imageRequiredForService ? "Mandatory (Service)" : "Optional"}
            </span>
          </label>
        </div>

        <div className="img-settings-size-row">
          <label className="sg-field" style={{ maxWidth: "260px" }}>
            <span>Maximum Image Size (MB)</span>
            <input
              type="number"
              min="1"
              max="50"
              step="1"
              value={form.imageMaxSizeMb}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, imageMaxSizeMb: e.target.value }))
              }
              required
            />
          </label>
          <p className="img-settings-size-hint">
            Default is <strong>10 MB</strong>. Allowed range: 1 MB – 50 MB. Applies to both camera captures and selected files across all portals.
          </p>
        </div>

        <div className="img-policy-summary">
          <div className="img-policy-item">
            <MDBIcon fas icon="user" />
            <div>
              <span>Normal Users</span>
              <strong>
                {!form.imageUploadEnabled
                  ? "Hidden / Disabled"
                  : "Optional attachment (Camera or Files)"}
              </strong>
            </div>
          </div>
          <div className="img-policy-item">
            <MDBIcon fas icon="screwdriver-wrench" />
            <div>
              <span>Service Persons</span>
              <strong>
                {!form.imageUploadEnabled
                  ? "Hidden / Disabled"
                  : form.imageRequiredForService
                    ? "Mandatory attachment before sending update"
                    : "Optional attachment (Camera or Files)"}
              </strong>
            </div>
          </div>
          <div className="img-policy-item">
            <MDBIcon fas icon="weight-hanging" />
            <div>
              <span>Max File Size</span>
              <strong>{form.imageMaxSizeMb || 10} MB per image</strong>
            </div>
          </div>
        </div>

        <div className="sg-form-actions">
          <button className="primary-action sg-submit-btn" type="submit" disabled={saving}>
            {saving ? (
              <span className="button-inline-loader">
                <MDBSpinner size="sm" />
                Saving...
              </span>
            ) : (
              <>
                <MDBIcon fas icon="floppy-disk" className="me-2" />
                Save image settings
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
