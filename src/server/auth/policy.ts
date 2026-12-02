// Parámetros de seguridad del login (docs/10 §5, ADR-005). Cambiarlos acá y en la documentación.
export const LOGIN_POLICY = {
  /** Fallos seguidos de un usuario antes del bloqueo temporal. */
  maxUserFailures: 5,
  /** Duración del bloqueo del usuario. */
  userLockMinutes: 15,
  /** Fallos desde una misma IP en la ventana antes de rechazar todo login desde ella. */
  maxIpFailures: 20,
  ipWindowMinutes: 15,
  /** Códigos de recuperación de 2FA entregados al activarlo. */
  recoveryCodes: 10,
  /** Cada cuánto se actualiza lastSeenAt (evita escribir en cada pedido). */
  touchEverySeconds: 60,
} as const;
