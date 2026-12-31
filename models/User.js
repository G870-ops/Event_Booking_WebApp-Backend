const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true
    },
    email: {
        type: String,
        required: false,
        sparse: true,
        unique: true
    },
    mobile: {
        type: String,
        required: false,
        sparse: true,
        unique: true
    },
    password: {
        type: String,
        required: true
    },
    role: {
        type: String,
        enum: ['user', 'admin'],
        default: 'user'
    },
    isVerified: {
        type: Boolean,
        default: false
    },
    bio: { type: String, default: '' },
    company: { type: String, default: '' },
    roleTitle: { type: String, default: '' },
    interests: { type: [String], default: [] }
});

module.exports = mongoose.model('User', userSchema);