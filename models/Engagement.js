const mongoose = require('mongoose');

const engagementSchema = new mongoose.Schema({
    eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Invite', required: true, unique: true },
    polls: [{
        question: { type: String, required: true },
        options: [{
            text: { type: String, required: true },
            votes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
        }],
        createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        createdAt: { type: Date, default: Date.now }
    }],
    questions: [{
        userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        userName: { type: String, default: 'Attendee' },
        text: { type: String, required: true },
        anonymous: { type: Boolean, default: false },
        upvotes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
        answer: { type: String, default: '' },
        answeredAt: { type: Date },
        createdAt: { type: Date, default: Date.now }
    }],
    chat: [{
        userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        userName: { type: String, default: 'Attendee' },
        text: { type: String, required: true },
        createdAt: { type: Date, default: Date.now }
    }],
    seats: [{
        seatId: { type: String, required: true },
        zone: { type: String, default: '' },
        userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        userName: { type: String, default: '' }
    }],
    connections: [{
        fromUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        toUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        status: { type: String, enum: ['pending', 'accepted', 'declined'], default: 'pending' },
        createdAt: { type: Date, default: Date.now }
    }]
}, { timestamps: true });

module.exports = mongoose.model('Engagement', engagementSchema);
