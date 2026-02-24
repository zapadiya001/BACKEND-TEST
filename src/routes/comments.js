const router = require('express').Router();
const { body } = require('express-validator');
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');


// PATCH /comments/:id  — MANAGER or comment author
router.patch(
    '/:id',
    authenticate,
    [
        body('comment').trim().notEmpty().withMessage('Comment cannot be empty'),
    ],
    validate,
    async (req, res) => {
        try {
            const [rows] = await pool.query('SELECT * FROM ticket_comments WHERE id = ?', [req.params.id]);
            if (!rows.length) return res.status(404).json({ message: 'Comment not found' });

            const existing = rows[0];
            const isAuthor = existing.user_id === req.user.id;
            const isManager = req.user.role === 'MANAGER';

            if (!isAuthor && !isManager) {
                return res.status(403).json({ message: 'Access denied' });
            }

            await pool.query('UPDATE ticket_comments SET comment = ? WHERE id = ?', [req.body.comment, req.params.id]);
            return res.json({ message: 'Comment updated' });
        } catch (err) {
            console.error(err);
            return res.status(500).json({ message: 'Server error' });
        }
    }
);

// DELETE /comments/:id  — MANAGER or comment author

router.delete('/:id', authenticate, async (req, res) => {
    try {
        const [rows] = await pool.query('SELECT * FROM ticket_comments WHERE id = ?', [req.params.id]);
        if (!rows.length) return res.status(404).json({ message: 'Comment not found' });

        const existing = rows[0];
        const isAuthor = existing.user_id === req.user.id;
        const isManager = req.user.role === 'MANAGER';

        if (!isAuthor && !isManager) {
            return res.status(403).json({ message: 'Access denied' });
        }

        await pool.query('DELETE FROM ticket_comments WHERE id = ?', [req.params.id]);
        return res.json({ message: 'Comment deleted' });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: 'Server error' });
    }
});

module.exports = router;
