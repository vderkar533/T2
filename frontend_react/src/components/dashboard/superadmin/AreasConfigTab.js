import React, { useState } from "react";
import { MDBIcon, MDBSpinner } from "mdb-react-ui-kit";
import { createArea, deleteArea, updateArea } from "../../../api/client";
import { AREA_COLOR_OPTIONS, AREA_ICON_OPTIONS } from "../../../constants/app";
import ConfirmDialog from "../../common/ConfirmDialog";
import { sortOptionsOthersLast } from "../../../utils/formatters";

const EMPTY_AREA_FORM = {
  areaName: "",
  description: "",
  accentColor: "#c81e27",
  iconName: "building",
  displayOrder: 10,
};

export default function AreasConfigTab({ areas, onReload, setError, setMessage }) {
  const [form, setForm] = useState(EMPTY_AREA_FORM);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState(EMPTY_AREA_FORM);
  const [busyId, setBusyId] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);

  async function handleCreate(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    setSaving(true);
    try {
      const res = await createArea(form);
      setMessage(res.message || "Area created successfully.");
      setForm(EMPTY_AREA_FORM);
      await onReload();
    } catch (err) {
      setError(err.message || "Unable to create area.");
    } finally {
      setSaving(false);
    }
  }

  function startEdit(area) {
    if (editingId === area.id) {
      setEditingId(null);
      return;
    }
    setEditingId(area.id);
    setEditDraft({
      areaName: area.areaName,
      description: area.description || "",
      accentColor: area.accentColor || "#c81e27",
      iconName: area.iconName || "building",
      displayOrder: area.displayOrder ?? 10,
    });
  }

  async function handleSaveEdit(areaId) {
    setError("");
    setMessage("");
    setBusyId(areaId);
    try {
      const res = await updateArea(areaId, editDraft);
      setMessage(res.message || "Area updated.");
      setEditingId(null);
      await onReload();
    } catch (err) {
      setError(err.message || "Unable to update area.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleActive(area) {
    setError("");
    setMessage("");
    setBusyId(area.id);
    try {
      const res = await updateArea(area.id, { isActive: !area.isActive });
      setMessage(res.message || "Area status updated.");
      await onReload();
    } catch (err) {
      setError(err.message || "Unable to update area status.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleMoveArea(index, direction) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= orderedAreas.length) return;

    const nextOrderList = orderedAreas.slice();
    const [moved] = nextOrderList.splice(index, 1);
    nextOrderList.splice(targetIndex, 0, moved);

    setError("");
    setMessage("");
    setBusyId(moved.id);
    try {
      // Assign clean sequential displayOrder (1..N) so placement is exact everywhere
      const updates = nextOrderList
        .map((item, idx) => ({ item, nextOrder: idx + 1 }))
        .filter(({ item, nextOrder }) => Number(item.displayOrder) !== nextOrder);

      await Promise.all(
        updates.map(({ item, nextOrder }) => updateArea(item.id, { displayOrder: nextOrder }))
      );
      setMessage(`Moved "${moved.areaName}" to position #${targetIndex + 1}.`);
      await onReload();
    } catch (err) {
      setError(err.message || "Unable to reorder facility areas.");
    } finally {
      setBusyId(null);
    }
  }

  const orderedAreas = areas
    .slice()
    .sort((a, b) => {
      const orderDiff = (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0);
      if (orderDiff !== 0) return orderDiff;
      return String(a.areaName || "").localeCompare(String(b.areaName || ""));
    });

  async function confirmDelete() {
    if (!pendingDelete) return;
    const area = pendingDelete;
    setError("");
    setMessage("");
    setBusyId(area.id);
    try {
      const res = await deleteArea(area.id);
      setMessage(res.message || "Area removed.");
      setPendingDelete(null);
      await onReload();
    } catch (err) {
      setError(err.message || "Unable to delete area.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="gov-workspace">
      <form className="sg-form-panel" onSubmit={handleCreate}>
        <div>
          <p className="section-label" style={{ margin: "0 0 2px" }}>Add new facility area</p>
          <strong style={{ fontSize: "0.98rem" }}>Create areas like Plant, Guesthouse, Colony, Warehouse, etc.</strong>
        </div>

        <div className="sg-form-grid cols-3">
          <label className="sg-field">
            <span>Area name</span>
            <input
              value={form.areaName}
              onChange={(e) => setForm((p) => ({ ...p, areaName: e.target.value }))}
              placeholder="Example: Warehouse"
              maxLength={60}
              required
            />
          </label>
          <label className="sg-field span-2">
            <span>Description</span>
            <input
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Short description of facilities covered"
              maxLength={255}
            />
          </label>

          <label className="sg-field">
            <span>Sidebar icon</span>
            <select
              value={form.iconName}
              onChange={(e) => setForm((p) => ({ ...p, iconName: e.target.value }))}
            >
              {sortOptionsOthersLast(AREA_ICON_OPTIONS, (opt) => opt.label).map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </label>

          <label className="sg-field">
            <span>Display order</span>
            <input
              type="number"
              min="0"
              max="9999"
              value={form.displayOrder}
              onChange={(e) => setForm((p) => ({ ...p, displayOrder: Number(e.target.value) || 0 }))}
            />
          </label>

          <div className="sg-field">
            <span>Accent color</span>
            <div className="gov-color-swatches">
              {AREA_COLOR_OPTIONS.map((color) => (
                <button
                  key={color}
                  type="button"
                  className={`gov-swatch ${form.accentColor === color ? "selected" : ""}`}
                  style={{ background: color }}
                  aria-label={`Color ${color}`}
                  onClick={() => setForm((p) => ({ ...p, accentColor: color }))}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="sg-form-actions">
          <button className="primary-action sg-submit-btn" type="submit" disabled={saving}>
            {saving ? (
              <span className="button-inline-loader">
                <MDBSpinner size="sm" />
                Adding...
              </span>
            ) : (
              <>
                <MDBIcon fas icon="plus" className="me-2" />
                Add facility area
              </>
            )}
          </button>
        </div>
      </form>

      <div className="gov-areas-head">
        <div>
          <p className="section-label" style={{ margin: "0 0 2px" }}>Display placement</p>
          <strong style={{ fontSize: "0.94rem", color: "#0f172a" }}>
            Use arrows to set the top-to-bottom order shown on the User Facility Areas list
          </strong>
        </div>
        <span className="an-badge-pill subtle">{orderedAreas.length} areas</span>
      </div>

      <div className="gov-areas-grid">
        {orderedAreas.map((area, index) => {
          const isEditing = editingId === area.id;
          const isBusy = busyId === area.id;
          const isFirst = index === 0;
          const isLast = index === orderedAreas.length - 1;

          return (
            <article key={area.id} className={`gov-area-card ${area.isActive ? "" : "inactive"}`}>
              <div className="gov-area-card-head">
                <div className="gov-area-title">
                  <div className="gov-area-icon-box" style={{ background: area.accentColor || "#c81e27" }}>
                    <MDBIcon fas icon={area.iconName || "building"} />
                  </div>
                  <div>
                    <strong>{area.areaName}</strong>
                    <small>{area.isActive ? "Active" : "Inactive"}</small>
                  </div>
                </div>
                <div className="gov-area-order-controls">
                  <span className={`gov-role-badge ${area.isActive ? "super" : "admin"}`}>
                    #{area.displayOrder}
                  </span>
                  <div className="gov-order-btns" role="group" aria-label={`Reorder ${area.areaName}`}>
                    <button
                      type="button"
                      className="gov-order-btn"
                      onClick={() => handleMoveArea(index, -1)}
                      disabled={isBusy || busyId !== null || isFirst}
                      title="Move up (higher priority)"
                      aria-label={`Move ${area.areaName} up`}
                    >
                      <MDBIcon fas icon="arrow-up" />
                    </button>
                    <button
                      type="button"
                      className="gov-order-btn"
                      onClick={() => handleMoveArea(index, 1)}
                      disabled={isBusy || busyId !== null || isLast}
                      title="Move down (lower priority)"
                      aria-label={`Move ${area.areaName} down`}
                    >
                      <MDBIcon fas icon="arrow-down" />
                    </button>
                  </div>
                </div>
              </div>

              {isEditing ? (
                <div className="gov-inline-editor" style={{ borderRadius: "10px", border: "1px solid var(--line)" }}>
                  <label className="sg-field">
                    <span>Name</span>
                    <input
                      value={editDraft.areaName}
                      onChange={(e) => setEditDraft((p) => ({ ...p, areaName: e.target.value }))}
                      maxLength={60}
                    />
                  </label>
                  <label className="sg-field">
                    <span>Description</span>
                    <input
                      value={editDraft.description}
                      onChange={(e) => setEditDraft((p) => ({ ...p, description: e.target.value }))}
                      maxLength={255}
                    />
                  </label>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                    <label className="sg-field">
                      <span>Icon</span>
                      <select
                        value={editDraft.iconName}
                        onChange={(e) => setEditDraft((p) => ({ ...p, iconName: e.target.value }))}
                      >
                        {sortOptionsOthersLast(AREA_ICON_OPTIONS, (opt) => opt.label).map((opt) => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                    </label>
                    <label className="sg-field">
                      <span>Order</span>
                      <input
                        type="number"
                        min="0"
                        value={editDraft.displayOrder}
                        onChange={(e) => setEditDraft((p) => ({ ...p, displayOrder: Number(e.target.value) || 0 }))}
                      />
                    </label>
                  </div>
                  <div className="gov-row-actions" style={{ justifyContent: "flex-start" }}>
                    <button
                      type="button"
                      className="gov-btn-sm primary"
                      onClick={() => handleSaveEdit(area.id)}
                      disabled={isBusy}
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      className="gov-btn-sm"
                      onClick={() => setEditingId(null)}
                      disabled={isBusy}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <p style={{ margin: 0, fontSize: "0.84rem", color: "var(--text-muted)", minHeight: "20px" }}>
                    {area.description || "No description provided."}
                  </p>
                  <div className="gov-area-stats">
                    <span className="gov-area-stat">
                      <strong>{area.ticketCount ?? 0}</strong> tickets
                    </span>
                    <span className="gov-area-stat">
                      <strong>{area.adminCount ?? 0}</strong> admins
                    </span>
                    <span className="gov-area-stat">
                      <strong>{area.locationCount ?? 0}</strong> locations
                    </span>
                  </div>
                  <div className="gov-row-actions" style={{ justifyContent: "flex-start" }}>
                    <button type="button" className="gov-btn-sm" onClick={() => startEdit(area)} disabled={isBusy}>
                      <MDBIcon fas icon="pen" />
                      Edit
                    </button>
                    <button
                      type="button"
                      className="gov-btn-sm"
                      onClick={() => handleToggleActive(area)}
                      disabled={isBusy}
                    >
                      <MDBIcon fas icon={area.isActive ? "pause" : "play"} />
                      {area.isActive ? "Disable" : "Enable"}
                    </button>
                    <button
                      type="button"
                      className="gov-btn-sm danger"
                      onClick={() => setPendingDelete(area)}
                      disabled={isBusy}
                    >
                      <MDBIcon fas icon="trash-can" />
                    </button>
                  </div>
                </>
              )}
            </article>
          );
        })}
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Remove facility area"
        message={
          pendingDelete
            ? `Remove "${pendingDelete.areaName}"? Areas with existing tickets or staff will be safely deactivated instead of permanently deleted.`
            : ""
        }
        confirmLabel="Remove area"
        tone="danger"
        busy={Boolean(pendingDelete && busyId === pendingDelete.id)}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
