const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Waitlist = require('../models/Waitlist');
const Invite = require('../models/Invite');
const Notification = require('../models/Notification');
const { protect, admin } = require('../middleware/auth');

router.get('/my', protect, async (req, res) => {
    try {
        const items = await Waitlist.find({ userId: req.user._id, status: { $in: ['waiting', 'promoted'] } })
            .populate('eventId')
            .sort({ createdAt: -1 });
        res.json(items);
    } catch (error) {
        res.status(500).json({ error: 'Failed to load waitlist' });
    }
});

router.get('/event/:id/status', protect, async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ error: 'Invalid event ID' });
        }
        const entry = await Waitlist.findOne({
            userId: req.user._id,
            eventId: req.params.id,
            status: { $in: ['waiting', 'promoted'] }
        });
        if (!entry) return res.json({ onWaitlist: false });
        res.json({
            onWaitlist: true,
            position: entry.position,
            status: entry.status,
            quantity: entry.quantity
        });
    } catch (error) {
        res.status(500).json({ error: 'Waitlist status error' });
    }
});

router.get('/event/:id', protect, admin, async (req, res) => {
    try {
        const items = await Waitlist.find({ eventId: req.params.id, status: { $in: ['waiting', 'promoted'] } })
            .populate('userId', 'name email mobile')
            .sort({ position: 1, createdAt: 1 });
        res.json(items);
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch event waitlist' });
    }
});

router.post('/event/:id/promote', protect, admin, async (req, res) => {
    try {
        const seats = Math.max(1, Number(req.body.seats) || 1);
        const waiting = await Waitlist.find({ eventId: req.params.id, status: 'waiting' })
            .sort({ position: 1, createdAt: 1 })
            .limit(seats);

        for (const entry of waiting) {
            entry.status = 'promoted';
            await entry.save();
            await Notification.create({
                userId: entry.userId,
                title: 'Waitlist Seat Promoted!',
                body: 'A seat has been held for you. Complete your booking before the hold expires.',
                type: 'waitlist'
            });
        }
        res.json({ promoted: waiting.length, message: `Promoted ${waiting.length} waitlisted attendee(s).` });
    } catch (error) {
        res.status(500).json({ error: 'Failed to promote waitlist' });
    }
});

router.post('/:id', protect, async (req, res) => {
    try {
        const invite = await Invite.findById(req.params.id);
        if (!invite) return res.status(404).json({ error: 'Event not found' });
        if (invite.policies && invite.policies.waitlistEnabled === false) {
            return res.status(400).json({ error: 'Waitlist is disabled for this event' });
        }

        const existing = await Waitlist.findOne({
            userId: req.user._id,
            eventId: req.params.id,
            status: { $in: ['waiting', 'promoted'] }
        });
        if (existing) {
            return res.json({ onWaitlist: true, position: existing.position, status: existing.status });
        }

        const count = await Waitlist.countDocuments({ eventId: req.params.id, status: { $in: ['waiting', 'promoted'] } });
        const maxCap = invite.policies?.waitlistMax || 100;
        if (count >= maxCap) {
            return res.status(400).json({ error: 'Waitlist is currently full' });
        }

        const entry = await Waitlist.create({
            userId: req.user._id,
            eventId: req.params.id,
            quantity: Math.max(1, Math.min(10, Number(req.body.quantity) || 1)),
            position: count + 1,
            status: 'waiting'
        });

        res.status(201).json({ onWaitlist: true, position: entry.position, status: entry.status });
    } catch (error) {
        res.status(500).json({ error: 'Failed to join waitlist' });
    }
});

router.delete('/:id', protect, async (req, res) => {
    try {
        await Waitlist.findOneAndUpdate(
            { userId: req.user._id, eventId: req.params.id, status: { $in: ['waiting', 'promoted'] } },
            { status: 'cancelled' }
        );
        res.json({ onWaitlist: false, message: 'Removed from waitlist' });
    } catch (error) {
        res.status(500).json({ error: 'Failed to leave waitlist' });
    }
});

module.exports = router;
