
const Invite = require('../models/Invite');
const { computePricing } = require('../routes/ticketing');

exports.getAllInvites = async (req, res) => {
    try {
        const filters = {};
        if (req.query.category) {
            filters.category = req.query.category;
        }
        if (req.query.ticketPrice) {
            filters.ticketPrice = req.query.ticketPrice;
        }

        const invites = await Invite.find(filters);
        const enriched = invites.map(inv => {
            const obj = inv.toObject();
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
        const invite = await Invite.findById(req.params.id);
        if (!invite) {
            return res.status(404).json({ message: 'Invite not found' });
        }
        res.json(invite);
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
