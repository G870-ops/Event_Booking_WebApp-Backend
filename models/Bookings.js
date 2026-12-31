const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Invite' }, // Added back for backward compatibility with old data
    inviteId: { type: mongoose.Schema.Types.ObjectId, ref: 'Invite' },
    status: { type: String, enum: ['pending', 'confirmed', 'cancelled', 'refunded'], default: 'confirmed' },
    paymentStatus: { type: String, enum: ['paid', 'unpaid', 'refunded', 'pending', 'not_paid'], default: 'not_paid' },
    amount: { type: Number, default: 0 },
    quantity: { type: Number, default: 1 },
    tierId: { type: String, default: '' },
    tierName: { type: String, default: '' },
    currency: { type: String, default: 'INR' },
    paymentMethod: { type: String, default: '' },
    paymentReference: { type: String, default: '' },
    upiId: { type: String, default: '' },
    paidAt: { type: Date },
    checkedIn: { type: Boolean, default: false },
    checkedInAt: { type: Date },
    checkInMethod: { type: String, default: '' },
    rfidUid: { type: String, default: '' },
    seatId: { type: String, default: '' },
    seatZone: { type: String, default: '' },
    nft: {
        tokenId: { type: String, default: '' },
        contract: { type: String, default: '' }
    }
}, { timestamps: true });

module.exports = mongoose.model('Booking', bookingSchema);
