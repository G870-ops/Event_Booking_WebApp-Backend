const express = require('express');
const router = express.Router();
const { registerUser, loginUser, verifyOTP } = require('../controllers/authController');
const { protect } = require('../middleware/auth');
const User = require('../models/User');

router.post('/register', registerUser);
router.post('/login', loginUser);
router.post('/verify-otp', verifyOTP);

router.get('/profile', protect, async (req, res) => {
    try {
        const user = await User.findById(req.user._id).select('-password');
        res.json(user);
    } catch (error) {
        res.status(500).json({ error: 'Failed to load profile' });
    }
});

router.put('/profile', protect, async (req, res) => {
    try {
        const { name, bio, company, roleTitle, interests } = req.body;
        const updates = {};
        if (typeof name === 'string' && name.trim()) updates.name = name.trim();
        if (typeof bio === 'string') updates.bio = bio.slice(0, 400);
        if (typeof company === 'string') updates.company = company.slice(0, 120);
        if (typeof roleTitle === 'string') updates.roleTitle = roleTitle.slice(0, 120);
        if (Array.isArray(interests)) updates.interests = interests.map(i => String(i).trim()).filter(Boolean).slice(0, 12);

        const user = await User.findByIdAndUpdate(req.user._id, updates, { new: true }).select('-password');
        res.json(user);
    } catch (error) {
        res.status(500).json({ error: 'Failed to update profile' });
    }
});

module.exports = router;