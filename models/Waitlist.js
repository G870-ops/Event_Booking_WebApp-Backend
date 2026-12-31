const mongoose = require('mongoose');

const waitlistSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Invite', required: true },
    quantity: { type: Number, default: 1 },
    position: { type: Number, default: 1 },
    status: { type: String, enum: ['waiting', 'promoted', 'converted', 'cancelled'], default: 'waiting' }
}, { timestamps: true });

module.exports = mongoose.model('Waitlist', waitlistSchema);
