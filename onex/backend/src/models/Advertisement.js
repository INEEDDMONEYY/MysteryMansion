import mongoose from 'mongoose';

const advertisementSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    placement: { type: String, required: true, enum: ['header', 'sidebar'] },
    size: {
      type: String,
      required: true,
      enum: [
        'leaderboard',
        'large_leaderboard',
        'billboard',
        'banner',
        'medium_rectangle',
        'large_rectangle',
        'half_page',
        'wide_skyscraper',
        'skyscraper',
      ],
    },
    imageUrl: { type: String, required: true, trim: true },
    imagePublicId: { type: String, default: '' },
    clickUrl: { type: String, required: true, trim: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

advertisementSchema.index({ placement: 1, isActive: 1 });

export default mongoose.model('Advertisement', advertisementSchema);
