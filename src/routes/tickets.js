const router = require('express').Router();
const { body, query } = require('express-validator');
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');


const TRANSITIONS = {
    OPEN: ['IN_PROGRESS'],
    IN_PROGRESS: ['RESOLVED'],
    RESOLVED: ['CLOSED'],
    CLOSED: [],
};

// POST /tickets  — USER or MANAGER

router.post(
    '/',
    authenticate,
    authorize('USER', 'MANAGER'),
    [
        body('title').trim().isLength({ min: 5 }).withMessage('Title must be at least 5 characters'),
        body('description').trim().isLength({ min: 10 }).withMessage('Description must be at least 10 characters'),
        body('priority').optional().isIn(['LOW', 'MEDIUM', 'HIGH']).withMessage('Priority must be LOW, MEDIUM or HIGH'),
    ],
    validate,
    async (req, res) => {
        const { title, description, priority = 'MEDIUM' } = req.body;
        try {
            const [result] = await pool.query(
                'INSERT INTO tickets (title, description, priority, created_by) VALUES (?, ?, ?, ?)',
                [title, description, priority, req.user.id]
            );
            return res.status(201).json({ id: result.insertId, title, description, priority, status: 'OPEN' });
        } catch (err) {
            console.error(err);
            return res.status(500).json({ message: 'Server error' });
        }
    }
);

// FILTERR GET + PAGINATION :)
// GET /tickets  — filtered by role + query params
// MANAGER → all, SUPPORT → assigned to them, USER → own tickets
// Supports: ?status=OPEN&priority=HIGH&page=1&limit=10

router.get(
    '/',
    authenticate,
    authorize('MANAGER', 'SUPPORT', 'USER'),
    [
        query('status').optional().isIn(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']),
        query('priority').optional().isIn(['LOW', 'MEDIUM', 'HIGH']),
        query('page').optional().isInt({ min: 1 }),
        query('limit').optional().isInt({ min: 1, max: 100 }),
    ],
    validate,
    async (req, res) => {
        const { status, priority, assigned_to } = req.query;
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const offset = (page - 1) * limit;

        const conditions = [];
        const params = [];

        // role base access control
        if (req.user.role === 'USER') {
            conditions.push('t.created_by = ?');
            params.push(req.user.id);
        } else if (req.user.role === 'SUPPORT') {
            conditions.push('t.assigned_to = ?');
            params.push(req.user.id);
        }

        if (status) {
            conditions.push('t.status = ?');
            params.push(status);
        }
        if (priority) {
            conditions.push('t.priority = ?');
            params.push(priority);
        }
        if (assigned_to) {
            conditions.push('t.assigned_to = ?');
            params.push(assigned_to);
        }

        const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

        try {
            const [tickets] = await pool.query(
                `SELECT t.*, 
                u1.name AS created_by_name, 
                u2.name AS assigned_to_name
         FROM tickets t
         LEFT JOIN users u1 ON u1.id = t.created_by
         LEFT JOIN users u2 ON u2.id = t.assigned_to
         ${where}
         ORDER BY t.created_at DESC
         LIMIT ? OFFSET ?`,
                [...params, limit, offset]
            );

            const [[{ total }]] = await pool.query(
                `SELECT COUNT(*) AS total FROM tickets t ${where}`,
                params
            );

            return res.json({ page, limit, total, data: tickets });
        } catch (err) {
            console.error(err);
            return res.status(500).json({ message: 'Server error' });
        }
    }
);

// PATCH /tickets/:id/assign  — MANAGER or SUPPORT

router.patch(
    '/:id/assign',
    authenticate,
    authorize('MANAGER', 'SUPPORT'),
    [
        body('assigned_to').isInt({ min: 1 }).withMessage('assigned_to must be a valid user id'),
    ],
    validate,
    async (req, res) => {
        const ticketId = req.params.id;
        const { assigned_to } = req.body;
        try {
            const [tickets] = await pool.query('SELECT id FROM tickets WHERE id = ?', [ticketId]);
            if (!tickets.length) return res.status(404).json({ message: 'Ticket not found' });

            const [users] = await pool.query('SELECT id FROM users WHERE id = ?', [assigned_to]);
            if (!users.length) return res.status(404).json({ message: 'Target user not found' });

            await pool.query('UPDATE tickets SET assigned_to = ? WHERE id = ?', [assigned_to, ticketId]);
            return res.json({ message: 'Ticket assigned' });
        } catch (err) {
            console.error(err);
            return res.status(500).json({ message: 'Server error' });
        }
    }
);

// PATCH /tickets/:id/status  — MANAGER or SUPPORT
// Enforces OPEN → IN_PROGRESS → RESOLVED → CLOSED

router.patch(
    '/:id/status',
    authenticate,
    authorize('MANAGER', 'SUPPORT'),
    [
        body('status').isIn(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']).withMessage('Invalid status value'),
    ],
    validate,
    async (req, res) => {
        const ticketId = req.params.id;
        const { status: newStatus } = req.body;

        try {
            const [tickets] = await pool.query('SELECT * FROM tickets WHERE id = ?', [ticketId]);
            if (!tickets.length) return res.status(404).json({ message: 'Ticket not found' });

            const ticket = tickets[0];
            const allowed = TRANSITIONS[ticket.status];

            if (!allowed.includes(newStatus)) {
                return res.status(400).json({
                    message: `Cannot move ticket from ${ticket.status} to ${newStatus}`,
                });
            }

            await pool.query('UPDATE tickets SET status = ? WHERE id = ?', [newStatus, ticketId]);

            // recording the change in the audit log
            await pool.query(
                'INSERT INTO ticket_status_logs (ticket_id, old_status, new_status, changed_by) VALUES (?, ?, ?, ?)',
                [ticketId, ticket.status, newStatus, req.user.id]
            );

            return res.json({ message: 'Status updated', old: ticket.status, new: newStatus });
        } catch (err) {
            console.error(err);
            return res.status(500).json({ message: 'Server error' });
        }
    }
);

// DELETE /tickets/:id  — MANAGER only

router.delete('/:id', authenticate, authorize('MANAGER'), async (req, res) => {
    try {
        const [result] = await pool.query('DELETE FROM tickets WHERE id = ?', [req.params.id]);
        if (!result.affectedRows) return res.status(404).json({ message: 'Ticket not found' });
        return res.json({ message: 'Ticket deleted' });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: 'Server error' });
    }
});

module.exports = router;
