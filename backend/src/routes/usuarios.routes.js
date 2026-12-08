const express = require('express');
const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');
const { authorizeRoles } = require('../middlewares/auth.middleware');

const router = express.Router();
const ALLOWED_ROLES = ['ADMIN', 'OPERADOR', 'GERENCIA'];

/**
 * GET /api/usuarios
 * Lista los usuarios (sin password_hash) para asignación de técnicos en incidentes y gestión RBAC.
 */
router.get('/', async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT id_usuario, nombre, email, rol, fecha_creacion
       FROM usuario
       ORDER BY id_usuario ASC`
    );
    return res.json(rows);
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/usuarios (solo ADMIN)
 * Crea un usuario con el rol especificado (ADMIN, OPERADOR o GERENCIA).
 */
router.post('/', authorizeRoles('ADMIN'), async (req, res, next) => {
  try {
    const nombre = (req.body.nombre || '').trim();
    const email = (req.body.email || '').trim().toLowerCase();
    const password = req.body.password || '';
    const rol = (req.body.rol || 'OPERADOR').trim().toUpperCase();

    if (!nombre || !email || !email.includes('@') || password.length < 6) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Nombre, correo válido y contraseña (mínimo 6 caracteres) son obligatorios',
      });
    }

    if (!ALLOWED_ROLES.includes(rol)) {
      return res.status(400).json({
        error: 'Bad Request',
        message: `Rol inválido. Valores permitidos: ${ALLOWED_ROLES.join(', ')}`,
      });
    }

    const [existing] = await pool.execute(
      'SELECT id_usuario FROM usuario WHERE email = ? LIMIT 1',
      [email]
    );
    if (existing.length > 0) {
      return res.status(409).json({
        error: 'Conflict',
        message: 'Ya existe un usuario registrado con ese correo electrónico',
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const [result] = await pool.execute(
      `INSERT INTO usuario (nombre, email, password_hash, rol)
       VALUES (?, ?, ?, ?)`,
      [nombre, email, passwordHash, rol]
    );

    return res.status(201).json({
      id_usuario: result.insertId,
      nombre,
      email,
      rol,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * PATCH /api/usuarios/:id/rol (solo ADMIN)
 * Actualiza el rol de un usuario existente (evita que un admin se quite el rol a sí mismo).
 */
router.patch('/:id/rol', authorizeRoles('ADMIN'), async (req, res, next) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    const rol = (req.body.rol || '').trim().toUpperCase();

    if (Number.isNaN(id)) {
      return res.status(400).json({ error: 'Bad Request', message: 'ID de usuario inválido' });
    }
    if (!ALLOWED_ROLES.includes(rol)) {
      return res.status(400).json({
        error: 'Bad Request',
        message: `Rol inválido. Valores permitidos: ${ALLOWED_ROLES.join(', ')}`,
      });
    }
    if (id === req.user.id_usuario && rol !== 'ADMIN') {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'No puede degradar su propio rol de administrador',
      });
    }

    const [existing] = await pool.execute(
      'SELECT id_usuario, nombre, email, rol, fecha_creacion FROM usuario WHERE id_usuario = ? LIMIT 1',
      [id]
    );
    if (existing.length === 0) {
      return res.status(404).json({ error: 'Not Found', message: 'Usuario no encontrado' });
    }

    await pool.execute('UPDATE usuario SET rol = ? WHERE id_usuario = ?', [rol, id]);

    return res.json({
      ...existing[0],
      rol,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
