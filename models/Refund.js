const mongoose = require('mongoose');

const refundSchema = new mongoose.Schema({
    bookingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Invite', required: true },
    amount: { type: Number, required: true },
    fee: { type: Number, default: 0 },
    reason: { type: String, default: '' },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    decidedAt: { type: Date }
}, { timestamps: true });

module.exports = mongoose.model('Refund', refundSchema);
