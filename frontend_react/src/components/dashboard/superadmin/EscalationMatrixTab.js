import React, { useCallback, useEffect, useState } from "react";
import { MDBIcon, MDBSpinner } from "mdb-react-ui-kit";
import {
  deleteEscalationRule,
  getEscalationMatrix,
  saveEscalationRule,
} from "../../../api/client";
import ConfirmDialog from "../../common/ConfirmDialog";

const EMPTY_RULE = {
  escalationLevel: 1,
  levelLabel: "Level 1 Escalation",
  recipientName: "",
  recipientEmails: "",
  isActive: true,
};

export default function EscalationMatrixTab({
  areas,
  setError,
  setMessage,
  isSuperAdmin = true,
  onChanged,
}) {
  const [selectedArea, setSelectedArea] = useState(areas[0]?.areaName || "Plant");
  const [rules, setRules] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(EMPTY_RULE);
  const [editingRuleId, setEditingRuleId] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!areas.length) return;
    if (!areas.some((a) => a.areaName === selectedArea)) {
      setSelectedArea(areas[0].areaName);
    }
  }, [areas, selectedArea]);

  const loadRules = useCallback(async () => {
    if (!selectedArea) return;
    setLoading(true);
    try {
      const res = await getEscalationMatrix({ areaName: selectedArea });
      setRules(res.rules || []);
    } catch (err) {
      setError(err.message || "Unable to load escalation matrix.");
    } finally {
      setLoading(false);
    }
  }, [selectedArea, setError]);

  useEffect(() => {
    loadRules();
  }, [loadRules]);

  function resetForm() {
    setEditingRuleId(null);
    setForm(EMPTY_RULE);
  }

  function loadRuleIntoForm(rule) {
    setEditingRuleId(rule.id);
    setForm({
      escalationLevel: rule.escalationLevel,
      levelLabel: rule.levelLabel || `Level ${rule.escalationLevel} Escalation`,
      recipientName: rule.recipientName || "",
      recipientEmails: rule.recipientEmailsText || "",
      isActive: Boolean(rule.isActive),
    });
  }

  async function handleSave(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    setSaving(true);
    try {
      const res = await saveEscalationRule({
        areaName: selectedArea,
        escalationLevel: Number(form.escalationLevel),
        levelLabel: form.levelLabel,
        recipientName: form.recipientName,
        recipientEmails: form.recipientEmails,
        triggerAfterValue: 0,
        triggerAfterUnit: "hours",
        isActive: form.isActive,
      });
      setMessage(res.message || "Escalation rule saved.");
      resetForm();
      await loadRules();
      if (typeof onChanged === "function") onChanged();
    } catch (err) {
      setError(err.message || "Unable to save escalation rule.");
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    const rule = pendingDelete;
    setError("");
    setMessage("");
    setDeleting(true);
    try {
      const res = await deleteEscalationRule(rule.id);
      setMessage(res.message || "Escalation rule removed.");
      if (editingRuleId === rule.id) resetForm();
      setPendingDelete(null);
      await loadRules();
      if (typeof onChanged === "function") onChanged();
    } catch (err) {
      setError(err.message || "Unable to delete escalation rule.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="gov-workspace compact">
      <div className="gov-scope-banner">
        <span>
          <MDBIcon fas icon="circle-info" className="me-2" style={{ color: "#52525b" }} />
          Escalation timing follows each service&apos;s <strong>Service SLA</strong> (1×, 2×, 3× breach). Configure recipients below.
        </span>
        <div className="sg-site-tabs">
          {areas.map((area) => (
            <button
              key={area.areaName}
              type="button"
              className={`stage-chip sg-site-tab ${selectedArea === area.areaName ? "active" : ""}`}
              onClick={() => {
                setSelectedArea(area.areaName);
                resetForm();
              }}
            >
              {area.areaName}
            </button>
          ))}
        </div>
      </div>

      <div className="esc-matrix-split">
        {/* Left: Compact Form */}
        <form className="sg-form-panel compact-split-card" onSubmit={handleSave}>
          <div className="compact-split-head">
            <div>
              <p className="section-label" style={{ margin: "0 0 2px" }}>
                {editingRuleId ? `Edit L${form.escalationLevel} · ${selectedArea}` : `Add / Update · ${selectedArea}`}
              </p>
              <strong>Escalation recipient rule</strong>
            </div>
            {editingRuleId ? (
              <button type="button" className="gov-btn-sm" onClick={resetForm}>
                <MDBIcon fas icon="xmark" />
                Cancel
              </button>
            ) : null}
          </div>

          <div className="esc-form-stack">
            <div className="esc-form-two">
              <label className="sg-field">
                <span>Level</span>
                <select
                  value={form.escalationLevel}
                  onChange={(e) => {
                    const lvl = Number(e.target.value);
                    setForm((p) => ({ ...p, escalationLevel: lvl, levelLabel: `Level ${lvl} Escalation` }));
                  }}
                >
                  {[1, 2, 3, 4, 5].map((lvl) => (
                    <option key={lvl} value={lvl}>L{lvl} ({lvl}× SLA)</option>
                  ))}
                </select>
              </label>

              <label className="sg-field">
                <span>Label</span>
                <input
                  value={form.levelLabel}
                  onChange={(e) => setForm((p) => ({ ...p, levelLabel: e.target.value }))}
                  placeholder="Department Head"
                  maxLength={80}
                  required
                />
              </label>
            </div>

            <label className="sg-field">
              <span>Recipient name / designation</span>
              <input
                value={form.recipientName}
                onChange={(e) => setForm((p) => ({ ...p, recipientName: e.target.value }))}
                placeholder="e.g. Area Supervisor"
                maxLength={120}
              />
            </label>

            <label className="sg-field">
              <span>Recipient emails (comma-separated)</span>
              <input
                value={form.recipientEmails}
                onChange={(e) => setForm((p) => ({ ...p, recipientEmails: e.target.value }))}
                placeholder="supervisor@lloyds.in, head@lloyds.in"
                required
              />
            </label>

            <div className="esc-form-footer">
              <label className="sg-checkbox-field compact">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
                />
                <span>Active rule</span>
              </label>

              <button className="primary-action sg-submit-btn" type="submit" disabled={saving}>
                {saving ? (
                  <span className="button-inline-loader">
                    <MDBSpinner size="sm" />
                    Saving...
                  </span>
                ) : (
                  <>
                    <MDBIcon fas icon="floppy-disk" className="me-2" />
                    {editingRuleId ? "Update rule" : "Save rule"}
                  </>
                )}
              </button>
            </div>
          </div>
        </form>

        {/* Right: Configured Rules List */}
        <div className="compact-split-card esc-rules-card">
          <div className="compact-split-head">
            <div>
              <p className="section-label" style={{ margin: "0 0 2px" }}>Configured levels</p>
              <strong>{selectedArea} escalation chain</strong>
            </div>
            <span className="sg-count-badge">{rules.length}</span>
          </div>

          <div className="gov-rule-list compact">
            {loading ? (
              <div className="catalog-empty-state">Loading rules for {selectedArea}...</div>
            ) : rules.length ? (
              rules.map((rule) => (
                <article key={rule.id} className={`gov-rule-card compact ${editingRuleId === rule.id ? "editing" : ""}`}>
                  <div className="gov-rule-head">
                    <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
                      <span className={`gov-level-badge ${rule.isActive ? "active-red" : ""}`}>
                        L{rule.escalationLevel}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <strong style={{ fontSize: "0.88rem", display: "block" }}>{rule.levelLabel}</strong>
                        <small style={{ color: "var(--text-muted)", fontSize: "0.75rem" }}>
                          {rule.recipientName || "No designation"} · {rule.escalationLevel}× SLA breach
                        </small>
                      </div>
                    </div>
                    <div className="gov-row-actions">
                      <span className={`gov-role-badge ${rule.isActive ? "active-green" : "muted"}`}>
                        {rule.isActive ? "Active" : "Paused"}
                      </span>
                      <button type="button" className="gov-btn-sm" onClick={() => loadRuleIntoForm(rule)}>
                        <MDBIcon fas icon="pen" />
                      </button>
                      <button type="button" className="gov-btn-sm danger" onClick={() => setPendingDelete(rule)}>
                        <MDBIcon fas icon="trash-can" />
                      </button>
                    </div>
                  </div>
                  <div className="gov-chip-row">
                    {rule.recipientEmails.map((email) => (
                      <span key={email} className="gov-area-chip">
                        <MDBIcon fas icon="envelope" className="me-1" style={{ fontSize: "0.66rem", opacity: 0.7 }} />
                        {email}
                      </span>
                    ))}
                  </div>
                </article>
              ))
            ) : (
              <div className="catalog-empty-state">
                No escalation rules set for {selectedArea} yet. Configure L1–L5 using the form.
              </div>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete escalation rule"
        message={
          pendingDelete
            ? `Delete Level ${pendingDelete.escalationLevel} (${pendingDelete.levelLabel}) escalation rule for ${pendingDelete.areaName}?`
            : ""
        }
        confirmLabel="Delete rule"
        tone="danger"
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
