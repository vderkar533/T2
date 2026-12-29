import React, { useCallback, useEffect, useRef, useState } from "react";
import { MDBIcon } from "mdb-react-ui-kit";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const ALLOWED_EXTENSIONS_RE = /\.(jpe?g|png|webp|gif)$/i;

function formatFileSize(bytes) {
  const num = Number(bytes) || 0;
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Unable to read the selected image file."));
    reader.readAsDataURL(file);
  });
}

function resolveMimeType(file) {
  const rawMime = String(file?.type || "").toLowerCase();
  if (rawMime === "image/jpg") return "image/jpeg";
  if (ALLOWED_MIME_TYPES.has(rawMime)) return rawMime;

  const name = String(file?.name || "").toLowerCase();
  if (name.endsWith(".jpg") || name.endsWith(".jpeg")) return "image/jpeg";
  if (name.endsWith(".png")) return "image/png";
  if (name.endsWith(".webp")) return "image/webp";
  if (name.endsWith(".gif")) return "image/gif";
  return "";
}

export default function ImageAttachmentInput({
  value,
  onChange,
  maxSizeMb = 10,
  required = false,
  disabled = false,
  label = "Image Attachment",
  helperText = "",
  onValidationError,
}) {
  const [localError, setLocalError] = useState("");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [cameraLoading, setCameraLoading] = useState(false);
  const [facingMode, setFacingMode] = useState("environment");
  const [capturedPreview, setCapturedPreview] = useState(null);

  const fileInputRef = useRef(null);
  const cameraFallbackInputRef = useRef(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const reportError = useCallback(
    (msg) => {
      setLocalError(msg);
      if (typeof onValidationError === "function") onValidationError(msg);
    },
    [onValidationError]
  );

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const closeCameraModal = useCallback(() => {
    stopCameraStream();
    setCapturedPreview(null);
    setCameraError("");
    setCameraLoading(false);
    setCameraOpen(false);
  }, [stopCameraStream]);

  // Stop camera on unmount
  useEffect(() => stopCameraStream, [stopCameraStream]);

  // Close camera modal on Escape
  useEffect(() => {
    if (!cameraOpen) return undefined;
    function handleKey(event) {
      if (event.key === "Escape") closeCameraModal();
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [cameraOpen, closeCameraModal]);

  const startCameraStream = useCallback(
    async (requestedFacing) => {
      stopCameraStream();
      setCameraError("");
      setCameraLoading(true);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: requestedFacing },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch (err) {
        const name = err?.name || "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setCameraError(
            "Camera permission was denied. Please allow camera access in your browser settings or browse a file from your device storage."
          );
        } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
          setCameraError(
            "No camera device was found on this system. Please use Browse Files instead."
          );
        } else {
          setCameraError(
            err?.message || "Unable to open the camera. Please browse a file from your device storage instead."
          );
        }
      } finally {
        setCameraLoading(false);
      }
    },
    [stopCameraStream]
  );

  // Start stream when camera modal opens
  useEffect(() => {
    if (cameraOpen && !capturedPreview) {
      startCameraStream(facingMode);
    }
  }, [cameraOpen, capturedPreview, facingMode, startCameraStream]);

  async function processSelectedFile(file) {
    if (!file) return;
    reportError("");

    const mime = resolveMimeType(file);
    if (!mime && !ALLOWED_EXTENSIONS_RE.test(String(file.name || ""))) {
      reportError("Only JPG, PNG, WEBP, and GIF image files are allowed.");
      return;
    }

    const maxBytes = Number(maxSizeMb) * 1024 * 1024;
    if (file.size > maxBytes) {
      reportError(
        `Image is too large (${formatFileSize(file.size)}). Maximum allowed size is ${maxSizeMb} MB.`
      );
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      onChange({
        dataUrl,
        fileName: file.name || "image.jpg",
        mimeType: mime || "image/jpeg",
        fileSizeBytes: file.size,
      });
    } catch (err) {
      reportError(err.message || "Unable to read the selected image.");
    }
  }

  function handleFileInputChange(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) processSelectedFile(file);
  }

  function handleOpenFilesClick() {
    reportError("");
    fileInputRef.current?.click();
  }

  function handleOpenCameraClick() {
    reportError("");
    const hasMediaDevices =
      typeof navigator !== "undefined" &&
      Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === "function");

    if (hasMediaDevices) {
      setCapturedPreview(null);
      setCameraError("");
      setCameraOpen(true);
    } else {
      // Fallback for older browsers or mobile non-HTTPS origins
      cameraFallbackInputRef.current?.click();
    }
  }

  function handleCapturePhoto() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !video.videoWidth || !video.videoHeight) {
      setCameraError("Camera stream is not ready yet. Please wait a moment and try again.");
      return;
    }

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setCameraError("Failed to capture photo. Please try again.");
          return;
        }
        const maxBytes = Number(maxSizeMb) * 1024 * 1024;
        if (blob.size > maxBytes) {
          setCameraError(
            `Captured image (${formatFileSize(blob.size)}) exceeds the ${maxSizeMb} MB limit.`
          );
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          stopCameraStream();
          const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
          setCapturedPreview({
            dataUrl: String(reader.result || ""),
            fileName: `camera-${stamp}.jpg`,
            mimeType: "image/jpeg",
            fileSizeBytes: blob.size,
          });
        };
        reader.readAsDataURL(blob);
      },
      "image/jpeg",
      0.88
    );
  }

  function handleUseCapturedPhoto() {
    if (!capturedPreview) return;
    reportError("");
    onChange(capturedPreview);
    closeCameraModal();
  }

  function handleRetakePhoto() {
    setCapturedPreview(null);
    setCameraError("");
  }

  function handleSwitchCamera() {
    setFacingMode((prev) => (prev === "environment" ? "user" : "environment"));
  }

  function handleRemove() {
    reportError("");
    onChange(null);
  }

  return (
    <div className="img-attach-field">
      <div className="img-attach-label-row">
        <span className="img-attach-label">
          {label}
          {required ? (
            <span className="img-attach-req-badge">Required</span>
          ) : (
            <span className="img-attach-opt-badge">Optional</span>
          )}
        </span>
        <span className="img-attach-limit">Max {maxSizeMb} MB · JPG, PNG, WEBP, GIF</span>
      </div>

      {/* Hidden inputs for system storage browse & mobile camera fallback */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={handleFileInputChange}
        disabled={disabled}
      />
      <input
        ref={cameraFallbackInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        style={{ display: "none" }}
        onChange={handleFileInputChange}
        disabled={disabled}
      />

      {value ? (
        <div className="img-attach-preview-card">
          <img
            src={value.dataUrl}
            alt={value.fileName || "Attached preview"}
            className="img-attach-thumb"
          />
          <div className="img-attach-meta">
            <strong className="img-attach-name">{value.fileName}</strong>
            <span className="img-attach-size">{formatFileSize(value.fileSizeBytes)}</span>
          </div>
          <div className="img-attach-card-actions">
            <button
              type="button"
              className="img-attach-mini-btn"
              onClick={handleOpenCameraClick}
              disabled={disabled}
              title="Retake using camera"
            >
              <MDBIcon fas icon="camera" />
              <span>Camera</span>
            </button>
            <button
              type="button"
              className="img-attach-mini-btn"
              onClick={handleOpenFilesClick}
              disabled={disabled}
              title="Browse image from device storage"
            >
              <MDBIcon fas icon="folder-open" />
              <span>Browse Files</span>
            </button>
            <button
              type="button"
              className="img-attach-mini-btn danger"
              onClick={handleRemove}
              disabled={disabled}
              aria-label="Remove attached image"
            >
              <MDBIcon fas icon="trash-can" />
              <span>Remove</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="img-attach-btn-group" role="group" aria-label="Attach image options">
          <button
            type="button"
            className={`img-attach-btn ${required ? "is-required" : ""}`}
            onClick={handleOpenCameraClick}
            disabled={disabled}
          >
            <MDBIcon fas icon="camera" />
            <span>Open Camera</span>
          </button>

          <button
            type="button"
            className={`img-attach-btn ${required ? "is-required" : ""}`}
            onClick={handleOpenFilesClick}
            disabled={disabled}
          >
            <MDBIcon fas icon="folder-open" />
            <span>Browse Files</span>
          </button>
        </div>
      )}

      {helperText ? <small className="img-attach-helper">{helperText}</small> : null}
      {localError ? (
        <div className="img-attach-error" role="alert">
          <MDBIcon fas icon="circle-exclamation" />
          <span>{localError}</span>
        </div>
      ) : null}

      {/* Live Camera Modal */}
      {cameraOpen ? (
        <div className="img-cam-overlay" role="dialog" aria-modal="true" aria-label="Capture image from camera">
          <div className="img-cam-modal">
            <div className="img-cam-head">
              <div>
                <strong>
                  <MDBIcon fas icon="camera" className="me-2" />
                  Camera Capture
                </strong>
                <small>Max image size: {maxSizeMb} MB</small>
              </div>
              <button
                type="button"
                className="ticket-panel-close"
                onClick={closeCameraModal}
                aria-label="Close camera"
              >
                <MDBIcon fas icon="xmark" />
              </button>
            </div>

            <div className="img-cam-viewport">
              {capturedPreview ? (
                <img src={capturedPreview.dataUrl} alt="Captured preview" className="img-cam-video" />
              ) : cameraError ? (
                <div className="img-cam-error">
                  <MDBIcon fas icon="video-slash" />
                  <p>{cameraError}</p>
                  <button
                    type="button"
                    className="user-btn-secondary slim"
                    onClick={() => {
                      closeCameraModal();
                      fileInputRef.current?.click();
                    }}
                  >
                    <MDBIcon fas icon="folder-open" className="me-2" />
                    Browse Files Instead
                  </button>
                </div>
              ) : (
                <>
                  {cameraLoading ? (
                    <div className="img-cam-loading">Starting camera...</div>
                  ) : null}
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    autoPlay
                    className="img-cam-video"
                  />
                </>
              )}
              <canvas ref={canvasRef} style={{ display: "none" }} />
            </div>

            <div className="img-cam-actions">
              {capturedPreview ? (
                <>
                  <button type="button" className="user-btn-secondary slim" onClick={handleRetakePhoto}>
                    <MDBIcon fas icon="rotate-left" className="me-2" />
                    Retake
                  </button>
                  <button type="button" className="user-btn-primary slim" onClick={handleUseCapturedPhoto}>
                    <MDBIcon fas icon="check" className="me-2" />
                    Use Photo ({formatFileSize(capturedPreview.fileSizeBytes)})
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="user-btn-secondary slim"
                    onClick={handleSwitchCamera}
                    disabled={cameraLoading || Boolean(cameraError)}
                  >
                    <MDBIcon fas icon="camera-rotate" className="me-2" />
                    Switch Camera
                  </button>
                  <button
                    type="button"
                    className="user-btn-primary slim"
                    onClick={handleCapturePhoto}
                    disabled={cameraLoading || Boolean(cameraError)}
                  >
                    <MDBIcon fas icon="circle-dot" className="me-2" />
                    Capture Photo
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
