const mongoose = require('mongoose');

const inviteSchema = new mongoose.Schema({
    title: {
        type: String,
        required: true
    },
    description: {
        type: String,
        required: true
    },
    date: {
        type: Date,
        required: true
    },
    location: {
        type: String,
        required: true
    },
    category: {
        type: String,
        required: true
    },
    totalSeats: {
        type: Number,
        required: true
    },
    availableSeats: {
        type: Number,
        required: true
    },
    ticketPrice: {
        type: Number,
        required: true
    },
    imageUrl: {
        type: String,
        required: true
    },
    backgroundType: {
        type: String,
        enum: ['default', 'image', 'video'],
        default: 'default'
    },
    backgroundImage: {
        type: String,
        default: ''
    },
    backgroundVideo: {
        type: String,
        default: ''
    },
    tiers: [{
        name: { type: String, required: true },
        price: { type: Number, default: 0 },
        capacity: { type: Number, default: 50 },
        sold: { type: Number, default: 0 },
        description: { type: String, default: '' },
        perks: [{ type: String }],
        active: { type: Boolean, default: true }
    }],
    pricing: {
        dynamicEnabled: { type: Boolean, default: false },
        minMultiplier: { type: Number, default: 0.85 },
        maxMultiplier: { type: Number, default: 1.5 },
        earlyBirdDays: { type: Number, default: 7 },
        earlyBirdDiscount: { type: Number, default: 15 },
        groupMinQty: { type: Number, default: 4 },
        groupDiscountPercent: { type: Number, default: 10 }
    },
    currency: {
        base: { type: String, default: 'INR' },
        supported: { type: [String], default: ['INR', 'USD', 'EUR'] }
    },
    policies: {
        waitlistEnabled: { type: Boolean, default: true },
        waitlistMax: { type: Number, default: 100 },
        holdMinutes: { type: Number, default: 15 },
        refundPolicy: {
            mode: { type: String, enum: ['tiered', 'full', 'none'], default: 'tiered' },
            cutoffHours: { type: Number, default: 24 },
            feePercent: { type: Number, default: 10 }
        }
    },
    virtual: {
        provider: { type: String, default: 'custom' },
        streamUrl: { type: String, default: '' },
        recordingUrl: { type: String, default: '' },
        breakoutRooms: { type: [String], default: [] }
    },
    venue: {
        mapType: { type: String, default: 'none' },
        mapImageUrl: { type: String, default: '' },
        zones: { type: [String], default: [] }
    },
    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    }
}, { timestamps: true });

module.exports = mongoose.model('Invite', inviteSchema);