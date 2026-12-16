import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import Banner from '../src/models/Banner.js';
import Poll from '../src/models/Poll.js';
import PollVote from '../src/models/PollVote.js';
import User from '../src/models/User.js';
import {
  createPoll,
  getActivePolls,
  getAdminPolls,
  voteInPoll,
} from '../src/modules/polls/pollController.js';

let mongoServer;

const makeResponse = () => ({
  statusCode: 200,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create({ instance: { launchTimeout: 30000 } });
  await mongoose.connect(mongoServer.getUri());
  await PollVote.init();
}, 30000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

beforeEach(async () => {
  await Promise.all([
    Poll.deleteMany({}),
    PollVote.deleteMany({}),
    User.deleteMany({}),
  ]);
});

test('creates standalone polls with 2 to 4 unique options', async () => {
  const invalidOptions = [
    ['Yes', 'No', 'Maybe', 'Later', 'Never'],
    ['Yes', 'yes'],
  ];
  for (const options of invalidOptions) {
    const invalidResponse = makeResponse();
    await createPoll({ body: { question: 'Choose', options }, user: {} }, invalidResponse);
    expect(invalidResponse.statusCode).toBe(400);
  }
  expect(await Poll.countDocuments()).toBe(0);

  const validResponse = makeResponse();
  await createPoll({
    body: { question: 'Choose', options: ['Yes', 'No', 'Maybe', 'Later'] },
    user: {},
  }, validResponse);
  expect(validResponse.statusCode).toBe(201);
  expect(validResponse.body.data.options).toEqual(['Yes', 'No', 'Maybe', 'Later']);
  expect(await Banner.countDocuments()).toBe(0);
});

test('prevents a signed-in user from changing their vote', async () => {
  const [firstUser, secondUser] = await User.create([
    { username: 'first-voter', password: 'password123' },
    { username: 'second-voter', password: 'password123' },
  ]);
  const poll = await Poll.create({ question: 'Choose', options: ['Yes', 'No', 'Maybe'] });
  const firstVoteResponse = makeResponse();

  await voteInPoll({
    params: { id: String(poll._id) },
    body: { optionIndex: 0 },
    user: { _id: firstUser._id },
  }, firstVoteResponse);
  expect(firstVoteResponse.statusCode).toBe(200);
  expect(firstVoteResponse.body.data.voteCounts).toEqual([1, 0, 0]);

  const secondVoteResponse = makeResponse();
  await voteInPoll({
    params: { id: String(poll._id) },
    body: { optionIndex: 1 },
    user: { _id: secondUser._id },
  }, secondVoteResponse);

  const changedVoteResponse = makeResponse();
  await voteInPoll({
    params: { id: String(poll._id) },
    body: { optionIndex: 2 },
    user: { _id: firstUser._id },
  }, changedVoteResponse);
  expect(changedVoteResponse.statusCode).toBe(409);
  expect(changedVoteResponse.body.error).toMatch(/already voted/i);
  expect(await PollVote.findOne({ pollId: poll._id, userId: firstUser._id }).lean())
    .toMatchObject({ optionIndex: 0 });
  expect(await PollVote.countDocuments({ pollId: poll._id })).toBe(2);
  const adminResponse = makeResponse();
  await getAdminPolls({}, adminResponse);
  expect(adminResponse.body.data[0]).toMatchObject({
    voteCounts: [1, 1, 0],
    totalVotes: 2,
  });
});

test('reveals poll results after voting and provides totals to admins', async () => {
  const [voter, otherUser] = await User.create([
    { username: 'poll-voter', password: 'password123' },
    { username: 'poll-viewer', password: 'password123' },
  ]);
  const poll = await Poll.create({ question: 'Choose', options: ['Yes', 'No'] });
  await PollVote.create({ pollId: poll._id, userId: voter._id, optionIndex: 0 });

  const anonymousResponse = makeResponse();
  await getActivePolls({}, anonymousResponse);
  expect(anonymousResponse.body.data[0]).toMatchObject({
    question: 'Choose',
    options: ['Yes', 'No'],
    canVote: false,
  });
  expect(anonymousResponse.body.data[0]).not.toHaveProperty('voteCounts');

  const voterResponse = makeResponse();
  await getActivePolls({ user: { _id: voter._id } }, voterResponse);
  expect(voterResponse.body.data[0]).toMatchObject({
    canVote: true,
    selectedOption: 0,
    voteCounts: [1, 0],
    totalVotes: 1,
  });

  const otherUserResponse = makeResponse();
  await getActivePolls({ user: { _id: otherUser._id } }, otherUserResponse);
  expect(otherUserResponse.body.data[0].canVote).toBe(true);
  expect(otherUserResponse.body.data[0]).not.toHaveProperty('voteCounts');

  const adminResponse = makeResponse();
  await getAdminPolls({}, adminResponse);
  expect(adminResponse.body.data[0]).toMatchObject({ voteCounts: [1, 0], totalVotes: 1 });
});
