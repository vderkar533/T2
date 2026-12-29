import React, { useState } from "react";

export default function PasswordField({
  value,
  onChange,
  placeholder,
  autoComplete,
  disabled = false,
  required = false,
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="password-field">
      <input
        type={visible ? "text" : "password"}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        autoComplete={autoComplete}
        disabled={disabled}
        required={required}
      />
      <button
        type="button"
        className="password-toggle"
        onClick={() => setVisible((current) => !current)}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        disabled={disabled}
      >
        <i className={visible ? "fas fa-eye-slash" : "fas fa-eye"} aria-hidden="true" />
      </button>
    </div>
  );
}
