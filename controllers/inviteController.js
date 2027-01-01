
const Invite = require('../models/Invite');
const { computePricing } = require('../routes/ticketing');

const BROKEN_IMAGE_MAP = {
    'photo-1547891654-e66ed7edd96c': 'https://images.unsplash.com/photo-1634017839464-5c339ebe3cb4?auto=format&fit=crop&q=80&w=800',
    'photo-1561059488-916d69792237': 'https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&q=80&w=800'
};

const fixInviteImage = (obj) => {
    if (!obj) return obj;
    const url = obj.imageUrl || '';
    for (const [broken, replacement] of Object.entries(BROKEN_IMAGE_MAP)) {
        if (url.includes(broken)) {
            obj.imageUrl = replacement;
            return obj;
        }
    }
    if (/digital canvas|crypto-art/i.test(obj.title || '') && !url) {
        obj.imageUrl = BROKEN_IMAGE_MAP['photo-1547891654-e66ed7edd96c'];
    } else if (/street art|mural/i.test(obj.title || '') && !url) {
        obj.imageUrl = BROKEN_IMAGE_MAP['photo-1561059488-916d69792237'];
    }
    return obj;
};

exports.getAllInvites = async (req, res) => {
    try {
        const filters = {};
        if (req.query.category) {
            filters.category = req.query.category;
        }
        if (req.query.ticketPrice) {
            filters.ticketPrice = req.query.ticketPrice;
        }

        const invites = await Invite.find(filters).lean();
        const enriched = invites.map(inv => {
            const obj = fixInviteImage({ ...inv });
            const { quote } = computePricing(inv, { quantity: 1 });
            obj.currentPrice = quote.unitPrice;
            obj.symbol = quote.symbol;
            obj.surge = quote.surge;
            obj.multiplier = quote.multiplier;
            obj.tiersCount = Array.isArray(inv.tiers) ? inv.tiers.length : 0;
            return obj;
        });
        res.json(enriched);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.getInviteById = async (req, res) => {
    try {
        const invite = await Invite.findById(req.params.id).lean();
        if (!invite) {
            return res.status(404).json({ message: 'Invite not found' });
        }
        res.json(fixInviteImage(invite));
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.createInvite = async (req, res) => {
    const { 
        title, 
        description, 
        date, 
        location, 
        category, 
        totalSeats, 
        ticketPrice, 
        imageUrl, 
        image,
        backgroundType,
        backgroundImage,
        backgroundVideo,
        tiers,
        pricing,
        currency,
        policies,
        virtual,
        venue
    } = req.body;
    try {
        const invite = await Invite.create({
            title,
            description,
            date,
            location,
            category,
            totalSeats,
            availableSeats: totalSeats,
            ticketPrice,
            imageUrl: image || imageUrl || "https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=800",
            backgroundType: backgroundType || (backgroundVideo ? 'video' : backgroundImage ? 'image' : 'default'),
            backgroundImage: backgroundImage || '',
            backgroundVideo: backgroundVideo || '',
            ...(Array.isArray(tiers) ? { tiers } : {}),
            ...(pricing ? { pricing } : {}),
            ...(currency ? { currency } : {}),
            ...(policies ? { policies } : {}),
            ...(virtual ? { virtual } : {}),
            ...(venue ? { venue } : {}),
            createdBy: req.user._id
        });
        res.status(201).json(invite);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.updateInvite = async (req, res) => {
    const { 
        title, 
        description, 
        date, 
        location, 
        category, 
        totalSeats, 
        ticketPrice, 
        imageUrl, 
        image,
        backgroundType,
        backgroundImage,
        backgroundVideo,
        tiers,
        pricing,
        currency,
        policies,
        virtual,
        venue
    } = req.body;
    try {
        const updateData = {};
        if (title !== undefined) updateData.title = title;
        if (description !== undefined) updateData.description = description;
        if (date !== undefined) updateData.date = date;
        if (location !== undefined) updateData.location = location;
        if (category !== undefined) updateData.category = category;
        if (totalSeats !== undefined) updateData.totalSeats = totalSeats;
        if (ticketPrice !== undefined) updateData.ticketPrice = ticketPrice;
        if (image !== undefined || imageUrl !== undefined) updateData.imageUrl = image || imageUrl;
        if (backgroundType !== undefined) updateData.backgroundType = backgroundType;
        if (backgroundImage !== undefined) updateData.backgroundImage = backgroundImage;
        if (backgroundVideo !== undefined) updateData.backgroundVideo = backgroundVideo;
        if (tiers !== undefined) updateData.tiers = tiers;
        if (pricing !== undefined) updateData.pricing = pricing;
        if (currency !== undefined) updateData.currency = currency;
        if (policies !== undefined) updateData.policies = policies;
        if (virtual !== undefined) updateData.virtual = virtual;
        if (venue !== undefined) updateData.venue = venue;

        const invite = await Invite.findByIdAndUpdate(req.params.id, updateData, { new: true });
        if (!invite) {
            return res.status(404).json({ message: 'Invite not found' });
        }
        res.json(invite);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.deleteInvite = async (req, res) => {
    try {
        const invite = await Invite.findByIdAndDelete(req.params.id);
        if (!invite) {
            return res.status(404).json({ message: 'Invite not found' });
        }
        res.json({ message: 'Invite deleted successfully' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}; 
