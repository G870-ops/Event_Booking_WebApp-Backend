const express = require('express');
const router = express.Router();
const Booking = require('../models/Bookings');
const Invite = require('../models/Invite');
const Refund = require('../models/Refund');
const User = require('../models/User');
const { protect, admin } = require('../middleware/auth');

router.get('/overview', protect, admin, async (req, res) => {
    try {
        const [bookings, invites, refunds] = await Promise.all([
            Booking.find().populate('inviteId').populate('eventId'),
            Invite.find(),
            Refund.find()
        ]);

        const paidBookings = bookings.filter(b => b.paymentStatus === 'paid' && b.status !== 'refunded');
        const confirmedBookings = bookings.filter(b => b.status === 'confirmed');
        const checkedInBookings = bookings.filter(b => b.checkedIn);
        const gross = bookings.filter(b => b.paymentStatus === 'paid' || b.status === 'refunded').reduce((s, b) => s + (b.amount || 0), 0);
        const refundedAmt = refunds.filter(r => r.status === 'approved').reduce((s, r) => s + (r.amount || 0), 0);
        const net = Math.max(0, gross - refundedAmt);

        const total = bookings.length || 1;
        const confirmRate = Math.round((confirmedBookings.length / total) * 100);
        const attendanceRate = confirmedBookings.length ? Math.round((checkedInBookings.length / confirmedBookings.length) * 100) : 0;
        const avgOrderValue = paidBookings.length ? Math.round(net / paidBookings.length) : 0;

        const dayMap = {};
        for (const b of paidBookings) {
            const d = new Date(b.createdAt).toISOString().slice(0, 10);
            if (!dayMap[d]) dayMap[d] = { date: d, revenue: 0, bookings: 0 };
            dayMap[d].revenue += b.amount || 0;
            dayMap[d].bookings += 1;
        }
        const revenueByDay = Object.values(dayMap).sort((a, b) => a.date.localeCompare(b.date)).slice(-30);

        const channelMap = {};
        for (const b of paidBookings) {
            const ch = b.paymentMethod || 'free';
            if (!channelMap[ch]) channelMap[ch] = { channel: ch, revenue: 0, count: 0 };
            channelMap[ch].revenue += b.amount || 0;
            channelMap[ch].count += 1;
        }

        const uniqueAttendees = new Set(confirmedBookings.map(b => String(b.userId))).size;

        res.json({
            revenue: { gross, net, refunded: refundedAmt, avgOrderValue },
            bookings: { total: bookings.length, paid: paidBookings.length, confirmed: confirmedBookings.length, checkedIn: checkedInBookings.length },
            conversion: { confirmRate, attendanceRate, dropOff: Math.max(0, bookings.length - confirmedBookings.length) },
            engagement: { attendees: uniqueAttendees, events: invites.length },
            revenueByDay,
            byChannel: Object.values(channelMap),
            funnel: [
                { label: 'Initiated', value: bookings.length },
                { label: 'Paid', value: paidBookings.length },
                { label: 'Confirmed', value: confirmedBookings.length },
                { label: 'Checked In', value: checkedInBookings.length }
            ]
        });
    } catch (error) {
        res.status(500).json({ error: 'Analytics overview failed', details: error.message });
    }
});

router.get('/finance', protect, admin, async (req, res) => {
    try {
        const [bookings, refunds] = await Promise.all([
            Booking.find({ paymentStatus: 'paid' }).populate('inviteId').populate('eventId'),
            Refund.find()
        ]);

        const byCurrencyMap = {};
        const byCategoryMap = {};
        for (const b of bookings) {
            const cur = b.currency || 'INR';
            if (!byCurrencyMap[cur]) byCurrencyMap[cur] = { currency: cur, count: 0, revenue: 0 };
            byCurrencyMap[cur].count += 1;
            byCurrencyMap[cur].revenue += b.amount || 0;

            const cat = (b.inviteId || b.eventId)?.category || 'General';
            if (!byCategoryMap[cat]) byCategoryMap[cat] = { category: cat, revenue: 0 };
            byCategoryMap[cat].revenue += b.amount || 0;
        }

        const refundByStatus = {};
        for (const r of refunds) {
            if (!refundByStatus[r.status]) refundByStatus[r.status] = { status: r.status, count: 0, amount: 0, fees: 0 };
            refundByStatus[r.status].count += 1;
            refundByStatus[r.status].amount += r.amount || 0;
            refundByStatus[r.status].fees += r.fee || 0;
        }

        res.json({
            byCurrency: Object.values(byCurrencyMap),
            byCategory: Object.values(byCategoryMap),
            refunds: Object.values(refundByStatus)
        });
    } catch (error) {
        res.status(500).json({ error: 'Finance analytics failed' });
    }
});

router.get('/attendees', protect, admin, async (req, res) => {
    try {
        const [bookings, totalUsers] = await Promise.all([
            Booking.find()
                .populate('userId', 'name email')
                .populate('inviteId', 'title')
                .populate('eventId', 'title')
                .sort({ createdAt: -1 })
                .limit(200),
            User.countDocuments()
        ]);

        const rows = bookings.map(b => ({
            _id: b._id,
            attendee: b.userId?.name || 'Attendee',
            email: b.userId?.email || '',
            event: (b.inviteId || b.eventId)?.title || 'Deleted Event',
            tier: b.tierName || 'General',
            amount: b.amount || 0,
            status: b.status,
            checkedIn: b.checkedIn,
            nftToken: b.nft?.tokenId || ''
        }));
        res.json({ totalUsers, rows });
    } catch (error) {
        res.status(500).json({ error: 'Attendee register failed' });
    }
});

router.get('/event/:id', protect, admin, async (req, res) => {
    try {
        const invite = await Invite.findById(req.params.id);
        if (!invite) return res.status(404).json({ error: 'Event not found' });
        const bookings = await Booking.find({ $or: [{ inviteId: req.params.id }, { eventId: req.params.id }] });
        const confirmed = bookings.filter(b => b.status === 'confirmed');
        const checkedIn = confirmed.filter(b => b.checkedIn);
        const revenue = bookings.filter(b => b.paymentStatus === 'paid').reduce((s, b) => s + (b.amount || 0), 0);

        res.json({
            event: { _id: invite._id, title: invite.title, totalSeats: invite.totalSeats, availableSeats: invite.availableSeats },
            bookings: bookings.length,
            confirmed: confirmed.length,
            checkedIn: checkedIn.length,
            revenue
        });
    } catch (error) {
        res.status(500).json({ error: 'Event analytics failed' });
    }
});

module.exports = router;
