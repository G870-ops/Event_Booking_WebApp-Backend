const express = require('express');
const router = express.Router();

const { protect, admin } = require('../middleware/auth');
const {
    bookInvite,
    sendBookingOTP,
    getMyBookings,
    confirmBooking,
    cancelBooking,
    checkInGatePass,
    processBookingPayment,
    getPaymentSettings,
    updatePaymentSettings
} = require('../controllers/bookingController');

router.get('/payment-settings', getPaymentSettings);
router.put('/payment-settings', protect, admin, updatePaymentSettings);
router.post('/', protect, bookInvite);
router.post('/send-otp', protect, sendBookingOTP);
router.post('/:id/pay', protect, processBookingPayment);
router.get('/my', protect, getMyBookings);
router.put('/verify-gatepass', protect, admin, checkInGatePass);
router.put('/:id/confirm', protect, admin, confirmBooking);
router.delete('/:id', protect, cancelBooking);

module.exports = router;