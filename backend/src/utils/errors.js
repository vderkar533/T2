class AppError extends Error {
  constructor(message, status = 500, publicMessage = null) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.publicMessage = publicMessage || message;
    this.expose = status < 500;
  }
}

function createHttpError(status, message) {
  return new AppError(message, status, message);
}

module.exports = {
  AppError,
  createHttpError,
};
