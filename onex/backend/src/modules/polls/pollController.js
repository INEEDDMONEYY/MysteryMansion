import mongoose from 'mongoose';
import Poll from '../../models/Poll.js';
import PollVote from '../../models/PollVote.js';

function validatePoll(questionValue, optionsValue) {
  const question = typeof questionValue === 'string' ? questionValue.trim() : '';
  const options = Array.isArray(optionsValue)
    ? optionsValue.map((option) => (typeof option === 'string' ? option.trim() : ''))
    : [];
  if (!question || question.length > 300) {
    return { error: 'Poll question is required and must be 300 characters or fewer.' };
  }
  if (options.some((option) => !option || option.length > 80)) {
    return { error: 'Each poll option is required and must be 80 characters or fewer.' };
  }
  if (options.length < 2 || options.length > 4) {
    return { error: 'A poll must have between 2 and 4 options.' };
  }
  if (new Set(options.map((option) => option.toLowerCase())).size !== options.length) {
    return { error: 'Poll options must be unique.' };
  }
  return { poll: { question, options } };
}

async function getPollResults(pollId, optionCount) {
  const groupedVotes = await PollVote.aggregate([
    { $match: { pollId } },
    { $group: { _id: '$optionIndex', count: { $sum: 1 } } },
  ]);
  const voteCounts = Array(optionCount).fill(0);
  groupedVotes.forEach(({ _id, count }) => {
    if (Number.isInteger(_id) && _id >= 0 && _id < optionCount) voteCounts[_id] = count;
  });
  return { voteCounts, totalVotes: voteCounts.reduce((sum, count) => sum + count, 0) };
}

async function attachAdminResults(polls) {
  if (!polls.length) return polls;
  const pollIds = polls.map((poll) => poll._id);
  const groupedVotes = await PollVote.aggregate([
    { $match: { pollId: { $in: pollIds } } },
    { $group: { _id: { pollId: '$pollId', optionIndex: '$optionIndex' }, count: { $sum: 1 } } },
  ]);
  const countsByPoll = new Map();
  groupedVotes.forEach(({ _id, count }) => {
    const key = String(_id.pollId);
    if (!countsByPoll.has(key)) countsByPoll.set(key, new Map());
    countsByPoll.get(key).set(_id.optionIndex, count);
  });

  return polls.map((poll) => {
    const result = poll.toObject();
    const counts = countsByPoll.get(String(poll._id)) || new Map();
    result.voteCounts = result.options.map((_, index) => counts.get(index) || 0);
    result.totalVotes = result.voteCounts.reduce((sum, count) => sum + count, 0);
    return result;
  });
}

export const getActivePolls = async (req, res) => {
  try {
    const polls = await Poll.find({ active: true }).select('question options').sort({ createdAt: -1 });
    const pollIds = polls.map((poll) => poll._id);
    const viewerVotes = req.user?._id && pollIds.length
      ? await PollVote.find({ pollId: { $in: pollIds }, userId: req.user._id })
        .select('pollId optionIndex')
        .lean()
      : [];
    const voteByPoll = new Map(viewerVotes.map((vote) => [String(vote.pollId), vote.optionIndex]));
    const votedPollIds = viewerVotes.map((vote) => vote.pollId);
    const groupedVotes = votedPollIds.length
      ? await PollVote.aggregate([
        { $match: { pollId: { $in: votedPollIds } } },
        { $group: { _id: { pollId: '$pollId', optionIndex: '$optionIndex' }, count: { $sum: 1 } } },
      ])
      : [];
    const countsByPoll = new Map();
    groupedVotes.forEach(({ _id, count }) => {
      const key = String(_id.pollId);
      if (!countsByPoll.has(key)) countsByPoll.set(key, new Map());
      countsByPoll.get(key).set(_id.optionIndex, count);
    });

    const data = polls.map((poll) => {
      const result = poll.toObject();
      const key = String(poll._id);
      result.canVote = Boolean(req.user?._id);
      const selectedOption = voteByPoll.get(key);
      if (selectedOption !== undefined) {
        const counts = countsByPoll.get(key) || new Map();
        result.selectedOption = selectedOption;
        result.voteCounts = result.options.map((_, index) => counts.get(index) || 0);
        result.totalVotes = result.voteCounts.reduce((sum, count) => sum + count, 0);
      }
      return result;
    });
    return res.json({ success: true, data });
  } catch (error) {
    console.error('[Polls] Failed to fetch active polls:', error);
    return res.status(500).json({ success: false, error: 'Failed to fetch polls' });
  }
};

export const getAdminPolls = async (_req, res) => {
  try {
    const polls = await Poll.find().sort({ createdAt: -1 });
    const data = await attachAdminResults(polls);
    return res.json({ success: true, data });
  } catch (error) {
    console.error('[Polls] Failed to fetch polls:', error);
    return res.status(500).json({ success: false, error: 'Failed to fetch polls' });
  }
};

export const createPoll = async (req, res) => {
  try {
    const validation = validatePoll(req.body?.question, req.body?.options);
    if (validation.error) {
      return res.status(400).json({ success: false, error: validation.error });
    }
    const poll = await Poll.create({
      ...validation.poll,
      createdBy: req.user?._id || null,
    });
    return res.status(201).json({ success: true, data: poll });
  } catch (error) {
    console.error('[Polls] Failed to create poll:', error);
    return res.status(500).json({ success: false, error: 'Failed to create poll' });
  }
};

export const voteInPoll = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid poll id.' });
    }
    const poll = await Poll.findOne({ _id: req.params.id, active: true }).select('options');
    if (!poll) return res.status(404).json({ success: false, error: 'Active poll not found.' });

    const { optionIndex } = req.body || {};
    if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex >= poll.options.length) {
      return res.status(400).json({ success: false, error: 'Select a valid poll option.' });
    }

    const voteKey = { pollId: poll._id, userId: req.user._id };
    const existingVote = await PollVote.findOne(voteKey).select('optionIndex').lean();
    if (existingVote) {
      return res.status(409).json({ success: false, error: 'You have already voted in this poll.' });
    }

    try {
      await PollVote.create({ ...voteKey, optionIndex });
    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({ success: false, error: 'You have already voted in this poll.' });
      }
      throw error;
    }

    const results = await getPollResults(poll._id, poll.options.length);
    return res.json({ success: true, data: { canVote: true, selectedOption: optionIndex, ...results } });
  } catch (error) {
    console.error('[Polls] Failed to save vote:', error);
    return res.status(500).json({ success: false, error: 'Failed to save poll vote.' });
  }
};

export const togglePoll = async (req, res) => {
  try {
    const poll = await Poll.findById(req.params.id);
    if (!poll) return res.status(404).json({ success: false, error: 'Poll not found.' });
    poll.active = !poll.active;
    await poll.save();
    return res.json({ success: true, data: poll });
  } catch (error) {
    console.error('[Polls] Failed to toggle poll:', error);
    return res.status(500).json({ success: false, error: 'Failed to toggle poll' });
  }
};

export const deletePoll = async (req, res) => {
  try {
    await Poll.findByIdAndDelete(req.params.id);
    await PollVote.deleteMany({ pollId: req.params.id });
    return res.json({ success: true });
  } catch (error) {
    console.error('[Polls] Failed to delete poll:', error);
    return res.status(500).json({ success: false, error: 'Failed to delete poll' });
  }
};
