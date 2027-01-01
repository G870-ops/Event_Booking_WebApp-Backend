const nodemailer = require('nodemailer');
const dotenv = require('dotenv');

dotenv.config();

const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    },
    tls: {
        rejectUnauthorized: false
    }
});

const sendbookingEmail = async (userEmail, userName, eventInfo) => {
    try {
        const info = typeof eventInfo === 'string'
            ? { title: eventInfo }
            : (eventInfo || {});
        const inviteTitle = info.title || 'INVITOR Event';
        const bookingId = info.bookingId ? String(info.bookingId) : '';
        const dateStr = info.date ? new Date(info.date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : 'TBA';
        const locationStr = info.location || 'Venue Confirmed';
        const seatsStr = info.seats || 'General Admission';
        const amountStr = Number(info.amount || 0) === 0 ? 'FREE PASS' : `₹${info.amount}`;
        const qrData = encodeURIComponent(bookingId ? `INVITOR_GATEPASS_${bookingId}` : `INVITOR_${inviteTitle}`);
        const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${qrData}`;

        const mailOptions = {
            from: process.env.EMAIL_USER,
            to: userEmail,
            subject: `Your INVITOR Pass: ${inviteTitle}`,
            html: `
                <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; background: #0b0f19; color: #f8fafc; border-radius: 16px; overflow: hidden; border: 1px solid #1e293b;">
                    <div style="background: linear-gradient(135deg, #4f46e5, #7c3aed); padding: 24px; text-align: center;">
                        <p style="margin: 0; font-size: 11px; letter-spacing: 3px; text-transform: uppercase; color: #e0e7ff;">INVITOR OFFICIAL GATE PASS</p>
                        <h1 style="margin: 8px 0 0; font-size: 22px; color: #ffffff;">${inviteTitle}</h1>
                    </div>
                    <div style="padding: 24px;">
                        <p style="margin: 0 0 16px; color: #cbd5e1; font-size: 14px;">Hello <strong>${userName}</strong>, your pass is confirmed and ready for gate scan.</p>
                        <div style="background: #111827; border: 1px solid #1f2937; border-radius: 12px; padding: 16px; font-size: 13px; line-height: 1.7;">
                            <div><span style="color: #94a3b8;">Date:</span> <strong>${dateStr}</strong></div>
                            <div><span style="color: #94a3b8;">Venue:</span> <strong>${locationStr}</strong></div>
                            <div><span style="color: #94a3b8;">Seats / Tier:</span> <strong>${seatsStr}</strong></div>
                            <div><span style="color: #94a3b8;">Amount Paid:</span> <strong style="color: #34d399;">${amountStr}</strong></div>
                            ${bookingId ? `<div><span style="color: #94a3b8;">Ticket ID:</span> <code style="color: #818cf8;">${bookingId}</code></div>` : ''}
                        </div>
                        <div style="text-align: center; margin-top: 20px;">
                            <div style="display: inline-block; background: #ffffff; padding: 10px; border-radius: 12px;">
                                <img src="${qrUrl}" alt="Gate Pass QR Code" width="150" height="150" style="display: block;" />
                            </div>
                            <p style="margin: 10px 0 0; font-size: 11px; color: #94a3b8;">Present this QR code at the venue gate for instant check-in.</p>
                        </div>
                    </div>
                </div>
            `
        };
        await transporter.sendMail(mailOptions);
        console.log('Email ticket sent successfully to', userEmail);
    } catch (error) {
        console.error('Error sending email : ', error);
    }
};

const sendOTPEmail = async (userEmail, otp, type) => {
    try {
        const title = type === 'account_verification' ? 'Verify your Invitor Account' : 'Invitor Booking verification';
        const msg = type === 'account_verification' ? 'Please use the following OTP to verify your new Invitor account:' : 'Please use the following OTP to verify and confirm your booking invitation:';

        const mailOptions = {
            from: process.env.EMAIL_USER,
            to: userEmail,
            subject: title,
            html: `
            <div style="font-family: Arial, sans-serif; text-align: center; padding: 20px;">
                <h2 style="color: #111;">${title}</h2>
                <p style="color: #555; font-size: 16px;">${msg}</p>
                <div style="margin: 20px auto; padding: 15px; font-size: 24px; font-weight: bold; background: #f4f4f4; width: max-content; letter-spacing: 5px;">
                ${otp}
                </div>
                <p style="color: #999; font-size: 12px;">This OTP will expire in 5 minutes. If you did not request this, please ignore this email.</p>
            </div>
            `
        };
        await transporter.sendMail(mailOptions);
        // FIXED: Changed single quotes to backticks so template string evaluates correctly
        console.log(`OTP sent to ${userEmail} for ${type}`); 
    } catch (error) {
        console.error('Error sending OTP email : ', error);
    }
};

// FIXED: Cleaned up export mismatch to ensure both functions export reliably
module.exports = {
    sendbookingEmail,
    sendOTPEmail
};