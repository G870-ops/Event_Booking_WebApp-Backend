const express = require('express');
const router = express.Router();
const Invite = require('../models/Invite');
const Booking = require('../models/Bookings');
const Engagement = require('../models/Engagement');
const User = require('../models/User');
const { protect } = require('../middleware/auth');

const getOrCreateEngagement = async (eventId) => {
    let eng = await Engagement.findOne({ eventId });
    if (!eng) {
        eng = await Engagement.create({ eventId });
    }
    return eng;
};

router.get('/:id/engagement', async (req, res) => {
    try {
        const event = await Invite.findById(req.params.id);
        if (!event) return res.status(404).json({ error: 'Event not found' });

        const eng = await getOrCreateEngagement(event._id);
        let canInteract = false;
        let isAdmin = false;

        // Optional auth check via header if present
        const authHeader = req.headers.authorization;
        if (authHeader && authHeader.startsWith('Bearer ')) {
            try {
                const jwt = require('jsonwebtoken');
                const decoded = jwt.verify(authHeader.split(' ')[1], process.env.JWT_SECRET);
                const user = await User.findById(decoded.id);
                if (user) {
                    isAdmin = user.role === 'admin';
                    if (isAdmin) {
                        canInteract = true;
                    } else {
                        const hasBooking = await Booking.findOne({
                            userId: user._id,
                            $or: [{ inviteId: event._id }, { eventId: event._id }],
                            status: 'confirmed'
                        });
                        canInteract = Boolean(hasBooking);
                    }
                }
            } catch (_) {}
        }

        res.json({
            event,
            virtual: event.virtual || {},
            venue: event.venue || {},
            canInteract,
            isAdmin,
            polls: eng.polls,
            questions: eng.questions,
            chat: eng.chat.slice(-50),
            seats: eng.seats
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to load event hub' });
    }
});

router.post('/:id/seats', protect, async (req, res) => {
    try {
        const { seatId, zone, release } = req.body;
        if (!seatId) return res.status(400).json({ error: 'Seat ID is required' });
        const eng = await getOrCreateEngagement(req.params.id);

        if (release) {
            eng.seats = eng.seats.filter(s => !(s.seatId === seatId && String(s.userId) === String(req.user._id)));
        } else {
            const taken = eng.seats.find(s => s.seatId === seatId);
            if (taken && String(taken.userId) !== String(req.user._id)) {
                return res.status(400).json({ error: 'Seat already reserved by another attendee' });
            }
            if (!taken) {
                eng.seats.push({ seatId, zone: zone || '', userId: req.user._id, userName: req.user.name });
            }
        }
        await eng.save();
        res.json({ seats: eng.seats });
    } catch (error) {
        res.status(500).json({ error: 'Seat selection failed' });
    }
});

router.post('/:id/polls', protect, async (req, res) => {
    try {
        if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
        const { question, options } = req.body;
        if (!question || !Array.isArray(options) || options.length < 2) {
            return res.status(400).json({ error: 'Question and at least 2 options required' });
        }
        const eng = await getOrCreateEngagement(req.params.id);
        eng.polls.push({
            question: String(question).trim(),
            options: options.map(o => ({ text: String(o).trim(), votes: [] })),
            createdBy: req.user._id
        });
        await eng.save();
        res.status(201).json({ polls: eng.polls });
    } catch (error) {
        res.status(500).json({ error: 'Failed to create poll' });
    }
});

router.post('/:id/polls/:pollId/vote', protect, async (req, res) => {
    try {
        const { optionId } = req.body;
        const eng = await getOrCreateEngagement(req.params.id);
        const poll = eng.polls.id(req.params.pollId);
        if (!poll) return res.status(404).json({ error: 'Poll not found' });

        for (const opt of poll.options) {
            opt.votes = opt.votes.filter(uid => String(uid) !== String(req.user._id));
            if (String(opt._id) === String(optionId)) {
                opt.votes.push(req.user._id);
            }
        }
        await eng.save();
        res.json({ polls: eng.polls });
    } catch (error) {
        res.status(500).json({ error: 'Vote failed' });
    }
});

router.post('/:id/questions', protect, async (req, res) => {
    try {
        const { text, anonymous } = req.body;
        if (!text || !String(text).trim()) return res.status(400).json({ error: 'Question text required' });
        const eng = await getOrCreateEngagement(req.params.id);
        eng.questions.push({
            userId: req.user._id,
            userName: anonymous ? 'Anonymous' : req.user.name,
            text: String(text).trim(),
            anonymous: Boolean(anonymous),
            upvotes: []
        });
        await eng.save();
        res.status(201).json({ questions: eng.questions });
    } catch (error) {
        res.status(500).json({ error: 'Failed to post question' });
    }
});

router.post('/:id/questions/:qid/upvote', protect, async (req, res) => {
    try {
        const eng = await getOrCreateEngagement(req.params.id);
        const q = eng.questions.id(req.params.qid);
        if (!q) return res.status(404).json({ error: 'Question not found' });

        const idx = q.upvotes.findIndex(uid => String(uid) === String(req.user._id));
        if (idx >= 0) q.upvotes.splice(idx, 1);
        else q.upvotes.push(req.user._id);

        await eng.save();
        res.json({ questions: eng.questions });
    } catch (error) {
        res.status(500).json({ error: 'Upvote failed' });
    }
});

router.post('/:id/questions/:qid/answer', protect, async (req, res) => {
    try {
        if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
        const eng = await getOrCreateEngagement(req.params.id);
        const q = eng.questions.id(req.params.qid);
        if (!q) return res.status(404).json({ error: 'Question not found' });

        q.answer = String(req.body.answer || '').trim();
        q.answeredAt = new Date();
        await eng.save();
        res.json({ questions: eng.questions });
    } catch (error) {
        res.status(500).json({ error: 'Answer failed' });
    }
});

router.post('/:id/chat', protect, async (req, res) => {
    try {
        const { text } = req.body;
        if (!text || !String(text).trim()) return res.status(400).json({ error: 'Message text required' });
        const eng = await getOrCreateEngagement(req.params.id);
        eng.chat.push({
            userId: req.user._id,
            userName: req.user.name,
            text: String(text).trim().slice(0, 500)
        });
        await eng.save();
        res.status(201).json({ chat: eng.chat.slice(-50) });
    } catch (error) {
        res.status(500).json({ error: 'Chat failed' });
    }
});

router.get('/:id/networking', protect, async (req, res) => {
    try {
        const bookings = await Booking.find({
            $or: [{ inviteId: req.params.id }, { eventId: req.params.id }],
            status: 'confirmed'
        }).populate('userId', 'name bio company roleTitle interests');

        const eng = await getOrCreateEngagement(req.params.id);
        const attendeesMap = new Map();
        for (const b of bookings) {
            if (b.userId && String(b.userId._id) !== String(req.user._id)) {
                attendeesMap.set(String(b.userId._id), b.userId);
            }
        }

        const myConnections = eng.connections.filter(
            c => String(c.fromUserId) === String(req.user._id) || String(c.toUserId) === String(req.user._id)
        );

        res.json({
            attendees: Array.from(attendeesMap.values()),
            connections: myConnections
        });
    } catch (error) {
        res.status(500).json({ error: 'Networking load failed' });
    }
});

router.post('/:id/connect', protect, async (req, res) => {
    try {
        const { userId } = req.body;
        if (!userId) return res.status(400).json({ error: 'Target userId required' });
        const eng = await getOrCreateEngagement(req.params.id);

        const existing = eng.connections.find(
            c => (String(c.fromUserId) === String(req.user._id) && String(c.toUserId) === String(userId)) ||
                 (String(c.toUserId) === String(req.user._id) && String(c.fromUserId) === String(userId))
        );
        if (!existing) {
            eng.connections.push({ fromUserId: req.user._id, toUserId: userId, status: 'pending' });
            await eng.save();
        }
        res.json({ connections: eng.connections });
    } catch (error) {
        res.status(500).json({ error: 'Connect failed' });
    }
});

router.post('/:id/connect/:cid/respond', protect, async (req, res) => {
    try {
        const { status } = req.body;
        if (!['accepted', 'declined'].includes(status)) return res.status(400).json({ error: 'Invalid status' });
        const eng = await getOrCreateEngagement(req.params.id);
        const conn = eng.connections.id(req.params.cid);
        if (!conn) return res.status(404).json({ error: 'Connection not found' });
        if (String(conn.toUserId) !== String(req.user._id)) return res.status(403).json({ error: 'Unauthorized' });

        conn.status = status;
        await eng.save();
        res.json({ connections: eng.connections });
    } catch (error) {
        res.status(500).json({ error: 'Response failed' });
    }
});

module.exports = router;
