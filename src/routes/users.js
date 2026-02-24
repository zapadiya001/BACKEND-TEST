const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { body } = require('express-validator');
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');

// POST /users  — MANAGER only
router.post(
    '/',
    authenticate,
    authorize('MANAGER'),
    [
        body('name').trim().notEmpty().withMessage('Name is required'),
        body('email').isEmail().withMessage('Valid email required'),
        body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
        body('role').isIn(['MANAGER', 'SUPPORT', 'USER']).withMessage('Role must be MANAGER, SUPPORT or USER'),
    ],
    validate,
    async (req, res) => {
        const { name, email, password, role } = req.body;
        try {
            // make sure email isn't taken
            const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
            if (existing.length) {
                return res.status(409).json({ message: 'Email already in use' });
            }

            const [roleRow] = await pool.query('SELECT id FROM roles WHERE name = ?', [role]);
            if (!roleRow.length) {
                return res.status(400).json({ message: 'Invalid role' });
            }

            const hash = await bcrypt.hash(password, 10);
            const [result] = await pool.query(
                'INSERT INTO users (name, email, password, role_id) VALUES (?, ?, ?, ?)',
                [name, email, hash, roleRow[0].id]
            );

            return res.status(201).json({ id: result.insertId, name, email, role });
        } catch (err) {
            console.error(err);
            return res.status(500).json({ message: 'Server error' });
        }
    }
);

// GET /users  — MANAGER only, with pagination
router.get('/', authenticate, authorize('MANAGER'), async (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const offset = (page - 1) * limit;

    try {
        const [users] = await pool.query(
            `SELECT u.id, u.name, u.email, r.name AS role, u.created_at
       FROM users u
       JOIN roles r ON r.id = u.role_id
       ORDER BY u.created_at DESC
       LIMIT ? OFFSET ?`,
            [limit, offset]
        );

        const [[{ total }]] = await pool.query('SELECT COUNT(*) AS total FROM users');

        return res.json({ page, limit, total, data: users });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: 'Server error' });
    }
});

module.exports = router;
