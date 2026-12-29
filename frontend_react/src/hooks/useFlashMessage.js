import { useEffect, useState } from "react";

export function useFlashMessage(timeoutMs = 3500) {
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!error && !message) return undefined;
    const timeoutId = window.setTimeout(() => {
      setError("");
      setMessage("");
    }, timeoutMs);
    return () => window.clearTimeout(timeoutId);
  }, [error, message, timeoutMs]);

  function clearMessages() {
    setError("");
    setMessage("");
  }

  return { clearMessages, error, message, setError, setMessage };
}
