require('dotenv').config();
const express = require('express');

const authRoutes = require('./src/routes/auth');
const userRoutes = require('./src/routes/users');
const ticketRoutes = require('./src/routes/tickets');
const ticketCommentRoutes = require('./src/routes/ticketComments');
const commentRoutes = require('./src/routes/comments');

const app = express();
app.use(express.json());

// ── routes ──────────────────────────────────────
app.use('/auth', authRoutes);
app.use('/users', userRoutes);
app.use('/tickets', ticketRoutes);

// ticket comments live under /tickets/:ticketId/comments
app.use('/tickets/:ticketId/comments', ticketCommentRoutes);

// standalone comment edit/delete
app.use('/comments', commentRoutes);

// 404 fallback
app.use((req, res) => res.status(404).json({ message: 'Route not found' }));

// generic error handler
app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ message: 'Internal server error' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
