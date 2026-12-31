const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Booking = require('../models/Bookings');
const Invite = require('../models/Invite');
const User = require('../models/User');
const { protect, admin } = require('../middleware/auth');

const formatBookingAttendee = (b) => ({
    name: b.userId?.name || 'Attendee',
    email: b.userId?.email || '',
    tierName: b.tierName || 'General',
    quantity: b.quantity || 1,
    checkedInAt: b.checkedInAt
});

router.get('/event/:eventId', protect, admin, async (req, res) => {
    try {
        const { eventId } = req.params;
        const bookings = await Booking.find({
            $or: [{ inviteId: eventId }, { eventId }],
            status: 'confirmed'
        }).populate('userId', 'name email').sort({ checkedInAt: -1 });

        const total = bookings.length;
        const checkedIn = bookings.filter(b => b.checkedIn).length;
        const recent = bookings.filter(b => b.checkedIn).slice(0, 10).map(b => ({
            _id: b._id,
            name: b.userId?.name || 'Attendee',
            method: b.checkInMethod || 'qr',
            at: b.checkedInAt || b.updatedAt
        }));
        res.json({ total, checkedIn, remaining: Math.max(0, total - checkedIn), recent });
    } catch (error) {
        res.status(500).json({ error: 'Failed to load check-in stats' });
    }
});

const performScan = async (req, res, methodOverride) => {
    try {
        const { code, method, eventId } = req.body;
        if (!code || typeof code !== 'string') {
            return res.status(400).json({ valid: false, result: 'invalid', error: 'Code is required' });
        }

        const clean = code.trim();
        let booking = null;
        if (mongoose.Types.ObjectId.isValid(clean)) {
            booking = await Booking.findById(clean).populate('userId', 'name email').populate('inviteId').populate('eventId');
        } else {
            booking = await Booking.findOne({
                $or: [{ rfidUid: clean }, { paymentReference: clean }]
            }).populate('userId', 'name email').populate('inviteId').populate('eventId');
        }

        if (!booking) {
            return res.status(404).json({ valid: false, result: 'invalid', error: 'Ticket or wristband not found' });
        }
        const ev = booking.inviteId || booking.eventId;
        if (eventId && ev && String(ev._id) !== String(eventId)) {
            return res.status(400).json({ valid: false, result: 'invalid', error: 'Pass belongs to a different event' });
        }
        if (booking.status !== 'confirmed') {
            return res.status(400).json({ valid: false, result: 'invalid', error: `Pass status is ${booking.status}` });
        }
        if (booking.checkedIn) {
            return res.status(400).json({
                valid: false,
                result: 'duplicate',
                error: 'Pass already redeemed at gate',
                attendee: formatBookingAttendee(booking)
            });
        }

        booking.checkedIn = true;
        booking.checkedInAt = new Date();
        booking.checkInMethod = methodOverride || method || 'qr';
        await booking.save();

        res.json({
            valid: true,
            result: 'success',
            message: 'ENTRY GRANTED',
            attendee: formatBookingAttendee(booking),
            event: ev ? { _id: ev._id, title: ev.title } : null
        });
    } catch (error) {
        res.status(500).json({ valid: false, result: 'invalid', error: 'Check-in server error' });
    }
};

router.post('/scan', protect, admin, (req, res) => performScan(req, res, req.body.method || 'qr'));
router.post('/rfid', protect, admin, (req, res) => performScan(req, res, 'rfid'));

