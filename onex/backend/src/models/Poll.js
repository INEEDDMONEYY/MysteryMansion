import mongoose from 'mongoose';

const pollSchema = new mongoose.Schema(
  {
    question: { type: String, required: true, trim: true, maxlength: 300 },
    options: {
      type: [{ type: String, trim: true, maxlength: 80 }],
      required: true,
      validate: {
        validator: (options) => options.length >= 2 && options.length <= 4,
        message: 'A poll must have between 2 and 4 options.',
      },
    },
    active: { type: Boolean, default: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

export default mongoose.model('Poll', pollSchema);
