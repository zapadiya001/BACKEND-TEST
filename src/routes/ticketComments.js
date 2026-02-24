const router = require('express').Router({ mergeParams: true });
const { body } = require('express-validator');
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');

// MANAGER - always yes. SUPPORT - only if assigned_to them. USER: only if they created it.
async function getTicketOrFail(ticketId, user, res) {
    const [rows] = await pool.query('SELECT * FROM tickets WHERE id = ?', [ticketId]);
    if (!rows.length) {
        res.status(404).json({ message: 'Ticket not found' });
        return null;
    }
    const ticket = rows[0];

    if (user.role === 'MANAGER') return ticket;
    if (user.role === 'SUPPORT' && ticket.assigned_to === user.id) return ticket;
    if (user.role === 'USER' && ticket.created_by === user.id) return ticket;

    res.status(403).json({ message: 'Access denied' });
    return null;
}


// POST /tickets/:ticketId/comments

router.post(
    '/',
    authenticate,
    [
        body('comment').trim().notEmpty().withMessage('Comment cannot be empty'),
    ],
    validate,
    async (req, res) => {
        try {
            const ticket = await getTicketOrFail(req.params.ticketId, req.user, res);
            if (!ticket) return;

            const [result] = await pool.query(
                'INSERT INTO ticket_comments (ticket_id, user_id, comment) VALUES (?, ?, ?)',
                [req.params.ticketId, req.user.id, req.body.comment]
            );

            return res.status(201).json({ id: result.insertId, comment: req.body.comment });
        } catch (err) {
            console.error(err);
            return res.status(500).json({ message: 'Server error' });
        }
    }
);

// GET /tickets/:ticketId/comments

router.get('/', authenticate, async (req, res) => {
    try {
        const ticket = await getTicketOrFail(req.params.ticketId, req.user, res);
        if (!ticket) return;

        const [comments] = await pool.query(
            `SELECT c.*, u.name AS author
       FROM ticket_comments c
       JOIN users u ON u.id = c.user_id
       WHERE c.ticket_id = ?
       ORDER BY c.created_at ASC`,
            [req.params.ticketId]
        );

        return res.json(comments);
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: 'Server error' });
    }
});

module.exports = router;
