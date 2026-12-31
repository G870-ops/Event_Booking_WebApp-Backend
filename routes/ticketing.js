const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Invite = require('../models/Invite');
const Booking = require('../models/Bookings');
const { protect } = require('../middleware/auth');

const CURRENCIES = [
    { code: 'INR', symbol: '₹', rate: 1 },
    { code: 'USD', symbol: '$', rate: 0.012 },
    { code: 'EUR', symbol: '€', rate: 0.011 },
    { code: 'GBP', symbol: '£', rate: 0.0095 }
];

const computePricing = (invite, { tierId, quantity = 1, currency } = {}) => {
    const qty = Math.max(1, Math.min(20, Number(quantity) || 1));
    const baseCode = invite.currency?.base || 'INR';
    const targetCode = currency || baseCode;
    const currObj = CURRENCIES.find(c => c.code === targetCode) || CURRENCIES[0];
    const baseObj = CURRENCIES.find(c => c.code === baseCode) || CURRENCIES[0];
    const fx = currObj.rate / baseObj.rate;

    let unitBase = Number(invite.ticketPrice || 0);
    let tierName = '';
    let tierRemaining = invite.availableSeats;

    if (tierId && Array.isArray(invite.tiers)) {
        const tier = invite.tiers.find(t => String(t._id) === String(tierId));
        if (tier) {
            unitBase = Number(tier.price || 0);
            tierName = tier.name;
            tierRemaining = Math.max(0, Number(tier.capacity || 0) - Number(tier.sold || 0));
        }
    }

    let multiplier = 1;
    let surge = false;
    let savedVsBase = false;
    const demandRatio = invite.totalSeats > 0 ? (invite.totalSeats - invite.availableSeats) / invite.totalSeats : 0;

    if (invite.pricing?.dynamicEnabled && unitBase > 0) {
        if (demandRatio >= 0.7) {
            multiplier = Math.min(invite.pricing.maxMultiplier || 1.5, 1 + (demandRatio - 0.7) * 1.2);
            surge = multiplier > 1;
        } else if (invite.date) {
            const daysLeft = (new Date(invite.date).getTime() - Date.now()) / (1000 * 60 * 60 * 24);
            if (daysLeft >= (invite.pricing.earlyBirdDays || 7)) {
                multiplier = Math.max(invite.pricing.minMultiplier || 0.85, 1 - (invite.pricing.earlyBirdDiscount || 15) / 100);
                savedVsBase = multiplier < 1;
            }
        }
    }

    const unitPrice = Math.round(unitBase * multiplier * fx * 100) / 100;
    let subtotal = unitPrice * qty;
    let groupDiscount = { applied: false, percent: 0, amount: 0 };

    const minGrp = Number(invite.pricing?.groupMinQty || 0);
    const grpPct = Number(invite.pricing?.groupDiscountPercent || 0);
    if (minGrp > 1 && grpPct > 0 && qty >= minGrp && subtotal > 0) {
        const discAmt = Math.round(subtotal * (grpPct / 100) * 100) / 100;
        subtotal = Math.max(0, Math.round((subtotal - discAmt) * 100) / 100);
        groupDiscount = { applied: true, percent: grpPct, amount: discAmt };
    }

    const tiers = (invite.tiers || []).map(t => ({
        _id: t._id,
        name: t.name,
        price: Math.round(Number(t.price || 0) * fx * 100) / 100,
        capacity: t.capacity,
        sold: t.sold || 0,
        remaining: Math.max(0, Number(t.capacity || 0) - Number(t.sold || 0)),
        description: t.description || '',
        perks: t.perks || [],
        active: t.active !== false
    }));

    return {
        tiers,
        refundPolicy: invite.policies?.refundPolicy || { mode: 'tiered', cutoffHours: 24, feePercent: 10 },
        quote: {
            currency: currObj.code,
            symbol: currObj.symbol,
            quantity: qty,
            maxQty: Math.min(10, Math.max(1, tierRemaining)),
            unitPrice,
            total: subtotal,
            tierName,
            tierRemaining,
            multiplier,
            surge,
            savedVsBase,
            demandRatio: Number(demandRatio.toFixed(2)),
            groupDiscount
        }
    };
};

router.get('/currencies', (req, res) => {
    res.json(CURRENCIES);
});

router.get('/invites/:id/pricing', async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ error: 'Invalid invite ID' });
        }
        const invite = await Invite.findById(req.params.id);
        if (!invite) return res.status(404).json({ error: 'Invite not found' });

        const data = computePricing(invite, {
            tierId: req.query.tierId,
            quantity: req.query.quantity,
            currency: req.query.currency
        });
        res.json(data);
    } catch (error) {
        res.status(500).json({ error: 'Failed to compute pricing', details: error.message });
    }
});

router.get('/tickets/:id/verify', protect, async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ valid: false, error: 'Invalid ticket ID' });
        }
        const booking = await Booking.findById(req.params.id)
            .populate('userId', 'name email')
            .populate('inviteId')
            .populate('eventId');
        if (!booking) return res.status(404).json({ valid: false, error: 'Ticket not found' });

        const isOwner = booking.userId && String(booking.userId._id || booking.userId) === String(req.user._id);
        if (!isOwner && req.user.role !== 'admin') {
            return res.status(403).json({ valid: false, error: 'Unauthorized' });
        }

        const event = booking.inviteId || booking.eventId;
        res.json({
            valid: booking.status === 'confirmed',
            status: booking.status,
            paymentStatus: booking.paymentStatus,
            checkedIn: booking.checkedIn,
            checkedInAt: booking.checkedInAt,
            attendee: booking.userId?.name || 'Attendee',
            eventTitle: event?.title || 'Event',
            quantity: booking.quantity || 1,
            tierName: booking.tierName || 'General'
        });
    } catch (error) {
        res.status(500).json({ valid: false, error: 'Verification error' });
    }
});

module.exports = router;
module.exports.computePricing = computePricing;
