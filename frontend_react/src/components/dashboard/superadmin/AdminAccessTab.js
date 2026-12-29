import React, { useState } from "react";
import { MDBIcon, MDBSpinner } from "mdb-react-ui-kit";
import {
  deleteAdminUser,
  registerAdmin,
  updateAdminAreas,
  updateAdminRole,
} from "../../../api/client";
import PasswordField from "../../common/PasswordField";
import ConfirmDialog from "../../common/ConfirmDialog";

export default function AdminAccessTab({
  currentUserId,
  adminUsers,
  areas,
  onReload,
  setError,
  setMessage,
}) {
  const activeAreas = areas.filter((a) => a.isActive);
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    password: "",
    role: "admin_user",
    assignedAreas: [],
  });
  const [saving, setSaving] = useState(false);
  const [editingUserId, setEditingUserId] = useState(null);
  const [draftAreas, setDraftAreas] = useState([]);
  const [busyId, setBusyId] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);

  function toggleFormArea(areaName) {
    setForm((prev) => {
      const exists = prev.assignedAreas.includes(areaName);
      return {
        ...prev,
        assignedAreas: exists
          ? prev.assignedAreas.filter((a) => a !== areaName)
          : [...prev.assignedAreas, areaName],
      };
    });
  }

  function toggleDraftArea(areaName) {
    setDraftAreas((prev) =>
      prev.includes(areaName) ? prev.filter((a) => a !== areaName) : [...prev, areaName]
    );
  }

  function startEditAreas(admin) {
    if (editingUserId === admin.id) {
      setEditingUserId(null);
      setDraftAreas([]);
      return;
    }
    setEditingUserId(admin.id);
    setDraftAreas(
      Array.isArray(admin.assignedAreas) ? admin.assignedAreas.filter((a) => a !== "ALL") : []
    );
  }

  async function handleCreate(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    setSaving(true);
    try {
      const res = await registerAdmin({
        fullName: form.fullName,
        email: form.email,
        password: form.password,
        role: form.role,
        assignedAreas: form.role === "super_admin" ? [] : form.assignedAreas,
      });
      setMessage(res.message || "Admin created successfully.");
      setForm({ fullName: "", email: "", password: "", role: "admin_user", assignedAreas: [] });
      await onReload();
    } catch (err) {
      setError(err.message || "Unable to create admin.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveAreas(admin) {
    setError("");
    setMessage("");
    setBusyId(admin.id);
    try {
      const res = await updateAdminAreas(admin.id, draftAreas);
      setMessage(res.message || "Assigned areas updated.");
      setEditingUserId(null);
      setDraftAreas([]);
      await onReload();
    } catch (err) {
      setError(err.message || "Unable to update assigned areas.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleRole(admin) {
    const nextRole = admin.role === "super_admin" ? "admin_user" : "super_admin";
    setError("");
    setMessage("");
    setBusyId(admin.id);
    try {
      const res = await updateAdminRole(admin.id, nextRole);
      setMessage(res.message || "Role updated.");
      setEditingUserId(null);
      await onReload();
    } catch (err) {
      setError(err.message || "Unable to update role.");
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    const admin = pendingDelete;
    setError("");
    setMessage("");
    setBusyId(admin.id);
    try {
      const res = await deleteAdminUser(admin.id);
      setMessage(res.message || "Admin removed.");
      setPendingDelete(null);
      await onReload();
    } catch (err) {
      setError(err.message || "Unable to delete admin.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="gov-workspace">
      <form className="sg-form-panel" onSubmit={handleCreate}>
        <div>
          <p className="section-label" style={{ margin: "0 0 2px" }}>Create administrator</p>
          <strong style={{ fontSize: "0.98rem" }}>Add Admin or Super Admin with area access</strong>
        </div>

        <div className="sg-form-grid cols-3">
          <label className="sg-field">
            <span>Full name</span>
            <input
              value={form.fullName}
              onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
              placeholder="Enter full name"
              required
            />
          </label>
          <label className="sg-field">
            <span>Email address</span>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
              placeholder="admin@lloyds.in"
              required
            />
          </label>
          <label className="sg-field">
            <span>Password</span>
            <PasswordField
              value={form.password}
              onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
              placeholder="Min 6 characters"
              autoComplete="new-password"
              required
            />
          </label>

          <label className="sg-field">
            <span>Role</span>
            <select
              value={form.role}
              onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))}
            >
              <option value="admin_user">Area Admin (assigned areas only)</option>
              <option value="super_admin">Super Admin (full access)</option>
            </select>
          </label>

          {form.role === "admin_user" ? (
            <div className="sg-field span-2">
              <span>Assign facility areas (select one or more)</span>
              <div className="gov-area-picker">
                {activeAreas.map((area) => {
                  const checked = form.assignedAreas.includes(area.areaName);
                  return (
                    <label
                      key={area.areaName}
                      className={`gov-area-check ${checked ? "checked" : ""}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleFormArea(area.areaName)}
                      />
                      <span>{area.areaName}</span>
                    </label>
                  );
                })}
                {!activeAreas.length ? (
                  <small style={{ color: "var(--text-muted)" }}>Create an active area first.</small>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="sg-field span-2">
              <span>Access scope</span>
              <div className="gov-scope-banner">
                <span>
                  <strong>All areas &amp; governance:</strong> can manage admins, areas, escalations, and tickets globally.
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="sg-form-actions">
          <button className="primary-action sg-submit-btn" type="submit" disabled={saving}>
            {saving ? (
              <span className="button-inline-loader">
                <MDBSpinner size="sm" />
                Creating...
              </span>
            ) : (
              <>
                <MDBIcon fas icon="user-shield" className="me-2" />
                Create account
              </>
            )}
          </button>
        </div>
      </form>

      <div className="gov-table-wrap">
        <table className="gov-table">
          <thead>
            <tr>
              <th>Administrator</th>
              <th>Role</th>
              <th>Assigned areas</th>
              <th style={{ textAlign: "right" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {adminUsers.map((admin) => {
              const isSelf = Number(admin.id) === Number(currentUserId);
              const isSuper = admin.role === "super_admin";
              const isEditing = editingUserId === admin.id;
              const isBusy = busyId === admin.id;
              const assigned = Array.isArray(admin.assignedAreas) ? admin.assignedAreas : [];

              return (
                <React.Fragment key={admin.id}>
                  <tr>
                    <td>
                      <div className="gov-user-cell">
                        <strong>
                          {admin.fullName} {isSelf ? "(You)" : ""}
                        </strong>
                        <small>{admin.email}</small>
                      </div>
                    </td>
                    <td>
                      <span className={`gov-role-badge ${isSuper ? "super" : "admin"}`}>
                        <MDBIcon fas icon={isSuper ? "shield-halved" : "user-tie"} />
                        {isSuper ? "Super Admin" : "Area Admin"}
                      </span>
                    </td>
                    <td>
                      <div className="gov-chip-row">
                        {isSuper ? (
                          <span className="gov-area-chip all">All Areas</span>
                        ) : assigned.length ? (
                          assigned.map((name) => (
                            <span key={name} className="gov-area-chip">{name}</span>
                          ))
                        ) : (
                          <span className="gov-area-chip empty">No areas assigned</span>
                        )}
                      </div>
                    </td>
                    <td>
                      <div className="gov-row-actions">
                        {!isSuper ? (
                          <button
                            type="button"
                            className="gov-btn-sm"
                            onClick={() => startEditAreas(admin)}
                            disabled={isBusy}
                          >
                            <MDBIcon fas icon="pen" />
                            {isEditing ? "Close" : "Areas"}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="gov-btn-sm"
                          onClick={() => handleToggleRole(admin)}
                          disabled={isBusy || isSelf}
                          title={isSelf ? "Cannot change your own role" : undefined}
                        >
                          <MDBIcon fas icon={isSuper ? "arrow-down" : "arrow-up"} />
                          {isSuper ? "Make Admin" : "Make Super"}
                        </button>
                        <button
                          type="button"
                          className="gov-btn-sm danger"
                          onClick={() => setPendingDelete(admin)}
                          disabled={isBusy || isSelf}
                          title={isSelf ? "Cannot delete your own account" : undefined}
                        >
                          <MDBIcon fas icon="trash-can" />
                        </button>
                      </div>
                    </td>
                  </tr>
                  {isEditing ? (
                    <tr>
                      <td colSpan="4" style={{ padding: 0 }}>
                        <div className="gov-inline-editor">
                          <strong style={{ fontSize: "0.84rem" }}>
                            Select areas for {admin.fullName}:
                          </strong>
                          <div className="gov-area-picker">
                            {areas.map((area) => {
                              const checked = draftAreas.includes(area.areaName);
                              return (
                                <label
                                  key={area.areaName}
                                  className={`gov-area-check ${checked ? "checked" : ""}`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleDraftArea(area.areaName)}
                                  />
                                  <span>
                                    {area.areaName}
                                    {!area.isActive ? " (inactive)" : ""}
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                          <div className="gov-row-actions" style={{ justifyContent: "flex-start" }}>
                            <button
                              type="button"
                              className="gov-btn-sm primary"
                              onClick={() => handleSaveAreas(admin)}
                              disabled={isBusy}
                            >
                              {isBusy ? "Saving..." : "Save areas"}
                            </button>
                            <button
                              type="button"
                              className="gov-btn-sm"
                              onClick={() => setEditingUserId(null)}
                              disabled={isBusy}
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  ) : null}
                </React.Fragment>
              );
            })}
            {!adminUsers.length ? (
              <tr>
                <td colSpan="4" style={{ textAlign: "center", color: "var(--text-muted)", padding: "24px" }}>
                  No administrator accounts found.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Remove administrator"
        message={
          pendingDelete
            ? `Remove "${pendingDelete.fullName}" (${pendingDelete.email}) from administrators? This cannot be undone.`
            : ""
        }
        confirmLabel="Remove admin"
        tone="danger"
        busy={Boolean(pendingDelete && busyId === pendingDelete.id)}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
