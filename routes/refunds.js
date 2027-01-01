const express = require('express');
const router = express.Router();
const Refund = require('../models/Refund');
const Booking = require('../models/Bookings');
const Invite = require('../models/Invite');
const Notification = require('../models/Notification');
const { protect, admin } = require('../middleware/auth');

const computeRefundQuote = (booking, invite) => {
    const policy = invite?.policies?.refundPolicy || { mode: 'tiered', cutoffHours: 24, feePercent: 10 };
    const paidAmount = Number(booking.amount || 0);
    if (booking.paymentStatus !== 'paid' || paidAmount <= 0) {
        return { eligible: false, reason: 'Only paid bookings are eligible for monetary refund.', amount: 0, fee: 0, policy };
    }
    if (policy.mode === 'none') {
        return { eligible: false, reason: 'This event has a no-refund policy.', amount: 0, fee: paidAmount, policy };
    }
    let fee = 0;
    if (policy.mode === 'tiered') {
        const hoursUntil = invite?.date ? (new Date(invite.date).getTime() - Date.now()) / (1000 * 60 * 60) : 999;
        if (hoursUntil < (policy.cutoffHours || 24)) {
            fee = Math.round(paidAmount * ((policy.feePercent || 10) / 100));
        }
    }
    return {
        eligible: true,
        amount: Math.max(0, paidAmount - fee),
        fee,
        policy
    };
};

router.get('/my', protect, async (req, res) => {
    try {
        const items = await Refund.find({ userId: req.user._id }).sort({ createdAt: -1 });
        res.json(items);
    } catch (error) {
        res.status(500).json({ error: 'Failed to load your refunds' });
    }
});

router.get('/', protect, admin, async (req, res) => {
    try {
        const items = await Refund.find()
            .populate('userId', 'name email')
            .populate('eventId', 'title date')
            .sort({ createdAt: -1 });
        const approvedAmount = items.filter(i => i.status === 'approved').reduce((s, i) => s + i.amount, 0);
        const feesRetained = items.filter(i => i.status === 'approved').reduce((s, i) => s + (i.fee || 0), 0);
        const totals = {
            count: items.length,
            pending: items.filter(i => i.status === 'pending').length,
            amount: approvedAmount,
            fees: feesRetained,
            approvedAmount,
            feesRetained
        };
        const formatted = items.map(i => ({
            ...i.toObject(),
            feeAmount: i.fee || 0
        }));
        res.json({ refunds: formatted, items: formatted, totals });
    } catch (error) {
        res.status(500).json({ error: 'Failed to load refunds' });
    }
});

router.get('/quote/:bookingId', protect, async (req, res) => {
    try {
        const booking = await Booking.findById(req.params.bookingId).populate('inviteId').populate('eventId');
        if (!booking) return res.status(404).json({ error: 'Booking not found' });
        if (String(booking.userId) !== String(req.user._id) && req.user.role !== 'admin') {
            return res.status(403).json({ error: 'Unauthorized' });
        }
        const invite = booking.inviteId || booking.eventId;
        const open = await Refund.findOne({ bookingId: booking._id, status: 'pending' });
        const quote = computeRefundQuote(booking, invite);
        res.json({ ...quote, hasOpenRefund: Boolean(open) });
    } catch (error) {
        res.status(500).json({ error: 'Failed to compute refund quote' });
    }
});

router.post('/:bookingId', protect, async (req, res) => {
    try {
        const booking = await Booking.findById(req.params.bookingId).populate('inviteId').populate('eventId');
        if (!booking) return res.status(404).json({ error: 'Booking not found' });
        if (String(booking.userId) !== String(req.user._id) && req.user.role !== 'admin') {
            return res.status(403).json({ error: 'Unauthorized' });
        }
        const existing = await Refund.findOne({ bookingId: booking._id, status: 'pending' });
        if (existing) return res.status(400).json({ error: 'A refund request is already open for this booking' });

        const invite = booking.inviteId || booking.eventId;
        const quote = computeRefundQuote(booking, invite);
        if (!quote.eligible) return res.status(400).json({ error: quote.reason });

        const refund = await Refund.create({
            bookingId: booking._id,
            userId: req.user._id,
            eventId: invite._id,
            amount: quote.amount,
            fee: quote.fee,
            reason: String(req.body.reason || '').slice(0, 500)
        });
        res.status(201).json({ message: 'Refund request submitted', refund });
    } catch (error) {
        res.status(500).json({ error: 'Failed to submit refund request' });
    }
});

router.put('/:id', protect, admin, async (req, res) => {
    try {
        const raw = String(req.body.decision || '').toLowerCase();
        const decision = raw === 'approve' || raw === 'approved'
            ? 'approved'
            : (raw === 'reject' || raw === 'rejected' ? 'rejected' : '');
        if (!decision) {
            return res.status(400).json({ error: 'Invalid decision' });
        }
        const refund = await Refund.findById(req.params.id);
        if (!refund) return res.status(404).json({ error: 'Refund not found' });
        if (refund.status !== 'pending') return res.status(400).json({ error: 'Refund already processed' });

        refund.status = decision;
        refund.decidedAt = new Date();
        await refund.save();

        if (decision === 'approved') {
            const booking = await Booking.findById(refund.bookingId);
            if (booking) {
                const wasConfirmed = booking.status === 'confirmed';
                booking.status = 'refunded';
                booking.paymentStatus = 'refunded';
                await booking.save();

                if (wasConfirmed) {
                    await Invite.findByIdAndUpdate(refund.eventId, {
                        $inc: { availableSeats: booking.quantity || 1 }
                    });
                }
            }
        }

        await Notification.create({
            userId: refund.userId,
            title: `Refund ${decision === 'approved' ? 'Approved' : 'Declined'}`,
            body: decision === 'approved'
                ? `Your refund of ₹${refund.amount} has been approved.`
                : 'Your refund request was declined by the organizer.',
            type: 'refund'
        });

        res.json({ message: `Refund ${decision}`, refund });
    } catch (error) {
        res.status(500).json({ error: 'Failed to process refund decision' });
    }
});

module.exports = router;