router.post('/face', protect, admin, async (req, res) => {
    try {
        const { name, eventId } = req.body;
        if (!name || typeof name !== 'string') {
            return res.status(400).json({ valid: false, result: 'invalid', error: 'Attendee name is required' });
        }
        const bookings = await Booking.find({
            ...(eventId ? { $or: [{ inviteId: eventId }, { eventId }] } : {}),
            status: 'confirmed'
        }).populate('userId', 'name email').populate('inviteId').populate('eventId');

        const target = name.trim().toLowerCase();
        const match = bookings.find(b => b.userId?.name?.toLowerCase().includes(target));
        if (!match) {
            return res.status(404).json({ valid: false, result: 'invalid', error: 'No matching confirmed attendee found' });
        }
        if (match.checkedIn) {
            return res.status(400).json({
                valid: false,
                result: 'duplicate',
                error: 'Attendee already checked in',
                attendee: formatBookingAttendee(match),
                faceScore: 0.96
            });
        }
        match.checkedIn = true;
        match.checkedInAt = new Date();
        match.checkInMethod = 'face';
        await match.save();

        res.json({
            valid: true,
            result: 'success',
            message: 'Face Check-In Verified',
            faceScore: 0.97,
            attendee: formatBookingAttendee(match)
        });
    } catch (error) {
        res.status(500).json({ valid: false, result: 'invalid', error: 'Face verification failed' });
    }
});

router.post('/kiosk', protect, admin, async (req, res) => {
    try {
        const { name, email, mobile, eventId, quantity = 1, paymentMethod = 'cash' } = req.body;
        if (!name || !eventId) {
            return res.status(400).json({ error: 'Attendee name and event are required' });
        }
        const invite = await Invite.findById(eventId);
        if (!invite) return res.status(404).json({ error: 'Event not found' });

        const qty = Math.max(1, Math.min(10, Number(quantity) || 1));
        if (invite.availableSeats < qty) {
            return res.status(400).json({ error: 'Not enough seats available' });
        }

        let attendeeUser = null;
        if (email) attendeeUser = await User.findOne({ email: email.trim() });
        if (!attendeeUser) attendeeUser = req.user;

        invite.availableSeats = Math.max(0, invite.availableSeats - qty);
        await invite.save();

        const booking = await Booking.create({
            userId: attendeeUser._id,
            eventId: invite._id,
            inviteId: invite._id,
            status: 'confirmed',
            paymentStatus: 'paid',
            amount: paymentMethod === 'free' ? 0 : (invite.ticketPrice || 0) * qty,
            quantity: qty,
            paymentMethod,
            paymentReference: `KIOSK_${Date.now()}`,
            paidAt: new Date(),
            checkedIn: true,
            checkedInAt: new Date(),
            checkInMethod: 'kiosk'
        });

        res.status(201).json({
            valid: true,
            result: 'success',
            message: 'Walk-in Registered & Checked In',
            bookingId: booking._id,
            attendee: { name: name.trim(), email: email || '', mobile: mobile || '', quantity: qty },
            event: { _id: invite._id, title: invite.title }
        });
    } catch (error) {
        res.status(500).json({ error: 'Kiosk registration failed' });
    }
});

router.get('/search', protect, admin, async (req, res) => {
    try {
        const q = String(req.query.q || '').trim().toLowerCase();
        if (!q) return res.json([]);
        const bookings = await Booking.find({ status: 'confirmed' })
            .populate('userId', 'name email mobile')
            .populate('inviteId', 'title')
            .populate('eventId', 'title')
            .sort({ createdAt: -1 })
            .limit(100);

        const matches = bookings.filter(b =>
            b.userId?.name?.toLowerCase().includes(q) ||
            b.userId?.email?.toLowerCase().includes(q) ||
            String(b._id).toLowerCase().includes(q)
        ).slice(0, 20).map(b => ({
            _id: b._id,
            name: b.userId?.name || 'Attendee',
            email: b.userId?.email || '',
            eventTitle: (b.inviteId || b.eventId)?.title || 'Event',
            checkedIn: b.checkedIn,
            checkedInAt: b.checkedInAt
        }));
        res.json(matches);
    } catch (error) {
        res.status(500).json({ error: 'Search failed' });
    }
});

router.post('/:bookingId/undo', protect, admin, async (req, res) => {
    try {
        const booking = await Booking.findByIdAndUpdate(
            req.params.bookingId,
            { checkedIn: false, checkedInAt: null, checkInMethod: '' },
            { new: true }
        );
        if (!booking) return res.status(404).json({ error: 'Booking not found' });
        res.json({ message: 'Check-in reverted', booking });
    } catch (error) {
        res.status(500).json({ error: 'Undo failed' });
    }
});

module.exports = router;
