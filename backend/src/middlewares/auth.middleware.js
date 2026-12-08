const jwt = require('jsonwebtoken');
const config = require('../config/env');

/**
 * Middleware de autenticación JWT (RF-01).
 * Verifica el header Authorization: Bearer <token> y responde HTTP 401 si es inválido.
 */
function authenticateJWT(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Token de autenticación requerido (Authorization: Bearer <token>)',
    });
  }

  const token = authHeader.slice(7).trim();

  try {
    const decoded = jwt.verify(token, config.jwt.secret);
    req.user = decoded;
    return next();
  } catch (err) {
    return res.status(401).json({
      error: 'Unauthorized',
      message: err.name === 'TokenExpiredError' ? 'Token expirado' : 'Token inválido',
    });
  }
}

/**
 * Middleware opcional de autorización por roles.
 */
function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.rol)) {
      return res.status(403).json({
        error: 'Forbidden',
        message: 'No cuenta con permisos suficientes para esta operación',
      });
    }
    return next();
  };
}

module.exports = {
  authenticateJWT,
  authorizeRoles,
};
