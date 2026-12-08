const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');
const config = require('../config/env');
const { authenticateJWT } = require('../middlewares/auth.middleware');

const router = express.Router();

/**
 * POST /api/auth/login (RF-01)
 * Acepta { email, password } o { identificador, password } (correo o nombre de usuario).
 */
router.post('/login', async (req, res, next) => {
  try {
    const identificador = (req.body.email || req.body.identificador || '').trim();
    const password = req.body.password || '';

    if (!identificador || !password) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Debe proporcionar correo/usuario y contraseña',
      });
    }

    const [rows] = await pool.execute(
      `SELECT id_usuario, nombre, email, password_hash, rol, fecha_creacion
       FROM usuario
       WHERE email = ? OR nombre = ?
       LIMIT 1`,
      [identificador, identificador]
    );

    if (rows.length === 0) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Credenciales inválidas',
      });
    }

    const user = rows[0];
    const valid = await bcrypt.compare(password, user.password_hash);

    if (!valid) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Credenciales inválidas',
      });
    }

    const payload = {
      id_usuario: user.id_usuario,
      nombre: user.nombre,
      email: user.email,
      rol: user.rol,
    };

    const token = jwt.sign(payload, config.jwt.secret, {
      expiresIn: config.jwt.expiresIn,
    });

    return res.status(200).json({
      token,
      usuario: {
        id_usuario: user.id_usuario,
        nombre: user.nombre,
        email: user.email,
        rol: user.rol,
        fecha_creacion: user.fecha_creacion,
      },
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/auth/register (RF-01)
 * El registro público siempre asigna rol OPERADOR para evitar escalamiento de privilegios.
 * Para crear cuentas ADMIN o GERENCIA, un ADMIN debe usar POST /api/usuarios.
 */
router.post('/register', async (req, res, next) => {
  try {
    const nombre = (req.body.nombre || '').trim();
    const email = (req.body.email || '').trim().toLowerCase();
    const password = req.body.password || '';

    if (!nombre || !email || !email.includes('@') || password.length < 6) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Nombre, correo válido y contraseña (mínimo 6 caracteres) son obligatorios',
      });
    }

    const safeRole = 'OPERADOR';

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
      [nombre, email, passwordHash, safeRole]
    );

    return res.status(201).json({
      id_usuario: result.insertId,
      nombre,
      email,
      rol: safeRole,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/auth/me (RF-01)
 */
router.get('/me', authenticateJWT, async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT id_usuario, nombre, email, rol, fecha_creacion
       FROM usuario
       WHERE id_usuario = ?
       LIMIT 1`,
      [req.user.id_usuario]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Not Found', message: 'Usuario no encontrado' });
    }

    return res.json(rows[0]);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
