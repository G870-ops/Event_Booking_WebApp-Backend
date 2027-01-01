const express = require('express');
const router = express.Router();
const Notification = require('../models/Notification');
const Invite = require('../models/Invite');
const Booking = require('../models/Bookings');
const User = require('../models/User');
const { protect, admin } = require('../middleware/auth');

router.get('/notifications/my', protect, async (req, res) => {
    try {
        const items = await Notification.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(30);
        const unread = items.filter(i => !i.read).length;
        res.json({ items, unread });
    } catch (error) {
        res.status(500).json({ error: 'Failed to load notifications' });
    }
});

router.post('/notifications/read-all', protect, async (req, res) => {
    try {
        await Notification.updateMany({ userId: req.user._id, read: false }, { read: true });
        res.json({ message: 'All notifications marked read' });
    } catch (error) {
        res.status(500).json({ error: 'Failed to update notifications' });
    }
});

router.get('/calendar/invite/:id/links', protect, async (req, res) => {
    try {
        const invite = await Invite.findById(req.params.id);
        if (!invite) return res.status(404).json({ error: 'Event not found' });

        const start = new Date(invite.date || Date.now());
        const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
        const fmt = (d) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
        const title = encodeURIComponent(invite.title || 'INVITOR Event');
        const details = encodeURIComponent(invite.description || '');
        const location = encodeURIComponent(invite.location || '');

        const google = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${fmt(start)}/${fmt(end)}&details=${details}&location=${location}`;
        const outlook = `https://outlook.live.com/calendar/0/deeplink/compose?subject=${title}&startdt=${start.toISOString()}&enddt=${end.toISOString()}&body=${details}&location=${location}`;

        res.json({ google, outlook, title: invite.title });
    } catch (error) {
        res.status(500).json({ error: 'Failed to generate calendar links' });
    }
});

router.get('/calendar/booking/:id/ics', protect, async (req, res) => {
    try {
        const booking = await Booking.findById(req.params.id).populate('inviteId').populate('eventId');
        if (!booking) return res.status(404).json({ error: 'Booking not found' });
        if (String(booking.userId) !== String(req.user._id) && req.user.role !== 'admin') {
            return res.status(403).json({ error: 'Unauthorized' });
        }
        const invite = booking.inviteId || booking.eventId;
        const start = new Date(invite?.date || Date.now());
        const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
        const fmt = (d) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

        const ics = [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'PRODID:-//INVITOR//Gate Pass//EN',
            'BEGIN:VEVENT',
            `UID:${booking._id}@invitor`,
            `DTSTAMP:${fmt(new Date())}`,
            `DTSTART:${fmt(start)}`,
            `DTEND:${fmt(end)}`,
            `SUMMARY:${(invite?.title || 'INVITOR Event').replace(/\r?\n/g, ' ')}`,
            `LOCATION:${(invite?.location || '').replace(/\r?\n/g, ' ')}`,
            `DESCRIPTION:Ticket ID ${booking._id}`,
            'END:VEVENT',
            'END:VCALENDAR'
        ].join('\r\n');

        res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="invitor-pass-${booking._id}.ics"`);
        res.send(ics);
    } catch (error) {
        res.status(500).json({ error: 'Failed to generate .ics file' });
    }
});

router.get('/reminders/status', protect, admin, async (req, res) => {
    try {
        const upcoming = await Invite.countDocuments({ date: { $gte: new Date() } });
        res.json({ active: true, upcomingEvents: upcoming, lastRun: new Date().toISOString() });
    } catch (error) {
        res.status(500).json({ error: 'Status error' });
    }
});

router.post('/reminders/run', protect, admin, async (req, res) => {
    try {
        const bookings = await Booking.find({ status: 'confirmed' }).populate('inviteId').populate('eventId');
        let sent = 0;
        for (const b of bookings) {
            const ev = b.inviteId || b.eventId;
            if (!ev) continue;
            await Notification.create({
                userId: b.userId,
                title: `Reminder: ${ev.title}`,
                body: `Your pass is ready for ${ev.location} on ${new Date(ev.date).toLocaleDateString()}.`,
                type: 'reminder'
            });
            sent++;
        }
        res.json({ message: `Dispatched ${sent} event reminder(s).`, sent });
    } catch (error) {
        res.status(500).json({ error: 'Failed to run reminders' });
    }
});

router.post('/broadcast', protect, admin, async (req, res) => {
    try {
        const { title, body, subject, message, toAll } = req.body;
        const heading = String(title || subject || 'INVITOR Announcement').trim();
        const content = String(body || message || '').trim();
        if (!content) return res.status(400).json({ error: 'Message content is required' });

        const users = toAll ? await User.find({}, '_id') : [{ _id: req.user._id }];
        if (users.length > 0) {
            await Notification.insertMany(users.map(u => ({
                userId: u._id,
                title: heading,
                body: content,
                type: 'broadcast'
            })));
        }
        res.json({ message: `Broadcast sent to ${users.length} user(s).`, count: users.length });
    } catch (error) {
        res.status(500).json({ error: 'Broadcast failed' });
    }
});

module.exports = router;
